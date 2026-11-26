import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { hasPlatformAccess } from '@/lib/access-control'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
export const runtime='nodejs'
const input=z.object({command:z.string().trim().min(1).max(2000),files:z.array(z.object({name:z.string().regex(/^[a-zA-Z0-9_-][a-zA-Z0-9_./-]{0,100}$/).refine(n=>!n.split('/').includes('..')),content:z.string().max(100000)})).max(20)})
// Only the container receives user code. No host directories, credentials or Docker socket are mounted.
export async function POST(request:Request){
 const user=await getCurrentUser();if(!user)return Response.json({error:'Authentication required.'},{status:401})
 if(!hasPlatformAccess(user)||!isTrustedSameOrigin(request))return Response.json({error:'Access denied.'},{status:403})
 const rateLimit=await consumeRateLimit('coding-run',user.id,30,3600)
 if(rateLimit.status==='limited')return Response.json({error:'Run limit reached.'},{status:429})
 if(rateLimit.status==='unavailable')return Response.json({error:'Runner rate limiting is temporarily unavailable.'},{status:503})
 const body=await readBoundedJsonRequest(request,500000);const parsed=body.ok?input.safeParse(body.value):null
 if(!parsed?.success)return Response.json({error:'Invalid command or workspace files.'},{status:400})
 const name=`omni-code-${randomUUID()}`
 const bootstrap="let s='';process.stdin.on('data',d=>s+=d);process.stdin.on('end',()=>{const p=JSON.parse(s),fs=require('fs'),path=require('path');for(const f of p.files){const n=path.resolve('/workspace',f.name);if(!n.startsWith('/workspace/'))throw Error('Invalid path');fs.mkdirSync(path.dirname(n),{recursive:true});fs.writeFileSync(n,f.content)}const r=require('child_process').spawnSync('/bin/sh',['-lc',p.command],{cwd:'/workspace',encoding:'utf8',timeout:15000,maxBuffer:100000});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');process.exit(r.status??1)})"
 const result=await new Promise<{output:string;exitCode:number|null;error?:string}>(resolve=>{
  const child=spawn('docker',['run','--rm','-i','--name',name,'--pull=never','--network=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--pids-limit=64','--memory=256m','--cpus=1','--user=65534:65534','--tmpfs=/workspace:rw,noexec,nosuid,size=32m,mode=1777','--workdir=/workspace','node:22-alpine','node','-e',bootstrap],{env:{PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:process.env.NODE_ENV},stdio:['pipe','pipe','pipe']})
  let output='';const collect=(d:Buffer)=>{output=(output+d.toString()).slice(0,100000)};child.stdout.on('data',collect);child.stderr.on('data',collect)
  const stop=()=>{child.kill('SIGKILL');const cleanup=spawn('docker',['rm','-f',name],{stdio:'ignore'});cleanup.on('error',()=>{})};const timer=setTimeout(stop,20000);const abort=()=>stop();request.signal.addEventListener('abort',abort,{once:true})
  child.on('error',()=>{clearTimeout(timer);request.signal.removeEventListener('abort',abort);resolve({output:'',exitCode:null,error:'Docker is unavailable. Start Docker and install the node:22-alpine image.'})})
  child.on('close',code=>{clearTimeout(timer);request.signal.removeEventListener('abort',abort);resolve({output,exitCode:code})});child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(parsed.data))
 })
 return Response.json(result,{headers:{'cache-control':'no-store'}})
}
