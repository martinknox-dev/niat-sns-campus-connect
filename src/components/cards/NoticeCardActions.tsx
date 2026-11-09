'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  UserCheck,
  CalendarPlus,
  FileText,
  MessageSquare,
  Terminal,
  Share2,
  Send,
  MessageCircle,
  Check,
} from 'lucide-react';
import { NoticeActionLinks } from '@/types';

interface NoticeCardActionsProps {
  actionLinks?: NoticeActionLinks;
  questionsCount?: number;
  category?: string;
  closesAt?: string;
  onRsvpClick?: () => void;
}

export function NoticeCardActions({
  actionLinks,
  questionsCount,
  category,
  closesAt,
  onRsvpClick,
}: NoticeCardActionsProps) {
  const [isRegistered, setIsRegistered] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const handleRegister = () => {
    setIsRegistered(true);
    if (onRsvpClick) onRsvpClick();
  };

  const handleShare = () => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  return (
    <div className="pt-space-xs flex flex-wrap items-center justify-between gap-space-sm border-t border-surface-container/60 mt-1">
      <div className="flex flex-wrap items-center gap-2">
        {/* Main Action Button - Curvy rounded-full */}
        {category === 'inductions' ? (
          <button
            type="button"
            onClick={handleRegister}
            className="px-4 py-1.5 bg-primary text-on-primary font-sans text-label-md rounded-full hover:bg-primary-container transition-all flex items-center gap-1.5 font-medium shadow-xs shrink-0 whitespace-nowrap active:scale-95"
          >
            {isRegistered ? (
              <>
                <Check className="w-4 h-4 text-emerald-300" />
                <span>Applied</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Apply Now</span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleRegister}
            className="px-4 py-1.5 bg-primary text-on-primary font-sans text-label-md rounded-full hover:bg-primary-container transition-all flex items-center gap-1.5 font-medium shadow-xs shrink-0 whitespace-nowrap active:scale-95"
          >
            {isRegistered ? (
              <>
                <Check className="w-4 h-4 text-emerald-300" />
                <span>RSVP Confirmed</span>
              </>
            ) : (
              <>
                <UserCheck className="w-4 h-4" />
                <span>{category === 'workshops' ? 'RSVP Attendance' : 'Register Now'}</span>
              </>
            )}
          </button>
        )}

        {/* Calendar Add-on Button */}
        {actionLinks?.calendarUrl && (
          <button
            type="button"
            className="px-4 py-1.5 bg-surface-container-high text-primary hover:bg-surface-variant font-sans text-label-md rounded-full transition-colors flex items-center gap-1.5 font-medium shrink-0 whitespace-nowrap"
          >
            <CalendarPlus className="w-4 h-4 text-secondary" />
            <span>Add to Calendar</span>
          </button>
        )}

        {/* Prerequisite Repo Link */}
        {actionLinks?.prerequisiteRepoUrl && (
          <Link
            href={actionLinks.prerequisiteRepoUrl}
            className="px-4 py-1.5 bg-surface-container text-on-surface hover:bg-surface-variant font-sans text-label-md rounded-full transition-colors flex items-center gap-1.5 font-medium shrink-0 whitespace-nowrap"
          >
            <Terminal className="w-4 h-4 text-secondary" />
            <span>View Prerequisite Repo</span>
          </Link>
        )}

        {/* Rulebook Link */}
        {actionLinks?.rulebookPdfUrl && (
          <Link
            href={actionLinks.rulebookPdfUrl}
            className="px-3 py-1.5 text-secondary hover:text-primary font-sans text-label-md flex items-center gap-1 transition-colors font-medium shrink-0 whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            <span>Rulebook PDF (1.2 MB)</span>
          </Link>
        )}

        {/* Contact Lead button for inductions */}
        {category === 'inductions' && (
          <button
            type="button"
            className="px-4 py-1.5 bg-surface-container text-on-surface hover:bg-surface-variant font-sans text-label-md rounded-full transition-colors flex items-center gap-1.5 font-medium shrink-0 whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 text-secondary" />
            <span>Contact Lead</span>
          </button>
        )}
      </div>

      {/* Auxiliary status / Share on right */}
      <div className="flex items-center gap-3">
        {questionsCount !== undefined && (
          <div className="flex items-center gap-1 font-mono text-label-code-sm text-on-surface-variant whitespace-nowrap">
            <MessageSquare className="w-4 h-4 text-secondary" />
            <span>{questionsCount} questions answered</span>
          </div>
        )}

        {category === 'workshops' && (
          <button
            type="button"
            onClick={handleShare}
            className="text-secondary hover:text-primary font-sans text-label-md flex items-center gap-1 transition-colors font-medium shrink-0 whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            <span>{copiedShare ? 'Copied Link!' : 'Share to WhatsApp Cohort'}</span>
          </button>
        )}

        {closesAt && (
          <span className="font-mono text-label-code-sm text-on-surface-variant font-medium whitespace-nowrap">
            Closes {closesAt}
          </span>
        )}
      </div>
    </div>
  );
}
