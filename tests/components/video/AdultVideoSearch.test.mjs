import { render, screen, fireEvent, act, waitFor } from '@testing-library/react'
import { AdultVideoSearch } from '@/app/workspace/video/search/AdultVideoSearch'

const mockVideos = [
  {
    id: 'test1',
    title: 'Test Video 1',
    url: 'https://example.com/video1',
    preview: 'https://example.com/preview1.mp4',
    thumbnail: 'https://example.com/thumb1.jpg',
    source: 'TestSource',
    views: 1000,
    rating: 4.5,
    quality: '1080p',
  },
  {
    id: 'test2',
    title: 'Test Video 2',
    url: 'https://example.com/video2',
    preview: null,
    thumbnail: 'https://example.com/thumb2.jpg',
    source: 'TestSource',
    views: 2000,
    rating: 4.0,
    quality: '720p',
  },
]

const mockHistory = [
  {
    title: 'Test Video 1',
    source: 'TestSource',
    openedAt: Date.now(),
    quality: '1080p',
  },
]

describe('AdultVideoSearch', () => {
  const defaultProps = {
    results: mockVideos,
    unavailable: [],
    historyKey: 'test-history-key',
    showResults: true,
    sort: 'views' as const,
    sorting: false,
    onSort: jest.fn(),
  }

  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('test-history-key', JSON.stringify(mockHistory))
  })

  afterEach(() => {
    localStorage.clear()
    jest.clearAllMocks()
  })

  test('renders video cards with thumbnails and metadata', () => {
    render(<AdultVideoSearch {...defaultProps} />)
    expect(screen.getByText('Test Video 1')).toBeInTheDocument()
    expect(screen.getByText('Test Video 2')).toBeInTheDocument()
    expect(screen.getByText('TestSource')).toBeInTheDocument()
    expect(screen.getByText('1,000 views')).toBeInTheDocument()
    expect(screen.getByText('4.5/5 rating')).toBeInTheDocument()
    expect(screen.getByText('1080p')).toBeInTheDocument()
  })

  test('shows hover preview on mouse enter for videos with preview URL', async () => {
    render(<AdultVideoSearch {...defaultProps} />)
    const videoCard = screen.getByText('Test Video 1').closest('li')
    fireEvent.mouseEnter(videoCard!)
    await waitFor(() => {
      expect(screen.getByTestId('preview-video')).toHaveAttribute('src', 'https://example.com/preview1.mp4')
    })
  })

  test('does not show hover preview for videos without preview URL', async () => {
    render(<AdultVideoSearch {...defaultProps} />)
    const videoCard = screen.getByText('Test Video 2').closest('li')
    fireEvent.mouseEnter(videoCard!)
    expect(screen.queryByTestId('preview-video')).not.toBeInTheDocument()
  })

  test('clicking anywhere on video card opens player', () => {
    render(<AdultVideoSearch {...defaultProps} />)
    const videoCard = screen.getByText('Test Video 1').closest('li')
    fireEvent.click(videoCard!)
    expect(screen.getByText('Test Video 1')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /in-app video player/i })).toBeInTheDocument()
  })

  test('watch history persists and shows continue watching', () => {
    render(<AdultVideoSearch {...defaultProps} />)
    expect(screen.getByText('Watch history')).toBeInTheDocument()
    expect(screen.getByText('Test Video 1')).toBeInTheDocument()
    expect(screen.getByText('Continue Watching')).toBeInTheDocument()
  })

  test('sorting selector updates results', () => {
    render(<AdultVideoSearch {...defaultProps} />)
    const sortSelect = screen.getByLabelText(/sort eporner results/i)
    fireEvent.change(sortSelect, { target: { value: 'rating' } })
    expect(defaultProps.onSort).toHaveBeenCalledWith('rating')
  })

  test('clear history removes all entries', () => {
    render(<AdultVideoSearch {...defaultProps} />)
    const clearButton = screen.getByText('Clear history')
    fireEvent.click(clearButton)
    expect(localStorage.getItem('test-history-key')).toBe('[]')
  })
})