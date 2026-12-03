import { SystemLogsTableSkeleton } from '@/components/skeletons/CampusSkeletons';

export default function DevLogsLoading() {
  return (
    <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
      <SystemLogsTableSkeleton rows={6} />
    </div>
  );
}
