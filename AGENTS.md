# Working preferences

- Keep replies brief, direct and easy to scan.
- Read relevant code before changes; prefer the simplest maintainable solution and existing patterns.
- Use the architecture skill for meaningful boundaries and dependency decisions.
- Continue authorized routine work without repeated confirmation.

## Checks and verification

- Run application tests only when explicitly requested. Builds are separate; inspect scripts before invoking them.
- Keep retained checks focused on critical user flows, with at most two new checks per whole feature.
- Remove temporary verification scripts and debug instrumentation after verification.

## Release notes

- Before handing off a completed and verified user-visible addition, fix or removal, update [release-notes.json](./release-notes.json). Never record planned, unfinished or merely investigated work.
- Use the release version specified by the user. Otherwise, use the next patch version after [package.json](./package.json) (for example, current `0.5.2` means notes under `0.5.3`). Do not bump the version or run a release build just to add notes.
- Write one very short Norwegian Bokmål line per outcome, ideally 3–8 words: `Lagt til sletting av kategorier.` or `Rettet åpning av tom prosjektlinje.` State the completed result; omit reasons, implementation details and work history.
- Merge duplicate notes for the same outcome. Skip internal-only refactoring, documentation and release-tooling maintenance unless they change the application for its users. Keep earlier versions' notes. Bundling selects only the built version's notes and hides the section when that version has none.

## Project conventions

- Renderer feature folders use PascalCase. Keep feature code together; shared UI must not own domain rules.
- .NET features own business rules. Infrastructure owns SQL access mechanics and local encrypted configuration.
- Main owns desktop windows and the API process; preload exposes narrow typed operations.
- Keep all visible labels in nb/en locales, with Norwegian Bokmål as default.
- SQL Server/Express is the only database provider. Never commit credentials or expose saved passwords to the renderer.
