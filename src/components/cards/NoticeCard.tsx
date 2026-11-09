import React from 'react';
import { Pin } from 'lucide-react';
import { Notice } from '@/types';
import { ProtocolsSection } from './ProtocolsSection';
import { TechnicalPoster } from './TechnicalPoster';
import { NoticeCardActions } from './NoticeCardActions';

interface NoticeCardProps {
  notice: Notice;
  onOpenPassModal?: (notice: Notice) => void;
}

export function NoticeCard({ notice, onOpenPassModal }: NoticeCardProps) {
  return (
    <article className="bg-surface-container-lowest rounded-2xl shadow-sm p-space-lg space-y-space-md relative overflow-hidden border border-surface-container hover:shadow-md transition-shadow">
      {/* Pinned accent top border */}
      {notice.isPinned && (
        <div className="absolute top-0 left-0 right-0 h-1 bg-primary" />
      )}

      {/* Club Issuer Header */}
      <div className="flex items-start justify-between gap-space-sm pt-0.5">
        <div className="flex items-center gap-space-sm">
          {/* Club Initial / Icon block */}
          <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-primary font-sans text-headline-sm font-semibold shrink-0">
            {notice.issuerClubCode || notice.issuerClub.substring(0, 3).toUpperCase()}
          </div>

          <div className="flex flex-col">
            <h3 className="font-sans text-headline-sm text-on-surface font-semibold tracking-tight">
              {notice.issuerClub}
            </h3>

            <div className="flex items-center gap-space-xs font-mono text-label-code-sm text-on-surface-variant mt-0.5">
              <span>{notice.createdAt}</span>
              {notice.circularNo && (
                <>
                  <span>•</span>
                  <span className="text-secondary font-medium">{notice.circularNo}</span>
                </>
              )}
              {notice.department && (
                <>
                  <span>•</span>
                  <span className="text-secondary font-medium">{notice.department}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Badges on right: Pinned ONLY (Internal Section tags completely removed) */}
        {notice.isPinned && (
          <span className="font-mono text-label-code-sm px-2.5 py-1 rounded-full bg-surface-container-high text-primary font-semibold flex items-center gap-1">
            <Pin className="w-3 h-3 fill-primary rotate-45" />
            <span>Pinned</span>
          </span>
        )}
      </div>

      {/* Title & Body */}
      <div className="space-y-space-sm">
        <h2 className="font-sans text-headline-md font-semibold text-primary leading-snug">
          {notice.title}
        </h2>
        <p className="font-sans text-body-md text-on-surface">
          {notice.summary}
        </p>

        {/* Structured Protocols Box */}
        {notice.protocols && <ProtocolsSection protocols={notice.protocols} />}

        {/* Attached Technical Workshop Poster / Diagram */}
        {notice.imagePosterUrl && (
          <TechnicalPoster
            imageUrl={notice.imagePosterUrl}
            kitStatus={notice.kitStatus}
          />
        )}

        {/* Requirement Pills / Tags */}
        {notice.tags && notice.tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-space-xs pt-1">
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
      </div>

      {/* Social-Style Post Author Card (Profile pic + Author Name on the down) */}
      {(notice.authorName || notice.advisorName || notice.leaderTitle) && (
        <div className="flex items-center gap-3 pt-3 border-t border-surface-container/70">
          <img
            src={
              notice.authorAvatarUrl ||
              `https://ui-avatars.com/api/?name=${encodeURIComponent(
                notice.authorName || notice.advisorName || 'Advisor'
              )}&background=2563eb&color=fff&rounded=true`
            }
            alt={notice.authorName || 'Author'}
            className="w-9 h-9 rounded-full object-cover ring-2 ring-primary/10 shrink-0"
          />
          <div className="flex flex-col text-left">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-sans text-label-md font-semibold text-on-surface">
                {notice.authorName || notice.advisorName || notice.leaderTitle}
              </span>
              {notice.authorRole && (
                <span className="font-mono text-[11px] text-secondary bg-surface-container px-2 py-0.5 rounded-full font-medium">
                  {notice.authorRole}
                </span>
              )}
            </div>
            <span className="font-mono text-[11px] text-on-surface-variant">
              Issued for {notice.issuerClub}
            </span>
          </div>
        </div>
      )}

      {/* Action Toolbar */}
      <NoticeCardActions
        actionLinks={notice.actionLinks}
        questionsCount={notice.questionsCount}
        category={notice.category}
        closesAt={notice.closesAt}
      />
    </article>
  );
}
