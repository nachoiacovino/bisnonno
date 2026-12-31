// The dates of a GEDCOM file, in words we can read. Hebrew and French Republican ones are turned into our calendar, with the original next to it.
import { year } from './years.js';

const flat = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
// GEDCOM wants English, but people write in their own language. A word that is one month in one language and another in the next, like the Croatian and the Polish "listopad", isn't here: that date stays as it was written.
const MONTHS = new Map([
  'jan january januar janvier janv januari gennaio gen enero ene janeiro jän janner styczen stycznia sty leden ledna siječanj január ianuarie tammikuu январь января янв січень січня січ',
  'feb february februar fevrier fevr fev februari febbraio febrero fevereiro luty lutego lut unor unora veljača február februarie helmikuu февраль февраля фев февр лютий лютого лют',
  'mar march märz maerz mär mrz mars maart mrt marzo março marco marzec marca březen března břez ožujak március martie maaliskuu март марта мар березень березня бер',
  'apr april avril avr aprile abril abr kwiecien kwietnia kwi duben dubna dub travanj április aprilie huhtikuu апрель апреля апр квітень квітня кві квіт',
  'may mai maj mei maggio mag mayo maio maja květen května kvě május toukokuu май мая травень травня трав',
  'jun june juni juin giugno giu junio junho lipanj lipnja czerwiec czerwca cze červen června június iunie kesäkuu июнь июня июн червень червня черв',
  'jul july juli juillet juil luglio lug julio julho lipiec lipca červenec července július iulie heinäkuu июль июля июл липень липня лип',
  'aug august août aout augustus agosto ago augusti sierpien sierpnia sie srpen srpna augusztus elokuu август августа авг серпень серпня серп',
  'sep sept september septembre settembre set septiembre setiembre setembro wrzesien września wrz září zář rujan szeptember septembrie syyskuu сентябрь сентября сен сент вересень вересня вер',
  'oct october oktober okt octobre ottobre ott octubre outubro out paźdz październik października paz říjen října říj október octombrie lokakuu октябрь октября окт жовтень жовтня жовт',
  'nov november novembre noviembre novembro noiembrie marraskuu ноябрь ноября ноя нояб',
  'dec december dez dezember decembre déc dicembre dic diciembre dezembro grudzien grudnia gru prosinec prosince prosinac decembrie joulukuu декабрь декабря дек грудень грудня груд',
].flatMap((list, i) => list.split(' ').map((w) => [flat(w), i + 1])));
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const HEBREW = ['NSN', 'IYR', 'SVN', 'TMZ', 'AAV', 'ELL', 'TSH', 'CSH', 'KSL', 'TVT', 'SHV', 'ADR', 'ADS'];
const FRENCH = ['VEND', 'BRUM', 'FRIM', 'NIVO', 'PLUV', 'VENT', 'GERM', 'FLOR', 'PRAI', 'MESS', 'THER', 'FRUC', 'COMP'];
const DAY = 86_400_000, iso = (t, length = 10) => new Date(t).toISOString().slice(0, length);

/** The day the Hebrew year begins, counting from 1970. */
function hebrewYear(y) {
  const from = (n) => { const months = Math.floor((235 * n - 234) / 19), day = 29 * months + Math.floor((12084 + 13753 * months) / 25920); return (3 * (day + 1)) % 7 < 3 ? day + 1 : day; };
  const [a, b, c] = [from(y - 1), from(y), from(y + 1)];
  return -1373427 - 719163 + b + (c - b === 356 ? 2 : b - a === 382 ? 1 : 0);
}
function hebrew(y, m, d = 1) {
  const leap = (7 * y + 1) % 19 < 7, start = hebrewYear(y), size = hebrewYear(y + 1) - start, months = [7, 8, 9, 10, 11, 12, ...(leap ? [13] : []), 1, 2, 3, 4, 5, 6];
  const long = (n) => ([2, 4, 6, 10, 13].includes(n) || (n === 12 && !leap) || (n === 8 && size % 10 !== 5) || (n === 9 && size % 10 === 3) ? 29 : 30);
  if (m === 13 && !leap) m = 12;
  if (d < 1 || d > long(m)) return null;
  let day = start + d - 1;
  for (const n of months) { if (n === m) return day * DAY; day += long(n); }
  return null;
}
const french = (y, m, d = 1) => (y < 1 || y > 14 || d < 1 || d > (m === 13 ? 6 : 30) ? null : Date.UTC(1792, 8, 22) + (365 * (y - 1) + Math.floor(y / 4) + 30 * (m - 1) + d - 1) * DAY);

/** One date of another calendar, or null when it isn't one. */
function other(text, which) {
  const m = /^(?:(?:(\d{1,2})\s+)?([A-Z]{3,4})\s+)?(\d{1,4})$/i.exec(text);
  if (!m) return null;
  const jew = which === 'HEBREW', month = m[2] && (jew ? HEBREW : FRENCH).indexOf(m[2].toUpperCase()) + 1, y = Number(m[3]), said = `(${text}, ${jew ? 'Hebrew' : 'French'} calendar)`;
  if (month === 0 || (jew && (y < 3761 || y > 6500))) return null;
  if (!m[2]) { const [a, b] = jew ? [y - 3761, y - 3760] : [y + 1791, y + 1792]; return !jew && (y < 1 || y > 14) ? null : `between ${String(a).padStart(4, '0')} and ${String(b).padStart(4, '0')} ${said}`; }
  const t = (jew ? hebrew : french)(y, month, m[1] ? Number(m[1]) : 1);
  return t === null ? null : m[1] ? `${iso(t)} ${said}` : `about ${iso(t, 7)} ${said}`;
}

const OR = (...words) => `(?:${words.join('|')})\\.?`;
const WORDS = [
  [new RegExp(`^${OR('ABT', 'ABOUT', 'EST', 'CAL', 'CIRCA', 'CA', 'C', 'AROUND', 'UM', 'ETWA', 'GEGEN', 'VERS', 'ENV', 'ENVIRON', 'HACIA', 'CERCA DE', 'CERCA', 'APROX', 'ALREDEDOR DE', 'VERSO', 'INTORNO AL', 'OK', 'OKOLO', 'OMSTREEKS', 'OMKRING', 'ОКОЛО', 'ОК', 'ПРИМЕРНО', 'БЛИЗЬКО')}\\s+(.*)$`, 'i'), (one, a) => `about ${one(a)}`.replace(/^about (about|between) /, '$1 ')], [new RegExp(`^${OR('BEF', 'BEFORE', 'VOR', 'AVANT', 'AV', 'ANTES DE', 'ANTES DEL', 'ANTES', 'PRIMA DEL', 'PRIMA DI', 'PRZED', 'VOOR', 'FØR', 'ДО', 'ПЕРЕД')}\\s+(.*)$`, 'i'), (one, a) => `before ${one(a)}`], [new RegExp(`^${OR('AFT', 'AFTER', 'NACH', 'APRES', 'APRÈS', 'DESPUES DE', 'DESPUÉS DE', 'DESPUES DEL', 'DESPUÉS DEL', 'DOPO IL', 'DOPO', 'PO', 'NA', 'EFTER', 'DEPOIS DE', 'ПОСЛЕ', 'ПІСЛЯ')}\\s+(.*)$`, 'i'), (one, a) => `after ${one(a)}`],
  [/^(?:BET|BETWEEN|BTW|ZWISCHEN|ENTRE|TRA|TUSSEN|MIĘDZY|MELLEM|MELLAN|МЕЖДУ|МІЖ)\.?\s+(.*?)\s+(?:AND|-|UND|ET|Y|E|EN|A|OG|OCH|I|И|ТА|І)\s+(.*)$/i, (one, a, b) => `between ${one(a)} and ${one(b)}`], [/^(?:FROM|VON|DE|DU|DAL|С|З)\s+(.*?)\s+(?:TO|BIS|A|AU|AL|ПО|ДО)\s+(\S.*)$/i, (one, a, b) => `from ${one(a)} to ${one(b)}`], [/^(?:FROM|TO)\s+(.*)$/i, (one, a) => one(a)],
];
const ESCAPE = /@#D([^@]+)@\s*|\b(GREGORIAN|JULIAN|HEBREW|FRENCH_R)\s+/;

/** [year, month, day] of a plain date, however people write it, or null when it can be read in two ways. */
function read(d) {
  const month = (w) => MONTHS.get(flat(w).replace(/\.$/, ''));
  // 12 MAR 1881, 3 de mayo de 1880, 5. Mai 1880, le 1er mai 1880, 12 марта 1881 г.
  let m = /^(?:le |el |il |am |den )?(?:(?:(\d{1,2})(?:\.|º|°|er|st|nd|rd|th|-го)? ?(?:de |of |di )?)?(\p{L}{3,}\.?)[ ,]+(?:de |del |of )?)?(\d{3,4})(?: ?(?:г|р|г\.|р\.|года|року))?$/iu.exec(d);
  if (m) return m[2] ? month(m[2]) && [Number(m[3]), month(m[2]), m[1] && Number(m[1])] : [Number(m[3])];
  // March 12, 1881
  m = /^(\p{L}{3,}\.?) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/iu.exec(d);
  if (m) return month(m[1]) && [Number(m[3]), month(m[1]), Number(m[2])];
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (m) return Number(m[2]) >= 1 && Number(m[2]) <= 12 ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  // With dots the day always goes first. With bars it depends on the country, so only when one of the two can't be a month.
  m = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/.exec(d);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[3])];
  if (m[2] === '.' || a > 12 || a === b) return b >= 1 && b <= 12 ? [Number(m[4]), b, a] : null;
  return b > 12 && a >= 1 ? [Number(m[4]), a, b] : null;
}

/** 12 MAR 1881 becomes 1881-03-12. Doubts stay in words, and what we can't read stays as it is. */
export function plainDate(raw) {
  const s = raw?.trim().replace(/\s+/g, ' ');
  if (!s) return undefined;
  const clip = (x) => x.replaceAll('@@', '@').trim().slice(0, 90) || undefined;
  const told = /^INT (.*?) ?\((.*)\)$/i.exec(s);
  // What somebody wrote explains the date. It only takes its place when it has the year too.
  if (told) return (year(told[2]) === null || year(told[2]) !== year(plainDate(told[1]))) && plainDate(told[1]) ? clip(told[2] ? `${plainDate(told[1])} (${told[2]})` : plainDate(told[1])) : clip(told[2]);
  const phrase = /^\((.*)\)$/.exec(s);
  if (phrase) return clip(phrase[1]);
  const which = (x) => { const m = ESCAPE.exec(x); return m && (m[1] ?? m[2]).toUpperCase().replace(/\s/, '_'); }, first = which(s);
  const one = (x) => {
    const calendar = which(x) ?? first, d = x.replace(new RegExp(ESCAPE, 'g'), '').trim();
    if (calendar === 'HEBREW' || calendar === 'FRENCH_R') return other(d, calendar) ?? `${d} (${calendar === 'HEBREW' ? 'Hebrew' : 'French'} calendar)`;
    const bc = /^(\d{1,4}) ?(?:B\.? ?C\.? ?(?:E\.?)?)$/i.exec(d);
    if (bc) return `${Number(bc[1])} BC`;
    const got = read(d);
    // Their months have names of their own, so they give themselves away when the file forgets to say which calendar it is.
    if (!got) return (!calendar && /^(\d{1,2} )?[A-Z]{3,4} \d{1,4}$/i.test(d) && (other(d, 'FRENCH_R') ?? other(d, 'HEBREW'))) || d;
    const [y, month, day] = got;
    // The 31st of February is somebody's mistake. It isn't the 3rd of March.
    if (day !== undefined && (day < 1 || day > DAYS[month - 1] || (month === 2 && day === 29 && calendar !== 'JULIAN' && new Date(Date.UTC(y, 1, 29)).getUTCMonth() !== 1))) return d;
    return [String(y).padStart(4, '0'), month && String(month).padStart(2, '0'), day && String(day).padStart(2, '0')].filter(Boolean).join('-');
  };
  const bare = s.replace(ESCAPE, '').trim(), hit = WORDS.map(([re, f]) => { const m = re.exec(s) ?? (first ? re.exec(bare) : null); return m && f(one, ...m.slice(1)); }).find(Boolean) ?? one(s);
  return clip(first && !/^(GREGORIAN|HEBREW|FRENCH_R)$/.test(first) ? `${hit} (${first.toLowerCase()} calendar)` : hit);
}
