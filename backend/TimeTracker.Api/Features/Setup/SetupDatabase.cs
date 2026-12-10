using Dapper;
using Microsoft.Data.SqlClient;
using TimeTracker.Api.Infrastructure;

namespace TimeTracker.Api.Features.Setup;

public sealed record ConnectionTestResult(string Status);

public static class SetupDatabase
{
    public static async Task<IEnumerable<string>> List(ConnectionSettings settings, CancellationToken ct)
    {
        await using var master = await Database.Connect(settings with { Database = "master" }, ct);
        return await master.QueryAsync<string>(new CommandDefinition("""
            SELECT name FROM sys.databases
            WHERE database_id > 4 AND state = 0 AND HAS_DBACCESS(name) = 1
            ORDER BY name
            """, cancellationToken: ct));
    }

    public static async Task<ConnectionTestResult> Test(ConnectionSettings settings, CancellationToken ct)
    {
        try
        {
            await using var connection = await Database.Connect(settings, ct);
            await connection.ExecuteScalarAsync<int>(new CommandDefinition("SELECT 1", cancellationToken: ct));
            return new("connected");
        }
        catch (SqlException exception) when (exception.Number == 4060)
        {
            // SQL Server uses 4060 for both missing and inaccessible databases.
            // Verify through master; do not offer creation based on that error alone.
            await using var master = await Database.Connect(settings with { Database = "master" }, ct);
            var missing = await master.ExecuteScalarAsync<bool>(new CommandDefinition("""
                SELECT CONVERT(bit, CASE
                    WHEN EXISTS (SELECT 1 FROM sys.databases WHERE name = @Name) THEN 0
                    WHEN HAS_PERMS_BY_NAME(NULL, NULL, 'VIEW ANY DATABASE') = 1
                        OR HAS_PERMS_BY_NAME(NULL, NULL, 'ALTER ANY DATABASE') = 1 THEN 1
                    ELSE 0 END)
                """, new { Name = settings.Database.Trim() }, cancellationToken: ct));
            if (missing) return new("databaseMissing");
            throw new AppException("databaseAccessDenied", 403);
        }
    }

    public static async Task<ConnectionTestResult> Create(ConnectionSettings settings, CancellationToken ct)
    {
        // Recheck on the server rather than relying on the previous UI result.
        var result = await Test(settings, ct);
        if (result.Status == "connected") return result;

        await using var master = await Database.Connect(settings with { Database = "master" }, ct);
        using var identifiers = new SqlCommandBuilder();
        var databaseName = identifiers.QuoteIdentifier(settings.Database.Trim());
        try
        {
            // CREATE DATABASE requires autocommit. Only the validated identifier is interpolated.
            await master.ExecuteAsync(new CommandDefinition($"CREATE DATABASE {databaseName}",
                commandTimeout: 15, cancellationToken: ct));
        }
        catch (SqlException exception) when (exception.Number == 1801)
        { /* Another setup may have just created it; verify access below. */ }
        catch (SqlException exception) when (exception.Number is 262 or 15247)
        { throw new AppException("databaseCreateDenied", 403); }
        catch (SqlException)
        { throw new AppException("databaseCreateFailed", 503); }

        // A failed login to the previously missing database can be cached by SqlClient.
        using var targetPool = new SqlConnection(settings.BuildConnectionString());
        SqlConnection.ClearPool(targetPool);
        return await Test(settings, ct);
    }
}
