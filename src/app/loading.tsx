import { Loader2 } from 'lucide-react'

export default function Loading() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
      <div className="relative mb-4">
        <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shadow-lg shadow-primary/5">
          <Loader2 className="w-7 h-7 text-primary animate-spin" />
        </div>
      </div>
      <p className="text-sm font-semibold text-on-surface">Loading campus module...</p>
      <p className="text-xs text-on-surface-variant font-mono mt-1">Connecting to institutional network</p>
    </div>
  )
}
