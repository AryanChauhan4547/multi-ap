import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { timingSafeEqual, randomUUID } from 'node:crypto'
import { chmod, mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

const HOST = process.env.RUNNER_HOST || '0.0.0.0'
const PORT = Number(process.env.RUNNER_PORT || 8080)
const SECRET = process.env.RUNNER_SHARED_SECRET || ''
const SECRET_CONFIGURED = Buffer.byteLength(SECRET) >= 32
const JOBS_ROOT = '/runner-jobs'
const JOBS_VOLUME = process.env.RUNNER_JOBS_VOLUME || 'omniai_runner_jobs'
const MAX_BODY_BYTES = 550_000
const MAX_ACTIVE_JOBS = 4
const MAX_JOB_MS = 25_000
const MAX_OUTPUT_BYTES = 100_000
const images = {
  node: 'node:22-alpine',
  python: 'python:3.13-alpine',
}
let activeJobs = 0

function safeTokenMatch(candidate) {
  if (!SECRET_CONFIGURED || typeof candidate !== 'string') return false
  const expected = Buffer.from(SECRET)
  const actual = Buffer.from(candidate)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

function send(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(payload)
}

async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('Request body is too large.'), { status: 413 })
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw Object.assign(new Error('Invalid JSON body.'), { status: 400 })
  }
}

function tokenizeCommand(command) {
  if (typeof command !== 'string' || command.length < 1 || command.length > 2000) {
    throw new Error('Invalid command.')
  }
  const steps = []
  let args = []
  let token = ''
  let quote = ''
  let escaped = false
  const finishToken = () => {
    if (token) args.push(token)
    token = ''
  }
  const finishStep = () => {
    finishToken()
    if (args.length === 0) throw new Error('Invalid command step.')
    steps.push(args)
    args = []
  }

  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i]
    if (escaped) {
      token += ch
      escaped = false
      continue
    }
    if (quote) {
      if (ch === quote) quote = ''
      else if (ch === '\\' && quote === '"') escaped = true
      else token += ch
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (ch === '\\') {
      escaped = true
      continue
    }
    if (ch === '&' && command[i + 1] === '&') {
      finishStep()
      i += 1
      continue
    }
    if (';&|<>`$\n\r'.includes(ch)) throw new Error('Shell operators and expansion are not allowed.')
    if (/\s/.test(ch)) finishToken()
    else token += ch
  }
  if (escaped || quote) throw new Error('Unclosed quote or escape in command.')
  finishStep()
  if (steps.length > 8) throw new Error('Too many chained command steps.')

  const first = steps[0][0]
  const image = first === 'node' || first === 'nodejs' ? images.node
    : first === 'python' || first === 'python3' ? images.python
      : null
  if (!image) throw new Error('The isolated runner currently supports Node.js and Python commands only.')
  for (const step of steps) {
    const executable = step[0]
    if (!['node', 'nodejs', 'python', 'python3'].includes(executable)) {
      throw new Error('Every command step must use the selected Node.js or Python runtime.')
    }
    if (step.some((arg) => arg.includes('\0'))) throw new Error('Invalid command argument.')
  }
  return { steps, image }
}

function validateFiles(files) {
  if (!Array.isArray(files) || files.length < 1 || files.length > 20) throw new Error('Provide 1 to 20 workspace files.')
  let total = 0
  const normalized = []
  const seen = new Set()
  for (const file of files) {
    if (!file || typeof file.name !== 'string' || typeof file.content !== 'string') throw new Error('Invalid workspace file.')
    if (!/^[a-zA-Z0-9_-][a-zA-Z0-9_./-]{0,100}$/.test(file.name) || file.name.split('/').some((part) => !part || part === '..' || part === '.')) {
      throw new Error('Invalid workspace file path.')
    }
    if (seen.has(file.name)) throw new Error('Duplicate workspace file path.')
    seen.add(file.name)
    const bytes = Buffer.byteLength(file.content)
    if (bytes > 100_000) throw new Error('Workspace file is too large.')
    total += bytes
    normalized.push({ name: file.name, content: file.content })
  }
  if (total > 500_000) throw new Error('Workspace is too large.')
  return normalized
}

function execDocker(args, { input, signal, timeoutMs = MAX_JOB_MS } = {}) {
  return new Promise((resolve) => {
    const child = spawn('docker', args, { shell: false, stdio: ['pipe', 'pipe', 'pipe'] })
    let output = ''
    let settled = false
    const append = (chunk) => { output = (output + chunk.toString()).slice(-MAX_OUTPUT_BYTES) }
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      resolve(result)
    }
    const abort = () => {
      child.kill('SIGKILL')
      finish({ exitCode: null, output, error: 'Runner request was cancelled.' })
    }
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      finish({ exitCode: null, output, error: 'Execution time limit exceeded.' })
    }, timeoutMs)
    signal?.addEventListener('abort', abort, { once: true })
    child.stdout.on('data', append)
    child.stderr.on('data', append)
    child.on('error', () => finish({ exitCode: null, output, error: 'Docker runner is unavailable.' }))
    child.on('close', (code) => finish({ exitCode: code, output }))
    child.stdin.on('error', () => {})
    if (input === undefined) child.stdin.end()
    else child.stdin.end(input)
  })
}

async function executeJob(payload, signal) {
  const { steps, image } = tokenizeCommand(payload.command)
  const files = validateFiles(payload.files)
  const stdin = typeof payload.stdin === 'string' ? payload.stdin.slice(0, 20_000) : ''
  const jobId = randomUUID()
  const jobDir = path.join(JOBS_ROOT, jobId)
  const containers = []
  const output = []
  let exitCode = 0
  let timedOut = false
  await mkdir(jobDir, { mode: 0o777 })
  await chmod(jobDir, 0o777)
  try {
    for (const file of files) {
      const target = path.join(jobDir, file.name)
      if (!target.startsWith(`${jobDir}${path.sep}`)) throw new Error('Invalid workspace file path.')
      const relativeParent = path.relative(jobDir, path.dirname(target))
      let currentDir = jobDir
      for (const segment of relativeParent.split(path.sep).filter(Boolean)) {
        currentDir = path.join(currentDir, segment)
        await mkdir(currentDir, { mode: 0o777 }).catch((error) => {
          if (error.code !== 'EEXIST') throw error
        })
        await chmod(currentDir, 0o777)
      }
      await writeFile(target, file.content, { mode: 0o666, flag: 'wx' })
      await chmod(target, 0o666)
    }

    for (let i = 0; i < steps.length; i += 1) {
      if (signal?.aborted) throw Object.assign(new Error('Runner request was cancelled.'), { status: 499 })
      const containerName = `omni-job-${jobId.slice(0, 12)}-${i}`
      containers.push(containerName)
      const dockerArgs = [
        'run', '--rm', '-i', '--pull=never', '--name', containerName,
        '--network=none', '--read-only', '--cap-drop=ALL', '--security-opt=no-new-privileges',
        '--pids-limit=64', '--memory=128m', '--cpus=1', '--user=65534:65534',
        '--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=32m',
        `--mount=type=volume,source=${JOBS_VOLUME},target=/workspace,volume-subpath=${jobId}`,
        '--workdir=/workspace', image, ...steps[i],
      ]
      const result = await execDocker(dockerArgs, { input: stdin || undefined, signal })
      if (result.output) output.push(result.output)
      if (result.error) {
        timedOut = result.error === 'Execution time limit exceeded.'
        exitCode = null
        output.push(result.error)
        break
      }
      exitCode = result.exitCode
      if (exitCode !== 0) break
    }
    return { output: output.join('').slice(-MAX_OUTPUT_BYTES), exitCode, timedOut }
  } finally {
    await Promise.all(containers.map((name) => execDocker(['rm', '-f', name], { timeoutMs: 3000 })))
    await rm(jobDir, { recursive: true, force: true })
  }
}

const server = createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true, configured: SECRET_CONFIGURED })
  if (req.method !== 'POST' || req.url !== '/v1/run') return send(res, 404, { error: 'Not found.' })
  if (!safeTokenMatch(req.headers.authorization?.replace(/^Bearer\s+/i, ''))) return send(res, 401, { error: 'Unauthorized.' })
  if (!SECRET_CONFIGURED) return send(res, 503, { error: 'Runner is not configured.' })
  if (activeJobs >= MAX_ACTIVE_JOBS) return send(res, 429, { error: 'Runner is busy. Try again shortly.' })

  activeJobs += 1
  const controller = new AbortController()
  req.on('aborted', () => controller.abort())
  const timer = setTimeout(() => controller.abort(), MAX_JOB_MS + 3000)
  try {
    const payload = await readJson(req)
    const result = await executeJob(payload, controller.signal)
    send(res, result.exitCode === null ? 408 : 200, result)
  } catch (error) {
    send(res, error?.status || 400, { error: error instanceof Error ? error.message : 'Runner failed.' })
  } finally {
    clearTimeout(timer)
    activeJobs -= 1
  }
})

server.listen(PORT, HOST)
server.on('error', (error) => {
  process.stderr.write(`Isolated runner failed to listen: ${error.message}\n`)
  process.exitCode = 1
})
