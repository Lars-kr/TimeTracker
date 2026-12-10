import { readFileSync } from 'node:fs'

/** Release notes are optional plain text; only the exact release's notes belong on its page. */
export function renderDownloadPage(version, installerUrl) {
  const notes = JSON.parse(readFileSync(new URL('../release-notes.json', import.meta.url), 'utf8'))
  if (!notes || typeof notes !== 'object' || Array.isArray(notes)) {
    throw new Error('release-notes.json must map release versions to arrays of plain-text notes.')
  }
  const changes = Object.hasOwn(notes, version) ? notes[version] : []
  if (
    !Array.isArray(changes) ||
    changes.some((change) => typeof change !== 'string' || !change.trim())
  ) {
    throw new Error(`Release notes for ${version} must be an array of non-empty strings.`)
  }

  const escape = (value) =>
    value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)
  const items = changes.map((change) => `<li>${escape(change)}</li>`).join('\n')
  return readFileSync(new URL('./desktop-templates/index.html', import.meta.url), 'utf8')
    .replaceAll('__VERSION__', escape(version))
    .replaceAll('__INSTALLER_URL__', escape(installerUrl))
    .replace(/<!-- RELEASE_NOTES_START -->([\s\S]*?)<!-- RELEASE_NOTES_END -->/, (_, section) =>
      changes.length ? section.replace('__RELEASE_NOTES__', items) : '',
    )
}
