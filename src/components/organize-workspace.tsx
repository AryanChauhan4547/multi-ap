'use client'
import { useState } from 'react'
import Link from 'next/link'
type Item = { id: string; name: string; description: string | null }
export function OrganizeWorkspace({ kind, initialItems }: { kind: 'knowledge' | 'agents'; initialItems: Item[] }) {
 const [items,setItems]=useState(initialItems),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
 const [selected,setSelected]=useState('')
 const endpoint=kind==='agents'?'/api/experts':'/api/knowledge'
 async function create(form: FormData) {
  setBusy(true);setNotice('')
  try {const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:form.get('name'),description:form.get('description'),...(kind==='agents'?{systemPrompt:form.get('instructions'),category:'Custom'}:{})})});const j=await r.json();if(!r.ok)throw Error(j.error);setItems(v=>[j.expert??j,...v]);setNotice('Created successfully.')}catch(e){setNotice(e instanceof Error?e.message:'Request failed.')}finally{setBusy(false)}
 }
 async function upload(form: FormData){setBusy(true);try{const file=form.get('file') as File;const content=await file.text();const r=await fetch(`/api/knowledge/${selected}/documents`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title:file.name,content})});const j=await r.json();if(!r.ok)throw Error(j.error);setNotice(`Saved ${file.name} to your knowledge base.`)}catch(e){setNotice(e instanceof Error?e.message:'Upload failed.')}finally{setBusy(false)}}
 return <main className="mx-auto max-w-5xl space-y-6 p-6"><Link href="/workspace">← Workspace</Link><h1 className="text-3xl font-bold">{kind==='agents'?'Agents':'Knowledge Base'}</h1><p>{kind==='agents'?'Create reusable assistant instructions and open them in chat.':'Store private text and Markdown documents in your account.'}</p>
 <form action={create} className="grid gap-3 rounded-xl border border-border p-5"><input name="name" required maxLength={60} placeholder="Name" className="rounded border p-3 text-black"/><input name="description" maxLength={240} placeholder="Description" className="rounded border p-3 text-black"/>{kind==='agents'&&<textarea name="instructions" required maxLength={3000} placeholder="Agent instructions" className="rounded border p-3 text-black"/>}<button disabled={busy} className="rounded bg-primary p-3 text-white">Create {kind==='agents'?'agent':'knowledge base'}</button></form>
 <p role="status">{notice}</p><div className="grid gap-4 md:grid-cols-2">{items.map(i=><article key={i.id} className="space-y-3 rounded-xl border border-border p-5"><h2 className="font-semibold">{i.name}</h2><p>{i.description}</p>{kind==='agents'?<Link className="text-primary" href={`/workspace/chat?agentId=${i.id}`}>Chat with agent →</Link>:<button onClick={()=>setSelected(i.id)} className="text-primary">Add document</button>}</article>)}</div>
 {selected&&<form action={upload} className="space-y-3 rounded-xl border p-5"><p>Upload a text or Markdown document (up to 200,000 characters).</p><input name="file" type="file" accept=".txt,.md,.csv,.json" required/><button disabled={busy} className="rounded bg-primary p-3 text-white">Save document</button></form>}
 </main>
}
