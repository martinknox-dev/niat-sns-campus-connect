'use client';

import React from 'react';
import Link from 'next/link';
import { Clock, Eye, Loader2, MapPin, Ticket, User, UserCheck, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { isEventEnded } from '@/lib/dateUtils';
import type { EventPass } from '@/types';

interface EventDetailsDialogProps {
  event: EventPass | null;
  onClose: () => void;
  canManageAttendance: boolean;
  registeringEventId: string | null;
  onManageAttendance: (event: EventPass) => void;
  onCancelRegistration: (event: EventPass) => void;
  onViewPass?: (event: EventPass) => void;
  onRegister: (event: EventPass) => Promise<void>;
}

export function EventDetailsDialog({
  event,
  onClose,
  canManageAttendance,
  registeringEventId,
  onManageAttendance,
  onCancelRegistration,
  onViewPass,
  onRegister,
}: EventDetailsDialogProps) {
  return (
    <Dialog open={Boolean(event)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
        {event && (
          <>
            <DialogHeader>
              <div className="flex items-center gap-1.5 flex-wrap pb-1">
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
                {isEventEnded(event) && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 font-semibold border border-rose-300 dark:border-rose-800">
                    Ended
                  </span>
                )}
                {event.slotsInfo && (
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-medium">
                    {event.slotsInfo}
                  </span>
                )}
              </div>
              <DialogTitle className="text-xl font-bold font-sans text-primary leading-tight">
                {event.title}
              </DialogTitle>
              <DialogDescription className="text-xs text-secondary font-medium">
                Organized by {event.club}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="p-3 bg-surface-container-low rounded-xl space-y-2 border border-surface-container/60 font-mono">
                <div className="flex items-center gap-2 text-on-surface">
                  <Clock className="w-4 h-4 text-secondary shrink-0" />
                  <span className="font-semibold text-primary">{event.time}</span>
                </div>
                <div className="flex items-center gap-2 text-on-surface-variant">
                  <MapPin className="w-4 h-4 text-secondary shrink-0" />
                  <span>{event.venue}</span>
                </div>
              </div>

              {event.tags && event.tags.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-on-surface">Tags</span>
                  <div className="flex flex-wrap gap-1.5">
                    {event.tags.map((tag) => (
                      <span
                        key={tag}
                        className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-surface-container text-primary font-medium"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-on-surface">
                  Event Description &amp; Agenda
                </span>
                <div className="p-3.5 bg-surface-container-low border border-surface-container rounded-xl font-sans text-xs text-on-surface leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto">
                  {event.description || 'No description provided.'}
                </div>
              </div>

              <div className="text-[11px] text-on-surface-variant font-mono">
                Pass Reference Code:{' '}
                <span className="font-semibold text-primary">{event.passCode}</span>
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2 flex-wrap">
              <Button type="button" variant="outline" onClick={onClose} className="rounded-xl text-xs">
                Close
              </Button>

              {event.participationType === 'Team' && (
                <Button
                  asChild
                  variant="outline"
                  className="rounded-xl text-xs gap-1.5 border-secondary/30 text-secondary hover:bg-secondary/10"
                >
                  <Link
                    href={`/teams?create=1&event=${encodeURIComponent(event.title)}&sourceType=event&sourceId=${encodeURIComponent(event.id)}`}
                    onClick={onClose}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Find / Create Team</span>
                  </Link>
                </Button>
              )}

              {canManageAttendance && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    onClose();
                    onManageAttendance(event);
                  }}
                  className="rounded-xl text-xs gap-1.5 border-primary/20 text-primary hover:bg-primary/10"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Manage Attendance</span>
                </Button>
              )}

              {event.isRegistered ? (
                <>
                  {!isEventEnded(event) && event.registrationStatus !== 'attended' && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        onClose();
                        onCancelRegistration(event);
                      }}
                      className="rounded-xl text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                    >
                      Cancel Registration
                    </Button>
                  )}

                  {onViewPass && (
                    <Button
                      type="button"
                      onClick={() => {
                        onClose();
                        onViewPass(event);
                      }}
                      className="rounded-xl bg-primary text-on-primary text-xs flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Digital Pass</span>
                    </Button>
                  )}
                </>
              ) : !isEventEnded(event) ? (
                <Button
                  type="button"
                  disabled={registeringEventId === event.id}
                  onClick={async () => {
                    onClose();
                    await onRegister(event);
                  }}
                  className="rounded-xl bg-primary text-on-primary text-xs flex items-center gap-1.5"
                >
                  {registeringEventId === event.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Ticket className="w-3.5 h-3.5" />
                  )}
                  <span>{event.isWaitlist ? 'Join Waitlist' : 'Register for Event'}</span>
                </Button>
              ) : null}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
