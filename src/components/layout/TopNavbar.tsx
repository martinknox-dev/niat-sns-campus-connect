'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Bell, Menu, X } from 'lucide-react';
import { StudentProfile } from '@/types';
import { ThemeToggle } from './ThemeToggle';
import { UserProfileMenu } from './UserProfileMenu';
import { NotificationPanel, InAppNotification } from '../notifications/NotificationPanel';

interface TopNavbarProps {
  student: StudentProfile;
  notifications?: InAppNotification[];
  onMarkAsRead?: (id: string) => void;
  onMarkAllAsRead?: () => void;
  onClearAll?: () => void;
  isMobileNavOpen?: boolean;
  onToggleMobileNav?: () => void;
}

export function TopNavbar({
  student,
  notifications = [],
  onMarkAsRead = () => {},
  onMarkAllAsRead = () => {},
  onClearAll = () => {},
  isMobileNavOpen = false,
  onToggleMobileNav,
}: TopNavbarProps) {
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <header className="fixed top-0 left-0 right-0 h-16 bg-surface-container-lowest z-50 shadow-[0_1px_8px_rgba(0,0,0,0.04)] border-b border-surface-container">
      <div className="h-16 w-full px-3 sm:px-6 flex items-center justify-between gap-2">
        {/* Mobile Menu Trigger + Brand / Logo */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {onToggleMobileNav && (
            <button
              type="button"
              onClick={onToggleMobileNav}
              aria-label={isMobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMobileNavOpen}
              className="lg:hidden w-9 h-9 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors active:scale-95 shrink-0"
            >
              {isMobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}

          <Link
            href="/"
            className="flex items-center gap-2 sm:gap-space-md hover:opacity-90 transition-opacity min-w-0"
          >
            <Image
              alt="NIAT SNSCT Clubs Emblem"
              width={32}
              height={32}
              priority
              className="h-7 sm:h-8 w-auto object-contain shrink-0"
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuANIhyD9HoxCJzlOEHDLhdNVAYTxJ6p1YfxeBwAIgt7nso65_vdKHNwbAY4rcgNTd6HUTZWkTrz_w8ATtAC-S5T5i6hDAZOXPzW_rpJl04mZDGOQpDlMsR9Nwp-yRYupUeGBg85h7CIB7eFwVy7rkGdcXADp5KzETWQ2skXBmYVeAG1lkeFeKJdnu6vKEng8R23QXA5bCCs4lp5FZsgTIjXcbCifJT8CRZnKJFWnJY0"
            />
            <span className="font-sans text-sm sm:text-headline-sm font-semibold text-primary tracking-tight truncate">
              NIAT × SNSCT Clubs
            </span>
          </Link>
        </div>

        {/* Center / Right utilities */}
        <div className="flex items-center gap-1.5 sm:gap-space-md shrink-0">
          <div className="flex items-center gap-0.5 sm:gap-space-xs">
            <ThemeToggle />

            {/* Notification bell button */}
            <button
              aria-label="Notifications"
              type="button"
              onClick={() => setIsNotificationOpen((prev) => !prev)}
              className="relative w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors active:scale-95"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-error text-on-error font-mono text-[10px] font-bold flex items-center justify-center animate-in zoom-in-75">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          </div>

          <div className="hidden sm:block h-6 w-px bg-surface-variant" />

          {/* User Profile dropdown with Name, Roll No, Section pill */}
          <UserProfileMenu student={student} />
        </div>
      </div>

      {/* In-App Notification Slide-out Panel */}
      <NotificationPanel
        isOpen={isNotificationOpen}
        onClose={() => setIsNotificationOpen(false)}
        notifications={notifications}
        onMarkAsRead={onMarkAsRead}
        onMarkAllAsRead={onMarkAllAsRead}
        onClearAll={onClearAll}
      />
    </header>
  );
}
