import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { CodingWorkspace } from '@/components/coding-workspace'
export const dynamic='force-dynamic'
export default async function Page(){if(!await getCurrentUser())redirect('/auth/signin');return <CodingWorkspace/>}
