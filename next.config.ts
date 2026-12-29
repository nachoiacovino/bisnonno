import type { NextConfig } from 'next';

const still = [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }];

export default {
  devIndicators: false,
  serverExternalPackages: ['pg'],
  // An address works with a / at the end and without it, and none sends anywhere else: a program that posts to /mcp doesn't always follow.
  // Each page says which of the two is its own (canonical), for those who search.
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  headers: async () => [
    // Not /computer: lib/computer.js gives that one stricter rules, and these would take their place.
    { source: '/:page(app|connect){/}?', headers: still },
  ],
  // The pages around the app (guides, towns, privacy...) are on the website, which isn't here.
  redirects: async () => ['/', '/es/', '/:page(guides|towns|provinces|words|gedcom|privacy|gedcom-viewer|print-family-tree|gedcom-to-excel)/:rest*', '/es/:page(guias|pueblos|provincias|palabras|gedcom|privacidad|visor-gedcom|imprimir-arbol-genealogico|gedcom-a-excel)/:rest*']
    .map((source) => ({ source, destination: `https://bisnonno.com${source.replace(/\(.*\)/, '')}`, permanent: false })),
  // The app speaks three languages, each in its own layout, so the page for a wrong address belongs to none.
  experimental: { globalNotFound: true },
} satisfies NextConfig;
