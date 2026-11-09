import test from 'node:test'
import { execFileSync } from 'node:child_process'
test('chat Markdown renders safely through the production React component', () => {
  execFileSync(process.execPath, ['scripts/test-chat-markdown.mjs'], { cwd: new URL('../', import.meta.url), stdio: 'pipe' })
})
