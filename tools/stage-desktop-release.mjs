import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyRelease } from './windows-signing.cjs'
import { renderDownloadPage } from './render-download-page.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
  throw new Error('Desktop releases require a stable x.y.z package version.')
}
const filename = `TimeTracker-Setup-${version}-x64.exe`
const relativeUrl = `versions/${version}/${filename}`
const build = join(root, '.local', 'desktop', version)
const deploy = join(root, 'deploy', 'desktop')
const release = join(deploy, 'versions', version)
const manifest = readFileSync(join(build, 'latest.yml'), 'utf8')
if (
  !manifest.startsWith(`version: ${version}\n`) &&
  !manifest.startsWith(`version: ${version}\r\n`)
) {
  throw new Error('Build the current Windows version before staging its release.')
}
if (!manifest.includes(filename))
  throw new Error('The manifest does not reference the expected installer.')
const html = renderDownloadPage(version, relativeUrl)
// Verify the final bytes before copying them or publishing their update metadata.
verifyRelease()
mkdirSync(release, { recursive: true })
for (const name of [filename, `${filename}.blockmap`]) {
  copyFileSync(join(build, name), join(release, name))
}
writeFileSync(join(deploy, 'index.html'), html, 'utf8')
copyFileSync(join(root, 'tools', 'desktop-templates', 'web.config'), join(deploy, 'web.config'))
writeFileSync(join(deploy, 'latest.yml'), manifest.replaceAll(filename, relativeUrl), 'utf8')
console.log(
  `Release ${version} staged in deploy/desktop. Upload its contents; latest.yml goes last.`,
)
