import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json(
    { error: 'ChiggyWiggy is disabled because no first-party API or embedding authorization was verified.' },
    { status: 410, headers: { 'Cache-Control': 'private, no-store' } },
  )
}
