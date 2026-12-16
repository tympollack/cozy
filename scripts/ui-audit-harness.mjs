#!/usr/bin/env node
import http from 'node:http';
import { chromium } from 'playwright';
import { formatAuditReport, parseCliArgs, runPageAuditChecks } from '@digitalcanopy/ui/audit';

const MOCK_SUPABASE_URL = new URL(process.env.COZY_AUDIT_SUPABASE_URL || 'http://127.0.0.1:3999');
const MOCK_SUPABASE_PORT = Number(MOCK_SUPABASE_URL.port || 3999);
const MOCK_AUTH_STORAGE_KEY = `sb-${MOCK_SUPABASE_URL.hostname.split('.')[0]}-auth-token`;
const ACCESS_TOKEN = 'cozy-ui-audit-access-token';
const PROTECTED_ROUTES = new Set(
  (process.env.COZY_UI_AUDIT_PROTECTED_ROUTES || '/groups,/feed')
    .split(',')
    .map((route) => route.trim())
    .filter(Boolean),
);

const auditUser = {
  id: '00000000-0000-4000-8000-000000000001',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'chloe@cozy.test',
  email_confirmed_at: '2026-01-01T00:00:00.000Z',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { display_name: 'Chloe' },
  identities: [],
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

function writeJson(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'access-control-allow-headers': 'authorization,apikey,content-type,x-client-info,accept-profile,content-profile,prefer,range',
    'access-control-expose-headers': 'content-range',
  });
  res.end(JSON.stringify(body));
}

function createAuditSupabaseMock() {
  return http.createServer((req, res) => {
    if (!req.url) {
      writeJson(res, 400, { error: 'missing-url' });
      return;
    }

    if (req.method === 'OPTIONS') {
      writeJson(res, 200, {});
      return;
    }

    const url = new URL(req.url, MOCK_SUPABASE_URL.origin);

    if (url.pathname === '/auth/v1/user') {
      if (req.headers.authorization === `Bearer ${ACCESS_TOKEN}`) {
        writeJson(res, 200, auditUser);
      } else {
        writeJson(res, 401, { error: 'invalid_token', message: 'Invalid audit token' });
      }
      return;
    }

    if (url.pathname === '/auth/v1/token' && req.method === 'POST') {
      writeJson(res, 200, {
        access_token: ACCESS_TOKEN,
        refresh_token: 'cozy-ui-audit-refresh-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: auditUser,
      });
      return;
    }

    if (url.pathname.startsWith('/auth/v1/')) {
      writeJson(res, 200, {});
      return;
    }

    if (url.pathname === '/rest/v1/rpc/fetch_feed') {
      writeJson(res, 200, [
        {
          id: 'audit-dual-post-1',
          user_id: auditUser.id,
          light_img_url: '/images/habitats/cottage.jpg',
          dark_img_url: '/images/interiors/cottage.jpg',
          obfuscated_location_hash: '9q8yy',
          cheer_count: 5,
          has_cheered: false,
          is_toxic: false,
          stickers: [],
          item_pins: [],
          created_at: '2026-12-01T00:00:00.000Z',
          claimed_by_user_id: null,
        },
      ]);
      return;
    }

    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      writeJson(res, 200, []);
      return;
    }

    if (url.pathname.startsWith('/rest/v1/')) {
      const accept = String(req.headers.accept || '');
      writeJson(res, 200, accept.includes('vnd.pgrst.object+json') ? null : []);
      return;
    }

    writeJson(res, 404, { error: 'not_found' });
  });
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(MOCK_SUPABASE_PORT, '127.0.0.1', resolve);
  });
}

async function closeServer(server) {
  await new Promise((resolve) => server.close(resolve));
}

async function launchBrowser(executablePath) {
  if (executablePath) {
    return chromium.launch({ headless: true, executablePath });
  }
  try {
    return await chromium.launch({ headless: true });
  } catch (primaryErr) {
    for (const channel of ['chrome', 'msedge']) {
      try {
        return await chromium.launch({ headless: true, channel });
      } catch {
      }
    }
    throw primaryErr;
  }
}

function buildTargetUrl(baseUrl, route) {
  if (route.startsWith('http://') || route.startsWith('https://')) return route;
  return `${baseUrl.replace(/\/+$/, '')}${route.startsWith('/') ? route : `/${route}`}`;
}

function createSessionCookie(baseUrl) {
  const session = {
    access_token: ACCESS_TOKEN,
    refresh_token: 'cozy-ui-audit-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: auditUser,
  };
  const encoded = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');

  return {
    name: MOCK_AUTH_STORAGE_KEY,
    value: `base64-${encoded}`,
    url: new URL(baseUrl).origin,
    httpOnly: false,
    secure: false,
    sameSite: 'Lax',
  };
}

function normalizePathname(value) {
  const pathname = new URL(value).pathname.replace(/\/+$/, '');
  return pathname || '/';
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    console.log('Usage: node scripts/ui-audit-harness.mjs [--url <url>] [--routes <r1,r2>] [--viewports <specs>] [--timeout <ms>] [--json]');
    return 0;
  }

  const mockServer = createAuditSupabaseMock();
  const startedAt = Date.now();
  await listen(mockServer);

  let browser;
  try {
    browser = await launchBrowser(options.executablePath);
    const results = [];
    const sessionCookie = createSessionCookie(options.url);

    for (const viewport of options.viewports) {
      const isMobile = viewport.width < 768;
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        isMobile,
        hasTouch: isMobile,
      });
      const page = await context.newPage();

      try {
        for (const route of options.routes) {
          const isProtected = PROTECTED_ROUTES.has(route);
          await context.clearCookies();
          if (isProtected) {
            await context.addCookies([sessionCookie]);
          }

          const targetUrl = buildTargetUrl(options.url, route);
          let result = null;

          if (isProtected) {
            const preflightStartedAt = Date.now();
            try {
              await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: options.timeoutMs });
              const finalPath = normalizePathname(page.url());
              const expectedPath = normalizePathname(targetUrl);
              if (finalPath !== expectedPath) {
                result = {
                  route,
                  url: targetUrl,
                  viewport,
                  passed: false,
                  durationMs: Date.now() - preflightStartedAt,
                  violations: [],
                  error: `Protected route assertion failed for ${route}: final URL was ${page.url()}`,
                };
              }
            } catch (error) {
              result = {
                route,
                url: targetUrl,
                viewport,
                passed: false,
                durationMs: Date.now() - preflightStartedAt,
                violations: [],
                error: `Protected route preflight failed for ${route}: ${error instanceof Error ? error.message : String(error)}`,
              };
            }
          }

          if (!result) {
            result = await runPageAuditChecks(page, viewport, route, targetUrl, options.timeoutMs);
          }

          results.push(result);
        }
      } finally {
        await context.close();
      }
    }

    const report = {
      baseUrl: options.url,
      routes: options.routes,
      viewports: options.viewports,
      passed: results.length > 0 && results.every((result) => result.passed),
      totalViolations: results.reduce((sum, result) => sum + result.violations.length + (result.error ? 1 : 0), 0),
      durationMs: Date.now() - startedAt,
      results,
    };

    if (options.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(formatAuditReport(report));
    }
    return report.passed ? 0 : 1;
  } finally {
    if (browser) await browser.close();
    await closeServer(mockServer);
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    console.error(`[cozy-ui-audit] Fatal error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
