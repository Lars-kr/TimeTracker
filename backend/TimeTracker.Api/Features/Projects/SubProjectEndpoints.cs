using Dapper;
using Microsoft.Data.SqlClient;
using TimeTracker.Api.Features.Tracking;
using TimeTracker.Api.Infrastructure;

namespace TimeTracker.Api.Features.Projects;

public sealed record SubProject(Guid Id, Guid ProjectId, string Name, bool IsVisible, int SortOrder, string Status);
public sealed record SubProjectInput(Guid ProjectId, string Name, bool IsVisible, string Status, int? SortOrder = null, Guid? Id = null);

public static class SubProjectEndpoints
{
    private const string Query = """
        SELECT s.Id, s.ProjectId, s.Name, COALESCE(pref.IsVisible, CONVERT(bit, 1)) IsVisible,
            COALESCE(pref.SortOrder, 0) SortOrder, s.Status
        FROM dbo.SubProjects s JOIN dbo.Projects p ON p.Id = s.ProjectId
        LEFT JOIN dbo.SubProjectPreferences pref ON pref.SubProjectId = s.Id AND pref.Owner = @Owner
        WHERE s.DeletedAt IS NULL AND p.DeletedAt IS NULL
        ORDER BY CASE WHEN s.Status = 'Complete' THEN 1 ELSE 0 END, COALESCE(pref.SortOrder, 0), s.Name, s.Id
        """;

    public static void MapSubProjects(this WebApplication app)
    {
        app.MapGet("/api/subprojects", async (Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            await using var connection = await db.Open(ct);
            return Results.Ok(await connection.QueryAsync<SubProject>(new CommandDefinition(Query, new { tracker.Owner }, cancellationToken: ct)));
        });
        app.MapPost("/api/subprojects", (SubProjectInput input, Database db, SessionTracker tracker, CancellationToken ct) =>
            Save(input, false, db, tracker, ct));
        app.MapPut("/api/subprojects", (SubProjectInput input, Database db, SessionTracker tracker, CancellationToken ct) =>
            Save(input, true, db, tracker, ct));
        app.MapPut("/api/subprojects/visibility", (ProjectVisibility input, Database db, SessionTracker tracker, CancellationToken ct) =>
            ProjectEndpoints.Mutate(db, tracker, ct, async (connection, transaction) =>
            {
                var parent = await connection.QuerySingleOrDefaultAsync<Guid?>(new CommandDefinition(
                    "SELECT ProjectId FROM dbo.SubProjects WHERE Id = @Id AND DeletedAt IS NULL", input, transaction, cancellationToken: ct))
                    ?? throw new AppException("subProjectNotFound", 404);
                await ProjectEndpoints.LockProject(connection, transaction, parent, ct);
                await Lock(connection, transaction, parent, input.Id, ct);
                if (!input.IsVisible) await RequireStopped(connection, transaction, input.Id, tracker.Owner, false, ct);
                var order = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                    "SELECT COALESCE((SELECT SortOrder FROM dbo.SubProjectPreferences WHERE Owner = @Owner AND SubProjectId = @Id), 0)",
                    new { input.Id, tracker.Owner }, transaction, cancellationToken: ct));
                await Preference(connection, transaction, tracker.Owner, input.Id, input.IsVisible, order, ct);
                return Results.Ok(new { success = true });
            }));
        app.MapPost("/api/subprojects/delete", (ProjectId input, Database db, SessionTracker tracker, CancellationToken ct) =>
            ProjectEndpoints.Mutate(db, tracker, ct, async (connection, transaction) =>
            {
                var parent = await connection.QuerySingleOrDefaultAsync<Guid?>(new CommandDefinition(
                    "SELECT ProjectId FROM dbo.SubProjects WHERE Id = @Id AND DeletedAt IS NULL", input, transaction, cancellationToken: ct))
                    ?? throw new AppException("subProjectNotFound", 404);
                await ProjectEndpoints.LockProject(connection, transaction, parent, ct);
                await Lock(connection, transaction, parent, input.Id, ct);
                await RequireStopped(connection, transaction, input.Id, tracker.Owner, true, ct);
                await connection.ExecuteAsync(new CommandDefinition(
                    "UPDATE dbo.SubProjects SET DeletedAt = @Now WHERE Id = @Id", new { input.Id, Now = DateTimeOffset.UtcNow }, transaction, cancellationToken: ct));
                return Results.Ok(new { success = true });
            }));
    }

    private static Task<IResult> Save(SubProjectInput input, bool updating, Database db, SessionTracker tracker, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Trim().Length > 160 || (updating && input.Id is null))
            throw new AppException("invalidProject");
        ProjectEndpoints.ValidateStatus(input.Status);
        return ProjectEndpoints.Mutate(db, tracker, ct, async (connection, transaction) =>
        {
            await ProjectEndpoints.LockProject(connection, transaction, input.ProjectId, ct);
            var id = updating ? input.Id!.Value : Guid.NewGuid();
            if (updating)
            {
                await Lock(connection, transaction, input.ProjectId, id, ct);
                if (!input.IsVisible || input.Status == "Complete")
                    await RequireStopped(connection, transaction, id, tracker.Owner, input.Status == "Complete", ct);
                await connection.ExecuteAsync(new CommandDefinition(
                    "UPDATE dbo.SubProjects SET Name = @Name, Status = @Status WHERE Id = @Id",
                    new { Id = id, Name = input.Name.Trim(), input.Status }, transaction, cancellationToken: ct));
            }
            else
                await connection.ExecuteAsync(new CommandDefinition(
                    "INSERT INTO dbo.SubProjects (Id, ProjectId, Name, Status) VALUES (@Id, @ProjectId, @Name, @Status)",
                    new { Id = id, input.ProjectId, Name = input.Name.Trim(), input.Status }, transaction, cancellationToken: ct));

            var siblings = (await connection.QueryAsync<SubProject>(new CommandDefinition(Query,
                new { tracker.Owner }, transaction, cancellationToken: ct))).Where(row => row.ProjectId == input.ProjectId).ToList();
            var index = siblings.FindIndex(row => row.Id == id);
            var order = updating ? siblings[index].SortOrder : siblings.Max(row => row.SortOrder) + 1;
            if (input.SortOrder is int rank)
            {
                if (rank < 1 || rank > siblings.Count) throw new AppException("invalidProject");
                var moved = siblings[index]; siblings.RemoveAt(index); siblings.Insert(rank - 1, moved);
                for (var position = 0; position < siblings.Count; position++)
                    await Preference(connection, transaction, tracker.Owner, siblings[position].Id,
                        siblings[position].Id == id ? input.IsVisible : siblings[position].IsVisible, position, ct);
            }
            else await Preference(connection, transaction, tracker.Owner, id, input.IsVisible, order, ct);
            return Results.Ok(new { success = true });
        });
    }

    private static async Task Lock(SqlConnection connection, SqlTransaction transaction, Guid projectId, Guid id, CancellationToken ct)
    {
        if (await connection.ExecuteScalarAsync<int>(new CommandDefinition(
            "SELECT COUNT(*) FROM dbo.SubProjects WITH (UPDLOCK, HOLDLOCK) WHERE Id = @Id AND ProjectId = @ProjectId AND DeletedAt IS NULL",
            new { Id = id, ProjectId = projectId }, transaction, cancellationToken: ct)) == 0)
            throw new AppException("subProjectNotFound", 404);
    }

    private static async Task RequireStopped(SqlConnection connection, SqlTransaction transaction, Guid id, string owner, bool allOwners, CancellationToken ct)
    {
        if (await connection.ExecuteScalarAsync<int>(new CommandDefinition(
            "SELECT COUNT(*) FROM dbo.TimeSessions WHERE SubProjectId = @Id AND EndedAt IS NULL AND (@AllOwners = 1 OR Owner = @Owner)",
            new { Id = id, Owner = owner, AllOwners = allOwners }, transaction, cancellationToken: ct)) > 0)
            throw new AppException("closeSubProjectFirst", 409);
    }

    private static Task Preference(SqlConnection connection, SqlTransaction transaction, string owner, Guid id, bool visible, int order, CancellationToken ct) =>
        connection.ExecuteAsync(new CommandDefinition("""
            UPDATE dbo.SubProjectPreferences SET IsVisible = @Visible, SortOrder = @Order WHERE Owner = @Owner AND SubProjectId = @Id;
            IF @@ROWCOUNT = 0 INSERT INTO dbo.SubProjectPreferences (Owner, SubProjectId, IsVisible, SortOrder) VALUES (@Owner, @Id, @Visible, @Order);
            """, new { Owner = owner, Id = id, Visible = visible, Order = order }, transaction, cancellationToken: ct));
}
