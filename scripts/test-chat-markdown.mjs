import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import * as jsx from 'react/jsx-runtime'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import { createRequire } from 'node:module'
import ts from 'typescript'
const nativeRequire = createRequire(import.meta.url)

const output = {}
runInNewContext(ts.transpileModule(readFileSync(new URL('../src/components/chat-markdown.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText, { exports: output, require(name) {
  if (name === 'react') return nativeRequire('react')
  if (name === 'react/jsx-runtime') return jsx
  if (name === 'react-markdown') return { __esModule: true, default: Markdown }
  if (name === 'remark-gfm') return { __esModule: true, default: remarkGfm }
  if (name === 'remark-math') return { __esModule: true, default: remarkMath }
  if (name === 'rehype-katex') return { __esModule: true, default: rehypeKatex }
  if (name === 'katex/dist/katex.min.css') return {}
  if (name === '@/components/MermaidCard') return { MermaidCard: ({ code }) => jsx.jsx('div', { 'data-mermaid': 'true', children: code }) }
  if (name === '@/components/ChatChartCard') return { ChatChartCard: ({ rawJson }) => jsx.jsx('div', { 'data-chart': 'true', children: rawJson }) }
  throw new Error(`Unexpected module: ${name}`)
}, URL })
const render = (content) => renderToStaticMarkup(jsx.jsx(output.default, { content }))
const html = render('### **Core concepts**\n\n* **Event:** insert\n* Condition\n\n| Column | Value |\n|---|---|\n| Key | 42 |\n\n```sql\nSELECT 1;\n```')
assert.match(html, /<h3[^>]*><strong/)
assert.match(html, /<ul/)
assert.match(html, /<table/)
assert.match(html, /<pre/)
assert.match(html, /language-sql/)
assert.doesNotMatch(html, /### \*\*/)
const unsafe = render('<script>alert(1)</script>\n\n<iframe src="https://attacker.invalid"></iframe>\n\n[bad](javascript:alert%281%29)')
assert.doesNotMatch(unsafe, /<script|<iframe|href="javascript:/i)
const pinPreview = render('[![Pin](https://imgs.search.brave.com/thumb.jpg)](https://www.pinterest.com/pin/123456789/)')
assert.match(pinPreview, /<a[^>]*href="https:\/\/www\.pinterest\.com\/pin\/123456789\//)
assert.match(pinPreview, /<img[^>]*src="https:\/\/imgs\.search\.brave\.com\/thumb\.jpg"/)
const unsafeImage = render('![tracking](javascript:alert%281%29)')
assert.doesNotMatch(unsafeImage, /<img|src="javascript:/i)
assert.match(render('[docs](https://example.org)'), /rel="noopener noreferrer"/)
console.log('PASS: actual Markdown component renders images with clickable Pin sources and blocks raw HTML and unsafe URLs')

const controls={}
runInNewContext(ts.transpileModule(readFileSync(new URL('../src/components/chat-generation-controls.tsx',import.meta.url),'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX},
}).outputText,{exports:controls,require(name){
  if(name==='react/jsx-runtime')return jsx
  if(name==='lucide-react')return nativeRequire('lucide-react')
  if(name==='@/providers/MotionProvider')return{useMotion:()=>({effectiveQuality:'full'})}
  throw new Error(name)
}})
const controlHtml=(props)=>renderToStaticMarkup(jsx.jsx(controls.default,{busy:false,pausePending:false,pauseDisabled:false,resumeDisabled:false,sendDisabled:false,sendLabel:'Send',onPause:()=>{},onResume:()=>{},...props})).match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
const active=controlHtml({busy:true})
assert.equal(active.length,1);assert.match(active[0],/aria-label="Generating reply"/);assert.match(active[0],/\sdisabled=""/)
const blocked=controlHtml({sendDisabled:true})
assert.match(blocked[0],/aria-label="Send"/);assert.match(blocked[0],/\sdisabled=""/)
const ready=controlHtml({busy:false,sendDisabled:false})
assert.match(ready[0],/aria-label="Send"/);assert.doesNotMatch(ready[0],/\sdisabled=""/)
console.log('PASS: actual Send generation control exposes accurate busy, disabled, and ready states')
