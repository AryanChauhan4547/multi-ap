import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import * as React from 'react'
import * as jsx from 'react/jsx-runtime'
import ts from 'typescript'
const nativeRequire = createRequire(import.meta.url)
function Link({ href, children, ...props }) { return jsx.jsx('a', { href, ...props, children }) }
function load(path) {
  const exports = {}
  runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, {
    exports, TextEncoder,
    require(name) {
      if (name === 'react') return React
      if (name === 'react/jsx-runtime') return jsx
      if (name === 'next/link') return { __esModule: true, default: Link }
      if (name === '@/components/chat-markdown') return { __esModule: true, default: ({ content }) => jsx.jsx('div', { children: content }) }
      if (name === '@heroicons/react/24/outline') return nativeRequire(name)
      throw new Error(name)
    },
  })
  return exports.default
}
const Guest = load('../src/components/guest-workspace.tsx'), Landing = load('../src/components/landing-page.tsx')
const visitor = renderToStaticMarkup(jsx.jsx(Guest, { signedIn: false }))
assert.match(visitor, /Try without login/); assert.match(visitor, /Opening guest session/)
assert.match(visitor, /independent request/); assert.match(visitor, /expires with your session/)
assert.match(visitor, /href="\/auth\/register"/); assert.doesNotMatch(visitor, /Import guest history into my account/)
assert.match(visitor, /<button[^>]*disabled[^>]*>Send<\/button>/)
const authenticated = renderToStaticMarkup(jsx.jsx(Guest, { signedIn: true }))
assert.match(authenticated, /Import guest history into my account/); assert.match(authenticated, /href="\/workspace"/)
const landing = renderToStaticMarkup(jsx.jsx(Landing, {}))
assert.match(landing, /href="\/guest"[^>]*>Try Without Login/)
assert.match(landing, /href="\/auth\/signin"[^>]*>Sign Up \/ Log In/)
console.log('PASS: production React guest/landing entry, independent-turn/retention disclosures, account-specific import control and disabled initial send; SSR only, no browser visual claim')
