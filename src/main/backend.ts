import { app } from 'electron'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Operations } from '../shared/contracts'

export async function startBackend(onFailure: () => void) {
  const token = randomBytes(32).toString('hex')
  const executable = app.isPackaged
    ? join(process.resourcesPath, 'backend/TimeTracker.Api.exe')
    : 'dotnet'
  const args = app.isPackaged
    ? []
    : [join(app.getAppPath(), 'backend/TimeTracker.Api/bin/Debug/net10.0/TimeTracker.Api.dll')]
  const child = spawn(executable, args, {
    windowsHide: true,
    stdio: 'pipe',
    env: {
      ...process.env,
      TIMETRACKER_TOKEN: token,
      TIMETRACKER_DATA: app.getPath('userData'),
    },
  })
  let stopping = false
  let ready = false
  child.stderr.on('data', (data) => console.error(String(data)))
  child.stdin.on('error', () => {
    /* Process exit is handled below. */
  })
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()))
  const stop = async () => {
    stopping = true
    child.stdin.end('shutdown\n')
    const timeout = setTimeout(() => child.kill(), 5000)
    await closed.finally(() => clearTimeout(timeout))
  }
  let baseUrl: string
  try {
    baseUrl = await new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('The .NET backend did not start within 30 seconds.')),
        30000,
      )
      child.once('error', (error) => {
        clearTimeout(timeout)
        reject(error)
      })
      child.once('exit', () => {
        clearTimeout(timeout)
        if (!ready) reject(new Error('The .NET backend exited during startup.'))
        else if (!stopping) onFailure()
      })
      createInterface({ input: child.stdout }).on('line', (line) => {
        if (line.startsWith('TIMETRACKER_READY:')) {
          clearTimeout(timeout)
          ready = true
          resolve(line.slice('TIMETRACKER_READY:'.length))
        } else console.log(line)
      })
    })
  } catch (error) {
    await stop()
    throw error
  }

  const routes: Record<keyof Operations, { method: string; path: string }> = {
    startup: { method: 'GET', path: '/api/setup' },
    connectDatabase: { method: 'POST', path: '/api/setup/connect' },
    testConnection: { method: 'POST', path: '/api/setup/test' },
    listDatabases: { method: 'POST', path: '/api/setup/databases' },
    createDatabase: { method: 'POST', path: '/api/setup/database' },
    saveConnection: { method: 'PUT', path: '/api/setup' },
    projects: { method: 'GET', path: '/api/projects' },
    categories: { method: 'GET', path: '/api/categories' },
    createCategory: { method: 'POST', path: '/api/categories' },
    deleteCategory: { method: 'POST', path: '/api/categories/delete' },
    renameCategory: { method: 'PUT', path: '/api/categories' },
    subProjects: { method: 'GET', path: '/api/subprojects' },
    createSubProject: { method: 'POST', path: '/api/subprojects' },
    updateSubProject: { method: 'PUT', path: '/api/subprojects' },
    setSubProjectVisibility: { method: 'PUT', path: '/api/subprojects/visibility' },
    deleteSubProject: { method: 'POST', path: '/api/subprojects/delete' },
    createProject: { method: 'POST', path: '/api/projects' },
    updateProject: { method: 'PUT', path: '/api/projects' },
    setProjectVisibility: { method: 'PUT', path: '/api/projects/visibility' },
    deleteProject: { method: 'POST', path: '/api/projects/delete' },
    sessions: { method: 'GET', path: '/api/sessions' },
    searchSessions: { method: 'POST', path: '/api/sessions/search' },
    deleteSession: { method: 'POST', path: '/api/sessions/delete' },
    toggleProject: { method: 'POST', path: '/api/tracking/toggle' },
    correctSession: { method: 'PUT', path: '/api/sessions/correction' },
    report: { method: 'POST', path: '/api/reports' },
  }
  return {
    stop,
    async invoke(operation: keyof Operations, input: unknown) {
      if (!Object.hasOwn(routes, operation)) throw new Error('Unknown operation.')
      const route = routes[operation]
      const response = await fetch(baseUrl + route.path, {
        method: route.method,
        headers: { 'Content-Type': 'application/json', 'X-TimeTracker-Token': token },
        body: route.method === 'GET' ? undefined : JSON.stringify(input),
        signal: AbortSignal.timeout(30000),
      })
      if (!response.ok) {
        const problem = (await response.json().catch(() => ({}))) as { code?: string }
        throw new Error(problem.code ?? 'requestFailed')
      }
      return response.json()
    },
  }
}
