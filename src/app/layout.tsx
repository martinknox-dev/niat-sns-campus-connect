import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { CampusAppShell } from '@/components/dashboard/CampusAppShell';
import { FormKeyboardNavigation } from '@/components/providers/FormKeyboardNavigation';
import { Toaster } from '@/components/ui/sonner';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'NIAT × SNSCT Clubs & Compliance Portal',
  description: 'Official student community, notices, circulars, and compliance dashboard for NIAT × SNSCT Clubs.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function() {
              try {
                var stored = localStorage.getItem('theme');
                var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                if (stored === 'dark' || (!stored && prefersDark) || (stored === 'system' && prefersDark)) {
                  document.documentElement.classList.add('dark');
                } else if (stored === 'light') {
                  document.documentElement.classList.remove('dark');
                } else if (prefersDark) {
                  document.documentElement.classList.add('dark');
                }
                var spotlightRaw = localStorage.getItem('campus_spotlight_user_prefs_v1');
                if (spotlightRaw) {
                  var spotlightPrefs = JSON.parse(spotlightRaw);
                  if (spotlightPrefs && spotlightPrefs.enabled === false) {
                    document.documentElement.dataset.spotlightOff = '1';
                  }
                }
              } catch (e) {}
            })();`,
          }}
        />
      </head>
      <body className="bg-surface font-sans text-on-surface antialiased overflow-x-hidden">
        <AuthProvider>
          <FormKeyboardNavigation />
          <CampusAppShell>
            {children}
          </CampusAppShell>
          <Toaster position="bottom-right" closeButton={false} />
        </AuthProvider>
      </body>
    </html>
  );
}
