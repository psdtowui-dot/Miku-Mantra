import { NextResponse } from 'next/server';

const SESSION_COOKIE = 'mikumantra_session';

/**
 * Generate a fresh 128-bit cryptographically secure base64 nonce per request.
 */
function generateNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Build a nonce-based Content-Security-Policy supporting Next.js, GTM, GA4,
 * Google Tag Assistant, Google Sign-In, and Razorpay without global unsafe-inline/unsafe-eval.
 */
function buildCspHeader(nonce) {
  const isDev = process.env.NODE_ENV === 'development';
  const hasGoogleAds = Boolean((process.env.NEXT_PUBLIC_GOOGLE_ADS_ID || '').trim());

  const googleAdsScriptDomains = hasGoogleAds
    ? [
        'https://www.googleadservices.com',
        'https://googleads.g.doubleclick.net',
        'https://pagead2.googlesyndication.com',
        'https://ad.doubleclick.net',
      ]
    : [];

  const googleAdsConnectDomains = hasGoogleAds
    ? [
        'https://www.googleadservices.com',
        'https://googleads.g.doubleclick.net',
        'https://pagead2.googlesyndication.com',
        'https://ad.doubleclick.net',
      ]
    : [];

  const googleAdsFrameDomains = hasGoogleAds
    ? [
        'https://www.googleadservices.com',
        'https://googleads.g.doubleclick.net',
        'https://pagead2.googlesyndication.com',
        'https://ad.doubleclick.net',
      ]
    : [];

  const scriptSources = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    ...(isDev ? ["'unsafe-eval'"] : []),
    'https://www.googletagmanager.com',
    'https://*.googletagmanager.com',
    'https://*.google-analytics.com',
    'https://www.google.com',
    'https://tagassistant.google.com',
    'https://checkout.razorpay.com',
    'https://accounts.google.com',
    ...googleAdsScriptDomains,
  ];

  const connectSources = [
    "'self'",
    'https://api.razorpay.com',
    'https://lumberjack.razorpay.com',
    'https://accounts.google.com',
    'https://oauth2.googleapis.com',
    'https://www.googleapis.com',
    'https://www.googletagmanager.com',
    'https://*.googletagmanager.com',
    'https://google-analytics.com',
    'https://*.google-analytics.com',
    'https://analytics.google.com',
    'https://*.analytics.google.com',
    'https://www.google.com',
    'https://stats.g.doubleclick.net',
    'https://tagassistant.google.com',
    ...googleAdsConnectDomains,
  ];

  const frameSources = [
    "'self'",
    'https://api.razorpay.com',
    'https://accounts.google.com',
    'https://www.googletagmanager.com',
    'https://*.googletagmanager.com',
    'https://www.google.com',
    'https://tagassistant.google.com',
    ...googleAdsFrameDomains,
  ];

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    `script-src-elem ${scriptSources.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://www.googletagmanager.com https://tagassistant.google.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com https://www.googletagmanager.com",
    `connect-src ${connectSources.join(' ')}`,
    `frame-src ${frameSources.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self' https://tagassistant.google.com",
  ];

  return directives.join('; ');
}

export function middleware(request) {
  const { pathname } = request.nextUrl;

  // Protect administrative dashboard and management routes at the edge
  if (pathname.startsWith('/admin') && !pathname.startsWith('/admin/login')) {
    const sessionCookie = request.cookies.get(SESSION_COOKIE)?.value;
    if (!sessionCookie) {
      const loginUrl = new URL('/admin/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  const nonce = generateNonce();
  const cspHeader = buildCspHeader(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  // Inject defense-in-depth security headers at the edge
  response.headers.set('Content-Security-Policy', cspHeader);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except API routes, Next.js internals, and static assets.
     */
    '/((?!api|_next/static|_next/image|favicon.ico|icon.png|robots.txt|sitemap.xml|uploads|images|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2)$).*)',
  ],
};
