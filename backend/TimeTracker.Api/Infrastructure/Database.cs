using Dapper;
using Microsoft.Data.SqlClient;
using TimeTracker.Api.Features.Setup;

namespace TimeTracker.Api.Infrastructure;

public sealed class Database(ConnectionStore store)
{
    public async Task<SqlConnection> Open(CancellationToken cancellationToken)
    {
        var settings = store.Current ?? throw new AppException("setupRequired", 409);
        return await Connect(settings, cancellationToken);
    }

    public static async Task<SqlConnection> Connect(ConnectionSettings settings, CancellationToken cancellationToken)
    {
        var connection = new SqlConnection(settings.BuildConnectionString());
        try { await connection.OpenAsync(cancellationToken); return connection; }
        catch { await connection.DisposeAsync(); throw; }
    }

    public static async Task Initialize(SqlConnection connection, CancellationToken cancellationToken)
    {
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(cancellationToken);
        await connection.ExecuteAsync(new CommandDefinition(
            "DECLARE @result int; EXEC @result = sp_getapplock @Resource='TimeTracker.Schema', @LockMode='Exclusive', @LockOwner='Transaction'; IF @result < 0 THROW 50000, 'Schema lock failed', 1;",
            transaction: transaction, cancellationToken: cancellationToken));
        using var stream = typeof(Database).Assembly.GetManifestResourceStream("TimeTracker.Api.Infrastructure.Schema.sql")!;
        var sql = await new StreamReader(stream).ReadToEndAsync(cancellationToken);
        await connection.ExecuteAsync(new CommandDefinition(sql, transaction: transaction, cancellationToken: cancellationToken));
        await transaction.CommitAsync(cancellationToken);
    }
}
