import test from 'node:test'
import { execFileSync } from 'node:child_process'
test('guest workspace and landing entry render the actual React components with safe initial controls', () => {
  execFileSync(process.execPath, ['scripts/test-guest-workspace-ui.mjs'], { cwd: new URL('../', import.meta.url), stdio: 'pipe' })
})
