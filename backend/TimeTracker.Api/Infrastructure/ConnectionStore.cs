using System.Security.Cryptography;
using System.Text.Json;
using System.Runtime.Versioning;
using TimeTracker.Api.Features.Setup;

namespace TimeTracker.Api.Infrastructure;

public sealed class ConnectionStore
{
    private readonly string path;
    public ConnectionSettings? Current { get; private set; }
    public ConnectionStore()
    {
        var directory = Environment.GetEnvironmentVariable("TIMETRACKER_DATA")
            ?? throw new InvalidOperationException("Missing application data path.");
        Directory.CreateDirectory(directory);
        path = Path.Combine(directory, "connection.dat");
        if (OperatingSystem.IsWindows()) Load();
    }

    [SupportedOSPlatform("windows")]
    private void Load()
    {
        try
        {
            if (File.Exists(path)) Current = JsonSerializer.Deserialize<ConnectionSettings>(
                ProtectedData.Unprotect(File.ReadAllBytes(path), null, DataProtectionScope.CurrentUser));
        }
        catch (Exception exception) when (exception is CryptographicException or JsonException or IOException)
        { Current = null; }
    }

    public ConnectionSettings Resolve(ConnectionSettings proposed) => proposed with
    {
        // An empty password means keep the saved secret only for the same SQL identity.
        Password = !proposed.WindowsAuthentication && proposed.Password.Length == 0 && Current is not null &&
            proposed.Server == Current.Server && proposed.Username == Current.Username
            ? Current.Password : proposed.Password
    };

    public async Task Save(ConnectionSettings settings)
    {
        if (!OperatingSystem.IsWindows()) throw new AppException("windowsRequired");
        var sanitized = settings.WindowsAuthentication ? settings with { Username = "", Password = "" } : settings;
        var encrypted = ProtectedData.Protect(JsonSerializer.SerializeToUtf8Bytes(sanitized), null, DataProtectionScope.CurrentUser);
        await File.WriteAllBytesAsync(path + ".tmp", encrypted);
        File.Move(path + ".tmp", path, true);
        Current = sanitized;
    }
}
