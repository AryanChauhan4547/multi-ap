import { render, screen } from '@testing-library/react'
import { MediaStudioTabs } from '@/components/media/MediaStudioTabs'

test('renders simplified Media Studio tabs (Image Studio, Image Search, and 18+ Video Search)', () => {
  render(<MediaStudioTabs activeTab="video-search" canImage canImageSearch />)
  expect(screen.getByText('Image Studio')).toBeInTheDocument()
  expect(screen.queryByText('Video Studio')).not.toBeInTheDocument()
  expect(screen.getByText('18+ Video Search')).toBeInTheDocument()

  expect(screen.getByRole('link', { name: 'Image Search' })).toHaveAttribute('href', '/workspace/media?tab=image-search')
  expect(screen.getByRole('link', { name: '18+ Video Search' })).toHaveAttribute('aria-current', 'page')
})
