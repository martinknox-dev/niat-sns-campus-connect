'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Compass, Loader2 } from 'lucide-react';

export default function NotFound() {
  const router = useRouter();
  const { user, authUser, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (authUser || user) {
      router.replace('/?error=not_found&msg=Page+not+found.+Redirected+to+campus+dashboard.');
    } else {
      router.replace('/login');
    }
  }, [isLoading, authUser, user, router]);

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-surface p-6 text-center">
      <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-4">
        <Compass className="w-7 h-7 animate-pulse" />
      </div>
      <h2 className="text-xl font-bold font-sans text-on-surface">Page Not Found</h2>
      <p className="text-sm text-on-surface-variant font-sans mt-1 max-w-sm">
        The requested campus destination does not exist. Redirecting to your dashboard...
      </p>
      <div className="flex items-center gap-2 mt-4 text-xs font-mono text-on-surface-variant">
        <Loader2 className="w-4 h-4 animate-spin text-primary" />
        <span>Redirecting...</span>
      </div>
    </div>
  );
}
