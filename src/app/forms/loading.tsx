import { FormsGridSkeleton } from '@/components/skeletons/CampusSkeletons'

export default function FormsLoading() {
  return (
    <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
      <FormsGridSkeleton count={4} />
    </div>
  )
}
