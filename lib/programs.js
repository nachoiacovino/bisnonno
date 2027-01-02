// What is said about a file when it's counted (lib/server/usage.js): which program wrote it, about how big it is, and why it didn't open.
// Only names from this list are ever counted, so nothing a person wrote can pass for one.
const KNOWN = [
  ['Ancestry', /ancestry/i], ['MyHeritage', /my ?heritage|\bFTB\b|family tree builder/i], ['Geni', /\bgeni\b/i], ['FamilySearch', /family ?search|\bPAF\b|personal ancestral file/i],
  ['Family Tree Maker', /family tree maker|\bFTM|\bFTW\b/i], ['Gramps', /gramps/i], ['RootsMagic', /roots ?magic/i], ['Legacy', /legacy/i],
  ['MacFamilyTree', /mac ?family ?tree|mobile ?family ?tree|synium/i], ['Findmypast', /find ?my ?past/i], ['Geneanet', /geneanet|geneweb|gwb2ged/i],
  ['Heredis', /heredis/i], ['webtrees', /webtrees|phpgedview/i], ['Ahnenblatt', /ahnenblatt/i], ['Brother\'s Keeper', /brother'?s ?keeper|broskeep/i],
  ['WikiTree', /wikitree/i], ['Family Historian', /family.?historian/i], ['Ancestris', /ancestris/i], ['Reunion', /\breunion\b|leister/i],
  ['GenoPro', /genopro/i], ['Aldfaer', /aldfaer/i], ['MyFamilyTree', /myfamilytree|chronoplex/i], ['Family Echo', /family ?echo/i],
  ['TNG', /\bTNG\b|the next generation/i], ['Geneatique', /g[eé]n[eé]atique|cdip/i], ['FamilyTreeDNA', /family ?tree ?dna|\bFTDNA\b/i],
  ['TribalPages', /tribal ?pages/i], ['TreeView', /treeview/i], ['GEDKeeper', /gedkeeper/i], ['TMG', /\bTMG\b|master genealogist/i], ['Bisnonno', /bisnonno/i],
];
export const PROGRAMS = [...KNOWN.map(([name]) => name), 'another', 'none'];
/** head: how the file names whoever wrote it. */
export const programOf = (head) => (head?.trim() ? KNOWN.find(([, x]) => x.test(head))?.[0] ?? 'another' : 'none');
export const SIZES = [[50, '1-50'], [250, '51-250'], [1000, '251-1000'], [5000, '1001-5000'], [Infinity, 'over 5000']];
/** About how many people a tree has. @param {number} n @returns {string} */
export const size = (n) => /** @type {string} */ (SIZES.find(([max]) => n <= max)[1]);
/** Why a file didn't come in, from what the importer said. */
export const whyNot = (said = '') => (/password/.test(said) ? 'password' : /too big/.test(said) ? 'too big' : /GEDCOM|zip/.test(said) ? 'not a tree' : 'another');
