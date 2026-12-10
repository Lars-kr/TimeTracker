# Desktop updates

Time Tracker uses the same `electron-updater` 6.8.9 and generic HTTPS feed flow as PckSmartKitchen3. The installed Windows app checks at startup and every hour, downloads a newer stable version in the background, and shows its installed version and update status in the management header. A downloaded update is installed only when the user chooses **Update**. Ordinary Quit never installs it.

Main owns update checks, logging, downloads and installation. Preload exposes only state, check, install and state-change subscription. The Updates renderer feature uses Zustand for its desktop status; it does not block unrelated query mutations during a download. Time Tracker does not copy SmartKitchen's master/client startup policy.

Installation waits for in-flight API operations and uses the same active-session confirmation and backend shutdown as ordinary Quit. Cancelling leaves the downloaded update ready. Save or cancel open editors before installing. The one-click NSIS installer shows progress and reopens the app afterward. Electron and the self-contained .NET backend are installed together at the release version. SQL data, encrypted connection settings and window placement remain outside the installation.

## Configure the feed

[appsettings.json](../appsettings.json) contains:

```json
{
  "updates": {
    "url": "https://www.pckasse.no/pckIntern/TimeTracker2/",
    "checkIntervalMinutes": 60
  }
}
```

The configured feed is [TimeTracker2](https://www.pckasse.no/pckIntern/TimeTracker2/), separate from SmartKitchen's feed. Use an HTTPS directory ending in `/`. Credentials, query strings and fragments are unsupported. The directory must serve updater metadata and installers directly without an interactive browser login. The supported interval is 5–1440 whole minutes.

The build configuration and runtime both read this file. It is copied to `resources/appsettings.json` in the installed app. Changing an installed copy requires an app restart; the next update replaces it with the bundled version. Missing/invalid settings disable update checks. Development runs also disable self-updates. The renderer and .NET development builds remain available with an empty URL; release packaging rejects it before building or changing a version.

The header's version comes from the running application's package version. The control shows Check updates, Checking, download percentage, Up to date, Update, or Try again. A check/download error is retryable, with details and the log location in hover text. Activity is written to `logs/updates.log` in Electron's existing user-data directory. A missing feed is never reported as Up to date.

## Build a release

Stop the development app when rebuilding its normal output. Configure the feed, then choose:

```powershell
npm run bundle
npm run bundle -- 0.2.1
```

The first command increments the patch version; the second chooses a specific newer stable `x.y.z` version. Both update `package.json` and `package-lock.json` without a Git commit or tag, build Electron, publish the Windows x64 backend with its .NET runtime, build the NSIS installer, and stage the release in [deploy/desktop](../deploy/desktop/). Older installers remain in `deploy/desktop/versions/<version>/`. Packaging intermediates live in `.local/desktop/<version>/`, and the published backend lives in `.local/backend/`. No application tests run as part of packaging.

`npm run package:win` rebuilds the current version without incrementing it. Use it to retry if packaging fails after the version has already changed. Do not overwrite the contents of a version that has already been published; build a newer version instead. Release packaging requires the PCK AS hardware code-signing certificate and SafeNet. It retains valid vendor signatures, signs unsigned application binaries, signs the installer and uninstaller, and verifies the output before staging. See the [deployment guide](../deploy/README.md) for the stages, commands, PIN handling and certificate renewal.

## Upload the release

`deploy/desktop/` is the single upload-ready directory. Source templates for its download page and hosting configuration live in `tools/desktop-templates/` beside the release tooling.

The deployment directory contains:

```text
deploy/desktop/
  index.html
  web.config
  latest.yml
  versions/<version>/
    TimeTracker-Setup-<version>-x64.exe
    TimeTracker-Setup-<version>-x64.exe.blockmap
```

Upload the **contents** of `deploy/desktop/` directly into `https://www.pckasse.no/pckIntern/TimeTracker2/`, without an extra `desktop/` or `deploy/` folder. The resulting server layout is:

```text
TimeTracker2/
  index.html
  web.config
  latest.yml
  versions/
    0.1.0/
      TimeTracker-Setup-0.1.0-x64.exe
      TimeTracker-Setup-0.1.0-x64.exe.blockmap
    <next-version>/
      ...
```

The version shown above is illustrative; build the intended release version before uploading.

1. Upload `versions/<version>/` first; retain older version folders for differential downloads.
2. Upload the download page and IIS configuration. Merge the MIME mappings if the host already has a `web.config`. The host must serve `.exe`, `.yml` and `.blockmap`, with byte-range support. The template disables static caching so metadata is revalidated.
3. Upload `deploy/desktop/latest.yml` **last**, once its referenced installer is reachable. It points into `versions/<version>/`. The raw builder manifest in `.local/desktop/<version>/` uses flat paths and must not be uploaded.

The HTML page is for the first manual installation. Installed applications read `latest.yml`. Staging changes only installer paths in the generated manifest; checksums and sizes remain those generated by electron-builder. No upload, hosting change, installer launch or version bump is performed by ordinary development builds.

## Installed-app acceptance

Once the URL and hosting are available, install an initial complete release manually, publish a higher release, and check detection, background download, explicit install and reopened version. Confirm an active timer can cancel installation and that accepting shutdown retains its review session. Also check interrupted downloads, ordinary Quit, retained database settings and project-bar placement. These require the installed app and a real feed; compilation alone does not verify them.
