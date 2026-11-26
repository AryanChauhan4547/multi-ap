/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  allowedDevOrigins: [
    'roses-lock-little-healing.trycloudflare.com',
  ],
  experimental: {
    serverActions: {
      allowedOrigins: [
        'localhost:3000',
        '127.0.0.1:3000',
        'localhost:3216',
        '127.0.0.1:3216',
        'localhost:3217',
        '127.0.0.1:3217',
        '**.devtunnels.ms',
      ],
    },
  },
  
  serverExternalPackages: ['officeparser'],
  outputFileTracingIncludes: {
    '/api/chat/documents': ['./scripts/extract-document.mjs', './node_modules/officeparser/**/*', './node_modules/yauzl/**/*', './node_modules/pend/**/*', './node_modules/pdfjs-dist/**/*'],
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'avatars.githubusercontent.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: 'platform-lookaside.fbsbx.com' },
    ],
  },
}

export default nextConfig