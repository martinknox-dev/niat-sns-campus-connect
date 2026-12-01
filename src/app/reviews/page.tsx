'use client';

import dynamic from 'next/dynamic';
import { EventsGridSkeleton } from '@/components/skeletons/CampusSkeletons';

const ReviewSubmissionsView = dynamic(
  () => import('@/components/views/ReviewSubmissionsView').then((m) => m.ReviewSubmissionsView),
  {
    loading: () => <EventsGridSkeleton count={4} />,
  }
);

export default function ReviewsPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
      <ReviewSubmissionsView />
    </div>
  );
}
