import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-surface p-6 text-center">
      <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-4">
        <Compass className="w-7 h-7" />
      </div>
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary mb-1">
        404 • Route Not Found
      </p>
      <h1 className="text-xl font-bold font-sans text-on-surface">Page Not Found</h1>
      <p className="text-sm text-on-surface-variant font-sans mt-1.5 max-w-sm">
        The requested campus destination does not exist or may have been moved.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold font-sans shadow-xs hover:bg-primary/90 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Campus Feed</span>
      </Link>
    </div>
  );
}
