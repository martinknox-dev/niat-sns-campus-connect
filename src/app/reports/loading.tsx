import { ReportsManagementSkeleton } from '@/components/skeletons/CampusSkeletons';

export default function ReportsLoading() {
  return (
    <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
      <ReportsManagementSkeleton />
    </div>
  );
}
