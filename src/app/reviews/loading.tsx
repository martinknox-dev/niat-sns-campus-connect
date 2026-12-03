import { EventsGridSkeleton } from '@/components/skeletons/CampusSkeletons';

export default function ReviewsLoading() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
      <EventsGridSkeleton count={4} />
    </div>
  );
}
