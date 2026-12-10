const { spawnSync } = require('node:child_process')
const { join, resolve, basename } = require('node:path')
const { version } = require('../package.json')

// Public certificate identifiers only. The private key and PIN stay with SafeNet.
const certificateSha1 = (
  process.env.TIMETRACKER_SIGNING_CERT_SHA1 || 'BAF620EC54A41AFF01AECBFD2AF904B0B1AE1C62'
)
  .trim()
  .toUpperCase()
if (!/^[A-F0-9]{40}$/.test(certificateSha1)) {
  throw new Error('TIMETRACKER_SIGNING_CERT_SHA1 must be a 40-character certificate thumbprint.')
}

const root = join(__dirname, '..')
const signtoolOptions = {
  certificateSha1,
  publisherName: 'PCK AS',
  signingHashAlgorithms: ['sha256'],
  rfc3161TimeStampServer: 'http://timestamp.digicert.com',
}

function inspect(mode, ...args) {
  if (process.platform !== 'win32')
    throw new Error('Signed desktop releases must be built on Windows.')
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      join(__dirname, 'windows-signing.ps1'),
      '-Mode',
      mode,
      ...args,
    ],
    { encoding: 'utf8', windowsHide: true, timeout: 120_000 },
  )
  if (result.error) throw result.error
  if (result.status !== 0)
    throw new Error(result.stderr.trim() || 'Windows signing inspection failed.')
  return JSON.parse(result.stdout.replace(/^\uFEFF/, ''))
}

function checkCertificate() {
  const certificate = inspect('CheckCertificate', '-Thumbprint', certificateSha1)
  console.log(`Signing: ${certificate.Subject}; expires ${certificate.Expires}.`)
  return certificate
}

function inspectFiles(directory) {
  return inspect('InspectFiles', '-Path', resolve(directory))
}

// electron-builder normally signs EXEs. This hook covers every remaining unsigned
// DLL/native module before compression, while retaining valid vendor signatures.
async function signUnsignedBinaries(context) {
  const mainExecutable = join(context.appOutDir, context.packager.appInfo.productFilename + '.exe')
  const files = inspectFiles(context.appOutDir)
  let signed = 0
  for (const file of files) {
    // electron-builder edits and signs the main EXE after this hook.
    if (file.Path.toLowerCase() === mainExecutable.toLowerCase()) continue
    if (file.Status === 'Valid') continue
    if (file.Status !== 'NotSigned') {
      throw new Error(`Invalid existing signature (${file.Status}): ${file.Path}`)
    }
    console.log(`Signing unsigned binary: ${basename(file.Path)}`)
    if (!(await context.packager.signIf(file.Path))) {
      throw new Error(`Binary was not signed: ${file.Path}`)
    }
    signed++
  }
  console.log(`Signed ${signed} remaining binaries; valid existing signatures retained.`)
}

function verifyFiles(directory, requiredPckFiles) {
  const files = inspectFiles(directory)
  for (const file of files) {
    if (file.Status !== 'Valid')
      throw new Error(`Signature verification failed (${file.Status}): ${file.Path}`)
    if (file.Thumbprint === certificateSha1 && !file.Timestamped) {
      throw new Error(`PCK signature is missing its timestamp: ${file.Path}`)
    }
  }
  for (const required of requiredPckFiles) {
    const file = files.find(
      (candidate) => candidate.Path.toLowerCase() === resolve(required).toLowerCase(),
    )
    if (!file || file.Thumbprint !== certificateSha1) {
      throw new Error(`Expected the selected PCK certificate on ${required}`)
    }
  }
  console.log(`Verified ${files.length} signed Windows binaries in ${directory}.`)
}

function ownedBinaries(directory) {
  return [
    join(directory, 'TimeTracker.exe'),
    join(directory, 'resources', 'backend', 'TimeTracker.Api.exe'),
    join(directory, 'resources', 'backend', 'TimeTracker.Api.dll'),
  ]
}

function verifyPackagedBinaries(context) {
  verifyFiles(context.appOutDir, ownedBinaries(context.appOutDir))
}

function verifyRelease() {
  const build = join(root, '.local', 'desktop', version)
  verifyFiles(build, [
    ...ownedBinaries(join(build, 'win-unpacked')),
    join(build, `TimeTracker-Setup-${version}-x64.exe`),
  ])
}

module.exports = {
  checkCertificate,
  signtoolOptions,
  signUnsignedBinaries,
  verifyPackagedBinaries,
  verifyRelease,
}

if (require.main === module) {
  try {
    if (process.argv[2] === 'check') checkCertificate()
    else if (process.argv[2] === 'verify') verifyRelease()
    else throw new Error('Use npm run signing:check or npm run signing:verify.')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
