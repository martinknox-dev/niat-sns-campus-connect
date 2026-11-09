'use client';

import React from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { StudentProfile } from '@/types';
import { ThemeToggle } from './ThemeToggle';
import { UserProfileMenu } from './UserProfileMenu';

interface TopNavbarProps {
  student: StudentProfile;
}

export function TopNavbar({ student }: TopNavbarProps) {
  return (
    <header className="fixed top-0 left-0 right-0 h-16 bg-surface-container-lowest z-40 shadow-[0_1px_8px_rgba(0,0,0,0.04)] border-b border-surface-container">
      <div className="h-16 w-full px-gutter-lg flex items-center justify-between">
        {/* Brand / Logo */}
        <Link
          href="/"
          className="flex items-center gap-space-md hover:opacity-90 transition-opacity"
        >
          <img
            alt="NIAT SNSCT Clubs Emblem"
            className="h-8 w-auto object-contain"
            src="https://lh3.googleusercontent.com/aida-public/AB6AXuANIhyD9HoxCJzlOEHDLhdNVAYTxJ6p1YfxeBwAIgt7nso65_vdKHNwbAY4rcgNTd6HUTZWkTrz_w8ATtAC-S5T5i6hDAZOXPzW_rpJl04mZDGOQpDlMsR9Nwp-yRYupUeGBg85h7CIB7eFwVy7rkGdcXADp5KzETWQ2skXBmYVeAG1lkeFeKJdnu6vKEng8R23QXA5bCCs4lp5FZsgTIjXcbCifJT8CRZnKJFWnJY0"
          />
          <div className="flex items-center gap-space-sm">
            <span className="font-sans text-headline-sm font-semibold text-primary tracking-tight">
              NIAT × SNSCT Clubs
            </span>
          </div>
        </Link>

        {/* Center / Right utilities */}
        <div className="flex items-center gap-space-md">
          <div className="flex items-center gap-space-xs">
            <ThemeToggle />

            {/* Notification bell */}
            <button
              aria-label="Notifications"
              type="button"
              className="relative w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-error text-on-error font-mono text-[10px] font-bold flex items-center justify-center">
                3
              </span>
            </button>
          </div>

          <div className="h-6 w-px bg-surface-variant" />

          {/* User Profile dropdown with Name, Roll No, Section pill */}
          <UserProfileMenu student={student} />
        </div>
      </div>
    </header>
  );
}
