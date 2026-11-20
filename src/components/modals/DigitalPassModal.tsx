'use client';

import React, { useState, useEffect } from 'react';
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

  const effectivePassCode = pass?.userPassCode || pass?.passCode || 'SNSCT-PASS-001';
  const isAttended = pass?.registrationStatus === 'attended';

  // Generate crisp QR code whenever pass changes
  useEffect(() => {
    if (!pass || !isOpen) return;

    QRCode.toDataURL(effectivePassCode, {
      width: 200,
      margin: 1,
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
      <DialogContent className="max-w-sm w-full p-0 overflow-hidden bg-surface-container-lowest rounded-3xl shadow-2xl border-none">
        {/* Modal Top Brand Header */}
        <div className="bg-primary text-on-primary p-space-md flex items-center justify-between">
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

            {/* Scannable QR Code & Barcode Container */}
            <div className="bg-surface-container-low p-4 rounded-2xl flex flex-col items-center justify-center border border-surface-container space-y-2">
              {/* Real High-Contrast QR Code */}
              {qrDataUrl ? (
                <div className="bg-white p-2 rounded-xl shadow-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrDataUrl}
                    alt={`QR Pass for ${effectivePassCode}`}
                    className="w-32 h-32 object-contain"
                  />
                </div>
              ) : (
                <div className="w-32 h-32 bg-white/50 rounded-xl flex items-center justify-center">
                  <QrCode className="w-8 h-8 text-on-surface-variant animate-pulse" />
                </div>
              )}

              {/* Barcode code & simulated bars */}
              <div className="flex flex-col items-center pt-1 space-y-0.5">
                <svg
                  className="w-32 h-6 text-on-surface"
                  fill="currentColor"
                  viewBox="0 0 100 24"
                >
                  <rect height="24" width="2" x="0" y="0" />
                  <rect height="24" width="1" x="4" y="0" />
                  <rect height="24" width="3" x="7" y="0" />
                  <rect height="24" width="1" x="12" y="0" />
                  <rect height="24" width="4" x="15" y="0" />
                  <rect height="24" width="2" x="21" y="0" />
                  <rect height="24" width="1" x="25" y="0" />
                  <rect height="24" width="3" x="28" y="0" />
                  <rect height="24" width="2" x="33" y="0" />
                  <rect height="24" width="4" x="37" y="0" />
                  <rect height="24" width="1" x="43" y="0" />
                  <rect height="24" width="3" x="46" y="0" />
                  <rect height="24" width="2" x="51" y="0" />
                  <rect height="24" width="4" x="55" y="0" />
                  <rect height="24" width="1" x="61" y="0" />
                  <rect height="24" width="2" x="64" y="0" />
                  <rect height="24" width="3" x="68" y="0" />
                  <rect height="24" width="1" x="73" y="0" />
                  <rect height="24" width="4" x="76" y="0" />
                  <rect height="24" width="2" x="82" y="0" />
                  <rect height="24" width="3" x="86" y="0" />
                  <rect height="24" width="1" x="91" y="0" />
                  <rect height="24" width="2" x="94" y="0" />
                  <rect height="24" width="1" x="98" y="0" />
                </svg>
                <span className="font-mono text-label-code-sm text-[11px] tracking-widest text-on-surface font-bold">
                  {effectivePassCode}
                </span>
                <span className="font-sans text-[10px] text-on-surface-variant">
                  Hold up to scanner camera for instant check-in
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
