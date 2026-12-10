# TimeTracker

A minimal Windows desktop project timer. Electron hosts React/TypeScript; a bundled .NET 10 process owns SQL Server access and timing rules. Norwegian Bokmål is the default language, with English available in management.

## Develop

For release commands and upload order, see the short [deployment guide](./deploy/README.md).

Prerequisites: Windows, Node.js 24+, .NET 10 SDK and SQL Server Express (or another SQL Server instance).

```powershell
npm install
npm run dev
```

`dev` first ensures the Electron executable is installed, builds the API, then starts Electron and the Vite renderer. The first run may download Electron; later runs reuse the installed executable. The preview command performs the same installation check. Electron starts and stops its own API process. Restart development after backend changes; renderer changes reload automatically.

```powershell
npm run typecheck
npm run format
npm run build
npm run bundle
npm run package:win
```

Builds do not run application tests. Configure the update feed in [appsettings.json](./appsettings.json) before packaging a release. `bundle` increments the patch version and packages the complete application; `package:win` rebuilds the current version. Both publish a self-contained Windows x64 API and prepare [deploy/desktop](./deploy/desktop/) with everything to upload. Installers are kept under `deploy/desktop/versions/<version>/`; build intermediates stay in the ignored `.local/` directory. Installed users do not need the .NET SDK. See [desktop updates](./docs/desktop-updates.md) for version selection, configuration and upload order.

## Database setup

Enter the connection details and select **Test connection**. If the database is missing, setup asks whether to create it. Choose **Create database** to create it on the selected server; the connection is then tested again. Nothing is created if you cancel. Once connected, select **Save and continue** to initialize the tables and save the settings. The setup defaults are:

- Server: `localhost` (use `localhost\SQLEXPRESS` when Express uses its usual named instance).
- Database: `TimetrackerDB`.
- Windows authentication: on. Username/password fields are disabled while enabled.
- Trust server certificate: on; encryption remains enabled.

The Windows account running the app needs access to that database. For SQL authentication, turn Windows authentication off and enter a SQL login. Creating a database requires SQL Server database-creation permission. The setup login also needs permission to create the initial tables; normal use needs read/write access to them. Testing checks access without making changes; when opening the database fails, it checks the server's database catalog through `master` to distinguish a missing database from denied access. Restricted catalog visibility produces an access error instead of a creation prompt. Saving rechecks the connection and creates the versioned tables in a transaction. The app does not install SQL Server.

Changing the connection is blocked while the reachable current database has an open session. If the old database cannot be reached, a working replacement connection can still be saved. Its sessions remain untouched; any unfinished sessions are recovered for review when that database is reopened.

Any setup edit invalidates the successful test. First launch or a failed startup connection opens setup. If a project-bar request discovers that the database is unavailable, the app clears its cached connected state and opens the Database menu instead of covering the bar with an error. Returning to the bar is disabled until a working connection is saved. Settings are stored in the Electron user-data directory as `connection.dat`, encrypted using Windows DPAPI for the current user; saved passwords are never sent back to the renderer. Database settings are not stored in this repository.

The lookup button beside Database opens a searchable modal listing accessible online user databases on the selected server. Choosing one updates the field and requires a fresh connection test. SQL login passwords are retained when switching databases on the same server with the same login. Database creation asks for confirmation in a modal; simple success feedback appears as a toast. First-run setup has no warning banner; actual connection failures remain visible.

Shared text/password, checkbox, dropdown and localized number controls are adapted from `pck-access-hub`; the flag assets and language picker treatment come from `pck-self-checkout`. The number control retains localized parsing and press-and-hold stepping for future numeric fields. Native modal dialogs provide focus trapping, Escape/backdrop dismissal and an inert background. All management pages share the same centered content width.

## Tracking and corrections

Create a project (name required, category optional), then return to the floating timer. Click a project to start, the same project to stop, or another to switch in one database transaction. The active project's information button expands its name, category and elapsed time. Drag the handle to move the bar. Management has the language selector and Quit button; Alt+F4 also exits. Both exit paths ask for confirmation if a session is running, naming its project/subproject and explaining that it will end with Needs review status. Cancel is the default and keeps tracking; confirming closes the app through its normal shutdown flow. No session means no prompt. The check waits for in-flight operations, and repeated close requests share the same confirmation. If the session check fails, the app asks before quitting with an unknown tracking state. The native desktop prompt follows the selected Norwegian/English language.

Existing project rows save when focus leaves the row. Navigation waits for those saves and keeps failed or invalid edits available for correction. New projects still require Save. Switching management tabs, following a review notice or returning to the project bar asks before discarding unsaved new-project, subproject or database edits. Untouched blank forms and unchanged existing rows do not trigger the prompt. Cancel keeps the current page and draft; Discard continues to the selected destination. Selecting the current tab keeps its draft. The management X, Go to project bar and Escape all open the project bar, including when no projects have been added or all projects are hidden or complete. Any unsaved-changes confirmation stays in the full-size management window until confirmed. Setup redirects through the bar do not resize the desktop window.

The project bar (Norwegian: Prosjektlinje) is a single row: drag handle, content-sized project buttons (minimum 4rem), and menu. Controls are 44px tall with 8px outer padding; project labels use the shared text-size theme. The desktop window fits the measured content with a minimum width of 240px, including when there are no visible projects; the empty bar displays a short add/show-project hint. Its size is capped at the current screen's work area; overflowing projects can scroll horizontally using the mouse wheel, trackpad or keyboard focus. Extra height is used for project information or the subproject selector. The inspection is capped at 340px, follows the active button during scrolling, and stays within the window edges. Its top-right X closes inspection without stopping tracking. Clicking the active project button stops its session, including when information is expanded or a subproject is selected. Sessions needing review are indicated on the menu button rather than a separate status row.

The project bar's position is saved after moving it and flushed on exit to `window.json` in Electron's user-data directory. The existing `{ x, y }` format remains supported. Management windows do not overwrite that position: returning to the bar and restarting the app restore its saved location. Expanding/resizing the bar can temporarily shift it to keep it visible, without changing the saved position. If a monitor is unavailable or the screen layout changes, it is placed within the nearest available work area.

Projects uses a compact editable table adapted from access-hub's row editing patterns. The + button toggles a new inline row; the disk icon saves new projects. Click a saved row or its pencil to edit it; existing rows autosave and have no disk icon. Row clicks leave buttons and visibility switches to their own actions, and the chevron still expands subprojects. Switching directly to another row first saves the current row; a failed save keeps the current edit. Existing rows remain editable while a new-project form is open; its unfinished draft is restored after editing the saved row. Search covers names, categories and subproject names. Relevance is a saved manual order: edit a project's numeric position to arrange the bar. Alphabetical name/category sorting only changes the table view. Adding a project, subproject or category returns focus to its name field once the save finishes, ready for the next entry.

Right-click a project on the bar to set its start date and time. The bar expands into an inline editor instead of opening a modal in the collapsed window. The slider starts at the preceding ended session and shows that task's name and end time. Use previous end time selects its exact timestamp, preserving seconds so adjoining sessions do not overlap. When no previous session is found among the loaded sessions, the range starts at local midnight, or the current session's original start if earlier, and explains that fallback. The slider advances in one-minute steps; date/time fields allow other earlier times. For a running project this corrects its current session without stopping it. For an idle project it starts a new session at the selected time, with a subproject choice when needed. Future starts and overlaps are rejected; existing recorded sessions are never silently shortened to make room.

Project categories are selected from a shared dropdown, with **None** remaining available. Empty selections are sent and stored as SQL `NULL`; a project never requires a category. Open **Categories** in the project toolbar to add entries at the top, rename an existing entry using its pencil button, or delete an unused entry using its trash button and confirmation. Renames update all referencing projects in one transaction, including deleted projects used by historical reports. An open project draft follows a rename performed in that dialog and clears a selected category if that unused entry is deleted. Deletion is blocked while any project references the category, including deleted projects retained for history; the dialog displays an error toast and leaves the category intact. Category names are unique according to the database's collation; the API validates selections and a database foreign key enforces the list. Categories are managed within the Projects feature.

Visibility and relevance order belong to the current Windows identity. Names, categories and deletion are shared across database users. An open project must be stopped or reviewed before hiding it; deletion is blocked if any user has an open session for that project. Deletion removes the project from management and tracking while preserving its database row for historical sessions and reports.

Projects expand using the right-hand chevron or a click on the row. Their subprojects appear as indented rows, with a new-subproject input at the top. Subprojects have their own personal visibility and order within the parent. Edit a row to change its name, order or work status. Only one project or subproject draft can be edited at a time; controls that could hide a draft stay disabled until it is saved or cancelled. Search also matches subproject names and expands the first matching parent.

Work status is separate from personal visibility: **Open** or **Complete** is shared by all database users for both projects and subprojects. Completed rows are greyed out below open rows and cannot be selected for new tracking. Reopening restores eligibility according to the user's visibility preferences. Completing a parent excludes all its children without changing their statuses. Completion/deletion is blocked while any user is tracking the affected project or subproject; hiding is blocked while the current user is tracking it.

The compact project bar still shows only primary projects. Clicking the running project always stops its session directly. When starting another project, no open, visible subprojects records directly against the parent; one selects that child automatically; several opens an ordered selector above the project button. The selector opens below near the top of the screen, scrolls for long lists, and leaves the saved bar position unchanged. Its placement is based on the bar's anchor, independently of the rendered list height. The picker remains mounted during layout and receives focus only after the desktop window acknowledges the measured size. Opening/dismissing it does not change tracking. Choosing a child starts it and stops any other running project in one transaction. To switch children within the running project, stop it and click it again to choose. Escape, Tab, clicking outside or losing window focus closes the selector. The information panel shows the selected subproject.

Schema version 4 adds shared work status, subprojects, per-user subproject preferences and an optional subproject reference on time entries. A composite foreign key ensures each selected child belongs to the recorded parent. Schema initialization never deletes history. The application does not include a history-reset command.

Schema version 2 is applied transactionally on startup to existing version 1 databases. It adds per-user project preferences and a deletion timestamp; existing projects remain visible by default. Upgrading requires schema-change permissions. Routine startup on an already upgraded database does not change project data.

Schema version 5 adds the shared category list and its project foreign key. The transactional migration imports distinct existing category names, trims surrounding spaces, and maps blank values to **No category**. Deleted projects participate so their historical categories remain available. No projects or sessions are deleted.

Schema version 6 enables cascading category-name updates on the nullable project foreign key. A rename changes the shared entry and its project references atomically; projects without categories remain `NULL`.

Sessions belong to the current Windows SID, while projects are shared within the database. There is at most one open session per owner. Statuses:

| Status | Meaning |
| --- | --- |
| Active | Timer running in this application process. |
| Completed | Stopped normally using a project button. |
| NeedsReview | The session ended automatically and its end time needs review. |
| Adjusted | An end time was manually supplied or corrected. |

Quitting with a running timer ends the session at shutdown and marks it `NeedsReview`. After an abrupt exit or unavailable database, startup recovery assigns a provisional end time when the app reopens and keeps the review flag. These sessions no longer block starting another project; startup opens the project bar and leaves a review reminder. Review sessions remain excluded from report totals until corrected. Click a review row (or focus it and press Enter/Space) to open its correction; the edit button also works for active and completed sessions. The correction dialog separates date and time and focuses the start time field first. If you forgot to start a timer, start it now, then edit its start date/time in Sessions. Active timers keep running by default; clear "Keep timer running" to supply an end time instead. Completed sessions cannot be reopened. The reason is optional. Corrections reject future/overlapping times and preserve previous start/end values and status in `SessionCorrections`, including corrections without a reason. Schema version 7 adds start-time history and allows corrections that leave the end time empty; older correction rows retain unknown start values. Sessions shows up to 200 entries, prioritizing the active session and then sessions needing review. Schema version 3 migrates legacy open review sessions to ended review sessions.

Sessions and Reports share the same period filter and local-calendar range calculation: Today, This week, This month, This year and Custom. Sessions queries the database for that period, rather than filtering the previously loaded 200 entries. Sessions spanning a date boundary are included when they overlap the range. Up to 200 matching sessions are shown, prioritizing active and review sessions, with an explicit note if more matches exist. Review sessions outside the selected period remain reachable through a notice that expands the selected date range. Corrections refresh the currently selected period.

Sessions switches between List and Timeline views for the selected period, giving each view the full available space. List is the default. Timeline blocks use their actual start/end positions, gaps represent breaks, and repeated projects keep the same color. Numbered markers match visible labels with project/subproject names and start/end times, including sessions too short to fit a name inside the block. Sessions crossing midnight are split across local days. Click a block or its label to open its correction. The timeline and table share the same 200-session limit. The delete action is available in the table and correction dialog, with confirmation; it permanently removes the session and its correction history from reports. Deleting an active session stops that timer without restarting another project. Dates and clock times use Norwegian formatting and a 24-hour clock regardless of the interface language.

Reports currently provide totals by project/category for today, this week (Monday start), this month, this year or a custom date range. Dates are shown in the report and session history; durations display hours and minutes (`h:mm`). Only start/end timestamps are persisted, with no redundant stored duration. Reports sum time before rounding down to whole display minutes. Boundaries use the computer's local timezone and are converted to UTC; sessions crossing a boundary are clipped to that interval. Active sessions are included up to the report request time. Report values are a snapshot; reopen the report to refresh.

Session history includes the subproject. Expand a project in Reports to see its subproject breakdown, including **No subproject** for direct time. Parent totals already include child time and are never added to the breakdown a second time. Bar charts show one stacked bar per project, with subproject segments; the vertical scale uses the complete stack total. Pie charts show subproject segments kept together by parent, using related colors. Line charts show one line per project by default; choosing a single project reveals only that project's subproject lines. A project filter applies across all chart types. Detailed legends are grouped under their parent project, and hiding a segment updates the shown totals. Direct time has its own segment. Hidden, completed and deleted items remain included in historical reporting.

The separate graph button beside the period shortcuts opens a wide modal with Line, Bar and Pie tabs, powered by TanStack Charts. Bar is the initial view. Bar/pie compare project totals; line charts use hourly buckets for a single day, daily buckets for shorter periods, and monthly buckets for a year or long custom interval. The client supplies local-calendar boundaries in UTC, which the API validates as an exact partition of the report period. Table and chart values come from the same clipped session spans; sessions crossing boundaries are split without double counting. No chart aggregates are persisted.

Project colors remain consistent across chart types and periods. Click legend items to show/hide projects in the modal; this only affects the charts, not the table or stored data. Hover or focus the chart with the keyboard for duration details; pie tooltips also show each project's percentage of visible time. Unresolved sessions stay excluded. Charts are loaded only when the modal is opened, and all data stays local to the application.

## Structure

```text
src/main/                 Electron windows, narrow IPC and API process lifecycle
src/preload/              Typed context bridge
src/shared/               Desktop/frontend contracts
src/renderer/src/
  App.tsx                 In-memory routes and page/layout composition
  core/                   Desktop UI stores, navigation guards, startup and query client
  features/               Settings, Projects, Tracking, Reports
    <Feature>/pages/      Route entry points
    <Feature>/components/ Feature UI and local drafts
    <Feature>/hooks/      Feature queries and mutations
    <Feature>/columns/    Localized table columns and editors
    <Feature>/types/      Feature-specific UI contracts
  shared/layouts/         Management shell and floating-bar desktop layout
  shared/                 Shared controls and feature-independent formatting
  locales/                nb / en
backend/TimeTracker.Api/
  Features/               Setup, Projects, Tracking, Reports
  Infrastructure/         SQL connections, encrypted configuration, versioned schema
```

The renderer calls named operations through preload. Main forwards those to an API bound to a random loopback port using a per-launch secret. SQL credentials stay in .NET. Electron owns readiness, shutdown and unexpected API exit handling. Browser windows use context isolation, sandboxing and no Node integration, following [Electron security guidance](https://www.electronjs.org/docs/latest/tutorial/security).

React Router keeps page navigation in memory so Electron's document URL remains stable. Layouts own window sizing and navigation chrome; feature pages compose their UI and hooks. TanStack Query owns short-lived database reads, mutation status and invalidation. Zustand owns shared desktop UI state and unsaved-editor registration; form drafts stay local to their feature components. Neither store nor query cache is persisted. Writes are never automatically retried. A confirmed write remains successful if its background refresh fails; read errors preserve cached data and drafts, and the project bar requires fresh data before tracking continues.

Table column hooks keep cell rendering outside page and table composition. Report chart components receive prepared series data; filtering, legends and chart selection stay with the report feature. Run `npm run format` to apply the shared TypeScript/TSX formatting rules.

This scaffold is local-only. Sharing a SQL database does not provide application authentication or make the API ready for internal hosting. Run only one timer instance per Windows identity across machines. Future internal hosting needs authenticated user identities and server-side configuration before exposing the API.

## Next steps

- Refine the floating bar as more tracking feedback is added.
- Add longer session history/audit browsing and optional stale-timer reminders.
- Complete installer verification before distributing internally.
- Review the current moderate `electron-builder`/`minimatch` development dependency advisories before distributing an installer. The initial audit flags six related entries; application runtime packages are not affected by those entries.
