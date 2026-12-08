import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({
  repo: z.string().trim().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/),
  filePath: z.string().trim().max(300).optional(),
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (isRateLimitAllowed(await consumeRateLimit('github-inspect', user.id, 20, 3600)) !== 'ok') {
    return NextResponse.json({ error: 'GitHub inspection rate limit reached.' }, { status: 429 })
  }

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide owner/repo (e.g., vercel/next.js).' }, { status: 400 })

  const [owner, repo] = parsed.data.repo.split('/')
  try {
    const headers = { 'user-agent': 'OmniAIStudio/1.0', accept: 'application/vnd.github+json' }
    const metaRes = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
    })
    if (!metaRes.ok) {
      return NextResponse.json({ error: `GitHub API returned HTTP ${metaRes.status} (private repos require token).` }, { status: 502 })
    }
    const meta = (await metaRes.json()) as {
      full_name: string
      description?: string
      stargazers_count?: number
      default_branch?: string
      language?: string
      license?: { spdx_id?: string }
    }
    const branch = meta.default_branch || 'main'
    const treeRes = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=0`,
      { headers, redirect: 'error', signal: AbortSignal.timeout(7000) },
    )
    const treeJson = treeRes.ok ? ((await treeRes.json()) as { tree?: Array<{ path: string; type: string; size?: number }> }) : { tree: [] }

    let fileContent: string | undefined
    if (parsed.data.filePath) {
      const fRes = await fetch(
        `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${parsed.data.filePath.replace(/^\/+/, '')}`,
        { redirect: 'error', signal: AbortSignal.timeout(7000) },
      )
      if (fRes.ok) fileContent = (await fRes.text()).slice(0, 12_000)
    }

    return NextResponse.json({
      repo: meta.full_name,
      description: meta.description ?? '',
      stars: meta.stargazers_count ?? 0,
      language: meta.language ?? 'Unknown',
      license: meta.license?.spdx_id ?? 'Unspecified',
      defaultBranch: branch,
      files: (treeJson.tree ?? []).slice(0, 40),
      fileContent,
    })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'GitHub inspection failed.' }, { status: 502 })
  }
}
