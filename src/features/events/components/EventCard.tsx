'use client';

import React from 'react';
import Link from 'next/link';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  Flag,
  Loader2,
  MapPin,
  MoreVertical,
  Ticket,
  Trash2,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PostViewBadge, PostVisibilityTracker } from '@/components/modals/PostViewersDialog';
import type { PostViewStat } from '@/hooks/usePostViews';
import { isEventEnded } from '@/lib/dateUtils';
import { formatEventSlotsInfo } from '@/lib/utils';
import type { EventPass } from '@/types';

interface EventCardProps {
  event: EventPass;
  viewStat?: PostViewStat;
  canManageThisEvent: boolean;
  canManageAttendance: boolean;
  canReport: boolean;
  isRegistering: boolean;
  onRecordView: (eventId?: string | null) => Promise<void> | void;
  onToggleSave: (eventId: string, title: string) => void;
  onManageAttendance: (event: EventPass) => void;
  onCancelRegistration: (event: EventPass) => void;
  onEdit: (event: EventPass) => void;
  onDelete: (event: EventPass) => void;
  onReport: (event: EventPass) => void;
  onReadMore: (event: EventPass) => void;
  onViewPass?: (event: EventPass) => void;
  onRegister: (event: EventPass) => void;
}

export function EventCard({
  event,
  viewStat,
  canManageThisEvent,
  canManageAttendance,
  canReport,
  isRegistering,
  onRecordView,
  onToggleSave,
  onManageAttendance,
  onCancelRegistration,
  onEdit,
  onDelete,
  onReport,
  onReadMore,
  onViewPass,
  onRegister,
}: EventCardProps) {
  const isEnded = isEventEnded(event);

  return (
    <PostVisibilityTracker postId={event.id} recordView={onRecordView} className="h-full">
      <div
        id={`event-${event.id}`}
        className={`h-full bg-surface-container-lowest rounded-2xl border p-5 shadow-xs transition-all flex flex-col justify-between space-y-4 ${
          isEnded ? 'border-surface-container opacity-90' : 'border-surface-container hover:border-primary/40'
        }`}
      >
        <div className="space-y-3">
          {/* Header row: Entry type badge, Category, Slots & 3-dot menu */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {event.entryType && (
                <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                  {event.entryType}
                </span>
              )}
              {event.participationType && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant border border-outline-variant/40 flex items-center gap-1 font-sans">
                  {event.participationType === 'Team' ? (
                    <Users className="w-2.5 h-2.5 text-secondary" />
                  ) : (
                    <User className="w-2.5 h-2.5 text-secondary" />
                  )}
                  <span>{event.participationType}</span>
                </span>
              )}
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                {event.category || 'General'}
              </span>
              {isEnded && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 font-semibold border border-rose-300 dark:border-rose-800">
                  Ended
                </span>
              )}
              {event.slotsInfo && (
                <span
                  className={`font-mono text-[10px] px-2 py-0.5 rounded-full font-medium ${
                    event.isWaitlist || event.slotsInfo === 'Waitlist'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300 dark:border-amber-700 font-semibold'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {event.slotsInfo}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleSave(event.id, event.title)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-primary transition-colors"
                title={event.saved ? 'Remove Bookmark' : 'Save Event'}
              >
                {event.saved ? (
                  <BookmarkCheck className="w-4 h-4 text-primary fill-primary/20" />
                ) : (
                  <Bookmark className="w-4 h-4" />
                )}
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="p-1 rounded-lg hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors"
                    title="More Actions"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44 rounded-xl">
                  <DropdownMenuItem
                    onClick={() => onToggleSave(event.id, event.title)}
                    className="text-xs cursor-pointer gap-2"
                  >
                    <Bookmark className="w-3.5 h-3.5 text-secondary" />
                    <span>{event.saved ? 'Remove Bookmark' : 'Save Event'}</span>
                  </DropdownMenuItem>

                  {event.participationType === 'Team' && (
              <Link
                href={`/teams?create=1&event=${encodeURIComponent(event.title)}&sourceType=event&sourceId=${encodeURIComponent(event.id)}`}
                className="px-3 py-1.5 rounded-full text-xs font-medium border border-secondary/30 bg-secondary/10 text-secondary hover:bg-secondary/20 transition-colors flex items-center gap-1 whitespace-nowrap"
                title="Create a squad post in Team Finder referencing this event"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Find Team</span>
              </Link>
            )}

            {canManageAttendance && (
                    <DropdownMenuItem
                      onClick={() => onManageAttendance(event)}
                      className="text-xs cursor-pointer gap-2 text-emerald-700 dark:text-emerald-400"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Manage Attendance</span>
                    </DropdownMenuItem>
                  )}

                  {event.isRegistered && !isEnded && event.registrationStatus !== 'attended' && (
                    <DropdownMenuItem
                      onClick={() => onCancelRegistration(event)}
                      className="text-xs text-rose-600 hover:text-rose-700 cursor-pointer gap-2"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel Registration</span>
                    </DropdownMenuItem>
                  )}

                  {canManageThisEvent && (
                    <>
                      <DropdownMenuItem
                        onClick={() => onEdit(event)}
                        className="text-xs cursor-pointer gap-2"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                        <span>Edit Event</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => onDelete(event)}
                        className="text-xs text-rose-600 hover:text-rose-700 cursor-pointer gap-2"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Event</span>
                      </DropdownMenuItem>
                    </>
                  )}

                  {canReport && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => onReport(event)}
                        className="text-xs text-amber-700 cursor-pointer gap-2"
                      >
                        <Flag className="w-3.5 h-3.5 text-amber-600" />
                        <span>Report Event</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Event Title & Club */}
          <div>
            <h3 className="text-base font-bold font-sans text-primary leading-tight">
              {event.title}
            </h3>
            <div className="flex items-center gap-1.5 font-sans text-xs text-secondary font-medium mt-1">
              <Users className="w-3.5 h-3.5" />
              <span>Organized by {event.club}</span>
            </div>
          </div>

          {/* Description with Read More Dialog trigger */}
          {event.description && (
            <div className="space-y-1">
              <p className="text-xs text-on-surface-variant font-sans line-clamp-2 leading-relaxed">
                {event.description}
              </p>
              {event.description.length > 90 && (
                <button
                  type="button"
                  onClick={() => {
                    onRecordView(event.id);
                    onReadMore(event);
                  }}
                  className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center"
                >
                  Read more
                </button>
              )}
            </div>
          )}

          {/* Tags Badges */}
          {event.tags && event.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {event.tags.map((tag) => (
                <span
                  key={tag}
                  className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* Schedule & Venue Details */}
          <div className="p-3 bg-surface-container-low rounded-xl space-y-1.5 border border-surface-container/60 text-xs font-mono">
            <div className="flex items-center gap-2 text-on-surface">
              <Clock className="w-3.5 h-3.5 text-secondary shrink-0" />
              <span className="font-semibold text-primary">{event.time}</span>
            </div>
            <div className="flex items-center gap-2 text-on-surface-variant">
              <MapPin className="w-3.5 h-3.5 text-secondary shrink-0" />
              <span className="truncate">{event.venue}</span>
            </div>
          </div>
        </div>

        {/* Card Footer: Pass code / Status & Action buttons */}
        <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {event.isRegistered ? (
              event.registrationStatus === 'attended' ? (
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-semibold border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>Attended</span>
                </span>
              ) : (
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold border border-emerald-300/60 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>Registered</span>
                </span>
              )
            ) : isEnded ? (
              <span className="font-mono text-[11px] text-on-surface-variant">Event Ended</span>
            ) : (
              <span className="font-mono text-[11px] text-on-surface-variant">
                {event.slotsInfo ||
                  formatEventSlotsInfo(event.registeredCount || 0, event.slotsCapacity).slotsInfo}
              </span>
            )}

            {event.isRegistered && (
              <span className="font-mono text-[10px] text-on-surface-variant hidden sm:inline">
                • Pass: {event.userPassCode || event.passCode}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <PostViewBadge
              targetType="event"
              targetId={event.id}
              targetTitle={event.title}
              stat={viewStat}
            />

            {event.participationType === 'Team' && (
              <Link
                href={`/teams?create=1&event=${encodeURIComponent(event.title)}&sourceType=event&sourceId=${encodeURIComponent(event.id)}`}
                className="px-3 py-1.5 rounded-full text-xs font-medium border border-secondary/30 bg-secondary/10 text-secondary hover:bg-secondary/20 transition-colors flex items-center gap-1 whitespace-nowrap"
                title="Create a squad post in Team Finder referencing this event"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Find Team</span>
              </Link>
            )}

            {canManageAttendance && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onManageAttendance(event)}
                className="rounded-full text-xs h-7 px-3 gap-1 border-primary/20 hover:bg-primary/10 text-primary"
                title="Manage attendee check-in and attendance"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Attendance</span>
              </Button>
            )}

            {event.isRegistered ? (
              <>
                <button
                  type="button"
                  onClick={() => onViewPass && onViewPass(event)}
                  className="px-3.5 py-1.5 bg-primary text-on-primary hover:bg-primary-container rounded-full font-sans text-xs font-medium flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>View Pass</span>
                </button>
                {!isEnded && event.registrationStatus !== 'attended' && (
                  <button
                    type="button"
                    onClick={() => onCancelRegistration(event)}
                    className="px-2 py-1 text-[11px] font-sans text-on-surface-variant hover:text-rose-600 transition-colors"
                    title="Cancel registration"
                  >
                    Cancel
                  </button>
                )}
              </>
            ) : isEnded ? (
              <span className="font-mono text-[11px] px-3 py-1 rounded-full bg-surface-container text-on-surface-variant">
                Completed
              </span>
            ) : (
              <button
                type="button"
                disabled={isRegistering}
                onClick={() => onRegister(event)}
                className="px-3.5 py-1.5 bg-primary text-on-primary hover:bg-primary-container rounded-full font-sans text-xs font-medium flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 whitespace-nowrap"
              >
                {isRegistering ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Ticket className="w-3.5 h-3.5" />
                )}
                <span>{event.isWaitlist ? 'Join Waitlist' : 'Register'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </PostVisibilityTracker>
  );
}
