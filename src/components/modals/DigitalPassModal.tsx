'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { BadgeCheck, CheckCircle2, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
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
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const effectivePassCode = pass?.userPassCode || pass?.passCode || '';
  const isAttended = pass?.registrationStatus === 'attended';

  // Generate crisp event-bound QR code whenever pass changes
  useEffect(() => {
    if (!pass || !isOpen || !effectivePassCode) {
      setQrDataUrl('');
      return;
    }

    const eventBoundPayload = JSON.stringify({
      v: 2,
      eventId: pass.id,
      passCode: effectivePassCode,
    });

    QRCode.toDataURL(eventBoundPayload, {
      width: 260,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('Failed to generate QR code:', err));
  }, [pass, effectivePassCode, isOpen]);

  if (!pass) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm w-full p-0 gap-0 overflow-hidden bg-surface-container-lowest rounded-3xl shadow-2xl border border-outline-variant/40 [&>button:last-child]:top-3.5 [&>button:last-child]:right-3.5 [&>button:last-child]:text-white/90 [&>button:last-child]:hover:text-white [&>button:last-child]:hover:bg-white/15">
        {/* Modal Top Brand Header */}
        <div className="bg-primary text-on-primary p-space-md pr-12 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BadgeCheck className="w-5 h-5 text-secondary-container" />
            <DialogTitle className="font-sans text-headline-sm text-on-primary font-semibold">
              Digital Entry Pass
            </DialogTitle>
          </div>
          {isAttended && (
            <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-300" />
              Verified
            </span>
          )}
        </div>

        {/* Modal Content */}
        <div className="p-space-lg space-y-space-md">
          {/* Event Context Header */}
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

          {/* Attendee Info & Pass Visuals */}
          <div className="space-y-3">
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

              {/* Verified Stamp if Attended */}
              {isAttended && (
                <div className="px-2.5 py-1 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-mono font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>CHECKED IN</span>
                </div>
              )}
            </div>

            {/* Scannable QR Code Container */}
            <div className="bg-surface-container-low p-4 rounded-2xl flex flex-col items-center justify-center border border-surface-container space-y-2.5">
              {/* High-Contrast QR Code */}
              {qrDataUrl ? (
                <div className="bg-white p-3 rounded-2xl shadow-xs">
                  <Image
                    src={qrDataUrl}
                    alt={`QR Pass for ${effectivePassCode}`}
                    width={144}
                    height={144}
                    unoptimized
                    className="w-36 h-36 object-contain"
                  />
                </div>
              ) : (
                <div className="w-40 h-40 bg-white/50 rounded-2xl flex items-center justify-center">
                  <QrCode className="w-8 h-8 text-on-surface-variant animate-pulse" />
                </div>
              )}

              <div className="flex flex-col items-center space-y-0.5 text-center">
                <span className="font-mono text-label-code-sm text-[11px] tracking-widest text-on-surface font-bold">
                  {effectivePassCode}
                </span>
                <span className="font-sans text-[10px] text-on-surface-variant">
                  Show this QR code to scanner for instant check-in
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 bg-primary text-on-primary font-sans text-label-md rounded-full hover:bg-primary-container transition-all font-medium shadow-sm active:scale-98 whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
