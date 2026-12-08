import { NextResponse } from 'next/server.js'
import type { NextRequest } from 'next/server.js'

export function middleware(request: NextRequest) {
  const response = NextResponse.next()

  // Security headers
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')

  // CSP - restrictive but allows necessary resources
  const developmentEval = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${developmentEval} https://cse.google.com https://www.google.com https://www.gstatic.com https://checkout.razorpay.com`, // Next.js, embedded Google Programmable Search Element, and Razorpay Checkout
    "style-src 'self' 'unsafe-inline' https://cse.google.com https://www.google.com https://www.gstatic.com", // Tailwind uses inline styles and Google Programmable Search injects its CSE stylesheet
    "media-src 'self' data: blob: https://upload.wikimedia.org https://replicate.delivery https://*.replicate.delivery",
    "img-src 'self' data: https: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https: wss: https://api.razorpay.com https://lumberjack.razorpay.com",
    `frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/ https://www.youtube.com/embed/ https://www.eporner.com/embed/ https://chiggywiggy.com/embed/ https://xhamster.com/embed/ https://checkout.razorpay.com`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com",
  ].join('; ')

  response.headers.set('Content-Security-Policy', csp)

  // HSTS - only in production with HTTPS
  if (request.nextUrl.protocol === 'https:') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload')
  }

  const path = request.nextUrl.pathname
  const adultSearch = path === '/workspace/video/search' || path === '/workspace/media/video-search'
    || (path === '/workspace/media' && request.nextUrl.searchParams.get('tab') === 'video-search')
  if (adultSearch) {
    response.headers.set('Referrer-Policy', 'no-referrer')
    response.headers.set('Cache-Control', 'private, no-store')
  }

  // Prevent caching of auth and admin pages/APIs
  if (
    request.nextUrl.pathname.startsWith('/auth/') ||
    request.nextUrl.pathname.startsWith('/admin') ||
    request.nextUrl.pathname.startsWith('/api/admin')
  ) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  }

  return response
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|public/).*)',
  ],
}
