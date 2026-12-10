using Dapper;
using TimeTracker.Api.Features.Tracking;
using TimeTracker.Api.Infrastructure;

namespace TimeTracker.Api.Features.Setup;

public static class SetupEndpoints
{
    public static void MapSetup(this WebApplication app)
    {
        // Reading saved settings must never wait for SQL or perform schema/session writes.
        app.MapGet("/api/setup", (ConnectionStore store, SessionTracker tracker) =>
        {
            var settings = store.Current ?? new ConnectionSettings();
            return Results.Ok(new
            {
                configured = store.Current is not null, connected = tracker.Ready,
                settings = new { settings.Server, settings.Database, settings.WindowsAuthentication,
                    settings.Username, password = "", settings.TrustServerCertificate, hasPassword = settings.Password.Length > 0 }
            });
        });
        app.MapPost("/api/setup/connect", async (ConnectionStore store, Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            var connected = false;
            if (store.Current is not null)
            {
                try
                {
                    await tracker.Gate.WaitAsync(ct);
                    try
                    {
                        if (!tracker.Ready)
                        {
                            await using var connection = await db.Open(ct);
                            await Database.Initialize(connection, ct);
                            await tracker.Recover(connection, ct);
                        }
                        connected = true;
                    }
                    finally { tracker.Gate.Release(); }
                }
                catch (Microsoft.Data.SqlClient.SqlException)
                {
                    // Setup remains available when SQL is unreachable.
                }
            }
            return Results.Ok(new { connected });
        });
        app.MapPost("/api/setup/databases", async (ConnectionSettings settings, ConnectionStore store, CancellationToken ct) =>
        {
            return Results.Ok(await SetupDatabase.List(store.Resolve(settings), ct));
        });
        app.MapPost("/api/setup/test", async (ConnectionSettings settings, ConnectionStore store, CancellationToken ct) =>
        {
            return Results.Ok(await SetupDatabase.Test(store.Resolve(settings), ct));
        });
        app.MapPost("/api/setup/database", async (ConnectionSettings settings, ConnectionStore store, CancellationToken ct) =>
        {
            return Results.Ok(await SetupDatabase.Create(store.Resolve(settings), ct));
        });
        app.MapPut("/api/setup", async (ConnectionSettings proposed, ConnectionStore store, Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            await tracker.Gate.WaitAsync(ct);
            try
            {
                // Block switching away from a reachable database with an open session.
                if (store.Current is not null && tracker.Ready)
                {
                    try
                    {
                        await using var old = await db.Open(ct);
                        if (await old.ExecuteScalarAsync<int>(new CommandDefinition(
                            "SELECT COUNT(*) FROM dbo.TimeSessions WHERE Owner = @Owner AND EndedAt IS NULL",
                            new { tracker.Owner }, cancellationToken: ct)) > 0) throw new AppException("closeSessionFirst", 409);
                    }
                    catch (Microsoft.Data.SqlClient.SqlException)
                    {
                        // Leave its sessions untouched for recovery when that database is reopened.
                        // An unavailable old connection must not prevent saving a working replacement.
                    }
                }
                var settings = store.Resolve(proposed);
                await using var connection = await Database.Connect(settings, ct);
                // Save rechecks the connection; a previous UI test is never trusted for persistence.
                await Database.Initialize(connection, ct);
                await tracker.Recover(connection, ct, force: true);
                await store.Save(settings);
                tracker.Ready = true;
                return Results.Ok(new { success = true });
            }
            finally { tracker.Gate.Release(); }
        });
    }
}
