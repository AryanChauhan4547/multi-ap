import { Button } from '@/components/ui/button'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'

interface AgeGateBannerProps {
  rating: 'mature' | 'adult'
  onVerifyClick: () => void
}

export function AgeGateBanner({ rating, onVerifyClick }: AgeGateBannerProps) {
  return (
    <div className="flex items-center justify-between p-4 bg-amber-50 border border-amber-200 rounded-lg">
      <div className="flex items-center gap-3">
        <ExclamationTriangleIcon className="h-6 w-6 text-amber-600" />
        <span className="text-sm font-medium text-amber-800">
          18+ Content Hidden — This result is rated {rating}. Click to verify age and view.
        </span>
      </div>
      <Button variant="outline" size="sm" onClick={onVerifyClick}>Verify Age</Button>
    </div>
  )
}