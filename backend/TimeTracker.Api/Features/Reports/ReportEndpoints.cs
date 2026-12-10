using Dapper;
using TimeTracker.Api.Features.Tracking;
using TimeTracker.Api.Infrastructure;

namespace TimeTracker.Api.Features.Reports;

public sealed record ReportBucket(DateTimeOffset From, DateTimeOffset To);
public sealed record ReportRange(DateTimeOffset From, DateTimeOffset To, List<ReportBucket>? Buckets = null);
public sealed record ReportRow(Guid ProjectId, string ProjectName, string? Category, decimal Minutes);
public sealed record ReportPoint(Guid ProjectId, int BucketIndex, decimal Minutes);
public sealed record SubProjectReportRow(Guid ProjectId, string ProjectName, string? Category, decimal Minutes, Guid? SubProjectId, string? SubProjectName);
public sealed record SubProjectReportPoint(Guid ProjectId, int BucketIndex, decimal Minutes, Guid? SubProjectId);
public sealed record ReportSpan(Guid ProjectId, string ProjectName, string? Category, DateTimeOffset StartedAt, DateTimeOffset EndedAt,
    Guid? SubProjectId, string? SubProjectName);

public static class ReportEndpoints
{
    public static void MapReports(this WebApplication app)
    {
        app.MapPost("/api/reports", async (ReportRange range, Database db, SessionTracker tracker, CancellationToken ct) =>
        {
            if (range.From >= range.To || range.To - range.From > TimeSpan.FromDays(3660)) throw new AppException("invalidRange");
            var buckets = range.Buckets ?? [];
            if (buckets.Count > 500) throw new AppException("invalidRange");
            var previousEnd = range.From;
            foreach (var bucket in buckets)
            {
                if (bucket is null || bucket.From != previousEnd || bucket.From >= bucket.To || bucket.To > range.To) throw new AppException("invalidRange");
                previousEnd = bucket.To;
            }
            if (buckets.Count > 0 && previousEnd != range.To) throw new AppException("invalidRange");

            await using var connection = await db.Open(ct);
            // Read clipped spans once so table totals and every chart share the exact same data.
            using var result = await connection.QueryMultipleAsync(new CommandDefinition("""
                SELECT p.Id ProjectId, p.Name ProjectName, p.Category,
                    CASE WHEN s.StartedAt > @From THEN s.StartedAt ELSE @From END StartedAt,
                    CASE WHEN COALESCE(s.EndedAt, @Now) < @To THEN COALESCE(s.EndedAt, @Now) ELSE @To END EndedAt,
                    s.SubProjectId, sub.Name SubProjectName
                FROM dbo.TimeSessions s JOIN dbo.Projects p ON p.Id = s.ProjectId
                LEFT JOIN dbo.SubProjects sub ON sub.Id = s.SubProjectId
                WHERE s.Owner = @Owner AND s.Status <> 'NeedsReview'
                    AND s.StartedAt < @To AND COALESCE(s.EndedAt, @Now) > @From;
                SELECT COUNT(*) FROM dbo.TimeSessions WHERE Owner = @Owner AND Status = 'NeedsReview';
                """, new { tracker.Owner, range.From, range.To, Now = DateTimeOffset.UtcNow }, cancellationToken: ct));
            var spans = (await result.ReadAsync<ReportSpan>()).Where(span => span.EndedAt > span.StartedAt).ToList();
            var unresolved = await result.ReadSingleAsync<int>();
            var groups = spans.GroupBy(span => new { span.ProjectId, span.ProjectName, span.Category }).ToList();
            var rows = groups.Select(group => new ReportRow(group.Key.ProjectId, group.Key.ProjectName, group.Key.Category,
                group.Sum(span => Minutes(span.StartedAt, span.EndedAt)))).OrderByDescending(row => row.Minutes).ToList();
            var points = new List<ReportPoint>();
            foreach (var group in groups)
            {
                for (var index = 0; index < buckets.Count; index++)
                {
                    ct.ThrowIfCancellationRequested();
                    var bucket = buckets[index];
                    var minutes = group.Sum(span =>
                        Minutes(span.StartedAt > bucket.From ? span.StartedAt : bucket.From,
                            span.EndedAt < bucket.To ? span.EndedAt : bucket.To));
                    if (minutes > 0) points.Add(new ReportPoint(group.Key.ProjectId, index, minutes));
                }
            }
            var subGroups = spans.GroupBy(span => new { span.ProjectId, span.ProjectName, span.Category, span.SubProjectId, span.SubProjectName }).ToList();
            var subProjectRows = subGroups.Select(group => new SubProjectReportRow(group.Key.ProjectId, group.Key.ProjectName, group.Key.Category,
                group.Sum(span => Minutes(span.StartedAt, span.EndedAt)), group.Key.SubProjectId, group.Key.SubProjectName))
                .OrderByDescending(row => row.Minutes).ToList();
            var subProjectPoints = new List<SubProjectReportPoint>();
            foreach (var group in subGroups)
            {
                for (var index = 0; index < buckets.Count; index++)
                {
                    ct.ThrowIfCancellationRequested();
                    var bucket = buckets[index];
                    var minutes = group.Sum(span => Minutes(span.StartedAt > bucket.From ? span.StartedAt : bucket.From,
                        span.EndedAt < bucket.To ? span.EndedAt : bucket.To));
                    if (minutes > 0) subProjectPoints.Add(new SubProjectReportPoint(group.Key.ProjectId, index, minutes, group.Key.SubProjectId));
                }
            }
            return Results.Ok(new { rows, subProjectRows, unresolvedSessions = unresolved, buckets, points, subProjectPoints });
        });
    }

    private static decimal Minutes(DateTimeOffset start, DateTimeOffset end) =>
        end > start ? (end - start).Ticks / (decimal)TimeSpan.TicksPerMinute : 0;
}
