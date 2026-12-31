// Puts the research guides in the one file that the app and the agents open: node scripts/guides.mjs, after changing guides/.
// guides/ has ours, and guides/world/ the ones by Stas Kulesh (MIT).
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url), read = (p) => readFileSync(new URL(p, root), 'utf8');
/** The world guides come with scripts that aren't here, and send to files that didn't come along: what speaks of those goes, and other links stay as words. */
export const own = (s) => s.replace(/```[^`]*?scripts\/[^`]*?```\n?/g, '').split('\n').filter((l) => !/scripts\/|\.csv\b|vault-templates/.test(l)).join('\n')
  .replace(/ ?[^.\n|]*\((?:source-access-catalog|vault-templates|familysearch-and-mcp|gedcom-[a-z-]+)\.md[^)]*\)[^.\n|]*\.?/g, '').replace(/\[([^\]]+)\]\((?!https?:)[^)]*\)/g, '$1').replace(/\n{3,}/g, '\n\n').trim();
const WORLD = {
  africa: ['africa-sources', 'Africa'], 'african-american': ['african-american-research', 'African American families'], asia: ['asia-sources', 'Asia'], 'australia-new-zealand': ['australia-new-zealand-sources', 'Australia and New Zealand'],
  'central-southeast-europe': ['central-southeast-europe-sources', 'Central and south-east Europe'], 'former-ussr': ['ex-ussr-sources-and-regions', 'Ukraine, Russia and the rest of the former USSR'], 'france-benelux-switzerland': ['france-benelux-switzerland-sources', 'France, Benelux and Switzerland'],
  'germany-austria': ['germany-austria-sources', 'Germany and Austria'], 'italy-spain-portugal': ['italy-spain-portugal-sources', 'Italy, Spain and Portugal'], 'nordic-baltic': ['nordic-baltic-sources', 'Nordic and Baltic countries'], 'north-america': ['north-america-sources', 'United States, Canada and Mexico'],
  poland: ['poland-sources', 'Poland'], 'south-america': ['south-america-sources', 'South America'], 'uk-ireland': ['uk-ireland-local-sources', 'United Kingdom and Ireland'], worldwide: ['worldwide-sources', 'Archives that cover many countries'],
  handwriting: ['unindexed-scans-and-paleography', 'Reading old handwriting and scans without an index'], names: ['naming-conventions', 'How names work in each place'], dates: ['dating-estimation-and-kin-terms', 'Working out dates, and words for relatives'], 'archive-letters': ['archive-requests-interviews-photos', 'Writing to an archive, and what old photos say'],
};
export function make() {
  const guides = {
    interview: { title: 'Interviewing somebody to start a tree', text: read('guides/interview.md').trim() },
    searching: { title: 'Searching without fooling yourself', text: read('guides/searching.md').trim() },
    familysearch: { title: 'Using FamilySearch by its rules', text: read('guides/familysearch.md').trim() },
    'open-archives': { title: 'Open archive APIs and Library of Congress without bot blocks', by: 'Adapted from Ethical Genealogy Agent Kit, https://github.com/starl3xx/ethical-genealogy-agent-kit (MIT)', text: read('guides/open-archives.md').trim() },
  };
  for (const [k, [file, title]] of Object.entries(WORLD)) guides[k] = { title, by: 'Stas Kulesh, https://github.com/sliday/genealogy-research (MIT)', text: own(read(`guides/world/${file}.md`)) };
  return { guides };
}
if (import.meta.filename === process.argv[1]) writeFileSync(new URL('lib/guides.json', root), `${JSON.stringify(make())}\n`);
