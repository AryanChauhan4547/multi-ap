import { redirect } from 'next/navigation'

export default function LegacyWorkflowsRedirect() {
  redirect('/workspace/ai-studio?tab=workflows')
}
