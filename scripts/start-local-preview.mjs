// Runs only local preview services, preserving the public local URL on port 3217.
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import net from 'node:net'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
if (process.env.TRUSTED_PROXY !== 'true' || (process.env.TRUSTED_PROXY_SECRET?.length ?? 0) < 32) throw new Error('Configure signed local ingress before starting this preview')
for (const port of [3216, 3217]) await new Promise((resolve, reject) => { const probe = net.createServer(); probe.once('error', reject); probe.listen(port, '127.0.0.1', () => probe.close(resolve)) })
const children = [], root = new URL('../', import.meta.url)
// Rebuilds replace .next in place. Keep the running server and its assets together.
const build = new URL('.next/', root)
const buildIdPath = new URL('BUILD_ID', build)
const buildId = readFileSync(buildIdPath, 'utf8')
const artifact = mkdtempSync(join(tmpdir(), 'omniai-preview-'))
process.on('exit', () => rmSync(artifact, { recursive: true, force: true }))
cpSync(new URL('standalone/', build), artifact, { recursive: true, verbatimSymlinks: true })
cpSync(new URL('static/', build), join(artifact, '.next/static'), { recursive: true })
const publicAssets = new URL('public/', root)
if (existsSync(publicAssets)) cpSync(publicAssets, join(artifact, 'public'), { recursive: true })
if (buildId !== readFileSync(join(artifact, '.next/BUILD_ID'), 'utf8') || buildId !== readFileSync(buildIdPath, 'utf8')) {
  throw new Error('The production build changed during preview startup. Retry after the build finishes.')
}
let stopping = false
function stop(code = 0) {
  if (stopping) return
  stopping = true
  for (const child of children) child.kill('SIGTERM')
  const force = setTimeout(() => { for (const child of children) if (child.exitCode === null) child.kill('SIGKILL'); process.exit(code) }, 10000)
  Promise.all(children.map((child) => new Promise((resolve) => { if (child.exitCode !== null || child.signalCode) resolve(); else child.once('exit', resolve) }))).then(() => { clearTimeout(force); process.exit(code) })
}
function launch(args, env = process.env) {
  const child = spawn(process.execPath, args, { cwd: root, env, stdio: 'inherit' }); children.push(child)
  child.on('error', () => stop(1)); child.on('exit', () => { if (!stopping) stop(1) }); return child
}
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => stop(0))
launch(['scripts/start-production.mjs'], { ...process.env, OMNIAI_PREVIEW_ARTIFACT: artifact, HOSTNAME: '127.0.0.1', PORT: '3216', NEXTAUTH_URL: 'http://127.0.0.1:3217' })
let ready = false
for (let attempt = 0; attempt < 40 && !stopping; attempt++) {
  try { await fetch('http://127.0.0.1:3216/api/health', { signal: AbortSignal.timeout(500) }); ready = true; break } catch { await delay(250) }
}
if (!ready) stop(1)
else if (!stopping) {
  launch(['--experimental-strip-types', 'scripts/local-ingress.mjs'])
  launch(['--conditions=react-server', '--experimental-strip-types', 'scripts/guest-retention-worker.mjs'])
}
