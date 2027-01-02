import type { NextConfig } from 'next';

const still = [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }];

const landing = process.env.LANDING_URL?.replace(/\/$/, '');

export default {
  devIndicators: false,
  // Which version this is, so a page that was left open can tell that there's a newer one.
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? '' },
  serverExternalPackages: ['pg'],
  // An address works with a / at the end and without it, and none sends anywhere else: a program that posts to /mcp doesn't always follow.
  // Each page says which of the two is its own (canonical), for those who search.
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  headers: async () => [
    // Not /computer: lib/computer.js gives that one stricter rules, and these would take their place.
    { source: '/:page(app|connect){/}?', headers: still },
  ],
  // The pages around the app (guides, towns, privacy...) are a website apart. On bisnonno.com, whatever isn't here is asked there, and the address stays the same.
  rewrites: async () => ({ beforeFiles: [{ source: '/mcp{/}?', destination: '/api/mcp/' }], afterFiles: [], fallback: landing ? [{ source: '/', destination: `${landing}/` }, { source: '/:path*', destination: `${landing}/:path*` }] : [] }),
  // Without it, like on your computer, they open on bisnonno.com.
  redirects: async () => (landing ? [] : ['/', '/es/', '/:page(guides|towns|provinces|words|gedcom|privacy|gedcom-viewer|print-family-tree|gedcom-to-excel|gedcom-checker)/:rest*', '/es/:page(guias|pueblos|provincias|palabras|gedcom|privacidad|visor-gedcom|imprimir-arbol-genealogico|gedcom-a-excel|revisar-gedcom)/:rest*'])
    .map((source) => ({ source, destination: `https://bisnonno.com${source.replace(/\(.*\)/, '')}`, permanent: false })),
  // The app speaks three languages, each in its own layout, so the page for a wrong address belongs to none.
  experimental: { globalNotFound: true },
} satisfies NextConfig;
