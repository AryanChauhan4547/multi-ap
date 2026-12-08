import assert from 'node:assert/strict'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { readBoundedRequestBody } from '../src/lib/bounded-json-request.ts'

test('automation webhook accepts a signed body at the byte limit and rejects an oversized body', async () => {
  const secret = 'test-only-secret'
  let executions = 0
  const task = { id: 'test-task', status: 'active', authorized: true }
  const dependencies = {
    'node:crypto': { createHmac, timingSafeEqual },
    'next/server': { NextResponse: Response },
    '@/lib/prisma': { getPrisma: () => ({
      systemSetting: { findUnique: async () => ({ value: { userId: 'test-user', secret } }) },
    }) },
    '@/lib/bounded-json-request': { readBoundedRequestBody },
    '@/lib/automation-engine': {
      webhookLookupKey: (id) => id,
      listAutomationTasks: async () => [task],
      executeAutomationTask: async () => {
        executions += 1
        return { ...task, lastRunAt: new Date().toISOString(), runHistory: [] }
      },
      saveAutomationTasks: async () => {},
    },
  }
  const source = await readFile(new URL('../src/app/api/automation/webhook/[taskId]/route.ts', import.meta.url), 'utf8')
  const exports = {}
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, { exports, Buffer, require: (name) => dependencies[name] })

  for (const [size, expected] of [[64_000, 200], [64_001, 413]]) {
    const body = Buffer.alloc(size, 65)
    const signature = createHmac('sha256', secret).update(body).digest('hex')
    const request = new Request('https://studio.example.test/api/automation/webhook/test-task', {
      method: 'POST', body, headers: { 'x-omni-webhook-signature': signature },
    })
    const response = await exports.POST(request, { params: Promise.resolve({ taskId: task.id }) })
    assert.equal(response.status, expected)
  }
  assert.equal(executions, 1)
})
