import { app } from 'electron'
import { readFile } from 'node:fs/promises'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '../../shared/updates'

// Adapted from PckSmartKitchen3's updater, without its master/client version policy.
export async function createUpdateService(
  prepareForRestart: () => Promise<boolean>,
  notify: (state: UpdateState) => void,
  installationFailed: () => void,
) {
  const logPath = join(app.getPath('userData'), 'logs', 'updates.log')
  function log(level: string, message: unknown) {
    const detail = message instanceof Error ? (message.stack ?? message.message) : String(message)
    console.log(`[updates:${level}] ${detail}`)
    try {
      mkdirSync(join(app.getPath('userData'), 'logs'), { recursive: true })
      appendFileSync(logPath, `${new Date().toISOString()} [${level}] ${detail}\n`, 'utf8')
    } catch (error) {
      console.error('Could not write desktop update log.', error)
    }
  }
  autoUpdater.logger = {
    info: (message) => log('info', message),
    warn: (message) => log('warn', message),
    error: (message) => log('error', message),
  }
  log(
    'info',
    `Desktop ${app.getVersion()}; packaged=${app.isPackaged}; platform=${process.platform}`,
  )

  let current: UpdateState = { version: app.getVersion(), status: 'idle', logPath }
  let intervalMinutes = 60
  let pending: Promise<UpdateState> | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  const state = (): UpdateState => ({ ...current })

  function publish(change: Partial<UpdateState>) {
    current = { ...current, ...change }
    notify(state())
  }

  function failed(error: unknown) {
    const wasInstalling = current.status === 'installing'
    const errorMessage = (error instanceof Error ? error.message : String(error))
      .split(/\r?\n/)[0]
      .slice(0, 400)
    log('error', error)
    publish({ status: 'error', percent: undefined, errorMessage })
    if (wasInstalling) installationFailed()
  }

  // Download automatically, but never interrupt tracking or install on ordinary Quit.
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.autoRunAppAfterInstall = true
  autoUpdater.allowPrerelease = false
  autoUpdater.allowDowngrade = false
  autoUpdater.disableWebInstaller = true

  if (!app.isPackaged) {
    current = { ...current, status: 'disabled', disabledReason: 'development' }
  } else if (process.platform !== 'win32') {
    current = { ...current, status: 'disabled', disabledReason: 'platform' }
  } else {
    try {
      const settings = JSON.parse(
        await readFile(join(process.resourcesPath, 'appsettings.json'), 'utf8'),
      )
      if (!settings.updates?.url)
        throw new Error('Set updates.url in appsettings.json before enabling updates.')
      const url = new URL(settings.updates.url)
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !url.pathname.endsWith('/')
      ) {
        throw new Error(
          'The update feed must be an HTTPS directory URL ending in /, without credentials, query or fragment.',
        )
      }
      intervalMinutes = settings.updates.checkIntervalMinutes ?? 60
      if (!Number.isInteger(intervalMinutes) || intervalMinutes < 5 || intervalMinutes > 1440) {
        throw new Error('Update check interval must be between 5 and 1440 minutes.')
      }
      autoUpdater.setFeedURL({ provider: 'generic', url: url.toString() })
      log('info', `Update feed: ${url.toString()}`)
    } catch (error) {
      log('error', error)
      current = {
        ...current,
        status: 'disabled',
        disabledReason: 'configuration',
        errorMessage: error instanceof Error ? error.message : String(error),
      }
    }
  }

  autoUpdater.on('checking-for-update', () =>
    publish({
      status: 'checking',
      availableVersion: undefined,
      percent: undefined,
      errorMessage: undefined,
    }),
  )
  autoUpdater.on('update-not-available', () =>
    publish({ status: 'current', availableVersion: undefined, percent: undefined }),
  )
  autoUpdater.on('update-available', (info) =>
    publish({ status: 'downloading', availableVersion: info.version, percent: 0 }),
  )
  autoUpdater.on('download-progress', (progress) =>
    publish({
      status: 'downloading',
      percent: Math.max(0, Math.min(100, Math.round(progress.percent))),
    }),
  )
  autoUpdater.on('update-downloaded', (info) =>
    publish({ status: 'ready', availableVersion: info.version, percent: 100 }),
  )
  autoUpdater.on('error', failed)

  function check(): Promise<UpdateState> {
    if (pending) return pending
    if (['disabled', 'ready', 'installing', 'downloading'].includes(current.status)) {
      return Promise.resolve(state())
    }
    pending = (async () => {
      try {
        const result = await autoUpdater.checkForUpdates()
        await result?.downloadPromise
      } catch (error) {
        if (current.status !== 'error') failed(error)
      }
      return state()
    })().finally(() => {
      pending = undefined
    })
    return pending
  }

  async function install(): Promise<void> {
    if (current.status === 'installing') return
    if (current.status !== 'ready') throw new Error('No downloaded update is ready to install.')
    publish({ status: 'installing', errorMessage: undefined })
    try {
      if (!(await prepareForRestart())) {
        publish({ status: 'ready' })
        return
      }
    } catch (error) {
      log('error', error)
      publish({ status: 'ready' })
      throw error
    }
    // The existing quit guard has completed all writes, checked tracking, and stopped .NET.
    try {
      autoUpdater.quitAndInstall(false, true)
    } catch (error) {
      failed(error)
    }
  }

  function start() {
    if (timer || current.status === 'disabled') return
    void check()
    timer = setInterval(() => void check(), intervalMinutes * 60_000)
    timer.unref()
  }
  app.once('will-quit', () => clearInterval(timer))
  return { state, check, install, start }
}
