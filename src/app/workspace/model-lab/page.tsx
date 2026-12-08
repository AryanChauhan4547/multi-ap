import { redirect } from 'next/navigation'

export default function LegacyModelLabPage() {
  redirect('/workspace/ai-studio?tab=evaluate')
}
