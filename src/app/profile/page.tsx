'use client';

import dynamic from 'next/dynamic';
import { EventsGridSkeleton } from '@/components/skeletons/CampusSkeletons';

const StudentProfileSettingsView = dynamic(
  () =>
    import('@/components/profile/StudentProfileSettingsView').then(
      (m) => m.StudentProfileSettingsView
    ),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <EventsGridSkeleton count={4} />
      </div>
    ),
  }
);

export default function ProfilePage() {
  return <StudentProfileSettingsView />;
}
