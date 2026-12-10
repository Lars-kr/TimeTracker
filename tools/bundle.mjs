import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { releaseSettings } from './release-settings.cjs'
import { checkCertificate } from './windows-signing.cjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
function fail(message) {
  console.error(message)
  process.exit(1)
}
const args = process.argv.slice(2)
const requested = args[0] ?? 'patch'
if (requested === '--help' && args.length === 1) {
  console.log(
    'npm run bundle              Build the next signed patch release.\nnpm run bundle -- 0.2.1     Build a specific newer version.\n\nConnect the PCK token and enable SafeNet Single Logon first (see deploy/README.md).\nConfigure appsettings.json. Upload deploy/desktop contents; latest.yml goes last.',
  )
  process.exit(0)
}
const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
if (args.length > 1 || (requested !== 'patch' && !stableVersion.test(requested))) {
  fail('Use npm run bundle, or npm run bundle -- <new stable version>.')
}
try {
  releaseSettings()
  checkCertificate()
} catch (error) {
  fail(error.message)
}
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
if (!stableVersion.test(version))
  fail('The current package version must be a stable x.y.z version.')
if (requested !== 'patch') {
  const current = version.split('.').map(Number)
  const next = requested.split('.').map(Number)
  const difference = next.findIndex((value, index) => value !== current[index])
  if (difference < 0 || next[difference] < current[difference])
    fail(`Choose a version newer than ${version}.`)
}
const npm = process.env.npm_execpath
if (!npm) fail('Run this routine through npm run bundle.')
function run(...args) {
  const result = spawnSync(process.execPath, [npm, ...args], {
    cwd: root,
    stdio: 'inherit',
    windowsHide: true,
  })
  if (result.error) fail(result.error.message)
  if (result.status !== 0) process.exit(result.status ?? 1)
}
run('version', requested, '--no-git-tag-version')
run('run', 'package:win')
const builtVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version
console.log(
  `\nRelease ${builtVersion} ready in deploy/desktop\nUpload its contents to the configured HTTPS feed. Upload versions/ first and latest.yml last.`,
)
