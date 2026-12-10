const { readFileSync } = require('node:fs')
const { join } = require('node:path')

function releaseSettings() {
  const settings = JSON.parse(readFileSync(join(__dirname, '..', 'appsettings.json'), 'utf8'))
  const { url, checkIntervalMinutes = 60 } = settings.updates ?? {}
  if (!url) throw new Error('Set updates.url in appsettings.json before packaging a release.')
  const feed = new URL(url)
  if (
    feed.protocol !== 'https:' ||
    feed.username ||
    feed.password ||
    feed.search ||
    feed.hash ||
    !feed.pathname.endsWith('/')
  ) {
    throw new Error(
      'updates.url must be an HTTPS directory ending in /, without credentials, query or fragment.',
    )
  }
  if (
    !Number.isInteger(checkIntervalMinutes) ||
    checkIntervalMinutes < 5 ||
    checkIntervalMinutes > 1440
  ) {
    throw new Error('updates.checkIntervalMinutes must be between 5 and 1440.')
  }
  return { url: feed.toString(), checkIntervalMinutes }
}

module.exports = { releaseSettings }
if (require.main === module) {
  try {
    releaseSettings()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
