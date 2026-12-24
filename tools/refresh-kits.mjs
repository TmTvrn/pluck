// Keep a copy in <project>/tools so a fresh checkout can bootstrap itself.
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = realpathSync(join(dirname(fileURLToPath(import.meta.url)), '..'))
const parent = join(root, 'kits')
function git(dir, ...args) {
  return execFileSync('git', args, {
    cwd: dir, encoding: 'utf8', timeout: 60000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    stdio: ['ignore', 'pipe', 'pipe']
  }).trim()
}
function info(path) {
  return lstatSync(path, { throwIfNoEntry: false })
}

function refresh(name) {
  const dir = join(parent, name)
  const meta = join(dir, '.git')
  const stamp = join(meta, name + '-last-refresh')
  const url = 'https://github.com/stevencasteel/' + name + '.git'
  const run = (...args) => git(dir, ...args)
  for (const p of [parent, dir, meta, stamp]) {
    if (info(p)?.isSymbolicLink()) throw Error('Unexpected symbolic link at ' + p)
  }
  let action = 'installed'
  if (!existsSync(dir)) {
    git(root, 'clone', '--branch', 'main', '--single-branch', url, dir)
  } else {
    if (!info(meta)?.isDirectory() || realpathSync(run('rev-parse', '--show-toplevel')) !== dir ||
        run('remote', 'get-url', 'origin').replace(/\/$/, '').replace(/\.git$/, '') !== url.slice(0, -4) ||
        run('branch', '--show-current') !== 'main' || run('status', '--porcelain')) {
      throw Error('Unexpected or modified checkout. Inspect it before refreshing.')
    }
    const last = existsSync(stamp) ? Number(readFileSync(stamp, 'utf8').trim()) : 0
    const age = Math.floor(Date.now() / 1000) - last
    if (Number.isSafeInteger(last) && age >= 0 && age < 86400 && existsSync(join(dir, 'START.md'))) {
      console.log(name, run('rev-parse', '--short', 'HEAD'), 'cached')
      return
    }
    try {
      run('fetch', 'origin', 'main')
    } catch (err) {
      throw Error('Fetch failed. Cached copy retained, freshness unknown. ' + err.message)
    }
    try {
      run('merge-base', '--is-ancestor', 'HEAD', 'FETCH_HEAD')
    } catch {
      throw Error('Cannot fast-forward safely. Local history preserved.')
    }
    run('merge', '--ff-only', 'FETCH_HEAD')
    action = 'checked'
  }
  if (!existsSync(join(dir, 'START.md'))) throw Error('Missing START.md')
  writeFileSync(stamp, Math.floor(Date.now() / 1000) + '\n')
  console.log(name, run('rev-parse', '--short', 'HEAD'), action)
}

for (const name of ['agent-kit', 'design-kit']) {
  try {
    refresh(name)
  } catch (err) {
    console.error(name, err.message)
    process.exitCode = 1
  }
}
