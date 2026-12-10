import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopApi } from '../shared/contracts'
import type { UpdateState } from '../shared/updates'

const api: DesktopApi = {
  updates: {
    state: () => ipcRenderer.invoke('timetracker:updates:state'),
    check: () => ipcRenderer.invoke('timetracker:updates:check'),
    install: () => ipcRenderer.invoke('timetracker:updates:install'),
    subscribe: (listener) => {
      const changed = (_event: Electron.IpcRendererEvent, state: UpdateState) => listener(state)
      ipcRenderer.on('timetracker:updates:changed', changed)
      return () => ipcRenderer.removeListener('timetracker:updates:changed', changed)
    },
  },
  setLanguage: (language) => ipcRenderer.invoke('timetracker:language', language),
  invoke: (operation, input) => ipcRenderer.invoke('timetracker:invoke', operation, input),
  setView: (view, barSize) => ipcRenderer.invoke('timetracker:view', view, barSize),
  quit: () => ipcRenderer.invoke('timetracker:quit'),
}
contextBridge.exposeInMainWorld('timeTracker', api)
