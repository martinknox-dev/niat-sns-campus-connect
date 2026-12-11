import React from 'react';
import { CampusImage } from '@/components/shared/CampusImage';
import { NoticeKitStatus } from '@/types';

interface TechnicalPosterProps {
  imageUrl: string;
  badgeText?: string;
  scheduleTitle?: string;
  scheduleDescription?: string;
  kitStatus?: NoticeKitStatus;
}

export function TechnicalPoster({
  imageUrl,
  badgeText = 'LAB-KIT-V2',
  scheduleTitle = 'Session Schedule & Deliverables',
  scheduleDescription = 'Module 1 covers ROS2 Nodes, Topics, and micro-ROS on ESP32. Module 2 integrates LiDAR SLAM navigation on the physical test arena.',
  kitStatus,
}: TechnicalPosterProps) {
  return (
    <div className="w-full bg-surface-container-low rounded-xl overflow-hidden shadow-sm flex flex-col md:flex-row border border-outline-variant/30">
      <div className="md:w-5/12 h-48 md:h-auto md:min-h-[160px] shrink-0 relative bg-surface-container overflow-hidden">
        <CampusImage
          src={imageUrl}
          alt="Technical schematic diagram"
          fill
          sizes="(max-width: 768px) 100vw, 42vw"
          unoptimized
          loaderVariant="gemini"
          className="object-cover"
        />
        <div className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-primary text-on-primary font-mono text-label-code-sm font-semibold">
          {badgeText}
        </div>
      </div>

      <div className="p-space-md flex flex-col justify-between space-y-space-sm md:w-7/12">
        <div className="space-y-1">
          <span className="font-mono text-label-code-sm text-secondary font-semibold uppercase tracking-wider">
            {scheduleTitle}
          </span>
          <p className="font-sans text-body-sm text-on-surface">
            {scheduleDescription}
          </p>
        </div>

        {kitStatus && (
          <div className="grid grid-cols-2 gap-space-xs pt-1 font-mono text-label-code-sm">
            <div className="bg-surface-container-lowest p-2 rounded shadow-xs">
              <span className="text-on-surface-variant block text-xs">Kits Remaining:</span>
              <span className="text-primary font-semibold text-body-md font-sans">
                {String(kitStatus.remaining).padStart(2, '0')} / {kitStatus.total}
              </span>
            </div>
            <div className="bg-surface-container-lowest p-2 rounded shadow-xs">
              <span className="text-on-surface-variant block text-xs">Lab Venue:</span>
              <span className="text-on-surface font-semibold text-body-md font-sans">
                {kitStatus.labVenue}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
