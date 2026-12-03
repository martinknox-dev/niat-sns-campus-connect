import { EventsGridSkeleton } from '@/components/skeletons/CampusSkeletons'

export default function AccessControlLoading() {
  return (
    <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
      <EventsGridSkeleton count={4} />
    </div>
  )
}
