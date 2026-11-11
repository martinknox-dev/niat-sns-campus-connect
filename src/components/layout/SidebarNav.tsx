'use client';

import React from 'react';
import {
  Layers,
  FileCheck2,
  CalendarDays,
  Briefcase,
  Users,
  Archive,
  Compass,
  UserCheck,
  Building2,
  ScrollText,
} from 'lucide-react';
import { DashboardView } from '@/types';
import { useAuth } from '@/context/AuthContext';

interface SidebarNavProps {
  currentView: DashboardView;
  onSelectView: (view: DashboardView) => void;
  pendingFormsCount: number;
}

export function SidebarNav({
  currentView,
  onSelectView,
  pendingFormsCount,
}: SidebarNavProps) {
  const { isDeveloper } = useAuth();
  return (
    <aside className="fixed left-0 top-16 bottom-0 w-72 bg-surface-container-lowest z-30 flex flex-col justify-between py-space-md shadow-[0_1px_8px_rgba(0,0,0,0.02)] border-r border-surface-container">
      <div className="flex flex-col px-3">
        <nav className="space-y-1.5">
          {/* 1. Home / Circulars */}
          <button
            type="button"
            onClick={() => onSelectView('feed')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
              currentView === 'feed'
                ? 'bg-primary text-on-primary font-semibold shadow-xs'
                : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
              <Layers className="w-5 h-5 shrink-0" />
              <span className="font-sans text-sm truncate">Home / Circulars</span>
            </div>
          </button>

          {/* 2. Forms & Compliance with non-overlapping dynamic badge */}
          <button
            type="button"
            onClick={() => onSelectView('forms')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
              currentView === 'forms'
                ? 'bg-primary text-on-primary font-semibold shadow-xs'
                : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
              <FileCheck2 className="w-5 h-5 shrink-0" />
              <span className="font-sans text-sm truncate font-medium">Forms &amp; Compliance</span>
            </div>
            {pendingFormsCount > 0 ? (
              <span
                className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap transition-colors ${
                  currentView === 'forms'
                    ? 'bg-white text-primary'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {pendingFormsCount} Due
              </span>
            ) : (
              <span
                className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                  currentView === 'forms'
                    ? 'bg-white text-primary'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                All Done
              </span>
            )}
          </button>

          {/* Events */}
          <button
            type="button"
            onClick={() => onSelectView('events')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
              currentView === 'events'
                ? 'bg-primary text-on-primary font-semibold shadow-xs'
                : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
              <CalendarDays className="w-5 h-5 shrink-0" />
              <span className="font-sans text-sm truncate font-medium">Events</span>
            </div>
            <span
              className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                currentView === 'events'
                  ? 'bg-white text-primary'
                  : 'bg-surface-container text-secondary'
              }`}
            >
              Active
            </span>
          </button>

          {/* 3. Opportunities */}
          <button
            type="button"
            onClick={() => onSelectView('opportunities')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
              currentView === 'opportunities'
                ? 'bg-primary text-on-primary font-semibold shadow-xs'
                : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
              <Briefcase className="w-5 h-5 shrink-0" />
              <span className="font-sans text-sm truncate font-medium">Opportunities</span>
            </div>
            <span
              className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                currentView === 'opportunities'
                  ? 'bg-white text-primary'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              New
            </span>
          </button>

          {/* 4. Clubs Directory */}
          <button
            type="button"
            onClick={() => onSelectView('clubs')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
              currentView === 'clubs'
                ? 'bg-primary text-on-primary font-semibold shadow-xs'
                : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
              <Users className="w-5 h-5 shrink-0" />
              <span className="font-sans text-sm truncate font-medium">Clubs Directory</span>
            </div>
            <span
              className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                currentView === 'clubs'
                  ? 'bg-white text-primary'
                  : 'bg-surface-container text-secondary'
              }`}
            >
              8
            </span>
          </button>

          {/* 5. Showcase & Vault */}
          <button
            type="button"
            onClick={() => onSelectView('vault')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
              currentView === 'vault'
                ? 'bg-primary text-on-primary font-semibold shadow-xs'
                : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Archive className="w-5 h-5 shrink-0" />
              <span className="font-sans text-sm truncate font-medium">Showcase &amp; Vault</span>
            </div>
          </button>

          {/* 6. Team Finder */}
          <button
            type="button"
            onClick={() => onSelectView('teams')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
              currentView === 'teams'
                ? 'bg-primary text-on-primary font-semibold shadow-xs'
                : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Compass className="w-5 h-5 shrink-0" />
              <span className="font-sans text-sm truncate font-medium">Team Finder</span>
            </div>
          </button>
        </nav>

        {/* Developer Portal Section */}
        {isDeveloper && (
          <div className="mt-4 pt-3 border-t border-surface-container">
            <span className="px-3.5 pb-2 block font-mono text-[10px] font-bold text-primary tracking-wider uppercase">
              Developer Portal
            </span>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => onSelectView('dev-accounts')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                  currentView === 'dev-accounts'
                    ? 'bg-primary text-on-primary font-semibold shadow-xs'
                    : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <UserCheck className="w-5 h-5 shrink-0" />
                  <span className="font-sans text-sm truncate font-medium">Account Management</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectView('dev-clubs')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                  currentView === 'dev-clubs'
                    ? 'bg-primary text-on-primary font-semibold shadow-xs'
                    : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <Building2 className="w-5 h-5 shrink-0" />
                  <span className="font-sans text-sm truncate font-medium">Club Management</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectView('dev-logs')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                  currentView === 'dev-logs'
                    ? 'bg-primary text-on-primary font-semibold shadow-xs'
                    : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <ScrollText className="w-5 h-5 shrink-0" />
                  <span className="font-sans text-sm truncate font-medium">System Audit Logs</span>
                </div>
              </button>
            </div>
          </div>
        )}

        <div className="my-space-md px-2">
          <div className="h-px bg-surface-container-high" />
        </div>
      </div>
    </aside>
  );
}
