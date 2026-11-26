import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { OrganizeWorkspace } from '@/components/organize-workspace'
export const dynamic='force-dynamic'
export default async function Page(){const user=await getCurrentUser();if(!user)redirect('/auth/signin');const items=await getPrisma().expert.findMany({where:{userId:user.id},select:{id:true,name:true,description:true}});return <OrganizeWorkspace kind="agents" initialItems={items}/>}
