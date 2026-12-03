import { Loader2 } from 'lucide-react'

export default function Loading() {
  return (
    <main className="min-h-screen w-full flex flex-col items-center justify-center p-6 bg-surface text-on-surface text-center">
      <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shadow-lg shadow-primary/5 mb-4">
        <Loader2 className="w-7 h-7 text-primary animate-spin" />
      </div>
      <p className="text-sm font-semibold text-on-surface">Preparing sign-in...</p>
      <p className="text-xs text-on-surface-variant font-mono mt-1">NIAT × SNSCT Campus Portal</p>
    </main>
  )
}
