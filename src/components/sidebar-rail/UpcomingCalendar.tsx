'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarCheck2, Eye, ChevronRight } from 'lucide-react';
import { EventPass } from '@/types';
import { isEventEnded } from '@/lib/dateUtils';

interface UpcomingCalendarProps {
  events: EventPass[];
  onViewPass?: (pass: EventPass) => void;
}

export function UpcomingCalendar({ events, onViewPass }: UpcomingCalendarProps) {
  // Only display events that have NOT ended
  const activeUpcoming = (events || []).filter((e) => !isEventEnded(e));

  // If upcoming calendar has nothing to show, do not render it
  if (activeUpcoming.length === 0) {
    return null;
  }

  return (
    <div className="bg-surface-container-lowest rounded-2xl shadow-sm p-space-md space-y-space-md border border-surface-container">
      {/* Header with animated expand pill */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-space-xs">
          <CalendarCheck2 className="w-5 h-5 text-secondary" />
          <h3 className="font-sans text-headline-sm text-primary font-semibold">
            Upcoming Calendar
          </h3>
        </div>

        <Link
          href="/events"
          className="group font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-surface-container hover:bg-surface-container-high text-secondary hover:text-primary transition-all flex items-center gap-0.5 cursor-pointer"
          title="View all upcoming events"
        >
          <span>{activeUpcoming.length} Events</span>
          <ChevronRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
        </Link>
      </div>

      {/* Events List */}
      <div className="space-y-space-sm">
        {activeUpcoming.map((event) => (
          <div
            key={event.id}
            className="p-space-sm bg-surface-container-low rounded-xl space-y-space-xs border border-outline-variant/40"
          >
            <div className="flex items-start justify-between gap-space-xs">
              <div>
                <span className="font-mono text-label-code-sm text-secondary font-semibold">
                  {event.time}
                </span>
                <h4 className="font-sans text-label-lg text-on-surface font-semibold leading-tight mt-0.5">
                  {event.title}
                </h4>
                <span className="font-sans text-body-sm text-on-surface-variant block mt-0.5">
                  {event.club} • {event.venue}
                </span>
              </div>

              {event.slotsInfo && (
                <span
                  className={`font-mono text-label-code-sm px-2 py-0.5 rounded-full shrink-0 font-medium ${
                    event.slotsInfo === 'Waitlist'
                      ? 'bg-surface-container-high text-secondary'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {event.slotsInfo}
                </span>
              )}
            </div>

            <div className="pt-1 flex items-center justify-between gap-2">
              <span className="font-mono text-label-code-sm text-secondary font-medium truncate">
                {event.isRegistered
                  ? event.registrationStatus === 'attended'
                    ? 'Verified Attended'
                    : 'Registered'
                  : event.entryType && event.participationType
                    ? `${event.entryType} • ${event.participationType}`
                    : event.entryType || event.participationType || ''}
              </span>
              {event.isRegistered ? (
                <button
                  type="button"
                  onClick={() => onViewPass && onViewPass(event)}
                  className="px-3 py-1 bg-primary text-on-primary rounded-full font-sans text-xs hover:bg-primary-container transition-all flex items-center gap-1 font-medium shadow-xs active:scale-95 whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Pass</span>
                </button>
              ) : (
                <Link
                  href={`/events#event-${event.id}`}
                  className="px-3 py-1 bg-primary text-on-primary rounded-full font-sans text-xs hover:bg-primary-container transition-all flex items-center gap-1 font-medium shadow-xs active:scale-95 whitespace-nowrap"
                >
                  <span>Register</span>
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
