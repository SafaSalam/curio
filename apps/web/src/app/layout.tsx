import Script from 'next/script';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { ErrorBoundary } from '@curio/ui';
import { CurioProvider } from '@/lib/curio';
import { SiteFooter, SiteHeader } from '@/components/SiteHeader';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: { default: 'Curio — two surprising lessons a day', template: '%s · Curio' },
  description:
    'A daily learning companion: one morning and one evening reading, chosen at random from history to physics to linguistics.',
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FBF5EC' },
    { media: '(prefers-color-scheme: dark)', color: '#12100D' },
  ],
};

// Applies the saved theme before first paint (static script, no user content).
const themeScript = `try{var t=localStorage.getItem('curio.theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <Script id="curio-theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
      </head>
      <body className="curio">
        <CurioProvider>
          <SiteHeader />
          <ErrorBoundary>
            <main id="main" tabIndex={-1} className="outline-none">
              {children}
            </main>
          </ErrorBoundary>
          <SiteFooter />
        </CurioProvider>
      </body>
    </html>
  );
}
