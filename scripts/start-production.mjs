import { cpSync, existsSync, readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

function loadEnvIntoProcess(filePath, overrideKeys) {
  if (!existsSync(filePath)) return
  const content = readFileSync(filePath, 'utf8')
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    let val = line.slice(eq + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!Object.prototype.hasOwnProperty.call(process.env, key) || overrideKeys.has(key)) {
      process.env[key] = val
      overrideKeys.add(key)
    }
  }
}

const root = fileURLToPath(new URL('../', import.meta.url))
process.env.OMNIAI_PROJECT_ROOT = resolve(root)

// Standalone server chdirs to .next/standalone; load root .env then .env.local before boot
// while preserving variables already injected by the process environment.
const fileSetKeys = new Set()
loadEnvIntoProcess(resolve(root, '.env'), fileSetKeys)
loadEnvIntoProcess(resolve(root, '.env.local'), fileSetKeys)

const previewArtifact = process.env.OMNIAI_PREVIEW_ARTIFACT
const standalone = previewArtifact || resolve(root, '.next/standalone')
if (!existsSync(resolve(standalone, 'server.js'))) throw new Error('Run npm run build before npm start.')
// Next standalone output excludes these assets; package them before serving.
if (!previewArtifact) {
  cpSync(resolve(root, '.next/static'), resolve(standalone, '.next/static'), { recursive: true })
  if (existsSync(resolve(root, 'public'))) cpSync(resolve(root, 'public'), resolve(standalone, 'public'), { recursive: true })
}
await import(pathToFileURL(resolve(standalone, 'server.js')).href)
