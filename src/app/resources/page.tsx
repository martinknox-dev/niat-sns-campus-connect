'use client';

import dynamic from 'next/dynamic';
import { EventsGridSkeleton } from '@/components/skeletons/CampusSkeletons';

const ResourcesView = dynamic(
  () => import('@/components/views/ResourcesView').then((m) => m.ResourcesView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <EventsGridSkeleton count={4} />
      </div>
    ),
  }
);

export default function ResourcesPage() {
  return <ResourcesView />;
}
