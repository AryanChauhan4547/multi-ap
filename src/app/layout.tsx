import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Inter } from 'next/font/google'
import { ThemeProvider } from '@/providers/ThemeProvider'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })

export const metadata: Metadata = {
  appleWebApp: { capable: true, title: 'OmniAI Studio', statusBarStyle: 'black-translucent' },
  title: 'OmniAI Studio - Multi-Model AI Platform',
  description: 'Unified AI workspace to access, compare, and orchestrate multiple AI models from one interface.',
}

export default function RootLayout({
  children,
}: {
  children: ReactNode
}) {
  return (
    <html className="dark" lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`}>
        <ThemeProvider>
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
