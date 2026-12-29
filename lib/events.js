// What can happen to somebody, and who people are to each other, in the three languages.
const AT = { en: 0, es: 1, ru: 2 };
const WORDS = {
  family: ['Family', 'Familia', 'Семья'], life: ['Life', 'Su vida', 'Жизнь'], papers: ['Documents', 'Documentos', 'Документы'], sure: ['How sure is this?', '¿Qué tan seguro es?', 'Насколько это точно?'],
  father: ['Father', 'Padre', 'Отец'], mother: ['Mother', 'Madre', 'Мать'], parents: ['Parents', 'Padres', 'Родители'], husband: ['Husband', 'Marido', 'Муж'], wife: ['Wife', 'Esposa', 'Жена'], partner: ['Partner', 'Pareja', 'Пара'],
  children: ['Children', 'Hijos', 'Дети'], siblings: ['Brothers and sisters', 'Hermanos', 'Братья и сёстры'], unknown: ['We don\'t know yet', 'Todavía no sabemos', 'Пока не знаем'],
  see: ['See the page', 'Ver la página', 'Посмотреть страницу'], bigger: ['Press it to see it bigger', 'Tocala para verla más grande', 'Нажмите, чтобы увеличить'], archive: ['See it in the archive', 'Verlo en el archivo', 'Посмотреть в архиве'],
  BIRT: ['Born', 'Nacimiento', 'Рождение'], DEAT: ['Died', 'Muerte', 'Смерть'], BAPM: ['Baptised', 'Bautismo', 'Крещение'], CHR: ['Baptised', 'Bautismo', 'Крещение'], RESI: ['Lived here', 'Vivió acá', 'Место жизни'], EDUC: ['Studied', 'Estudios', 'Учёба'], GRAD: ['Finished school', 'Se recibió', 'Окончание учёбы'], EMIG: ['Left', 'Se fue', 'Отъезд'], IMMI: ['Arrived', 'Llegó', 'Приезд'], NATU: ['Became a citizen', 'Se hizo ciudadano', 'Гражданство'], CENS: ['Census', 'Censo', 'Перепись'], RETI: ['Retired', 'Se jubiló', 'Выход на пенсию'], BURI: ['Buried', 'Entierro', 'Похороны'], CREM: ['Cremated', 'Cremación', 'Кремация'], MARR: ['Wedding', 'Casamiento', 'Свадьба'], EVEN: ['', '', ''], FACT: ['', '', ''],
  OCCU: ['Work', 'Trabajo', 'Занятие'], RELI: ['Religion', 'Religión', 'Вера'], TITL: ['Title', 'Título', 'Титул'], NATI: ['Nationality', 'Nacionalidad', 'Национальность'], PROP: ['Property', 'Propiedad', 'Имущество'], DSCR: ['Description', 'Descripción', 'Описание'], ADOP: ['Adopted', 'Adopción', 'Усыновление'], CHRA: ['Baptised as an adult', 'Bautismo de grande', 'Крещение во взрослом возрасте'], CONF: ['Confirmation', 'Confirmación', 'Конфирмация'], FCOM: ['First communion', 'Primera comunión', 'Первое причастие'], ORDN: ['Ordained', 'Ordenación', 'Рукоположение'], BARM: ['Bar mitzvah', 'Bar mitzvá', 'Бар-мицва'], BASM: ['Bat mitzvah', 'Bat mitzvá', 'Бат-мицва'], BLES: ['Blessing', 'Bendición', 'Благословение'], PROB: ['Probate', 'Sucesión', 'Утверждение завещания'], WILL: ['Will', 'Testamento', 'Завещание'], MILI: ['Military service', 'Servicio militar', 'Военная служба'],
  ENGA: ['Engaged', 'Compromiso', 'Помолвка'], MARB: ['Wedding announced', 'Publicación del casamiento', 'Оглашение брака'], MARC: ['Marriage contract', 'Contrato de matrimonio', 'Брачный договор'], DIV: ['Divorced', 'Divorcio', 'Развод'], DIVF: ['Asked for a divorce', 'Pedido de divorcio', 'Подача на развод'], ANUL: ['Marriage annulled', 'Matrimonio anulado', 'Брак признан недействительным'], _PAIR: ['About the couple', 'Sobre la pareja', 'О паре'],
  // What some programs add.
  _ASSO: ['Close to them', 'Gente cercana', 'Близкие люди'],
  _MORE: ['Also in the file', 'También en el archivo', 'Ещё в файле'],
  _SEPR: ['Separated', 'Separación', 'Раздельное проживание'],
  NCHI: ['Children, says the file', 'Hijos, según el archivo', 'Детей, по данным файла'],
  NMR: ['Marriages, says the file', 'Casamientos, según el archivo', 'Браков, по данным файла'],
  CAST: ['Social group', 'Grupo social', 'Сословие'],
  MARL: ['Marriage licence', 'Licencia de matrimonio', 'Разрешение на брак'],
  MARS: ['Marriage settlement', 'Acuerdo matrimonial', 'Брачное соглашение'],
  BAPL: ['Temple baptism (Latter-day Saints)', 'Bautismo en el templo (mormón)', 'Крещение в храме (мормоны)'],
  CONL: ['Temple confirmation', 'Confirmación en el templo', 'Конфирмация в храме'],
  WAC: ['Temple initiatory', 'Iniciatoria en el templo', 'Предварительные обряды в храме'],
  INIL: ['Temple initiatory', 'Iniciatoria en el templo', 'Предварительные обряды в храме'],
  ENDL: ['Temple endowment', 'Investidura en el templo', 'Облечение в храме'],
  SLGC: ['Sealed to parents', 'Sellamiento a los padres', 'Запечатывание к родителям'],
  SLGS: ['Sealed to spouse', 'Sellamiento al cónyuge', 'Запечатывание к супругу'],
  _BIRT: ['Another birth in the file', 'Otro nacimiento en el archivo', 'Другая запись о рождении в файле'], _DEAT: ['Another death in the file', 'Otra muerte en el archivo', 'Другая запись о смерти в файле'],
};
export const word = (key, lang) => WORDS[key]?.[AT[lang] ?? 0];
/** What happened, in words: our own for the usual things, and the file's for the rest. */
export const happened = (e, lang) => word(e.what, lang) ?? e.what;
