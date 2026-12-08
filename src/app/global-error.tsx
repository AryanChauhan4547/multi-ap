'use client'

import { useEffect } from 'react'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Global error boundary:', error)
  }, [error])

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          backgroundColor: '#0c0c0e',
          color: '#f2f2f5',
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <main
          style={{
            width: '100%',
            maxWidth: '420px',
            borderRadius: '16px',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            backgroundColor: '#141417',
            padding: '28px',
            textAlign: 'center',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '11px',
              fontWeight: 600,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#9d9ea9',
            }}
          >
            OmniAI Studio
          </p>
          <h1
            style={{
              margin: '12px 0 0',
              fontSize: '20px',
              fontWeight: 600,
              letterSpacing: '-0.02em',
            }}
          >
            Critical application error
          </h1>
          <p
            style={{
              margin: '10px 0 0',
              fontSize: '14px',
              lineHeight: 1.6,
              color: '#9d9ea9',
            }}
          >
            The application encountered an unrecoverable error. Reload or try again to restore your session.
          </p>
          {error.digest && (
            <p
              style={{
                margin: '14px 0 0',
                padding: '6px 10px',
                borderRadius: '8px',
                backgroundColor: '#1b1b1f',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: '11px',
                color: '#7e7f8c',
              }}
            >
              Reference: {error.digest}
            </p>
          )}
          <div
            style={{
              marginTop: '22px',
              display: 'flex',
              justifyContent: 'center',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              onClick={reset}
              style={{
                height: '36px',
                padding: '0 16px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#2563eb',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Try again
            </button>
            <a
              href="/workspace"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                height: '36px',
                padding: '0 16px',
                borderRadius: '10px',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                backgroundColor: '#1b1b1f',
                color: '#f2f2f5',
                fontSize: '12px',
                fontWeight: 500,
                textDecoration: 'none',
              }}
            >
              Return to workspace
            </a>
          </div>
        </main>
      </body>
    </html>
  )
}
