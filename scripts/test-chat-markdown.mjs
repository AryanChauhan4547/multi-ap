import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import * as jsx from 'react/jsx-runtime'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import ts from 'typescript'

const output = {}
runInNewContext(ts.transpileModule(readFileSync(new URL('../src/components/chat-markdown.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText, { exports: output, require(name) {
  if (name === 'react/jsx-runtime') return jsx
  if (name === 'react-markdown') return { __esModule: true, default: Markdown }
  if (name === 'remark-gfm') return { __esModule: true, default: remarkGfm }
  throw new Error(`Unexpected module: ${name}`)
} })
const render = (content) => renderToStaticMarkup(jsx.jsx(output.default, { content }))
const html = render('### **Core concepts**\n\n* **Event:** insert\n* Condition\n\n| Column | Value |\n|---|---|\n| Key | 42 |\n\n```sql\nSELECT 1;\n```')
assert.match(html, /<h3[^>]*><strong/)
assert.match(html, /<ul/)
assert.match(html, /<table/)
assert.match(html, /<pre/)
assert.match(html, /language-sql/)
assert.doesNotMatch(html, /### \*\*/)
const unsafe = render('<script>alert(1)</script>\n\n<iframe src="https://attacker.invalid"></iframe>\n\n[bad](javascript:alert%281%29)\n\n![tracking](https://attacker.invalid/pixel.png)')
assert.doesNotMatch(unsafe, /<script|<iframe|<img|href="javascript:/i)
assert.match(render('[docs](https://example.org)'), /rel="noopener noreferrer"/)
console.log('PASS: actual Markdown component renders headings/lists/tables/code and blocks raw HTML, unsafe links, and remote images')

const controls={}
runInNewContext(ts.transpileModule(readFileSync(new URL('../src/components/chat-generation-controls.tsx',import.meta.url),'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX},
}).outputText,{exports:controls,require(name){if(name==='react/jsx-runtime')return jsx;throw new Error(name)}})
const controlHtml=(props)=>renderToStaticMarkup(jsx.jsx(controls.default,{busy:false,pausePending:false,pauseDisabled:false,resumeDisabled:false,sendDisabled:false,sendLabel:'Send',onPause:()=>{},onResume:()=>{},...props})).match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
const active=controlHtml({busy:true})
assert.match(active[0],/>Pause</);assert.doesNotMatch(active[0],/disabled/)
assert.match(active[1],/disabled/);assert.match(active[2],/disabled/)
const paused=controlHtml({sendDisabled:true})
assert.match(paused[0],/disabled/);assert.doesNotMatch(paused[1],/disabled/);assert.match(paused[2],/disabled/)
const pending=controlHtml({busy:true,pausePending:true})
assert.ok(pending.every(button=>button.includes('disabled')))
console.log('PASS: actual Pause/Resume/Send controls expose the correct active, saved, and pending button states')
