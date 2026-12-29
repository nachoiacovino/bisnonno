// The tree as a table: a file for Excel, Numbers or Google Sheets, or plain CSV. It's made here, in the browser.
import { happened } from './events.js';
import { notes, when } from './plain.js';
import { year } from './years.js';
import { zip } from './zip.js';

/** @typedef {{ name: string, rows: (string | number)[][] }} Sheet */

const WORDS = {
  en: { people: 'People', events: 'Events', sources: 'Sources', head: ['Number', 'Name', 'Sex', 'Born', 'Year born', 'Birth place', 'Died', 'Year died', 'Death place', 'Parent', 'Parent\'s number', 'Other parent', 'Other parent\'s number', 'Parents not sure', 'Married or with', 'Children', 'Notes'], event: ['Number', 'Name', 'What', 'Date', 'Year', 'Place', 'With', 'Text'], source: ['Source', 'What it says', 'Address', 'People'], M: 'Male', F: 'Female' },
  es: { people: 'Personas', events: 'Hechos', sources: 'Fuentes', head: ['Número', 'Nombre', 'Sexo', 'Nació', 'Año de nacimiento', 'Lugar de nacimiento', 'Murió', 'Año de muerte', 'Lugar de muerte', 'Padre o madre', 'Número del padre o madre', 'El otro padre o madre', 'Número del otro', 'Padres sin confirmar', 'Casado o en pareja con', 'Hijos', 'Notas'], event: ['Número', 'Nombre', 'Qué', 'Fecha', 'Año', 'Lugar', 'Con', 'Texto'], source: ['Fuente', 'Qué dice', 'Dirección', 'Personas'], M: 'Hombre', F: 'Mujer' },
  ru: { people: 'Люди', events: 'События', sources: 'Источники', head: ['Номер', 'Имя', 'Пол', 'Рождение', 'Год рождения', 'Место рождения', 'Смерть', 'Год смерти', 'Место смерти', 'Родитель', 'Номер родителя', 'Второй родитель', 'Номер второго родителя', 'Родители: не подтверждено', 'В браке или в паре', 'Дети', 'Заметки'], event: ['Номер', 'Имя', 'Что', 'Дата', 'Год', 'Место', 'С кем', 'Текст'], source: ['Источник', 'Что в нём', 'Адрес', 'Люди'], M: 'Мужской', F: 'Женский' },
  pt: { people: 'Pessoas', events: 'Acontecimentos', sources: 'Fontes', head: ['Número', 'Nome', 'Sexo', 'Nascimento', 'Ano de nascimento', 'Local de nascimento', 'Morte', 'Ano da morte', 'Local da morte', 'Pai ou mãe', 'Número do pai ou da mãe', 'O outro pai ou mãe', 'Número do outro', 'Pais não confirmados', 'Casado ou em união com', 'Filhos', 'Notas'], event: ['Número', 'Nome', 'O quê', 'Data', 'Ano', 'Lugar', 'Com', 'Texto'], source: ['Fonte', 'O que diz', 'Endereço', 'Pessoas'], M: 'Homem', F: 'Mulher' },
  de: { people: 'Personen', events: 'Ereignisse', sources: 'Quellen', head: ['Nummer', 'Name', 'Geschlecht', 'Geboren', 'Geburtsjahr', 'Geburtsort', 'Gestorben', 'Todesjahr', 'Sterbeort', 'Elternteil', 'Nummer des Elternteils', 'Anderer Elternteil', 'Nummer des anderen Elternteils', 'Eltern nicht sicher', 'Verheiratet oder zusammen mit', 'Kinder', 'Notizen'], event: ['Nummer', 'Name', 'Was', 'Datum', 'Jahr', 'Ort', 'Mit', 'Text'], source: ['Quelle', 'Was darin steht', 'Adresse', 'Personen'], M: 'Männlich', F: 'Weiblich' },
};

/** Everything the tree has, in three tables. A date keeps its words, and its year goes apart as a number, so it can be sorted. @returns {Sheet[]} */
export function sheets(family, lang = 'en') {
  const w = WORDS[lang] ?? WORDS.en, all = Object.values(family.people), num = (p) => p.ref ?? p.id, names = (ids) => [...new Set(ids)].map((id) => family.people[id]?.name).filter(Boolean).join('; ');
  const up = new Map(), doubt = new Map(), down = new Map(), add = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  for (const l of family.links) { if (l.grade === 'lead') add(doubt, l.child, l.parent); else { add(up, l.child, l.parent); add(down, l.parent, l.child); } }
  const byRef = new Map(all.map((p) => [num(p), p.id])), whose = (x) => (family.people[x] ? x : byRef.get(x));
  /** A baptism isn't a birth, so it says so. */
  const day = (e) => (e?.date ? `${e.what ? `${happened(e, lang)}: ` : ''}${when(e.date, lang)}` : e?.what ? happened(e, lang) : ''), y = (e) => year(e?.date) ?? '';
  const people = all.map((p) => {
    const parents = (up.get(p.id) ?? []).map((id) => family.people[id]).filter(Boolean).sort((a, b) => Number(a.sex === 'F') - Number(b.sex === 'F')), [a, b] = parents, kids = down.get(p.id) ?? [];
    // Together in the file, married, or with children in common.
    const pairs = [...(p.with ?? []).map(whose), ...(p.life ?? []).filter((e) => e.what === 'MARR').map((e) => whose(e.with)), ...kids.flatMap((k) => up.get(k) ?? [])].filter((x) => x && x !== p.id);
    return [num(p), p.name, w[p.sex] ?? '', day(p.birth), y(p.birth), p.birth?.place ?? '', day(p.death), y(p.death), p.death?.place ?? '', a?.name ?? '', a ? num(a) : '', b?.name ?? '', b ? num(b) : '', names(doubt.get(p.id) ?? []), names(pairs), names(kids), notes(p.notes, lang) ?? ''];
  });
  const events = all.flatMap((p) => (p.life ?? []).map((e) => [num(p), p.name, happened(e, lang) ?? '', when(e.date, lang) ?? '', y(e), e.place ?? '', family.people[whose(e.with)]?.name ?? '', e.text ?? '']));
  const cited = new Map();
  for (const p of all) for (const s of new Set([...(p.sources ?? []), ...(p.life ?? []).flatMap((e) => e.sources ?? [])])) add(cited, s, p.id);
  const sources = Object.values(family.sources ?? {}).filter((s) => s.kind !== 'file').map((s) => [s.title ?? '', s.says === s.title ? '' : s.says ?? '', s.url ?? '', names(cited.get(s.id) ?? [])]);
  return [{ name: w.people, rows: [w.head, ...people] }, ...(events.length ? [{ name: w.events, rows: [w.event, ...events] }] : []), ...(sources.length ? [{ name: w.sources, rows: [w.source, ...sources] }] : [])];
}

/** Excel takes 32,767 letters in a box, and XML has letters it doesn't take. */
const clean = (s) => { const t = String(s).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, ''); return t.length > 32_767 ? `${t.slice(0, 32_760).replace(/[\uD800-\uDBFF]$/, '')}…` : t; };
const xml = (s) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const column = (i) => (i < 26 ? '' : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + (i % 26));
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PACK = 'http://schemas.openxmlformats.org/package/2006';

/** Parts of an .xlsx, ready for a Blob. Text goes in as text, so nothing somebody wrote in a tree can run as a formula. @param {Sheet[]} list */
export function xlsx(list) {
  const one = ({ rows }) => {
    const wide = rows[0].map((h, i) => Math.min(48, Math.max(8, ...rows.slice(0, 300).map((r) => String(r[i]).split('\n')[0].length)) + 2));
    const cell = (v, r, c, head) => { const at = `${column(c)}${r + 1}`; return v === '' ? '' : typeof v === 'number' ? `<c r="${at}"><v>${v}</v></c>` : `<c r="${at}" t="inlineStr"${head ? ' s="1"' : ''}><is><t xml:space="preserve">${xml(v)}</t></is></c>`; };
    return `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${wide.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cell(v, r, c, !r)).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${column(rows[0].length - 1)}${rows.length}"/></worksheet>`;
  };
  const files = [
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${PACK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${list.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${PACK}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${list.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PACK}/relationships">${list.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${list.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...list.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, one(s)]),
  ];
  return zip(files.map(([name, text]) => [name, new TextEncoder().encode(text)]));
}

/** One table as CSV. It starts with the mark that makes Excel read accents, and what looks like a formula goes in with ' so it doesn't run. @param {Sheet} sheet */
export const csv = ({ rows }) => `\ufeff${rows.map((r) => r.map((v) => { const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v); return /[",\n\r;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; }).join(',')).join('\r\n')}\r\n`;
