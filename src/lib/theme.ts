export type ThemeMode = 'system' | 'dark' | 'light';

function resolveIsDarkTheme(
  theme?: string | null,
  prefersDark?: boolean
): boolean {
  const systemDark =
    prefersDark ??
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  return (
    theme === 'dark' ||
    ((!theme || theme === 'system') && systemDark)
  );
}

export function applyThemeClass(
  theme?: string | null,
  options?: { animate?: boolean }
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  let resolvedTheme = theme;
  if (resolvedTheme === undefined) {
    try {
      resolvedTheme = localStorage.getItem('theme');
    } catch {
      resolvedTheme = null;
    }
  }

  const isDark = resolveIsDarkTheme(resolvedTheme);
  const root = document.documentElement;

  if (options?.animate) {
    root.classList.add('transition-theme');
  }

  root.classList.toggle('dark', isDark);

  if (options?.animate) {
    window.setTimeout(() => {
      root.classList.remove('transition-theme');
    }, 400);
  }

  return isDark;
}
