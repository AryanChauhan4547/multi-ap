import { redirect } from 'next/navigation'

export default async function LegacyPromptStudioRedirect({
  searchParams,
}: {
  searchParams: Promise<{ prompt?: string }>
}) {
  const params = await searchParams
  const target = params?.prompt
    ? `/workspace/ai-studio?prompt=${encodeURIComponent(params.prompt)}`
    : '/workspace/ai-studio'
  redirect(target)
}
