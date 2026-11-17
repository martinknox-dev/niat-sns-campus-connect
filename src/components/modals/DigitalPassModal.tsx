'use client';

import React from 'react';
import { BadgeCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog';
import { EventPass } from '@/types';

interface DigitalPassModalProps {
  pass: EventPass | null;
  isOpen: boolean;
  onClose: () => void;
}

export function DigitalPassModal({
  pass,
  isOpen,
  onClose,
}: DigitalPassModalProps) {
  if (!pass) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm w-full p-0 overflow-hidden bg-surface-container-lowest rounded-3xl shadow-2xl border-none">
        {/* Modal Top Brand Header */}
        <div className="bg-primary text-on-primary p-space-md flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BadgeCheck className="w-5 h-5 text-secondary-container" />
            <DialogTitle className="font-sans text-headline-sm text-on-primary font-semibold">
              Digital Entry Pass
            </DialogTitle>
          </div>
        </div>

        {/* Modal Content */}
        <div className="p-space-lg space-y-space-md">
          <div className="border-b border-dashed border-outline-variant pb-space-md space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-label-code-sm text-secondary font-bold uppercase tracking-wider block">
                {pass.club}
              </span>
              {pass.participationType && (
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-medium">
                  {pass.participationType}
                </span>
              )}
            </div>
            <h3 className="font-sans text-headline-md text-on-surface font-semibold leading-tight">
              {pass.title}
            </h3>
            <div className="pt-2 flex items-center justify-between font-sans text-body-sm text-on-surface-variant">
              <span>{pass.time}</span>
              <span className="font-semibold text-primary">{pass.venue}</span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="font-mono text-label-code-sm text-on-surface-variant block">
                Attendee:
              </span>
              <span className="font-sans text-label-md text-on-surface font-semibold block">
                {pass.attendeeName}
              </span>
              <span className="font-mono text-label-code-sm text-secondary block">
                {pass.attendeeRollNo} ({pass.attendeeSection})
              </span>
            </div>

            {/* Barcode SVG representation */}
            <div className="bg-surface-container-low p-2 rounded-xl flex flex-col items-center border border-surface-container">
              <svg
                className="w-24 h-8 text-on-surface"
                fill="currentColor"
                viewBox="0 0 100 30"
              >
                <rect height="30" width="3" x="0" y="0" />
                <rect height="30" width="2" x="5" y="0" />
                <rect height="30" width="5" x="9" y="0" />
                <rect height="30" width="1" x="16" y="0" />
                <rect height="30" width="4" x="20" y="0" />
                <rect height="30" width="2" x="26" y="0" />
                <rect height="30" width="3" x="30" y="0" />
                <rect height="30" width="6" x="35" y="0" />
                <rect height="30" width="1" x="43" y="0" />
                <rect height="30" width="4" x="46" y="0" />
                <rect height="30" width="2" x="52" y="0" />
                <rect height="30" width="5" x="56" y="0" />
                <rect height="30" width="3" x="63" y="0" />
                <rect height="30" width="2" x="68" y="0" />
                <rect height="30" width="4" x="72" y="0" />
                <rect height="30" width="1" x="78" y="0" />
                <rect height="30" width="6" x="81" y="0" />
                <rect height="30" width="2" x="89" y="0" />
                <rect height="30" width="3" x="93" y="0" />
              </svg>
              <span className="font-mono text-label-code-sm text-[10px] mt-0.5 tracking-widest text-on-surface-variant font-semibold">
                {pass.passCode}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 bg-primary text-on-primary font-sans text-label-md rounded-full hover:bg-primary-container transition-all font-medium shadow-sm active:scale-98 whitespace-nowrap"
          >
            Confirm &amp; Save Pass to Wallet
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
