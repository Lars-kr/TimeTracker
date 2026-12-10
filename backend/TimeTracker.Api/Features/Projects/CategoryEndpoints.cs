using Dapper;
using Microsoft.Data.SqlClient;
using TimeTracker.Api.Infrastructure;

namespace TimeTracker.Api.Features.Projects;

public sealed record CategoryName(string Name);
public sealed record RenameCategory(string PreviousName, string Name);

public static class CategoryEndpoints
{
    public static void MapCategories(this WebApplication app)
    {
        app.MapGet("/api/categories", async (Database db, CancellationToken ct) =>
        {
            await using var connection = await db.Open(ct);
            return Results.Ok(await connection.QueryAsync<string>(new CommandDefinition(
                "SELECT Name FROM dbo.Categories ORDER BY Name", cancellationToken: ct)));
        });

        app.MapPost("/api/categories", async (CategoryName input, Database db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Trim().Length > 100)
                throw new AppException("invalidCategory");

            var category = new CategoryName(input.Name.Trim());
            await using var connection = await db.Open(ct);
            try
            {
                await connection.ExecuteAsync(new CommandDefinition(
                    "INSERT INTO dbo.Categories (Name) VALUES (@Name)", category, cancellationToken: ct));
            }
            catch (SqlException exception) when (exception.Number is 2601 or 2627)
            {
                throw new AppException("categoryExists", 409);
            }
            return Results.Ok(category);
        });

        app.MapPut("/api/categories", async (RenameCategory input, Database db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(input.PreviousName) || input.PreviousName.Trim().Length > 100
                || string.IsNullOrWhiteSpace(input.Name) || input.Name.Trim().Length > 100)
                throw new AppException("invalidCategory");

            await using var connection = await db.Open(ct);
            await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(ct);
            var previousName = await connection.QuerySingleOrDefaultAsync<string>(new CommandDefinition(
                "SELECT Name FROM dbo.Categories WITH (UPDLOCK, HOLDLOCK) WHERE Name = @Name",
                new { Name = input.PreviousName.Trim() }, transaction, cancellationToken: ct))
                ?? throw new AppException("categoryNotFound", 409);
            var renamed = new RenameCategory(previousName, input.Name.Trim());
            try
            {
                await connection.ExecuteAsync(new CommandDefinition("""
                    UPDATE dbo.Categories SET Name = @Name WHERE Name = @PreviousName;
                    -- Also normalize spelling for case-only renames under case-insensitive collations.
                    UPDATE dbo.Projects SET Category = @Name WHERE Category = @Name;
                    """, renamed, transaction, cancellationToken: ct));
                await transaction.CommitAsync(ct);
            }
            catch (SqlException exception) when (exception.Number is 2601 or 2627)
            {
                throw new AppException("categoryExists", 409);
            }
            return Results.Ok(renamed);
        });

        app.MapPost("/api/categories/delete", async (CategoryName input, Database db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Trim().Length > 100)
                throw new AppException("invalidCategory");

            await using var connection = await db.Open(ct);
            await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(ct);
            var name = await connection.QuerySingleOrDefaultAsync<string>(new CommandDefinition(
                "SELECT Name FROM dbo.Categories WITH (UPDLOCK, HOLDLOCK) WHERE Name = @Name",
                new { Name = input.Name.Trim() }, transaction, cancellationToken: ct))
                ?? throw new AppException("categoryNotFound", 409);
            var category = new CategoryName(name);
            var attached = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM dbo.Projects WHERE Category = @Name",
                category, transaction, cancellationToken: ct));
            if (attached > 0) throw new AppException("categoryInUse", 409);
            try
            {
                await connection.ExecuteAsync(new CommandDefinition(
                    "DELETE FROM dbo.Categories WHERE Name = @Name", category, transaction, cancellationToken: ct));
            }
            catch (SqlException exception) when (exception.Number == 547)
            {
                // Another transaction may have attached a project after the check.
                throw new AppException("categoryInUse", 409);
            }
            await transaction.CommitAsync(ct);
            return Results.Ok(category);
        });
    }

    internal static async Task<string?> Resolve(SqlConnection connection, SqlTransaction transaction,
        string? value, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        if (value.Trim().Length > 100) throw new AppException("invalidCategory");

        // Return the list's spelling, using the database's category-name collation.
        return await connection.QuerySingleOrDefaultAsync<string>(new CommandDefinition(
            "SELECT Name FROM dbo.Categories WHERE Name = @Name", new { Name = value.Trim() },
            transaction, cancellationToken: ct)) ?? throw new AppException("categoryNotFound", 409);
    }
}
