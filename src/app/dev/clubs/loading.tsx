import { ClubManagementGridSkeleton } from '@/components/skeletons/CampusSkeletons';

export default function DevClubsLoading() {
  return (
    <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
      <ClubManagementGridSkeleton count={6} />
    </div>
  );
}
