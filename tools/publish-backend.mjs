import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const result = spawnSync(
  'dotnet',
  [
    'publish',
    join(root, 'backend', 'TimeTracker.Api', 'TimeTracker.Api.csproj'),
    '-c',
    'Release',
    '-r',
    'win-x64',
    '--self-contained',
    'true',
    '-p:PublishTrimmed=false',
    '-p:DebugType=None',
    '-p:DebugSymbols=false',
    `-p:Version=${version}`,
    '-o',
    join(root, '.local', 'backend'),
  ],
  { cwd: root, stdio: 'inherit', windowsHide: true },
)
if (result.error) throw result.error
process.exitCode = result.status ?? 1
