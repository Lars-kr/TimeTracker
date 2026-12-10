IF OBJECT_ID('dbo.TimeTrackerSchema') IS NULL
BEGIN
    CREATE TABLE dbo.TimeTrackerSchema (Version int NOT NULL PRIMARY KEY);
    CREATE TABLE dbo.Projects (
        Id uniqueidentifier NOT NULL PRIMARY KEY,
        Name nvarchar(160) NOT NULL,
        Category nvarchar(100) NULL
    );
    CREATE TABLE dbo.TimeSessions (
        Id uniqueidentifier NOT NULL PRIMARY KEY,
        Owner nvarchar(256) NOT NULL,
        ProjectId uniqueidentifier NOT NULL REFERENCES dbo.Projects(Id),
        StartedAt datetimeoffset NOT NULL,
        EndedAt datetimeoffset NULL,
        Status varchar(20) NOT NULL,
        CONSTRAINT CK_TimeSession_Status CHECK (Status IN ('Active', 'Completed', 'NeedsReview', 'Adjusted')),
        CONSTRAINT CK_TimeSession_End CHECK (EndedAt IS NULL OR EndedAt >= StartedAt),
        CONSTRAINT CK_TimeSession_State CHECK (
            (EndedAt IS NULL AND Status IN ('Active', 'NeedsReview')) OR
            (EndedAt IS NOT NULL AND Status IN ('Completed', 'Adjusted')))
    );
    CREATE UNIQUE INDEX IX_TimeSessions_OpenOwner ON dbo.TimeSessions(Owner) WHERE EndedAt IS NULL;
    CREATE INDEX IX_TimeSessions_Report ON dbo.TimeSessions(Owner, StartedAt) INCLUDE (EndedAt, ProjectId, Status);
    CREATE TABLE dbo.SessionCorrections (
        Id uniqueidentifier NOT NULL PRIMARY KEY,
        SessionId uniqueidentifier NOT NULL REFERENCES dbo.TimeSessions(Id),
        PreviousEndedAt datetimeoffset NULL,
        NewEndedAt datetimeoffset NOT NULL,
        PreviousStatus varchar(20) NOT NULL,
        Reason nvarchar(500) NOT NULL,
        ChangedAt datetimeoffset NOT NULL,
        ChangedBy nvarchar(256) NOT NULL
    );
    INSERT INTO dbo.TimeTrackerSchema VALUES (1);
END;
IF (SELECT COUNT(*) FROM dbo.TimeTrackerSchema) <> 1
    OR EXISTS (SELECT 1 FROM dbo.TimeTrackerSchema WHERE Version NOT IN (1, 2, 3, 4, 5, 6, 7))
    THROW 50001, 'Unsupported TimeTracker schema version', 1;

IF EXISTS (SELECT 1 FROM dbo.TimeTrackerSchema WHERE Version = 1)
BEGIN
    ALTER TABLE dbo.Projects ADD DeletedAt datetimeoffset NULL;
    CREATE TABLE dbo.ProjectPreferences (
        Owner nvarchar(256) NOT NULL,
        ProjectId uniqueidentifier NOT NULL REFERENCES dbo.Projects(Id),
        IsVisible bit NOT NULL,
        SortOrder int NOT NULL,
        CONSTRAINT PK_ProjectPreferences PRIMARY KEY (Owner, ProjectId)
    );
    UPDATE dbo.TimeTrackerSchema SET Version = 2 WHERE Version = 1;
END;

IF EXISTS (SELECT 1 FROM dbo.TimeTrackerSchema WHERE Version = 2)
BEGIN
    ALTER TABLE dbo.TimeSessions DROP CONSTRAINT CK_TimeSession_State;
    -- Previously flagged sessions still occupied the owner's single open-session slot.
    UPDATE dbo.TimeSessions SET EndedAt = CASE WHEN StartedAt > SYSDATETIMEOFFSET()
        THEN StartedAt ELSE SYSDATETIMEOFFSET() END
    WHERE Status = 'NeedsReview' AND EndedAt IS NULL;
    ALTER TABLE dbo.TimeSessions ADD CONSTRAINT CK_TimeSession_State CHECK (
        (EndedAt IS NULL AND Status = 'Active') OR
        (EndedAt IS NOT NULL AND Status IN ('Completed', 'NeedsReview', 'Adjusted')));
    UPDATE dbo.TimeTrackerSchema SET Version = 3 WHERE Version = 2;
END;

IF EXISTS (SELECT 1 FROM dbo.TimeTrackerSchema WHERE Version = 3)
BEGIN
    ALTER TABLE dbo.Projects ADD Status varchar(20) NOT NULL
        CONSTRAINT DF_Projects_Status DEFAULT 'Open'
        CONSTRAINT CK_Projects_Status CHECK (Status IN ('Open', 'Complete'));
    CREATE TABLE dbo.SubProjects (
        Id uniqueidentifier NOT NULL PRIMARY KEY,
        ProjectId uniqueidentifier NOT NULL REFERENCES dbo.Projects(Id),
        Name nvarchar(160) NOT NULL,
        Status varchar(20) NOT NULL CONSTRAINT DF_SubProjects_Status DEFAULT 'Open',
        DeletedAt datetimeoffset NULL,
        CONSTRAINT CK_SubProjects_Status CHECK (Status IN ('Open', 'Complete')),
        CONSTRAINT UQ_SubProjects_Project UNIQUE (ProjectId, Id)
    );
    CREATE TABLE dbo.SubProjectPreferences (
        Owner nvarchar(256) NOT NULL,
        SubProjectId uniqueidentifier NOT NULL REFERENCES dbo.SubProjects(Id),
        IsVisible bit NOT NULL,
        SortOrder int NOT NULL,
        CONSTRAINT PK_SubProjectPreferences PRIMARY KEY (Owner, SubProjectId)
    );
    ALTER TABLE dbo.TimeSessions ADD SubProjectId uniqueidentifier NULL;
    -- Dynamic SQL compiles after the column has been added on existing databases.
    EXEC(N'ALTER TABLE dbo.TimeSessions ADD CONSTRAINT FK_TimeSessions_SubProject
        FOREIGN KEY (ProjectId, SubProjectId) REFERENCES dbo.SubProjects(ProjectId, Id);');
    UPDATE dbo.TimeTrackerSchema SET Version = 4 WHERE Version = 3;
END;

IF EXISTS (SELECT 1 FROM dbo.TimeTrackerSchema WHERE Version = 4)
BEGIN
    -- Category names are shared list entries and retain the existing project/report contract.
    CREATE TABLE dbo.Categories (
        Name nvarchar(100) NOT NULL CONSTRAINT PK_Categories PRIMARY KEY,
        CONSTRAINT CK_Categories_Name CHECK (
            LEN(Name) > 0 AND DATALENGTH(Name) = DATALENGTH(LTRIM(RTRIM(Name))))
    );
    EXEC(N'
        INSERT INTO dbo.Categories (Name)
        SELECT DISTINCT LTRIM(RTRIM(Category))
        FROM dbo.Projects
        WHERE LEN(LTRIM(RTRIM(Category))) > 0;

        UPDATE p SET Category = c.Name
        FROM dbo.Projects p
        LEFT JOIN dbo.Categories c ON c.Name = LTRIM(RTRIM(p.Category));

        ALTER TABLE dbo.Projects ADD CONSTRAINT FK_Projects_Category
            FOREIGN KEY (Category) REFERENCES dbo.Categories(Name);
    ');
    UPDATE dbo.TimeTrackerSchema SET Version = 5 WHERE Version = 4;
END;

IF EXISTS (SELECT 1 FROM dbo.TimeTrackerSchema WHERE Version = 5)
BEGIN
    ALTER TABLE dbo.Projects DROP CONSTRAINT FK_Projects_Category;
    ALTER TABLE dbo.Projects ADD CONSTRAINT FK_Projects_Category
        FOREIGN KEY (Category) REFERENCES dbo.Categories(Name) ON UPDATE CASCADE;
    UPDATE dbo.TimeTrackerSchema SET Version = 6 WHERE Version = 5;
END;

IF EXISTS (SELECT 1 FROM dbo.TimeTrackerSchema WHERE Version = 6)
BEGIN
    -- Older corrections only recorded end times; leave their start values unknown.
    ALTER TABLE dbo.SessionCorrections ADD PreviousStartedAt datetimeoffset NULL, NewStartedAt datetimeoffset NULL;
    ALTER TABLE dbo.SessionCorrections ALTER COLUMN NewEndedAt datetimeoffset NULL;
    UPDATE dbo.TimeTrackerSchema SET Version = 7 WHERE Version = 6;
END;
