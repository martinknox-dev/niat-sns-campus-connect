import { Skeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <main className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-surface text-on-surface">
      <div className="w-full max-w-md bg-surface-container-lowest rounded-2xl border border-surface-container shadow-xl p-6 sm:p-8 space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48 rounded-lg bg-surface-container-high" />
          <Skeleton className="h-4 w-64 rounded bg-surface-container" />
        </div>
        <div className="border-b border-surface-container" />
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-44 rounded bg-surface-container-high" />
            <Skeleton className="h-11 w-full rounded-lg bg-surface-container" />
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <Skeleton className="h-4 w-32 rounded bg-surface-container-high" />
              <Skeleton className="h-4 w-24 rounded bg-surface-container" />
            </div>
            <Skeleton className="h-11 w-full rounded-lg bg-surface-container" />
          </div>
          <Skeleton className="h-11 w-full rounded-xl bg-surface-container-high" />
          <Skeleton className="h-11 w-full rounded-xl bg-surface-container" />
        </div>
      </div>
    </main>
  )
}
