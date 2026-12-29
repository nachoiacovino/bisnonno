// What our emails say. First, the one to whoever keeps a tree, in the language they shared it in.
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

// The link that somebody on their phone asked for, to open on their computer. Nothing they wrote is in it, because anybody can type anybody's address.
const START = {
  en: ['Your link to start your family tree', 'This is the link you asked for on your phone. Open it on your computer:', 'If you already have a tree in Ancestry, MyHeritage or another program, this is how to bring it:', '/gedcom/', 'If you don\'t, start from what you remember, with your own AI.', 'It\'s only this email: you\'re not on any list. If you didn\'t ask for it, somebody typed your address by mistake, and you can ignore it.'],
  es: ['Tu enlace para empezar tu árbol familiar', 'Este es el enlace que pediste en el teléfono. Abrilo en la computadora:', 'Si ya tenés un árbol en Ancestry, MyHeritage u otro programa, así lo traés:', '/es/gedcom/', 'Si no, empezá por lo que recordás, con tu propia IA.', 'Es solo este email: no quedás en ninguna lista. Si no lo pediste, alguien escribió tu dirección por error y no tenés que hacer nada.'],
  ru: ['Ваша ссылка, чтобы начать семейное древо', 'Это ссылка, которую вы запросили на телефоне. Откройте её на компьютере:', 'Если у вас уже есть древо в Ancestry, MyHeritage или другой программе, здесь написано, как его перенести (на английском):', '/gedcom/', 'Если нет, начните с того, что помните, со своим ИИ.', 'Это единственное письмо: ни в какие списки мы вас не добавили. Если вы его не запрашивали, кто-то по ошибке ввёл ваш адрес, и письмо можно не читать.'],
};
/** @param {string} lang one of FAMILY_LANGS @param {string} site */
export function start(lang, site) {
  const [subject, here, bring, how, or, once] = START[lang];
  // The end of the address only says that it came from an email, to know if this is any use.
  return { subject, text: [here, `${site}/app/?utm_source=email`, '', bring, site + how, '', or, '', once, '', 'Bisnonno'].join('\n') };
}
