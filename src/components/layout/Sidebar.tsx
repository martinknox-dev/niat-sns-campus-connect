import React from 'react';
import Link from 'next/link';
import {
  Layers,
  FileCheck2,
  Briefcase,
  Users,
  Archive,
  Compass,
} from 'lucide-react';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: {
    text: string;
    variant: 'secondary' | 'tertiary' | 'neutral';
  };
  isActive?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Home / Circulars',
    href: '#feed',
    icon: Layers,
    isActive: true,
  },
  {
    label: 'Forms & Compliance',
    href: '#forms',
    icon: FileCheck2,
    badge: {
      text: '2 Due',
      variant: 'secondary',
    },
  },
  {
    label: 'Opportunities',
    href: '#opportunities',
    icon: Briefcase,
    badge: {
      text: 'New',
      variant: 'tertiary',
    },
  },
  {
    label: 'Clubs Directory',
    href: '#clubs',
    icon: Users,
    badge: {
      text: '8',
      variant: 'neutral',
    },
  },
  {
    label: 'Showcase & Vault',
    href: '#showcase',
    icon: Archive,
  },
  {
    label: 'Team Finder',
    href: '#teams',
    icon: Compass,
  },
];

export function Sidebar() {
  return (
    <aside className="fixed left-0 top-16 bottom-0 w-72 bg-surface-container-lowest z-30 flex flex-col justify-between py-space-md shadow-[0_1px_8px_rgba(0,0,0,0.02)] border-r border-surface-container">
      <div className="flex flex-col px-3">
        <nav className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            if (item.isActive) {
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  aria-current="page"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 bg-primary text-on-primary font-semibold shadow-xs"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="font-sans text-sm truncate font-medium">{item.label}</span>
                  </div>
                </Link>
              );
            }

            return (
              <Link
                key={item.label}
                href={item.href}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="font-sans text-sm truncate">{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                      item.badge.variant === 'secondary'
                        ? 'bg-amber-100 text-amber-800'
                        : item.badge.variant === 'tertiary'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-surface-container text-secondary'
                    }`}
                  >
                    {item.badge.text}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="my-space-md px-2">
          <div className="h-px bg-surface-container-high" />
        </div>
      </div>
    </aside>
  );
}
