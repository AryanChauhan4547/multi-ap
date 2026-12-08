import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { z } from 'zod'
export async function POST(request:Request,{params}:{params:Promise<{baseId:string}>}){
 const user=await getCurrentUser();if(!user)return Response.json({error:'Authentication required.'},{status:401})
 if(!isTrustedSameOrigin(request))return Response.json({error:'Request origin rejected.'},{status:403})
 const rl=await consumeRateLimit('knowledge-upload',user.id,30,3600)
 const rlStatus=typeof rl==='boolean'?(rl?'ok':'limited'):rl.status
 if(rlStatus==='limited')return Response.json({error:'Upload limit reached.'},{status:429})
 if(rlStatus==='unavailable')return Response.json({error:'Rate limiting unavailable.'},{status:503})
 const {baseId}=await params;const base=await getPrisma().knowledgeBase.findFirst({where:{id:baseId,userId:user.id}});if(!base)return Response.json({error:'Knowledge base not found.'},{status:404})
 const body=await readBoundedJsonRequest(request,850000);if(!body.ok)return Response.json({error:'Document too large or invalid.'},{status:400})
 const parsed=z.object({title:z.string().trim().min(1).max(200),content:z.string().min(1).max(200000)}).safeParse(body.value);if(!parsed.success)return Response.json({error:'Enter a document of up to 200,000 characters.'},{status:400})
 const document=await getPrisma().knowledgeDocument.create({data:{baseId,title:parsed.data.title,content:parsed.data.content,fileName:parsed.data.title,fileType:'text/plain',fileSize:Buffer.byteLength(parsed.data.content)}})
 return Response.json({id:document.id},{status:201})
}
