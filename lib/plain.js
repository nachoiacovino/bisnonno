// @ts-check
// The importer, the rules and the server speak English. This says the same in the language of whoever is reading.
// What only the app can say (it speaks three) has no Portuguese or German, and stays in English there.
import { at, LOCALE } from './langs.js';

const SAID = [
  ['Could not reach OpenAI. Check your connection.', 'No pudimos llegar a OpenAI. Revisá tu conexión.', 'Не удалось связаться с OpenAI. Проверьте интернет.'],
  ['This account has no models available.', 'Esta cuenta no tiene modelos disponibles.', 'Для этого аккаунта нет доступных моделей.'],
  ['The answer was cut off. Try a smaller question.', 'La respuesta se cortó. Probá con una pregunta más corta.', 'Ответ оборвался. Попробуйте вопрос покороче.'],
  ['The connection dropped before the answer finished.', 'Se cortó la conexión antes de que terminara la respuesta.', 'Связь прервалась до конца ответа.'],
  ['The model stopped with an error.', 'El modelo se detuvo con un error.', 'Модель остановилась из-за ошибки.'],
  ['Something broke on our side. Everything so far is saved.', 'Algo falló de nuestro lado. Lo hecho hasta acá está guardado.', 'У нас что-то сломалось. Всё, что сделано, сохранено.'],
  ['Something broke on our side. Try again.', 'Algo falló de nuestro lado. Probá de nuevo.', 'У нас что-то сломалось. Попробуйте ещё раз.'],
  ['Still working on the last message.', 'Todavía está con el último mensaje.', 'Ещё идёт работа над прошлым сообщением.'],
  ['That doesn\'t look like an OpenAI key.', 'Eso no parece una clave de OpenAI.', 'Это не похоже на ключ OpenAI.'],
  ['Unknown model.', 'No conocemos ese modelo.', 'Такой модели нет.'],
  ['Write something first.', 'Primero escribí algo.', 'Сначала напишите что-нибудь.'],
  ['Six pages at a time.', 'De a seis páginas por vez.', 'Не больше шести страниц за раз.'],
  ['There is no page to read again.', 'No hay ninguna página para volver a leer.', 'Нет страницы, которую можно перечитать.'],
  ['That file is too big.', 'Ese archivo es demasiado grande.', 'Этот файл слишком большой.', 'Esse arquivo é grande demais.', 'Diese Datei ist zu groß.'],
  ['That tree is too big.', 'Ese árbol es demasiado grande.', 'Это древо слишком большое.', 'Essa árvore é grande demais.', 'Dieser Stammbaum ist zu groß.'],
  ['This tree is too big for the website. The app on your computer has no limit.', 'Este árbol es demasiado grande para el sitio. En tu computadora no hay límite.', 'Это древо слишком большое для сайта. В программе на компьютере ограничений нет.'],
  ['This tree has as many pages as it can hold.', 'A este árbol no le entran más páginas.', 'В этом древе больше нет места для страниц.'],
  ['That tree is gone.', 'Ese árbol ya no está.', 'Этого древа больше нет.'],
  ['There is already a family here.', 'Acá ya hay una familia.', 'Здесь уже есть семья.'],
  ['Write your name first.', 'Escribí tu nombre primero.', 'Сначала напишите своё имя.'],
  ['Starting the tree', 'Inicio del árbol', 'Начало древа', 'Início da árvore', 'Beginn des Stammbaums'],
  ['Entered when starting the tree.', 'Anotado al empezar el árbol.', 'Записано при создании древа.', 'Anotado ao começar a árvore.', 'Beim Anlegen des Stammbaums eingetragen.'],
  ['Entered when starting the tree', 'Anotado al empezar el árbol', 'Записано при создании древа', 'Anotado ao começar a árvore', 'Beim Anlegen des Stammbaums eingetragen'],
  ['That zip is damaged.', 'Ese zip está dañado.', 'Этот zip-файл повреждён.'],
  ['There is no GEDCOM file in that zip.', 'En ese zip no hay ningún archivo GEDCOM.', 'В этом zip-файле нет GEDCOM.'],
  ['That is not a GEDCOM file with people in it.', 'Ese no es un archivo GEDCOM con personas.', 'Это не файл GEDCOM с людьми.'],
  ['That file is not a picture or a PDF.', 'Ese archivo no es una imagen ni un PDF.', 'Это не изображение и не PDF.'],
  ['That is not a picture.', 'Eso no es una imagen.', 'Это не изображение.'],
  ['Two parents are already in the tree.', 'En el árbol ya hay dos padres.', 'В древе уже есть оба родителя.', 'Já há dois pais na árvore.', 'Im Stammbaum stehen schon zwei Eltern.'],
  ['This link has no document yet, so it can\'t be proven.', 'A este vínculo todavía le falta un documento, así que no se puede dar por probado.', 'У этой связи пока нет документа, поэтому её нельзя отметить как доказанную.'],
  ['That link no longer exists.', 'Ese vínculo ya no existe.', 'Этой связи больше нет.'],
  ['Only a letter or a message can be sent.', 'Solo se puede enviar una carta o un mensaje.', 'Отправить можно только письмо или сообщение.'],
  ['That task is gone.', 'Esa tarea ya no está.', 'Этого задания больше нет.'],
  ['Too many in an hour. Try again later.', 'Demasiados en una hora. Probá más tarde.', 'Слишком много за час. Попробуйте позже.'],
  ['Something changed there again after that. Undo the newer change first.', 'Eso volvió a cambiar después. Deshacé primero el cambio más nuevo.', 'Потом это снова изменили. Сначала отмените более новое изменение.'],
  ['Other things were added on top of that. Undo those first.', 'Después se agregaron otras cosas encima. Deshacé primero esas.', 'Потом на этом построили другое. Сначала отмените то, что новее.'],
  ['Undoing that would leave an impossible family.', 'Si lo deshacés, queda una familia imposible.', 'После отмены получилась бы невозможная семья.'],
  ['That change can\'t be undone here.', 'Ese cambio no se puede deshacer acá.', 'Это изменение здесь нельзя отменить.'],
  ['Those pictures didn\'t arrive. Try again.', 'Esas imágenes no llegaron. Probá de nuevo.', 'Снимки не дошли. Попробуйте ещё раз.'],
  ['Come in first.', 'Primero entrá.', 'Сначала войдите.'],
  ['That message was broken.', 'Ese mensaje llegó roto.', 'Сообщение дошло с ошибкой.'],
  ['One of them is a man and the other a woman, so check who is who first.', 'Una figura como hombre y la otra como mujer, así que primero fijate quién es quién.', 'Один записан как мужчина, другой как женщина. Сначала проверьте, кто есть кто.', 'Uma consta como homem e a outra como mulher, então confira primeiro quem é quem.', 'Eine Person ist als Mann eingetragen, die andere als Frau. Prüfe zuerst, wer wer ist.'],
  ['The person proved both, so these can\'t be the same person.', 'Las dos están probadas, así que no pueden ser la misma persona.', 'Обе связи подтверждены, поэтому это не может быть один человек.', 'As duas estão provadas, então não podem ser a mesma pessoa.', 'Beide sind belegt, also können sie nicht dieselbe Person sein.'],
  ['So these two can\'t be the same person, or a date is wrong.', 'Así que no pueden ser la misma persona, o hay una fecha mal.', 'Значит, это не может быть один человек, или какая-то дата неверна.', 'Então não podem ser a mesma pessoa, ou há uma data errada.', 'Also können sie nicht dieselbe Person sein, oder ein Datum ist falsch.'],
  ['One of these dates or people is wrong.', 'Alguna de estas fechas o personas está mal.', 'Какая-то из этих дат или кто-то из людей указан неверно.', 'Alguma destas datas ou pessoas está errada.', 'Eines dieser Daten oder eine dieser Personen stimmt nicht.'],
  ['Choose two different people.', 'Elegí a dos personas distintas.', 'Выберите двух разных людей.', 'Escolha duas pessoas diferentes.', 'Wähle zwei verschiedene Personen.'],
  ['One of them is an ancestor of the other, so they can\'t be the same person.', 'Una es antepasada de la otra, así que no pueden ser la misma persona.', 'Один из них предок другого, поэтому это не может быть один человек.', 'Uma é antepassada da outra, então não podem ser a mesma pessoa.', 'Eine ist Vorfahrin der anderen, also können sie nicht dieselbe Person sein.'],
  ['They are a couple in the tree, so they can\'t be the same person.', 'En el árbol son pareja, así que no pueden ser la misma persona.', 'В древе они пара, поэтому это не может быть один человек.', 'Na árvore elas são um casal, então não podem ser a mesma pessoa.', 'Im Stammbaum sind sie ein Paar, also können sie nicht dieselbe Person sein.'],
  ['That would make somebody their own ancestor.', 'Alguien quedaría como su propio antepasado.', 'Тогда кто-то стал бы собственным предком.', 'Alguém seria seu próprio antepassado.', 'Jemand wäre dann sein eigener Vorfahre.'],
  // What the importer writes next to each link.
  ['Your file says this was disproven.', 'Tu archivo dice que esto se descartó.', 'В вашем файле отмечено, что это опровергнуто.', 'Seu arquivo diz que isso foi descartado.', 'In deiner Datei steht, dass das widerlegt wurde.'],
  ['The death is before the birth.', 'La muerte es anterior al nacimiento.', 'Смерть раньше рождения.', 'A morte é anterior ao nascimento.', 'Der Tod liegt vor der Geburt.'],
  ['There is a wedding before the age of 12.', 'Hay un casamiento antes de los 12 años.', 'Свадьба раньше 12 лет.', 'Há um casamento antes dos 12 anos.', 'Es gibt eine Hochzeit vor dem 12. Lebensjahr.'],
  ['There is a wedding after the death.', 'Hay un casamiento después de la muerte.', 'Свадьба после смерти.', 'Há um casamento depois da morte.', 'Es gibt eine Hochzeit nach dem Tod.'],
  ['A date is in the future.', 'Hay una fecha en el futuro.', 'Дата в будущем.', 'Há uma data no futuro.', 'Ein Datum liegt in der Zukunft.'],
  ['That zip has a password. Take it out of the zip first, and bring the file that was inside.', 'Ese zip tiene contraseña. Abrilo primero y traé el archivo que tiene adentro.', 'У этого zip-файла есть пароль. Сначала распакуйте его и принесите файл, который был внутри.', 'Esse zip tem senha. Abra-o primeiro e traga o arquivo que está dentro.', 'Diese Zip-Datei hat ein Passwort. Entpacke sie zuerst und nimm die Datei, die darin war.'],
  ['It would make somebody their own ancestor.', 'Alguien sería su propio antepasado.', 'Кто-то оказался бы собственным предком.', 'Alguém seria seu próprio antepassado.', 'Jemand wäre dann sein eigener Vorfahre.'],
  ['Your file has other parents for this person too.', 'Tu archivo tiene también otros padres para esta persona.', 'В вашем файле у этого человека есть и другие родители.', 'Seu arquivo também tem outros pais para esta pessoa.', 'In deiner Datei hat diese Person auch andere Eltern.'],
  ['Nobody has read the document again here.', 'Acá nadie volvió a leer el documento.', 'Здесь документ никто не перечитывал.', 'Aqui ninguém releu o documento.', 'Hier hat niemand das Dokument noch einmal gelesen.'],
  ['Nobody has checked it against a document here.', 'Acá nadie lo comparó con un documento.', 'Здесь это никто не сверял с документом.', 'Aqui ninguém comparou com um documento.', 'Hier hat das niemand mit einem Dokument verglichen.'],
  ['Nobody has checked it here.', 'Acá nadie lo revisó.', 'Здесь это никто не проверял.', 'Aqui ninguém conferiu.', 'Hier hat das niemand geprüft.'],
  ['It was in your file as proven.', 'Estaba en tu archivo como probado.', 'В вашем файле это отмечено как доказанное.', 'Estava no seu arquivo como provado.', 'In deiner Datei stand es als belegt.'],
  ['It was in your file as probable.', 'Estaba en tu archivo como probable.', 'В вашем файле это отмечено как вероятное.', 'Estava no seu arquivo como provável.', 'In deiner Datei stand es als wahrscheinlich.'],
  ['It was in your file as family.', 'Estaba en tu archivo como algo que sabe la familia.', 'В вашем файле отмечено, что это знает семья.', 'Estava no seu arquivo como algo que a família sabe.', 'In deiner Datei stand es als etwas, das die Familie weiß.'],
  ['It was in your file.', 'Estaba en tu archivo.', 'Это было в вашем файле.', 'Estava no seu arquivo.', 'Es stand in deiner Datei.'],
  ['Source without a title', 'Fuente sin título', 'Источник без названия', 'Fonte sem título', 'Quelle ohne Titel'],
];
const WHOLE = new Map(SAID.map(([en, ...rest]) => [en, rest]));
/** The same, for the ones with a name or a number inside. */
/** @type {[RegExp, (...said: string[]) => string[]][]} */
const PARTS = [
  [/^(.+) would have been (-?\d+) years old\.$/, (n, y) => [`${n} habría tenido ${y} años.`, `${n}: возраст был бы ${y}.`, `${n} teria ${y} anos.`, `${n} wäre ${y} Jahre alt gewesen.`]],
  [/^(.+) was born (\d+) years? later\.$/, (n, y) => [`${n} nació ${y} ${y === '1' ? 'año' : 'años'} después.`, `${n}: рождение позже, разница в годах: ${y}.`, `${n} nasceu ${y} ${y === '1' ? 'ano' : 'anos'} depois.`, `${n} wurde ${y} ${y === '1' ? 'Jahr' : 'Jahre'} später geboren.`]],
  [/^The baptism doesn't fit with the dates of (.+)\.$/, (n) => [`El bautismo no cierra con las fechas de ${n}.`, `Крещение не сходится с датами: ${n}.`, `O batismo não bate com as datas de ${n}.`, `Die Taufe passt nicht zu den Daten von ${n}.`]],
  [/^They would have lived (\d+) years\.$/, (n) => [`Habría vivido ${n} años.`, `Прожитых лет было бы ${n}.`, `Teria vivido ${n} anos.`, `Die Lebenszeit wären ${n} Jahre.`]],
  [/^(.+) died in (\d+(?: BC)?), before the birth\.$/, (n, y) => [`${n} murió en ${y}, antes del nacimiento.`, `${n}: год смерти ${y}, ещё до этого рождения.`, `${n} morreu em ${y}, antes do nascimento.`, `${n} starb ${y}, vor der Geburt.`]],
  [/^Marked as "(.+)" in your file\.$/, (k) => [`En tu archivo dice "${k}".`, `В вашем файле отмечено: «${k}».`, `No seu arquivo está como "${k}".`, `In deiner Datei steht „${k}“.`]],
  [/^Imported on ([\d-]+)\.$/, (d) => [`Importado el ${when(d, 'es')}.`, `Загружено ${when(d, 'ru')}.`, `Importado em ${when(d, 'pt')}.`, `Importiert am ${when(d, 'de')}.`]],
  [/^(.+) is already there as the (father|mother)\.$/, (n, w) => [`${n} ya está como ${w === 'father' ? 'padre' : 'madre'}.`, `${w === 'father' ? 'Отец' : 'Мать'} уже есть: ${n}.`, `${n} já está como ${w === 'father' ? 'pai' : 'mãe'}.`, `${n} ist schon als ${w === 'father' ? 'Vater' : 'Mutter'} eingetragen.`]],
];

/** Whether the page says this in every language by itself, so nobody has to translate it. @param {string} text */
export const known = (text) => plain(text, 'es') !== text;
/** Anything it doesn't know stays as it came: it may be somebody's own words. @template {string | undefined} S @param {S} text @param {string} lang @returns {S | string} */
export function plain(text, lang) {
  const k = at(lang);
  if (!k || !text) return text;
  const one = (/** @type {string} */ x) => WHOLE.get(x)?.[k - 1], named = (/** @type {string} */ x) => { for (const [re, f] of PARTS) { const m = re.exec(x); if (m) return f(...m.slice(1))[k - 1]; } return null; };
  // Several sentences together, like "It was in your file. Nobody has checked it here." Only when we know every one: half in each language helps nobody.
  /** @returns {string | null} */
  const all = (/** @type {string} */ x, left = 5) => { const whole = one(x); if (whole) return whole; if (!left) return named(x); for (let at = x.indexOf('. '); at > 0; at = x.indexOf('. ', at + 1)) { const first = x.slice(0, at + 1), a = one(first) ?? named(first), b = a && all(x.slice(at + 2), left - 1); if (b) return `${a} ${b}`; } return named(x); };
  return (text.length < 600 ? all(text) : one(text)) ?? text;
}

/** @type {Record<string, string[]>} */
const ODD = { 'Your file says this was disproven.': ['The file says this was disproven.', 'El archivo dice que esto se descartó.', 'В файле отмечено, что это опровергнуто.', 'O arquivo diz que isso foi descartado.', 'In der Datei steht, dass das widerlegt wurde.'], 'Your file has other parents for this person too.': ['There are other parents for this person here too.', 'Acá hay también otros padres para esta persona.', 'Здесь у этого человека записаны и другие родители.', 'Aqui há também outros pais para esta pessoa.', 'Hier stehen für diese Person auch andere Eltern.'] };
/** Why somebody is somebody's parent, without the importer's "it was in your file": that says nothing about where it comes from. What's left is a real reason or a warning, or nothing. @param {string | undefined} why @param {string} lang */
export function reason(why, lang) {
  const k = at(lang), left = (why ?? '').replace(/^It was in your file[^.]*\.\s*/, '').replace(/^Nobody has (checked it|read the document)[^.]*\.$/, ''), kind = /^Marked as "(.+)" in your file\.$/.exec(left)?.[1];
  if (kind) return [`Not by birth: ${kind}.`, `No de sangre: ${kind}.`, `Не по крови: ${kind}.`, `Não de sangue: ${kind}.`, `Nicht leiblich: ${kind}.`][k];
  return ODD[left]?.[k] ?? plain(left, lang);
}

/** The few words the importer puts in somebody's notes. @param {string | undefined} text @param {string} lang */
export const notes = (text, lang) => { const k = at(lang); return k ? text?.replace(/^Also: /gm, ['También: ', 'Другое имя: ', 'Também: ', 'Auch: '][k - 1]).replace(/^Nickname: /gm, ['Apodo: ', 'Прозвище: ', 'Apelido: ', 'Spitzname: '][k - 1]).replace(/^Work: /gm, ['Trabajo: ', 'Занятие: ', 'Trabalho: ', 'Beruf: '][k - 1]).replace(/^Cause of death: /gm, ['Causa de la muerte: ', 'Причина смерти: ', 'Causa da morte: ', 'Todesursache: '][k - 1]) : text; };

/** 1881-03-12, "about 1880" or "between 1884 and 1886", as people say them. @param {string | undefined} d @param {string} lang @returns {string} */
export function when(d, lang) {
  const k = at(lang), say = (/** @type {string} */ x) => when(x, lang);
  if (!d) return '';
  // A date from another calendar keeps what the paper says next to it.
  const both = /^(.*\d) \(([^()]+), (Hebrew|French) calendar\)$/.exec(d);
  if (both) return `${say(both[1])} (${both[2]}, ${both[3] === 'Hebrew' ? ['Hebrew calendar', 'calendario hebreo', 'еврейский календарь', 'calendário hebraico', 'jüdischer Kalender'][k] : ['French Republican calendar', 'calendario republicano francés', 'французский республиканский календарь', 'calendário republicano francês', 'französischer Revolutionskalender'][k]})`;
  const plus = /^(\d[\d-]*) (\(.+\))$/.exec(d);
  if (plus && !/ calendar\)$/.test(d)) return `${say(plus[1])} ${plus[2]}`;
  if (/^0\d{3}$/.test(d)) return String(Number(d));
  if (/^\d{1,4} BC$/.test(d)) return `${d.slice(0, -3)} ${['BC', 'a. C.', 'до н. э.', 'a.C.', 'v. Chr.'][k]}`;
  if (d.endsWith(' (julian calendar)')) return `${say(d.slice(0, -18))} ${['(old calendar)', '(calendario juliano)', '(по старому стилю)', '(calendário juliano)', '(julianischer Kalender)'][k]}`;
  if (/^\d{4}-\d\d(-\d\d)?$/.test(d)) { const day = new Date(d.length < 10 ? `${d}-01` : d); return Number.isNaN(+day) || !day.toISOString().startsWith(d) ? d : day.toLocaleDateString(LOCALE[/** @type {import('./types.ts').Lang} */ (lang)] ?? 'en', { day: d.length < 10 ? undefined : 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/ г\.$/, ''); }
  const two = /^(between|from) (.+) (?:and|to) (.+)$/.exec(d), one = /^(about|before|after) (.+)$/.exec(d);
  if (two) return two[1] === 'from' ? `${say(two[2])} – ${say(two[3])}` : `${['between', 'entre', 'между', 'entre', 'zwischen'][k]} ${say(two[2])} ${['and', 'y', 'и', 'e', 'und'][k]} ${say(two[3])}`;
  return one ? `${/** @type {Record<string, string[]>} */ ({ about: ['about', 'hacia', 'около', 'por volta de', 'um'], before: ['before', 'antes de', 'до', 'antes de', 'vor'], after: ['after', 'después de', 'после', 'depois de', 'nach'] })[one[1]][k]} ${say(one[2])}` : d;
}
