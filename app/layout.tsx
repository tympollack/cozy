import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { ThemeProvider } from '@/components/ThemeProvider';
import { OnboardingCarousel } from '@/components/OnboardingCarousel';
import { AuthListener } from '@/components/AuthListener';
import { CozyTelemetryProvider } from '@/components/CozyTelemetryProvider';
import { CadenceOfframpWrapper } from '@/components/CadenceOfframpWrapper';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://cozy-stag.sunshade.icu';

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: 'Cozy — Share Your Space',
    template: '%s | Cozy',
  },
  description:
    'A positivity-only community where you share Light & Dark photos of your living spaces and pool points with your group.',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [
      { url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Cozy',
  },
  openGraph: {
    title: 'Cozy — Share Your Space',
    description: 'Gamified therapeutic cleaning and home sharing.',
    url: APP_URL,
    siteName: 'Cozy App',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/api/og',
        width: 1200,
        height: 630,
        alt: 'Cozy — Share Your Space',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Cozy — Share Your Space',
    description: 'Gamified therapeutic cleaning and home sharing.',
    images: ['/api/og'],
  },
};

export const viewport: Viewport = {
  themeColor: '#e8a87c',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[var(--cozy-bg-app)] text-[var(--cozy-text-primary)] transition-colors duration-300">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <CozyTelemetryProvider>
            <CadenceOfframpWrapper>
              <AuthListener />
              <Navbar />
              <main data-app-scroll-container className="flex-1 min-h-0 flex flex-col relative overflow-y-auto w-full pt-14">{children}</main>
              <OnboardingCarousel />
            </CadenceOfframpWrapper>
          </CozyTelemetryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
