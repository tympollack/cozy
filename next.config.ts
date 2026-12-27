/** @type {import('next').NextConfig} */
// @ts-check
// eslint-disable-next-line @typescript-eslint/no-require-imports -- CJS interop in next.config
const { createNextSecurityHeaders } = require('@digitalcanopy/security/next');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- CJS interop in next.config
const { createSunshadeCspDirectives } = require('@digitalcanopy/security');

const cspDirectives = createSunshadeCspDirectives({
  environment: 'production',
  additionalConnectSrc: ['https://*.sunshade.icu', 'wss://*.sunshade.icu', 'https://*.r2.dev'],
  additionalImgSrc: ['https://*.sunshade.icu', 'https://*.r2.dev'],
});

// next-pwa ships CJS — require() is intentional here.
// It injects a webpack plugin, so we build with --webpack flag.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- next-pwa ships CJS only
const withPWA = require('next-pwa')({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
});

// When running in explicit zero-secret mock mode, provide harmless local placeholders
// so transitive @digitalcanopy/supabase client checks do not throw during prerendering.
if (process.env.NEXT_PUBLIC_COZY_MOCK_MODE === 'true') {
  process.env.NEXT_PUBLIC_SUPABASE_URL =
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://mock-cozy.local.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'mock-anon-key-not-a-secret';
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    '/api/health': ['./package.json', './package-lock.json'],
  },
  async headers() {
    return createNextSecurityHeaders({
      environment: 'production',
      csp: cspDirectives,
      // Keep Report-Only until per-request nonce middleware authorizes Next.js inline bootstrap scripts (TASK-SEC-CSP-ROLLOUT).
      cspReportOnly: true,
      hsts: true,
    });
  },
  transpilePackages: ['@digitalcanopy/ui', '@digitalcanonpy/ui', '@digitalcanopy/supabase'],
  experimental: {
    serverActions: {
      bodySizeLimit: '25mb',
    },
  },
  webpack: (config: any) => {
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      'react-native$': 'react-native-web',
    };
    return config;
  },
  turbopack: {
    resolveAlias: {
      'react-native': 'react-native-web',
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: process.env.NEXT_PUBLIC_R2_PUBLIC_HOSTNAME ?? 'pub-placeholder.r2.dev',
        pathname: '/cozy/**',
      },
    ],
  },
};

module.exports = withPWA(nextConfig);
