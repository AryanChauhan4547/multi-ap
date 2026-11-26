import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'OmniAI Studio',
    short_name: 'OmniAI',
    start_url: '/workspace',
    scope: '/',
    display: 'standalone',
    background_color: '#212121',
    theme_color: '#212121',
  }
}
