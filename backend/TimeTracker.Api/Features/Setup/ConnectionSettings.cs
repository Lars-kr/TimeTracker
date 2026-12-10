using Microsoft.Data.SqlClient;
using TimeTracker.Api.Infrastructure;

namespace TimeTracker.Api.Features.Setup;

public sealed record ConnectionSettings(
    string Server = "localhost", string Database = "TimetrackerDB",
    bool WindowsAuthentication = true, string Username = "", string Password = "",
    bool TrustServerCertificate = true)
{
    public string BuildConnectionString()
    {
        if (string.IsNullOrWhiteSpace(Server) || Server.Length > 200 ||
            string.IsNullOrWhiteSpace(Database) || Database.Length > 128 ||
            (!WindowsAuthentication && string.IsNullOrWhiteSpace(Username))) throw new AppException("invalidConnection");
        var builder = new SqlConnectionStringBuilder
        {
            DataSource = Server.Trim(), InitialCatalog = Database.Trim(),
            IntegratedSecurity = WindowsAuthentication, TrustServerCertificate = TrustServerCertificate,
            Encrypt = true, ConnectTimeout = 5, ApplicationName = "TimeTracker"
        };
        if (!WindowsAuthentication) { builder.UserID = Username; builder.Password = Password; }
        return builder.ConnectionString;
    }
}
