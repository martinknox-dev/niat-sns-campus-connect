'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Megaphone, ArrowRight, X } from 'lucide-react';

interface AdvisoryBannerProps {
  headline?: string;
  message?: string;
  actionText?: string;
  actionHref?: string;
}

export function AdvisoryBanner({
  headline = 'Campus Advisory',
  message = 'Odd Semester Mid-Term Club Showcase registrations close Friday at 05:00 PM. Venue allocation for Mech & Aero Labs updated.',
  actionText = 'View Venue Schedule',
  actionHref = '#schedule',
}: AdvisoryBannerProps) {
  const [isVisible, setIsVisible] = useState(true);

  if (!isVisible) return null;

  return (
    <div
      role="alert"
      className="w-full bg-surface-container-high rounded-2xl p-space-md shadow-sm transition-all duration-200 border border-outline-variant/30"
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-space-md">
        <div className="flex items-start sm:items-center gap-space-sm">
          <div className="w-8 h-8 rounded-full bg-surface-container-lowest flex items-center justify-center shrink-0 text-primary shadow-xs">
            <Megaphone className="w-4 h-4" />
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-mono text-label-code-sm bg-surface-container-lowest text-primary px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wider">
              {headline}
            </span>
            <p className="font-sans text-body-md text-on-surface">
              {message}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-md shrink-0 self-end sm:self-auto">
          <Link
            href={actionHref}
            className="font-sans text-label-md text-secondary hover:text-primary flex items-center gap-1 font-semibold transition-colors"
          >
            <span>{actionText}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setIsVisible(false)}
            className="w-8 h-8 rounded-full bg-surface-container hover:bg-surface-variant flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
