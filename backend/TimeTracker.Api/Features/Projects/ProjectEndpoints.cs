using Dapper;
using Microsoft.Data.SqlClient;
using TimeTracker.Api.Features.Tracking;
using TimeTracker.Api.Infrastructure;

namespace TimeTracker.Api.Features.Projects;

public sealed record Project(Guid Id, string Name, string? Category, bool IsVisible, int SortOrder, string Status);
public sealed record NewProject(string Name, string? Category, bool IsVisible = true, string Status = "Open");
public sealed record UpdateProject(Guid Id, string Name, string? Category, bool IsVisible, string Status, int? SortOrder = null);
public sealed record ProjectId(Guid Id);
public sealed record ProjectVisibility(Guid Id, bool IsVisible);

public static class ProjectEndpoints
{
    private const string ProjectQuery = """
        SELECT p.Id, p.Name, p.Category,
            COALESCE(pref.IsVisible, CONVERT(bit, 1)) IsVisible, COALESCE(pref.SortOrder, 0) SortOrder, p.Status
        FROM dbo.Projects p
        LEFT JOIN dbo.ProjectPreferences pref ON pref.ProjectId = p.Id AND pref.Owner = @Owner
        WHERE p.DeletedAt IS NULL
        ORDER BY CASE WHEN p.Status = 'Complete' THEN 1 ELSE 0 END, COALESCE(pref.SortOrder, 0), p.Name, p.Id
        """;

    public static void MapProjects(this WebApplication app)
    {
        app.MapGet("/api/projects", async (Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            await using var connection = await db.Open(ct);
            return Results.Ok(await connection.QueryAsync<Project>(new CommandDefinition(
                ProjectQuery, new { tracker.Owner }, cancellationToken: ct)));
        });
        app.MapPost("/api/projects", (NewProject input, Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            Validate(input.Name, input.Category);
            ValidateStatus(input.Status);
            return Mutate(db, tracker, ct, async (connection, transaction) =>
            {
                var category = await CategoryEndpoints.Resolve(connection, transaction, input.Category, ct);
                var order = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                    "SELECT COALESCE(MAX(SortOrder), 0) + 1 FROM dbo.ProjectPreferences WHERE Owner = @Owner",
                    new { tracker.Owner }, transaction, cancellationToken: ct));
                var project = new Project(Guid.NewGuid(), input.Name.Trim(), category, input.IsVisible, order, input.Status);
                await connection.ExecuteAsync(new CommandDefinition(
                    "INSERT INTO dbo.Projects (Id, Name, Category, Status) VALUES (@Id, @Name, @Category, @Status)",
                    project, transaction, cancellationToken: ct));
                await SavePreference(connection, transaction, tracker.Owner, project.Id, project.IsVisible, order, ct);
                return Results.Ok(project);
            });
        });
        app.MapPut("/api/projects", (UpdateProject input, Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            Validate(input.Name, input.Category);
            ValidateStatus(input.Status);
            return Mutate(db, tracker, ct, async (connection, transaction) =>
            {
                await LockProject(connection, transaction, input.Id, ct);
                var category = await CategoryEndpoints.Resolve(connection, transaction, input.Category, ct);
                if (input.Status == "Complete" && await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                    "SELECT COUNT(*) FROM dbo.TimeSessions WHERE ProjectId = @Id AND EndedAt IS NULL",
                    new { input.Id }, transaction, cancellationToken: ct)) > 0)
                    throw new AppException("closeProjectFirst", 409);
                if (!input.IsVisible && await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                    "SELECT COUNT(*) FROM dbo.TimeSessions WHERE ProjectId = @Id AND Owner = @Owner AND EndedAt IS NULL",
                    new { input.Id, tracker.Owner }, transaction, cancellationToken: ct)) > 0)
                    throw new AppException("closeProjectFirst", 409);
                var order = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                    "SELECT COALESCE((SELECT SortOrder FROM dbo.ProjectPreferences WHERE Owner = @Owner AND ProjectId = @Id), 0)",
                    new { tracker.Owner, input.Id }, transaction, cancellationToken: ct));
                await connection.ExecuteAsync(new CommandDefinition(
                    "UPDATE dbo.Projects SET Name = @Name, Category = @Category, Status = @Status WHERE Id = @Id",
                    new { input.Id, Name = input.Name.Trim(), Category = category, input.Status }, transaction, cancellationToken: ct));
                await SavePreference(connection, transaction, tracker.Owner, input.Id, input.IsVisible, order, ct);
                if (input.SortOrder is int requestedOrder)
                {
                    var projects = (await connection.QueryAsync<Project>(new CommandDefinition(
                        ProjectQuery, new { tracker.Owner }, transaction, cancellationToken: ct))).ToList();
                    if (requestedOrder < 1 || requestedOrder > projects.Count) throw new AppException("invalidProject");
                    var index = projects.FindIndex(project => project.Id == input.Id);
                    var moved = projects[index];
                    projects.RemoveAt(index);
                    projects.Insert(requestedOrder - 1, moved);
                    for (var position = 0; position < projects.Count; position++)
                    {
                        var project = projects[position];
                        if (project.SortOrder != position)
                            await SavePreference(connection, transaction, tracker.Owner, project.Id, project.IsVisible, position, ct);
                    }
                }
                return Results.Ok(new { success = true });
            });
        });
        app.MapPut("/api/projects/visibility", (ProjectVisibility input, Database db, SessionTracker tracker, CancellationToken ct) =>
            Mutate(db, tracker, ct, async (connection, transaction) =>
            {
                await LockProject(connection, transaction, input.Id, ct);
                if (!input.IsVisible && await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                    "SELECT COUNT(*) FROM dbo.TimeSessions WHERE ProjectId = @Id AND Owner = @Owner AND EndedAt IS NULL",
                    new { input.Id, tracker.Owner }, transaction, cancellationToken: ct)) > 0)
                    throw new AppException("closeProjectFirst", 409);
                var order = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                    "SELECT COALESCE((SELECT SortOrder FROM dbo.ProjectPreferences WHERE Owner = @Owner AND ProjectId = @Id), 0)",
                    new { input.Id, tracker.Owner }, transaction, cancellationToken: ct));
                await SavePreference(connection, transaction, tracker.Owner, input.Id, input.IsVisible, order, ct);
                return Results.Ok(new { success = true });
            }));
        app.MapPost("/api/projects/delete", (ProjectId input, Database db, SessionTracker tracker, CancellationToken ct) =>
            Mutate(db, tracker, ct, async (connection, transaction) =>
            {
                await LockProject(connection, transaction, input.Id, ct);
                if (await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                    "SELECT COUNT(*) FROM dbo.TimeSessions WHERE ProjectId = @Id AND EndedAt IS NULL",
                    input, transaction, cancellationToken: ct)) > 0) throw new AppException("closeProjectFirst", 409);
                // Keep the row referenced by historical sessions and reports.
                await connection.ExecuteAsync(new CommandDefinition(
                    "UPDATE dbo.Projects SET DeletedAt = @Now WHERE Id = @Id",
                    new { input.Id, Now = DateTimeOffset.UtcNow }, transaction, cancellationToken: ct));
                return Results.Ok(new { success = true });
            }));
    }

    private static void Validate(string name, string? category)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > 160 || category?.Length > 100)
            throw new AppException("invalidProject");
    }

    internal static void ValidateStatus(string status)
    {
        if (status is not ("Open" or "Complete")) throw new AppException("invalidProject");
    }

    internal static async Task LockProject(SqlConnection connection, SqlTransaction transaction, Guid id, CancellationToken ct)
    {
        var found = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
            "SELECT COUNT(*) FROM dbo.Projects WITH (UPDLOCK, HOLDLOCK) WHERE Id = @Id AND DeletedAt IS NULL",
            new { Id = id }, transaction, cancellationToken: ct));
        if (found == 0) throw new AppException("projectNotFound", 404);
    }

    private static Task SavePreference(SqlConnection connection, SqlTransaction transaction, string owner,
        Guid projectId, bool isVisible, int sortOrder, CancellationToken ct) =>
        connection.ExecuteAsync(new CommandDefinition("""
            UPDATE dbo.ProjectPreferences SET IsVisible = @IsVisible, SortOrder = @SortOrder
            WHERE Owner = @Owner AND ProjectId = @ProjectId;
            IF @@ROWCOUNT = 0
                INSERT INTO dbo.ProjectPreferences (Owner, ProjectId, IsVisible, SortOrder)
                VALUES (@Owner, @ProjectId, @IsVisible, @SortOrder);
            """, new { Owner = owner, ProjectId = projectId, IsVisible = isVisible, SortOrder = sortOrder },
            transaction, cancellationToken: ct));

    internal static async Task<IResult> Mutate(Database db, SessionTracker tracker, CancellationToken ct,
        Func<SqlConnection, SqlTransaction, Task<IResult>> change)
    {
        await tracker.Gate.WaitAsync(ct);
        try
        {
            await using var connection = await db.Open(ct);
            await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(ct);
            await tracker.Lock(connection, transaction, ct);
            var result = await change(connection, transaction);
            await transaction.CommitAsync(ct);
            return result;
        }
        finally { tracker.Gate.Release(); }
    }
}
