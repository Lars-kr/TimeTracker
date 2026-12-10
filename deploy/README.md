# Deploy Time Tracker

Run from the project root on Windows with Node.js 24+, the .NET 10 SDK, and SafeNet Authentication Client installed. Connect the PCK code-signing token. Install dependencies with `npm ci` on a new checkout.

## One-time SafeNet setup

Enable **Single Logon** so you enter the token password once per Windows session, rather than once for every binary:

1. Open **SafeNet Authentication Client Tools**.
2. Select the **gear icon** for Advanced View.
3. Select **Client Settings → Advanced → Enable single logon**, then **Save**.
4. Sign out of Windows and sign back in so the setting takes effect.

These are [DigiCert's documented instructions](https://knowledge.digicert.com/tutorials/ev-authenticode-using-signtool). SafeNet manages the authenticated session across the separate application, installer and uninstaller signing operations. The build never receives or stores your password. The token remains authenticated for the session, subject to its logoff policy; disconnect it when you finish signing. Internet access is needed for timestamping.

## Build

Check `updates.url` in [appsettings.json](../appsettings.json), then run:

```powershell
npm run bundle
```

This increments the patch version and builds the complete signed Windows installer, including the .NET runtime, into [desktop/](./desktop/). For a specific newer version, use `npm run bundle -- 0.5.0`. To retry a failed build without another version increment, use `npm run package:win`. Never replace a version already published; build a newer version instead.

The download page is generated from [the HTML template](../tools/desktop-templates/index.html) on every bundle. The version and installer link are inserted automatically. Its styles, icons and illustrated app preview are self-contained, with no external assets or scripts to upload.

### Release notes

Agents maintain [release-notes.json](../release-notes.json) after completing and verifying user-visible changes, following [the repository instructions](../AGENTS.md#release-notes). Each note is a very short Norwegian Bokmål summary of the completed result, without explanations or work in progress:

```json
"0.5.3": [
  "Lagt til sletting av ubrukte kategorier.",
  "Rettet åpning av tom prosjektlinje."
]
```

`npm run bundle` builds the next patch version, so notes for the upcoming release belong under that next version. The generated page shows only notes matching the built version. A missing entry or an empty array hides the entire “Hva er nytt” section; older releases' notes are never reused. Notes are plain text, with HTML characters escaped automatically. Keep earlier entries as release history. Edit the HTML template only when changing the page's layout or permanent help text.

## What the release command does

1. **Check the certificate.** Confirm the selected PCK AS certificate is available, valid, and associated with a private key, before changing the version. SafeNet will request the token PIN locally when signing needs it.
2. **Build the application.** Typecheck and build React/Electron, then publish the backend with the .NET runtime. Application tests are not run.
3. **Sign the application files.** Keep valid existing vendor signatures. Apply PCK AS Authenticode signatures to remaining unsigned EXEs, DLLs and native modules. Sign the main EXE after its icon and metadata are finalized.
4. **Create and sign the installer.** Electron-builder creates the NSIS uninstaller and installer and signs both. PCK signatures use SHA-256 with a DigiCert timestamp so they can remain valid after certificate expiry.
5. **Verify and stage.** Check all packaged Windows binaries and the final installer. Stop on missing/invalid signatures, missing PCK timestamps, or the wrong certificate on our application binaries/installer. Only then copy the installer, blockmap and update manifest to [desktop/](./desktop/).

You can run individual stages when investigating a build:

| Command                   | Purpose                                                                           |
| ------------------------- | --------------------------------------------------------------------------------- |
| `npm run signing:check`   | Check the selected certificate without signing anything.                          |
| `npm run build:desktop`   | Typecheck and build the desktop UI.                                               |
| `npm run publish:backend` | Publish the self-contained .NET backend.                                          |
| `npm run package:desktop` | Sign the application and build/sign the installer in `.local/desktop/<version>/`. |
| `npm run signing:verify`  | Recheck signatures in the current version's local build output.                   |

The normal command remains `npm run bundle`; the individual stages are not needed for routine releases. Development commands do not require the token.

## Certificate renewal

[windows-signing.cjs](../tools/windows-signing.cjs) selects the renewed PCK AS certificate by its public thumbprint, not by name, because expired certificates can remain installed. Update that thumbprint when the certificate is renewed. To select another renewed PCK AS certificate for one PowerShell session:

```powershell
$env:TIMETRACKER_SIGNING_CERT_SHA1 = 'NEW_CERTIFICATE_THUMBPRINT'
npm run bundle
```

The thumbprint identifies a certificate; it is not a secret or the signature algorithm. Never put the private key or token PIN in the repository or environment variables. The private key stays on the token. The build fails rather than falling back to an unsigned release.

Windows uses Authenticode publisher signatures here. A .NET strong-name key does not replace these signatures. Signing all packaged code follows [Microsoft's Smart App Control guidance](https://learn.microsoft.com/en-us/windows/security/application-security/application-control/smart-app-control); it does not by itself prove the cause of an installation delay or guarantee a particular Windows reputation result.

## Upload

Upload the **contents** of [desktop/](./desktop/) to [TimeTracker2](https://www.pckasse.no/pckIntern/TimeTracker2/):

1. Upload the new `versions/<version>/` folder first. Keep previous versions.
2. Upload `index.html` and `web.config`.
3. Upload `latest.yml` **last**, after the installer is available.

The build does not upload anything. Install the first release manually; installed apps download newer versions and offer **Update** to install and restart.
