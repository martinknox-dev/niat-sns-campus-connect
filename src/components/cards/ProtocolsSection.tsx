import React from 'react';
import { ListChecks } from 'lucide-react';
import { NoticeProtocols } from '@/types';

interface ProtocolsSectionProps {
  protocols: NoticeProtocols;
}

export function ProtocolsSection({ protocols }: ProtocolsSectionProps) {
  return (
    <div className="bg-surface-container-low rounded-lg p-space-md space-y-space-xs font-sans text-body-sm border border-surface-container">
      <div className="flex items-center gap-2 font-mono text-label-code text-primary font-semibold">
        <ListChecks className="w-4 h-4 text-primary" />
        <span>Session Specification &amp; Protocols</span>
      </div>
      <ul className="space-y-1 text-on-surface-variant pl-6 list-disc marker:text-secondary">
        {protocols.venueCheckIn && (
          <li>
            <strong className="text-on-surface font-medium">Venue &amp; Check-in: </strong>
            {protocols.venueCheckIn}
          </li>
        )}
        {protocols.teamLimits && (
          <li>
            <strong className="text-on-surface font-medium">Team Limits: </strong>
            {protocols.teamLimits}
          </li>
        )}
        {protocols.hardwareRequisites && (
          <li>
            <strong className="text-on-surface font-medium">Hardware Requisites: </strong>
            {protocols.hardwareRequisites}
          </li>
        )}
      </ul>
    </div>
  );
}
