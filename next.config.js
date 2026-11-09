/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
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

module.exports = nextConfig
