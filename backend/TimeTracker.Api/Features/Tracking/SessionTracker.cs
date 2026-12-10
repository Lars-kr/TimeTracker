using Dapper;
using Microsoft.Data.SqlClient;
using TimeTracker.Api.Infrastructure;

namespace TimeTracker.Api.Features.Tracking;

public sealed class SessionTracker
{
    public SemaphoreSlim Gate { get; } = new(1, 1);
    public bool Ready { get; set; }
    public string Owner { get; } = OperatingSystem.IsWindows()
        ? System.Security.Principal.WindowsIdentity.GetCurrent().User!.Value
        : throw new PlatformNotSupportedException("Windows is required for this desktop scaffold.");

    public async Task Recover(SqlConnection connection, CancellationToken ct, bool force = false)
    {
        if (Ready && !force) return;
        await CloseUnfinished(connection, ct);
        Ready = true;
    }

    public async Task EndForReview(Database db, CancellationToken ct)
    {
        await Gate.WaitAsync(ct);
        try
        {
            if (!Ready) return;
            await using var connection = await db.Open(ct);
            await CloseUnfinished(connection, ct);
            Ready = false;
        }
        finally { Gate.Release(); }
    }

    private async Task CloseUnfinished(SqlConnection connection, CancellationToken ct)
    {
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        await Lock(connection, transaction, ct);
        await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE dbo.TimeSessions SET Status = 'NeedsReview',
                EndedAt = CASE WHEN StartedAt > @Now THEN StartedAt ELSE @Now END
            WHERE Owner = @Owner AND EndedAt IS NULL;
            """, new { Owner, Now = DateTimeOffset.UtcNow }, transaction, cancellationToken: ct));
        await transaction.CommitAsync(ct);
    }

    public Task Lock(SqlConnection connection, SqlTransaction transaction, CancellationToken ct) =>
        connection.ExecuteAsync(new CommandDefinition(
            "DECLARE @result int; EXEC @result = sp_getapplock @Resource=@Resource, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=5000; IF @result < 0 THROW 50002, 'Session lock failed', 1;",
            new { Resource = "TimeTracker.Owner." + Owner }, transaction, cancellationToken: ct));
}
