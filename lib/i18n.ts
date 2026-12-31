export type Lang = 'en' | 'es';
export type Text = { en: string; es: string };
/** The site is in two languages. The page that shows a shared tree is also in Russian, for families that need it. */
export type TreeLang = Lang | 'ru';

export const langs: Lang[] = ['en', 'es'];

export const paths = {
  home: { en: '/', es: '/es/' },
  provinces: { en: '/provinces/', es: '/es/provincias/' },
  towns: { en: '/towns/', es: '/es/pueblos/' },
  tree: { en: '/tree/', es: '/es/arbol/' },
  demo: { en: '/demo/', es: '/es/demo/' },
  viewer: { en: '/gedcom-viewer/', es: '/es/visor-gedcom/' },
  print: { en: '/print-family-tree/', es: '/es/imprimir-arbol-genealogico/' },
  sheet: { en: '/gedcom-to-excel/', es: '/es/gedcom-a-excel/' },
  check: { en: '/gedcom-checker/', es: '/es/revisar-gedcom/' },
  gedcom: { en: '/gedcom/', es: '/es/gedcom/' },
  words: { en: '/words/', es: '/es/palabras/' },
  guides: { en: '/guides/', es: '/es/guias/' },
  thanks: { en: '/thanks/', es: '/es/gracias/' },
  privacy: { en: '/privacy/', es: '/es/privacidad/' },
} satisfies Record<string, Text>;

export const provincePath = (id: string): Text => ({ en: `/provinces/${id}/`, es: `/es/provincias/${id}/` });
export const townPath = (id: string): Text => ({ en: `/towns/${id}/`, es: `/es/pueblos/${id}/` });
/** How to get the file out of each program. */
export const programPath = (id: string): Text => ({ en: `/gedcom/${id}/`, es: `/es/gedcom/${id}/` });
export const wordPath = (id: string): Text => ({ en: `/words/${id}/`, es: `/es/palabras/${id}/` });
export const guidePath = (slug: Text): Text => ({ en: `/guides/${slug.en}/`, es: `/es/guias/${slug.es}/` });

export const ui = {
  guides: { en: 'Guides', es: 'Guías' },
  provinces: { en: 'Italian provinces', es: 'Provincias italianas' },
  towns: { en: 'Italian towns', es: 'Pueblos italianos' },
  words: { en: 'Words', es: 'Palabras' },
  how: { en: 'How it works', es: 'Cómo funciona' },
  ask: { en: 'Ask about your family', es: 'Preguntá por tu familia' },
  sources: { en: 'Where this comes from', es: 'De dónde sale esto' },
  checked: { en: 'Checked in December 2026. Archives add and move records, so confirm before you travel or pay.', es: 'Revisado en diciembre de 2026. Los archivos suman y mudan registros: confirmá antes de viajar o pagar.' },
  moved: { en: 'Read in December 2026. Programs move their buttons, so if something isn\'t where we say, their own page knows best.', es: 'Leído en diciembre de 2026. Los programas mueven sus botones: si algo no está donde decimos, su propia página sabe más.' },
  skip: { en: 'Skip to content', es: 'Ir al contenido' },
} satisfies Record<string, Text>;
