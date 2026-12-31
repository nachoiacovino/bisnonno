// Bytes into text. Genealogy files are up to forty years old, and many say one thing and are another.
const latin = (b) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return s; };

// ANSEL, from before Unicode: accents come before their letter.
const MARKS = { 0xe0: '\u0309', 0xe1: '\u0300', 0xe2: '\u0301', 0xe3: '\u0302', 0xe4: '\u0303', 0xe5: '\u0304', 0xe6: '\u0306', 0xe7: '\u0307', 0xe8: '\u0308', 0xe9: '\u030c', 0xea: '\u030a', 0xeb: '\ufe20', 0xec: '\ufe21', 0xed: '\u0315', 0xee: '\u030b', 0xef: '\u0310', 0xf0: '\u0327', 0xf1: '\u0328', 0xf2: '\u0323', 0xf3: '\u0324', 0xf4: '\u0325', 0xf5: '\u0333', 0xf6: '\u0332', 0xf7: '\u0326', 0xf8: '\u031c', 0xf9: '\u032e', 0xfa: '\ufe22', 0xfb: '\ufe23', 0xfe: '\u0313' };
const LETTERS = { 0xa1: 'Ł', 0xa2: 'Ø', 0xa3: 'Đ', 0xa4: 'Þ', 0xa5: 'Æ', 0xa6: 'Œ', 0xa7: 'ʹ', 0xa8: '·', 0xa9: '♭', 0xaa: '®', 0xab: '±', 0xac: 'Ơ', 0xad: 'Ư', 0xae: 'ʼ', 0xb0: 'ʻ', 0xb1: 'ł', 0xb2: 'ø', 0xb3: 'đ', 0xb4: 'þ', 0xb5: 'æ', 0xb6: 'œ', 0xb7: 'ʺ', 0xb8: 'ı', 0xb9: '£', 0xba: 'ð', 0xbc: 'ơ', 0xbd: 'ư', 0xbe: '□', 0xbf: '■', 0xc0: '°', 0xc1: 'ℓ', 0xc2: '℗', 0xc3: '©', 0xc4: '♯', 0xc5: '¿', 0xc6: '¡', 0xc7: 'ß', 0xc8: '€', 0xcd: 'e', 0xce: 'o', 0xcf: 'ß' };
function ansel(b) {
  let out = '', marks = '';
  for (const c of b) {
    if (MARKS[c]) { marks += MARKS[c]; continue; }
    out += (c < 0x80 ? String.fromCharCode(c) : LETTERS[c] ?? '\ufffd') + marks;
    marks = '';
  }
  return out.normalize('NFC');
}
/** Bytes that ANSEL doesn't have, like the ü and the ß of Windows, say the file isn't ANSEL. */
function notAnsel(b) { let high = 0, odd = 0; for (const c of b) if (c > 0x7f) { high++; if (!MARKS[c] && !LETTERS[c]) odd++; } return odd > high * 0.03; }

// DOS, from 0x80 on.
const DOS = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';
const dos = (b) => { let s = ''; for (const c of b) s += c < 0x80 ? String.fromCharCode(c) : DOS[c - 0x80]; return s; };

// Windows has quotes and dashes where Latin-1 has nothing. Some versions of Node forget them, and some programs write them as they are.
const QUOTES = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
const quotes = (s) => s.replace(/[\u0080-\u009f]/g, (c) => QUOTES[c.charCodeAt(0) - 0x80]);

/** "ANSI" is whatever Windows spoke at home. The language of the file says it, and if not, whole words without a plain letter are Cyrillic. */
const HOME = [[/russian|ukrain|belarus|bulgar|serb|macedon/i, 1251], [/polish|czech|slova|sloven|hungar|croat|roman/i, 1250], [/greek/i, 1253], [/turk/i, 1254], [/hebrew|yiddish/i, 1255], [/arab/i, 1256], [/lithuan|latvi|eston/i, 1257]];
function home(b, head) {
  const said = /^\s*1\s+LANG\s+(.+)$/im.exec(head)?.[1] ?? '', hit = HOME.find(([re]) => re.test(said));
  if (hit) return `windows-${hit[1]}`;
  let run = 0, inWords = 0, high = 0;
  for (const c of b) if (c >= 0xc0) { high++; run++; if (run === 4) inWords += 4; else if (run > 4) inWords++; } else run = 0;
  return inWords > high * 0.4 ? 'windows-1251' : 'windows-1252';
}

/** Some programs cut a long line in the middle of a letter. This puts its bytes back together. */
const mend = (b) => Uint8Array.from(latin(b).replace(/([\xc2-\xf4][\x80-\xbf]*)((?:\r\n|\n|\r)\s*\d+ CONC )([\x80-\xbf]{1,3})/g, '$1$3$2'), (c) => c.charCodeAt(0));

export function decode(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  // Without the mark at the start, the empty half of the first letters says which one it is.
  if (b[0] && b[1] === 0 && b[2] && b[3] === 0) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0 && b[1] && b[2] === 0 && b[3]) return new TextDecoder('utf-16be').decode(b);
  const head = latin(b.subarray(0, 4000)), says = /^\s*1\s+CHAR(?:ACTER)?\s+(.+?)\s*$/im.exec(head)?.[1].toUpperCase() ?? '';
  // Valid UTF-8 always wins, whatever the file says.
  try { return quotes(new TextDecoder('utf-8', { fatal: true }).decode(b)); } catch { /* an older encoding, or a few broken letters */ }
  if (/UTF-?8|UNICODE/.test(says) || (b[0] === 0xef && b[1] === 0xbb)) {
    const text = new TextDecoder().decode(mend(b)), lost = text.split('\ufffd').length - 1, fine = (text.match(/[^\x00-\x7f\ufffd]/g) ?? []).length;
    if (lost <= fine) return quotes(text);
  }
  if (says === 'ANSEL' && !notAnsel(b)) return ansel(b);
  if (/MAC/.test(says)) return new TextDecoder('macintosh').decode(b);
  if (/IBM|DOS|OEM|\b(437|850)\b/.test(says)) return dos(b);
  const page = /125\d/.exec(says)?.[0], iso = /8859-?(\d+)/.exec(says)?.[1];
  const name = page ? `windows-${page}` : iso && iso !== '1' ? `iso-8859-${iso}` : home(b, head);
  try { return quotes(new TextDecoder(name).decode(b)); } catch { return quotes(new TextDecoder('windows-1252').decode(b)); }
}
