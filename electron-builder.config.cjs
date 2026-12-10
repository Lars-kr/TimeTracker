const { version } = require('./package.json')
const { releaseSettings } = require('./tools/release-settings.cjs')
const signing = require('./tools/windows-signing.cjs')
const updates = releaseSettings()

module.exports = {
  appId: 'local.timetracker.desktop',
  productName: 'TimeTracker',
  forceCodeSigning: true,
  beforePack: () => {
    signing.checkCertificate()
  },
  afterPack: signing.signUnsignedBinaries,
  afterSign: signing.verifyPackagedBinaries,
  directories: { output: `.local/desktop/${version}` },
  files: ['out/**/*', 'package.json'],
  extraResources: [
    { from: 'appsettings.json', to: 'appsettings.json' },
    { from: '.local/backend', to: 'backend' },
  ],
  publish: { provider: 'generic', url: updates.url },
  win: {
    target: 'nsis',
    icon: 'build/icon.ico',
    signtoolOptions: signing.signtoolOptions,
    // The bundled .NET crash helper already carries Microsoft's signature.
    // Signature verification will fail if a future runtime ships it unsigned.
    signExts: ['!createdump.exe'],
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    artifactName: 'TimeTracker-Setup-${version}-${arch}.${ext}',
  },
}
