import { existsSync } from 'node:fs'
import path from 'node:path'

export function getProjectRoot(): string {
  const explicit = process.env.OMNIAI_PROJECT_ROOT?.trim()
  if (explicit && existsSync(explicit)) return explicit
  const cwd = process.cwd()
  if (existsSync(path.join(cwd, 'package.json')) || existsSync(path.join(cwd, '.local'))) {
    return cwd
  }
  const standaloneParent = path.resolve(cwd, '../..')
  if (existsSync(path.join(standaloneParent, 'package.json')) || existsSync(path.join(standaloneParent, '.local'))) {
    return standaloneParent
  }
  return cwd
}
