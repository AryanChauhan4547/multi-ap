import { render, screen } from '@testing-library/react'
import MediaStudioClient from '@/app/workspace/media/MediaStudioClient'

test('renders all six tabs with a direct link for Audio Gen', () => {
  render(<MediaStudioClient activeTab="video-search" videoSearch={null} initialModels={{video:[],audio:[],animation:[],image:[]}} canVideo={true} canAudio={true} canAnimation={true} canImage={true} />)
  expect(screen.getByText('Video Search')).toBeInTheDocument()
  expect(screen.getByText('Video Gen')).toBeInTheDocument()
  expect(screen.getByText('Audio Gen')).toBeInTheDocument()
  expect(screen.getByText('Animation Gen')).toBeInTheDocument()
  expect(screen.getByText('Image Gen')).toBeInTheDocument()

  expect(screen.getByRole('link', { name: 'Prompt Gen' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Audio Gen' })).toHaveAttribute('href', '/workspace/media?tab=audio-gen')
  expect(screen.getByRole('link', { name: 'Video Search' })).toHaveAttribute('aria-current', 'page')
})