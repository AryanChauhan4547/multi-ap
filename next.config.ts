import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  output: 'standalone',
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      '@heroicons/react',
      '@headlessui/react',
      'react-markdown',
      'remark-gfm',
      'remark-math',
      'rehype-katex',
    ],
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
  serverExternalPackages: ['officeparser', 'playwright-core'],
  outputFileTracingIncludes: {
    '/api/chat/documents': [
      './scripts/extract-document.mjs',
      './node_modules/officeparser/**/*',
      './node_modules/yauzl/**/*',
      './node_modules/pend/**/*',
      './node_modules/pdfjs-dist/**/*',
    ],
  },
  outputFileTracingExcludes: {
    '/*': ['./.local/**/*'],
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
