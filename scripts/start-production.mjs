import { cpSync, existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const standalone = resolve(root, '.next/standalone')
if (!existsSync(resolve(standalone, 'server.js'))) throw new Error('Run npm run build before npm start.')
// Next standalone output excludes these assets; package them before serving.
cpSync(resolve(root, '.next/static'), resolve(standalone, '.next/static'), { recursive: true })
if (existsSync(resolve(root, 'public'))) cpSync(resolve(root, 'public'), resolve(standalone, 'public'), { recursive: true })
await import(pathToFileURL(resolve(standalone, 'server.js')).href)
