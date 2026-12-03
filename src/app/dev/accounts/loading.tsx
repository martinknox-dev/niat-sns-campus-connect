import { AccountTableSkeleton } from '@/components/skeletons/CampusSkeletons';

export default function DevAccountsLoading() {
  return (
    <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
      <AccountTableSkeleton rows={6} />
    </div>
  );
}
