using System.Net;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using TimeTracker.Api.Features.Projects;
using TimeTracker.Api.Features.Reports;
using TimeTracker.Api.Features.Setup;
using TimeTracker.Api.Features.Tracking;
using TimeTracker.Api.Infrastructure;

var token = Environment.GetEnvironmentVariable("TIMETRACKER_TOKEN")
    ?? throw new InvalidOperationException("Launch the API through the Electron application.");
var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(options => options.Listen(IPAddress.Loopback, 0));
builder.Services.AddSingleton<ConnectionStore>();
builder.Services.AddSingleton<Database>();
builder.Services.AddSingleton<SessionTracker>();
var app = builder.Build();
app.Use(async (context, next) =>
{
    var supplied = Encoding.UTF8.GetBytes(context.Request.Headers["X-TimeTracker-Token"].ToString());
    if (!CryptographicOperations.FixedTimeEquals(supplied, Encoding.UTF8.GetBytes(token)))
    {
        context.Response.StatusCode = 401;
        return;
    }
    try { await next(context); }
    catch (AppException exception)
    {
        context.Response.StatusCode = exception.Status;
        await context.Response.WriteAsJsonAsync(new { exception.Code });
    }
    catch (Microsoft.Data.SqlClient.SqlException)
    {
        context.Response.StatusCode = 503;
        await context.Response.WriteAsJsonAsync(new { code = "databaseUnavailable" });
    }
    catch (Exception exception)
    {
        // Do not log connection strings, passwords or request bodies.
        app.Logger.LogError("Request failed: {Type}", exception.GetType().Name);
        context.Response.StatusCode = 500;
        await context.Response.WriteAsJsonAsync(new { code = "requestFailed" });
    }
});
app.MapSetup();
app.MapProjects();
app.MapCategories();
app.MapSubProjects();
app.MapTracking();
app.MapReports();
app.Lifetime.ApplicationStarted.Register(() =>
{
    var address = app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.Single();
    Console.WriteLine($"TIMETRACKER_READY:{address}");
});
_ = Task.Run(async () =>
{
    await Console.In.ReadLineAsync(); // Shutdown command or closed parent input.
    try
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(3));
        await app.Services.GetRequiredService<SessionTracker>()
            .EndForReview(app.Services.GetRequiredService<Database>(), timeout.Token);
    }
    catch (Exception exception)
    {
        // Recovery on the next launch handles an unavailable database or abrupt exit.
        app.Logger.LogWarning("Could not end the active session on shutdown: {Type}", exception.GetType().Name);
    }
    finally { app.Lifetime.StopApplication(); }
});
await app.RunAsync();
