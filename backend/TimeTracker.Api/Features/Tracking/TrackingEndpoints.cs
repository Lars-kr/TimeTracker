using Dapper;
using Microsoft.Data.SqlClient;
using TimeTracker.Api.Infrastructure;

namespace TimeTracker.Api.Features.Tracking;

public sealed record TimeSession(Guid Id, Guid ProjectId, string ProjectName, string? Category,
    DateTimeOffset StartedAt, DateTimeOffset? EndedAt, string Status, Guid? SubProjectId, string? SubProjectName);
public sealed record ToggleProject(Guid ProjectId, Guid? SubProjectId = null, DateTimeOffset? StartedAt = null);
public sealed record DeleteSession(Guid Id);
public sealed record CorrectSession(Guid Id, DateTimeOffset StartedAt, DateTimeOffset? EndedAt, string? Reason = null);
public sealed record SessionRange(DateTimeOffset From, DateTimeOffset To);

public static class TrackingEndpoints
{
    public static void MapTracking(this WebApplication app)
    {
        app.MapGet("/api/sessions", async (Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            await using var connection = await db.Open(ct);
            return Results.Ok(await connection.QueryAsync<TimeSession>(new CommandDefinition("""
                SELECT TOP (200) s.Id, s.ProjectId, p.Name ProjectName, p.Category, s.StartedAt, s.EndedAt, s.Status, s.SubProjectId, sub.Name SubProjectName
                FROM dbo.TimeSessions s JOIN dbo.Projects p ON p.Id = s.ProjectId
                LEFT JOIN dbo.SubProjects sub ON sub.Id = s.SubProjectId
                WHERE s.Owner = @Owner
                ORDER BY CASE WHEN s.EndedAt IS NULL THEN 0 WHEN s.Status = 'NeedsReview' THEN 1 ELSE 2 END, s.StartedAt DESC
                """, new { tracker.Owner }, cancellationToken: ct)));
        });
        app.MapPost("/api/sessions/search", async (SessionRange range, Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            if (range.From >= range.To || range.To - range.From > TimeSpan.FromDays(3660)) throw new AppException("invalidRange");
            await using var connection = await db.Open(ct);
            var rows = (await connection.QueryAsync<TimeSession>(new CommandDefinition("""
                SELECT TOP (201) s.Id, s.ProjectId, p.Name ProjectName, p.Category, s.StartedAt, s.EndedAt, s.Status, s.SubProjectId, sub.Name SubProjectName
                FROM dbo.TimeSessions s JOIN dbo.Projects p ON p.Id = s.ProjectId
                LEFT JOIN dbo.SubProjects sub ON sub.Id = s.SubProjectId
                WHERE s.Owner = @Owner AND s.StartedAt < @To
                    AND (s.StartedAt >= @From OR COALESCE(s.EndedAt, @Now) > @From)
                ORDER BY CASE WHEN s.EndedAt IS NULL THEN 0 WHEN s.Status = 'NeedsReview' THEN 1 ELSE 2 END, s.StartedAt DESC
                """, new { tracker.Owner, range.From, range.To, Now = DateTimeOffset.UtcNow }, cancellationToken: ct))).ToList();
            return Results.Ok(new { sessions = rows.Take(200), hasMore = rows.Count > 200 });
        });
        app.MapPost("/api/tracking/toggle", async (ToggleProject input, Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            if (input.StartedAt > DateTimeOffset.UtcNow) throw new AppException("invalidCorrection");
            await tracker.Gate.WaitAsync(ct);
            try
            {
                if (!tracker.Ready) throw new AppException("setupRequired", 409);
                await using var connection = await db.Open(ct);
                await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(ct);
                await tracker.Lock(connection, transaction, ct);
                var open = await connection.QuerySingleOrDefaultAsync<OpenSession>(new CommandDefinition(
                    "SELECT Id, ProjectId, SubProjectId FROM dbo.TimeSessions WHERE Owner = @Owner AND EndedAt IS NULL",
                    new { tracker.Owner }, transaction, cancellationToken: ct));
                var available = await connection.ExecuteScalarAsync<int>(new CommandDefinition("""
                    SELECT COUNT(*) FROM dbo.Projects p WITH (UPDLOCK, HOLDLOCK)
                    WHERE p.Id = @ProjectId AND p.DeletedAt IS NULL AND p.Status = 'Open'
                    AND NOT EXISTS (SELECT 1 FROM dbo.ProjectPreferences pref
                        WHERE pref.ProjectId = p.Id AND pref.Owner = @Owner AND pref.IsVisible = 0)
                    """, new { input.ProjectId, tracker.Owner }, transaction, cancellationToken: ct));
                if (available == 0) throw new AppException("projectUnavailable", 409);
                var children = (await connection.QueryAsync<Guid>(new CommandDefinition("""
                    SELECT s.Id FROM dbo.SubProjects s WITH (UPDLOCK, HOLDLOCK)
                    WHERE s.ProjectId = @ProjectId AND s.DeletedAt IS NULL AND s.Status = 'Open'
                    AND NOT EXISTS (SELECT 1 FROM dbo.SubProjectPreferences pref
                        WHERE pref.SubProjectId = s.Id AND pref.Owner = @Owner AND pref.IsVisible = 0)
                    """, new { input.ProjectId, tracker.Owner }, transaction, cancellationToken: ct))).ToList();
                var stopping = input.StartedAt is null && open is not null && open.ProjectId == input.ProjectId && open.SubProjectId == input.SubProjectId;
                if (!stopping && (input.SubProjectId is Guid child ? !children.Contains(child) : children.Count > 0))
                    throw new AppException("subProjectUnavailable", 409);
                var now = DateTimeOffset.UtcNow;
                var startedAt = input.StartedAt ?? now;
                if (input.StartedAt is not null)
                {
                    // A backdated start must not silently stop or overlap recorded work.
                    var overlaps = await connection.ExecuteScalarAsync<int>(new CommandDefinition("""
                        SELECT COUNT(*) FROM dbo.TimeSessions WHERE Owner = @Owner
                        AND (EndedAt IS NULL OR EndedAt > @StartedAt)
                        """, new { tracker.Owner, StartedAt = startedAt }, transaction, cancellationToken: ct));
                    if (overlaps > 0) throw new AppException("sessionOverlap", 409);
                }
                if (open is not null) await connection.ExecuteAsync(new CommandDefinition(
                    "UPDATE dbo.TimeSessions SET EndedAt = @Now, Status = 'Completed' WHERE Id = @Id",
                    new { Now = now, open.Id }, transaction, cancellationToken: ct));
                if (!stopping) await connection.ExecuteAsync(new CommandDefinition("""
                    INSERT INTO dbo.TimeSessions (Id, Owner, ProjectId, SubProjectId, StartedAt, Status)
                    VALUES (@Id, @Owner, @ProjectId, @SubProjectId, @StartedAt, 'Active')
                    """, new { Id = Guid.NewGuid(), tracker.Owner, input.ProjectId, input.SubProjectId, StartedAt = startedAt }, transaction, cancellationToken: ct));
                await transaction.CommitAsync(ct);
                return Results.Ok(new { success = true });
            }
            finally { tracker.Gate.Release(); }
        });
        app.MapPost("/api/sessions/delete", async (DeleteSession input, Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            await tracker.Gate.WaitAsync(ct);
            try
            {
                await using var connection = await db.Open(ct);
                await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(ct);
                await tracker.Lock(connection, transaction, ct);
                var exists = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                    "SELECT COUNT(*) FROM dbo.TimeSessions WHERE Id = @Id AND Owner = @Owner",
                    new { input.Id, tracker.Owner }, transaction, cancellationToken: ct));
                if (exists == 0) throw new AppException("sessionNotFound", 404);
                await connection.ExecuteAsync(new CommandDefinition("""
                    DELETE FROM dbo.SessionCorrections WHERE SessionId = @Id;
                    DELETE FROM dbo.TimeSessions WHERE Id = @Id AND Owner = @Owner;
                    """, new { input.Id, tracker.Owner }, transaction, cancellationToken: ct));
                await transaction.CommitAsync(ct);
                return Results.Ok(new { success = true });
            }
            finally { tracker.Gate.Release(); }
        });
        app.MapPut("/api/sessions/correction", async (CorrectSession input, Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            var now = DateTimeOffset.UtcNow;
            if (input.Reason?.Length > 500 || input.StartedAt > now || input.EndedAt > now
                || input.EndedAt < input.StartedAt)
                throw new AppException("invalidCorrection");
            await tracker.Gate.WaitAsync(ct);
            try
            {
                await using var connection = await db.Open(ct);
                await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(ct);
                await tracker.Lock(connection, transaction, ct);
                var session = await connection.QuerySingleOrDefaultAsync<CorrectionSource>(new CommandDefinition(
                    "SELECT StartedAt, EndedAt, Status FROM dbo.TimeSessions WHERE Id = @Id AND Owner = @Owner",
                    new { input.Id, tracker.Owner }, transaction, cancellationToken: ct)) ?? throw new AppException("sessionNotFound", 404);
                // A stale editor must never reopen a session that has since stopped.
                if (input.EndedAt is null && session.EndedAt is not null) throw new AppException("sessionChanged", 409);
                var overlaps = await connection.ExecuteScalarAsync<int>(new CommandDefinition("""
                    SELECT COUNT(*) FROM dbo.TimeSessions WHERE Owner = @Owner AND Id <> @Id
                    AND (@EndedAt IS NULL OR StartedAt < @EndedAt) AND (EndedAt IS NULL OR EndedAt > @StartedAt)
                    """, new { tracker.Owner, input.Id, input.EndedAt, input.StartedAt }, transaction, cancellationToken: ct));
                if (overlaps > 0) throw new AppException("sessionOverlap", 409);
                await connection.ExecuteAsync(new CommandDefinition("""
                    INSERT INTO dbo.SessionCorrections
                        (Id, SessionId, PreviousStartedAt, NewStartedAt, PreviousEndedAt, NewEndedAt, PreviousStatus, Reason, ChangedAt, ChangedBy)
                    VALUES (@CorrectionId, @Id, @PreviousStartedAt, @StartedAt, @PreviousEndedAt, @EndedAt, @PreviousStatus, @Reason, @Now, @Owner);
                    UPDATE dbo.TimeSessions SET StartedAt = @StartedAt, EndedAt = @EndedAt,
                        Status = CASE WHEN @EndedAt IS NULL THEN 'Active' ELSE 'Adjusted' END
                    WHERE Id = @Id AND Owner = @Owner;
                    """, new { CorrectionId = Guid.NewGuid(), input.Id, PreviousStartedAt = session.StartedAt, input.StartedAt,
                        PreviousEndedAt = session.EndedAt, input.EndedAt,
                        PreviousStatus = session.Status, Reason = input.Reason?.Trim() ?? "", Now = now, tracker.Owner },
                    transaction, cancellationToken: ct));
                await transaction.CommitAsync(ct);
                return Results.Ok(new { success = true });
            }
            finally { tracker.Gate.Release(); }
        });
    }

    private sealed record OpenSession(Guid Id, Guid ProjectId, Guid? SubProjectId);
    private sealed record CorrectionSource(DateTimeOffset StartedAt, DateTimeOffset? EndedAt, string Status);
}
