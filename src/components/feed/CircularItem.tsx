'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  Pin,
  CalendarPlus,
  FileText,
  UserCheck,
  Send,
  Check,
  Share2,
  Terminal,
} from 'lucide-react';
import { Notice } from '@/types';
import { ProtocolsSection } from '../cards/ProtocolsSection';
import { TechnicalPoster } from '../cards/TechnicalPoster';

interface CircularItemProps {
  notice: Notice;
  defaultExpanded?: boolean;
}

export function CircularItem({
  notice,
  defaultExpanded = false,
}: CircularItemProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [isRegistered, setIsRegistered] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const handleRegister = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsRegistered(true);
  };

  const handleShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  return (
    <article className="bg-surface-container-lowest rounded-2xl shadow-sm border border-surface-container overflow-hidden transition-all duration-200 hover:shadow-md">
      {/* Top pinned bar */}
      {notice.isPinned && <div className="h-1 bg-primary w-full" />}

      {/* Main High-Density Header Row (Always Visible) */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer hover:bg-surface-container-low/40 transition-colors select-none"
      >
        {/* Left: Club & Circular Details */}
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-primary font-sans text-headline-sm font-semibold shrink-0">
            {notice.issuerClubCode || notice.issuerClub.substring(0, 3).toUpperCase()}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-sans text-sm font-semibold text-primary">
                {notice.issuerClub}
              </span>

              {notice.circularNo && (
                <span className="font-mono text-label-code-sm text-secondary bg-surface-container px-2 py-0.5 rounded-full font-medium">
                  {notice.circularNo}
                </span>
              )}

              {notice.isPinned && (
                <span className="font-mono text-label-code-sm px-2 py-0.5 rounded-full bg-surface-container-high text-primary font-semibold flex items-center gap-1">
                  <Pin className="w-3 h-3 fill-primary rotate-45" />
                  <span>Pinned</span>
                </span>
              )}
            </div>

            <h3 className="font-sans text-base font-semibold text-on-surface mt-0.5 hover:text-primary transition-colors">
              {notice.title}
            </h3>

            <div className="flex items-center gap-2 font-mono text-xs text-on-surface-variant mt-1">
              <span>{notice.createdAt}</span>
              {notice.department && (
                <>
                  <span>•</span>
                  <span>{notice.department}</span>
                </>
              )}
              {notice.questionsCount !== undefined && (
                <>
                  <span>•</span>
                  <span className="text-secondary">{notice.questionsCount} questions</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Quick Action Controls & Expand Chevron */}
        <div className="flex items-center gap-2 shrink-0 self-end md:self-auto">
          {/* Main Action Pill */}
          <button
            type="button"
            onClick={handleRegister}
            className="px-4 py-1.5 bg-primary text-on-primary font-sans text-xs rounded-full hover:bg-primary-container transition-all flex items-center gap-1.5 font-medium shadow-xs whitespace-nowrap active:scale-95"
          >
            {isRegistered ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-300" />
                <span>{notice.category === 'inductions' ? 'Applied' : 'RSVPed'}</span>
              </>
            ) : notice.category === 'inductions' ? (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Apply</span>
              </>
            ) : (
              <>
                <UserCheck className="w-3.5 h-3.5" />
                <span>Register</span>
              </>
            )}
          </button>

          {/* Calendar button */}
          {notice.actionLinks?.calendarUrl && (
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              title="Add to Calendar"
              className="p-2 rounded-full bg-surface-container hover:bg-surface-variant text-secondary transition-colors"
            >
              <CalendarPlus className="w-4 h-4" />
            </button>
          )}

          {/* Rulebook PDF */}
          {notice.actionLinks?.rulebookPdfUrl && (
            <Link
              href={notice.actionLinks.rulebookPdfUrl}
              onClick={(e) => e.stopPropagation()}
              title="Rulebook PDF"
              className="p-2 rounded-full bg-surface-container hover:bg-surface-variant text-secondary transition-colors"
            >
              <FileText className="w-4 h-4" />
            </Link>
          )}

          {/* Prerequisite Repo */}
          {notice.actionLinks?.prerequisiteRepoUrl && (
            <Link
              href={notice.actionLinks.prerequisiteRepoUrl}
              onClick={(e) => e.stopPropagation()}
              title="Prerequisite Repo"
              className="p-2 rounded-full bg-surface-container hover:bg-surface-variant text-secondary transition-colors"
            >
              <Terminal className="w-4 h-4" />
            </Link>
          )}

          {/* Expand chevron button */}
          <button
            type="button"
            aria-label={isExpanded ? 'Collapse notice' : 'Expand notice'}
            className="p-1.5 rounded-full hover:bg-surface-container text-on-surface-variant transition-colors ml-1"
          >
            <ChevronDown
              className={`w-5 h-5 transition-transform duration-200 ${
                isExpanded ? 'rotate-180 text-primary' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {/* Expandable Details Section */}
      {isExpanded && (
        <div className="px-5 pb-5 pt-1 space-y-4 border-t border-surface-container/60 bg-surface-container-lowest animate-in fade-in-50 duration-150">
          {/* Summary */}
          <p className="font-sans text-body-md text-on-surface pt-2">
            {notice.summary}
          </p>

          {/* Protocols checklist */}
          {notice.protocols && <ProtocolsSection protocols={notice.protocols} />}

          {/* Technical schematic poster */}
          {notice.imagePosterUrl && (
            <TechnicalPoster
              imageUrl={notice.imagePosterUrl}
              kitStatus={notice.kitStatus}
            />
          )}

          {/* Tags */}
          {notice.tags && notice.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {notice.tags.map((tag) => (
                <span
                  key={tag}
                  className="font-mono text-label-code-sm px-3 py-1 rounded-full bg-surface-container text-primary font-medium"
                >
                  {tag}
                </span>
              ))}
              {notice.spotsOpen !== undefined && (
                <span className="font-mono text-label-code-sm px-3 py-1 rounded-full bg-surface-container-high text-secondary font-semibold">
                  {notice.spotsOpen} Open Spots
                </span>
              )}
            </div>
          )}

          {/* Social-Style Author Signature */}
          {(notice.authorName || notice.advisorName || notice.leaderTitle) && (
            <div className="flex items-center justify-between pt-3 border-t border-surface-container/70">
              <div className="flex items-center gap-3">
                <img
                  src={
                    notice.authorAvatarUrl ||
                    `https://ui-avatars.com/api/?name=${encodeURIComponent(
                      notice.authorName || notice.advisorName || 'Advisor'
                    )}&background=2563eb&color=fff&rounded=true`
                  }
                  alt={notice.authorName || 'Author'}
                  className="w-8 h-8 rounded-full object-cover ring-2 ring-primary/10 shrink-0"
                />
                <div className="flex flex-col text-left">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-sans text-xs font-semibold text-on-surface">
                      {notice.authorName || notice.advisorName || notice.leaderTitle}
                    </span>
                    {notice.authorRole && (
                      <span className="font-mono text-[10px] text-secondary bg-surface-container px-2 py-0.5 rounded-full font-medium">
                        {notice.authorRole}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-on-surface-variant">
                    Issued for {notice.issuerClub}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleShare}
                className="text-secondary hover:text-primary font-sans text-xs flex items-center gap-1 transition-colors font-medium px-2 py-1 rounded-full hover:bg-surface-container"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{copiedShare ? 'Copied Link!' : 'Share'}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
