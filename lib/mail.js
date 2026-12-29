// What the emails to whoever keeps a tree say, in the language they shared it in.
export const FAMILY_LANGS = ['en', 'es', 'ru'];
const WORDS = {
  en: ['Your family wrote on your tree', 'Somebody in your family left a comment on your tree in Bisnonno.', 'Read it and answer here:', 'We don\'t put what they wrote in this email, because comments are private. You won\'t get another one until you\'ve looked, or until tomorrow.', 'You can turn these emails off in Settings.'],
  es: ['Tu familia escribió en tu árbol', 'Alguien de tu familia dejó un comentario en tu árbol de Bisnonno.', 'Leelo y respondé acá:', 'No ponemos lo que escribió en este email, porque los comentarios son privados. No te llega otro hasta que lo mires, o hasta mañana.', 'Podés apagar estos emails en Ajustes.'],
  ru: ['Семья написала в вашем древе', 'Кто-то из семьи оставил комментарий в вашем древе на Bisnonno.', 'Прочитать и ответить можно здесь:', 'Сам комментарий в письмо мы не вставляем: он личный. Следующее письмо придёт только после того, как вы заглянете в древо, или не раньше завтрашнего дня.', 'Отключить эти письма можно в настройках.'],
};
/** @param {string} lang @param {string} link */
export function words(lang, link) {
  const [subject, what, go, why, off] = WORDS[lang];
  return { subject, text: [what, '', go, link, '', why, off, '', 'Bisnonno'].join('\n') };
}
