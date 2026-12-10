import { app, BrowserWindow, dialog, ipcMain, screen } from 'electron'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { renameSync, writeFileSync } from 'node:fs'
import { startBackend } from './backend'
import type { BarSize, Operations, Startup, TimeSession } from '../shared/contracts'
import nb from './locales/nb.json'
import en from './locales/en.json'
import appIcon from '../../build/icon.png?asset'

let window: BrowserWindow | undefined
let backend: Awaited<ReturnType<typeof startBackend>> | undefined
let backendStartup: ReturnType<typeof startBackend> | undefined
let quitting = false
let finished = false
let backendFailed = false
let language: 'nb' | 'en' = 'nb'
const pendingInvocations = new Set<Promise<unknown>>()
let viewReady = false
const minimumBarWidth = 240
const managementWindowSize = { width: 1200, height: 860 }
let barSize: BarSize = { width: minimumBarWidth, height: 60 }

app.setAppUserModelId('local.timetracker.desktop')

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (viewReady) {
      window?.show()
      window?.focus()
    }
  })
  app
    .whenReady()
    .then(async () => {
      if (quitting) return
      backendStartup = startBackend(() => {
        backendFailed = true
        dialog.showErrorBox(
          'Time Tracker',
          'The backend stopped. Restart Time Tracker. Unfinished sessions will be available for review.',
        )
        app.quit()
      }).then((instance) => {
        backend = instance
        return instance
      })
      await Promise.all([backendStartup, loadInterface()])
    })
    .catch((error) => {
      if (quitting || finished) return
      dialog.showErrorBox('Time Tracker', String(error))
      app.quit()
    })
  async function loadInterface() {
    const positionPath = join(app.getPath('userData'), 'window.json')
    let projectPosition: { x: number; y: number } | undefined
    let currentView = 'management'
    let applyingBounds = false
    let appliedPosition: { x: number; y: number } | undefined
    let appliedAbove = 0
    let positionSaveTimer: ReturnType<typeof setTimeout> | undefined
    function persistProjectPosition() {
      if (!projectPosition) return
      try {
        writeFileSync(positionPath + '.tmp', JSON.stringify(projectPosition), 'utf8')
        renameSync(positionPath + '.tmp', positionPath)
      } catch (error) {
        console.error('Could not save project bar position.', error)
      }
    }
    function rememberProjectPosition() {
      if (!viewReady || applyingBounds || currentView === 'management') return
      const { x, y } = window!.getBounds()
      if (appliedPosition?.x === x && appliedPosition.y === y) return
      if (projectPosition?.x === x && projectPosition.y === y + appliedAbove) return
      projectPosition = { x, y: y + appliedAbove }
      persistProjectPosition()
    }
    try {
      const saved = JSON.parse(await readFile(positionPath, 'utf8')) as { x: number; y: number }
      if (Number.isFinite(saved.x) && Number.isFinite(saved.y))
        projectPosition = { x: Math.round(saved.x), y: Math.round(saved.y) }
    } catch {
      /* First launch uses the default placement. */
    }
    window = new BrowserWindow({
      ...managementWindowSize,
      minWidth: 650,
      minHeight: 440,
      ...projectPosition,
      show: false,
      title: 'Time Tracker',
      icon: appIcon,
      frame: false,
      backgroundColor: '#17191c',
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    })
    const rendererUrl = process.env.ELECTRON_RENDERER_URL
    const trusted = (event: Electron.IpcMainInvokeEvent) => {
      const url = event.senderFrame?.url
      if (event.sender !== window?.webContents || !url || url !== window.webContents.getURL())
        throw new Error('Untrusted caller.')
    }
    // Updater imports, configuration and network checks wait until the actual app is visible.
    const updates = new Promise<void>((resolve) => window!.once('show', () => resolve())).then(
      async () => {
        const { createUpdateService } = await import('./updates/service')
        const service = await createUpdateService(
          prepareToQuit,
          (state) => {
            if (window && !window.isDestroyed()) {
              window.webContents.send('timetracker:updates:changed', state)
            }
          },
          () => {
            dialog.showErrorBox('Time Tracker', (language === 'en' ? en : nb).updateInstallFailed)
            app.quit()
          },
        )
        if (!quitting) service.start()
        return service
      },
    )
    void updates.catch((error) => {
      if (!quitting) console.error('Could not initialize desktop updates.', error)
    })
    ipcMain.handle('timetracker:updates:state', async (event) => {
      trusted(event)
      return (await updates).state()
    })
    ipcMain.handle('timetracker:updates:check', async (event) => {
      trusted(event)
      if (quitting) throw new Error('Application is closing.')
      const service = await updates
      if (quitting) throw new Error('Application is closing.')
      return service.check()
    })
    ipcMain.handle('timetracker:updates:install', async (event) => {
      trusted(event)
      if (quitting) throw new Error('Application is closing.')
      const service = await updates
      if (quitting) throw new Error('Application is closing.')
      return service.install()
    })
    ipcMain.handle(
      'timetracker:invoke',
      async (event, operation: keyof Operations, input: unknown) => {
        trusted(event)
        if (quitting) throw new Error('Application is closing.')
        const request = backendStartup!.then((instance) => {
          if (quitting) throw new Error('Application is closing.')
          return instance.invoke(operation, input)
        })
        pendingInvocations.add(request)
        try {
          return await request
        } finally {
          pendingInvocations.delete(request)
        }
      },
    )
    ipcMain.handle('timetracker:language', (event, value: unknown) => {
      trusted(event)
      if (value !== 'nb' && value !== 'en') throw new Error('Unknown language.')
      language = value
    })
    ipcMain.handle('timetracker:view', (event, view: unknown, requestedSize: unknown) => {
      trusted(event)
      if (quitting) throw new Error('Application is closing.')
      if (!['bar', 'details', 'management'].includes(String(view))) throw new Error('Unknown view.')
      if (requestedSize !== undefined) {
        const size = requestedSize as BarSize | null
        if (
          !size ||
          typeof size !== 'object' ||
          !Number.isFinite(size.width) ||
          !Number.isFinite(size.height) ||
          size.width <= 0 ||
          size.height <= 0
        )
          throw new Error('Invalid bar size.')
        if (
          size.above !== undefined &&
          (!Number.isFinite(size.above) || size.above < 0 || size.above > size.height)
        )
          throw new Error('Invalid bar offset.')
        if (
          size.revision !== undefined &&
          (!Number.isSafeInteger(size.revision) || size.revision < 0)
        )
          throw new Error('Invalid layout revision.')
        barSize = {
          width: Math.ceil(size.width),
          height: Math.ceil(size.height),
          above: Math.ceil(size.above ?? 0),
          revision: size.revision ?? 0,
        }
      }
      const management = view === 'management'
      const enteringManagement = management && (currentView !== 'management' || !viewReady)
      // Capture an unfinished drag before switching views. Resizing must never change the saved anchor.
      rememberProjectPosition()
      currentView = String(view)
      const boundsBeforeResize = window!.getBounds()
      const origin = management ? boundsBeforeResize : (projectPosition ?? boundsBeforeResize)
      const display = screen.getDisplayNearestPoint({ x: origin.x, y: origin.y }).workArea
      const anchorY = Math.max(display.y, Math.min(origin.y, display.y + display.height - 60))
      const spaceAbove = anchorY - display.y
      const spaceBelow = display.y + display.height - anchorY - 60
      // Choose from the anchor, not the rendered list height: two minimum-height
      // options, their gap, picker padding/border, and the gap above the bar.
      const minimumPopupRoom = 2 * 40 + 4 + 14 + 8
      const popupAbove = spaceAbove >= minimumPopupRoom || spaceAbove >= spaceBelow
      const popupMaxHeight = Math.max(0, Math.min(280, (popupAbove ? spaceAbove : spaceBelow) - 8))
      if (!management && !projectPosition) {
        projectPosition = { x: origin.x, y: origin.y }
        persistProjectPosition()
      }
      applyingBounds = true
      try {
        window!.setAlwaysOnTop(!management)
        if (!management && window!.isMaximized()) window!.unmaximize()
        window!.setMinimumSize(
          Math.min(management ? 650 : minimumBarWidth, display.width),
          Math.min(management ? 440 : 60, display.height),
        )
        window!.setResizable(management)
        window!.setMaximizable(management)
        if (management) {
          window!.setSize(
            Math.min(managementWindowSize.width, display.width),
            Math.min(managementWindowSize.height, display.height),
          )
          const bounds = window!.getBounds()
          const target = enteringManagement
            ? {
                x: display.x + Math.round((display.width - bounds.width) / 2),
                y: display.y + Math.round((display.height - bounds.height) / 2),
              }
            : origin
          window!.setPosition(
            Math.max(display.x, Math.min(target.x, display.x + display.width - bounds.width)),
            Math.max(display.y, Math.min(target.y, display.y + display.height - bounds.height)),
          )
        } else {
          const bounds = window!.getBounds()
          const [contentWidth, contentHeight] = window!.getContentSize()
          const frameWidth = Math.max(0, bounds.width - contentWidth),
            frameHeight = Math.max(0, bounds.height - contentHeight)
          const width = Math.min(
            Math.max(minimumBarWidth, barSize.width) + frameWidth,
            display.width,
          )
          const height = Math.min(barSize.height + frameHeight, display.height)
          // Apply size and position together so an above-bar expansion keeps its anchor.
          window!.setBounds({
            width,
            height,
            x: Math.max(display.x, Math.min(origin.x, display.x + display.width - width)),
            y: Math.max(
              display.y,
              Math.min(anchorY - (barSize.above ?? 0), display.y + display.height - height),
            ),
          })
        }
        const placed = window!.getBounds()
        appliedPosition = { x: placed.x, y: placed.y }
        appliedAbove = management ? 0 : (barSize.above ?? 0)
      } finally {
        applyingBounds = false
      }
      if (!viewReady) {
        viewReady = true
        window!.show()
      }
      const [width, height] = window!.getContentSize()
      return { popupAbove, popupMaxHeight, revision: barSize.revision ?? 0, width, height }
    })
    ipcMain.handle('timetracker:quit', (event) => {
      trusted(event)
      app.quit()
    })
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', (event) => event.preventDefault())
    window.on('move', () => {
      if (!viewReady || applyingBounds || currentView === 'management') return
      clearTimeout(positionSaveTimer)
      positionSaveTimer = setTimeout(rememberProjectPosition, 150)
    })
    window.on('moved', () => {
      clearTimeout(positionSaveTimer)
      rememberProjectPosition()
    })
    window.on('close', (event) => {
      // Route native close (including Alt+F4) through the same guard as Quit.
      if (!finished) {
        event.preventDefault()
        app.quit()
        return
      }
      clearTimeout(positionSaveTimer)
      rememberProjectPosition()
      persistProjectPosition()
    })
    if (rendererUrl) await window.loadURL(rendererUrl)
    else await window.loadFile(join(__dirname, '../renderer/index.html'))
  }
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', (event) => {
    if (finished || !backendStartup) return
    event.preventDefault()
    if (quitting) return
    void prepareToQuit().then((ready) => {
      if (ready) app.quit()
    })
  })
}

// Ordinary Quit and explicit update installation share the same shutdown sequence.
async function prepareToQuit(): Promise<boolean> {
  if (finished) return true
  if (quitting) return false
  quitting = true
  try {
    // Finish in-flight writes before checking tracking; reject new invocations during shutdown.
    await Promise.allSettled([...pendingInvocations])
    // Closing during startup must also stop the child once it becomes ready.
    const runningBackend = backend ?? (await backendStartup?.catch(() => undefined))
    if (runningBackend && !backendFailed && viewReady) {
      let active: TimeSession | undefined
      let checkFailed = false
      try {
        const startup = (await runningBackend.invoke('startup', undefined)) as Startup
        if (startup.connected) {
          const sessions = (await runningBackend.invoke('sessions', undefined)) as TimeSession[]
          active = sessions.find((session) => !session.endedAt)
        }
      } catch (error) {
        checkFailed = !(error instanceof Error && error.message === 'setupRequired')
      }
      if (active || checkFailed) {
        const text = language === 'en' ? en : nb
        const project = active
          ? [active.projectName, active.subProjectName].filter(Boolean).join(' / ')
          : ''
        const options: Electron.MessageBoxOptions = {
          type: 'question',
          title: text.quitTitle,
          message: active ? text.activeSession : text.checkFailed,
          detail: active ? project + '\n\n' + text.activeSessionDetail : text.checkFailedDetail,
          buttons: [text.cancel, active ? text.endAndQuit : text.quitAnyway],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        }
        const parent = window && !window.isDestroyed() ? window : undefined
        const { response } = parent
          ? await dialog.showMessageBox(parent, options)
          : await dialog.showMessageBox(options)
        if (response !== 1 && !backendFailed) {
          quitting = false
          return false
        }
      }
    }
    await runningBackend?.stop()
    finished = true
    return true
  } catch {
    quitting = false
    dialog.showErrorBox('Time Tracker', (language === 'en' ? en : nb).quitFailed)
    return false
  }
}
