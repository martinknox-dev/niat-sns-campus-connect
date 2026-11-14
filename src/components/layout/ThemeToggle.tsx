'use client';

import React, { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const syncTheme = () => {
      const storedTheme = localStorage.getItem('theme');
      const prefersDark = mediaQuery.matches;
      const shouldBeDark = storedTheme === 'dark' || (!storedTheme && prefersDark) || (storedTheme === 'system' && prefersDark);
      setIsDark(shouldBeDark);
      if (shouldBeDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    };

    syncTheme();
    mediaQuery.addEventListener('change', syncTheme);
    return () => mediaQuery.removeEventListener('change', syncTheme);
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);

    // Apply temporary transition helper for silky smooth animation
    document.documentElement.classList.add('transition-theme');

    if (nextDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }

    setTimeout(() => {
      document.documentElement.classList.remove('transition-theme');
    }, 400);
  };

  if (!mounted) {
    return (
      <div className="w-9 h-9 rounded-xl border border-surface-container bg-surface-container-low" />
    );
  }

  return (
    <button
      type="button"
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggleTheme}
      className="relative w-9 h-9 rounded-xl flex items-center justify-center border border-surface-container bg-surface-container-lowest hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-all duration-300 shadow-2xs active:scale-90 overflow-hidden group"
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
    >
      {/* Sun Icon (Light Mode) */}
      <Sun
        className={`w-4 h-4 text-amber-500 absolute inset-0 m-auto transition-all duration-500 transform ${
          isDark
            ? '-rotate-90 scale-0 opacity-0'
            : 'rotate-0 scale-100 opacity-100 group-hover:rotate-45'
        }`}
      />

      {/* Moon Icon (Dark Mode) */}
      <Moon
        className={`w-4 h-4 text-blue-400 absolute inset-0 m-auto transition-all duration-500 transform ${
          isDark
            ? 'rotate-0 scale-100 opacity-100 group-hover:-rotate-12'
            : 'rotate-90 scale-0 opacity-0'
        }`}
      />
    </button>
  );
}
