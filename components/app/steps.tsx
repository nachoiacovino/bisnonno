'use client';

// How to connect each agent, step by step.
import type { ReactNode } from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Small, Web } from '@/components/tree';
import { CopyButton } from '@/components/windows';
import { useExternalSync } from '@/hooks/use-external-sync';
import { setup } from '@/lib/browser';
import { inApp as T } from '@/lib/say';
import { useStore } from '@/lib/store';
import { app } from './state';

/** setup: which step of connecting an agent copying this is. */
export const Code = ({ text, setup: step }: { text: string; setup?: string }) => <span className="block py-0.5" data-setup={step}><code className="text-[0.9rem] [overflow-wrap:anywhere]">{text}</code> <CopyButton value={text} /></span>;
/** Shown only on phones, where adding an MCP connector or exporting a GEDCOM is much harder. */
export function OnComputer({ about }: { about: string }) {
  const link = `${location.origin}/app/`;
  return (
    <div className="mt-4 hidden bg-sheet px-3.5 py-3 handheld:block">
      <p>{about}</p>
      <p className="mt-1.5"><code className="text-[0.9rem] [overflow-wrap:anywhere]">{link}</code> <CopyButton value={link}>{T('Copy link', 'Copiar enlace', 'Скопировать ссылку')}</CopyButton></p>
    </div>
  );
}
const How = ({ name, guide = name, hint, before, steps, after }: { name: string; guide?: string; hint?: string; before?: ReactNode; steps: ReactNode[]; after?: ReactNode }) => (
  <Collapsible className="mt-2" onOpenChange={(open) => { if (open) setup('opened', guide); }}>
    <CollapsibleTrigger className="py-1"><b className="font-semibold">{name}</b>{hint && <span className="ml-2 text-[0.9rem] text-soft">{hint}</span>}</CollapsibleTrigger>
    <CollapsibleContent>
      {before}
      <ol data-guide={guide} className="list-decimal space-y-1.5 pl-5">{steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
      {after}
    </CollapsibleContent>
  </Collapsible>
);
export function Steps() {
  const started = useStore(app, (x) => !!x.s?.family.root), url = `${location.origin}/mcp`, yes = T('A page of Bisnonno opens. Choose what it may do and press Connect.', 'Se abre una página de Bisnonno. Elegí qué puede hacer y tocá Conectar.', 'Откроется страница Bisnonno. Выберите, что ему можно, и нажмите «Подключить».'), paste = T('Paste the address from above.', 'Pegá la dirección de arriba.', 'Вставьте адрес, указанный выше.'), onComputer = T('On a computer, open ', 'En una computadora, abrí ', 'На компьютере откройте ');
  const chatgptPrompt = T('I want to build my family tree. Interview me, 1 to 3 short questions at a time, starting with me, my parents and my grandparents. Never guess. When I say done, give me a GEDCOM 5.5.1 UTF-8 file (.ged) with only what I told you.', 'Quiero armar mi árbol familiar. Entrevistame de 1 a 3 preguntas cortas por vez, empezando por mí, mis padres y mis abuelos. No inventes nada. Cuando te diga listo, dame un archivo GEDCOM 5.5.1 UTF-8 (.ged) solo con lo que te conté.', 'Я хочу составить семейное древо. Задавай по 1–3 коротких вопроса за раз, начиная с меня, родителей и бабушек с дедушками. Ничего не выдумывай. Когда я скажу «готово», сделай файл GEDCOM 5.5.1 UTF-8 (.ged) только с тем, что я рассказал.');
  useExternalSync(() => setup('seen'), [], 'servidor');
  return (
    <>
      <OnComputer about={T('Connecting an AI is done on a computer. Open this link there with the same Google account:', 'Conectar una IA se hace en una computadora. Abrí este enlace ahí con la misma cuenta de Google:', 'Подключать ИИ удобнее на компьютере. Откройте там эту ссылку под тем же аккаунтом Google:')} />
      <p className="mt-3">{T('Every agent needs this address:', 'Todos los agentes necesitan esta dirección:', 'Любому агенту нужен этот адрес:')}</p><Code text={url} setup="copied address" />
      <How name="Claude" hint={T('works on the free plan', 'anda con el plan gratis', 'работает на бесплатном тарифе')} steps={[<>{onComputer}<Web href="https://claude.ai/customize/connectors">claude.ai/customize/connectors</Web>{T(' and choose Add custom connector.', ' y elegí Add custom connector.', ' и выберите Add custom connector.')}</>, paste, T('Press Connect next to Bisnonno.', 'Tocá Connect al lado de Bisnonno.', 'Нажмите Connect рядом с Bisnonno.'), yes, T('In a chat, press + and turn Bisnonno on.', 'En un chat, tocá + y activá Bisnonno.', 'В чате нажмите + и включите Bisnonno.')]} />
      <How name="Claude Code" steps={[<>{T('In the terminal: ', 'En la terminal: ', 'В терминале: ')}<Code text={`claude mcp add --transport http --scope user bisnonno ${url}`} /></>, <Code key="l" text="claude mcp login bisnonno" />, yes]} />
      <How name="ChatGPT"
        hint={T('needs a custom MCP server for now', 'por ahora pide servidor MCP propio', 'пока нужен свой MCP-сервер')}
        before={<p className="mb-2 text-[0.95rem] text-soft">{T('Our official ChatGPT plugin is waiting for OpenAI\'s review. Connecting directly right now needs a custom MCP server (OpenAI\'s help only confirms full support on Business, Enterprise and Edu plans; if needed, turn on Developer Mode in ChatGPT Settings first).', 'Nuestro plugin oficial de ChatGPT está esperando revisión de OpenAI. Para conectarlo directo ahora hace falta un servidor MCP propio (la ayuda de OpenAI solo confirma la función completa en Business, Enterprise y Edu; si hace falta, activá Developer Mode en los ajustes de ChatGPT).', 'Наш официальный плагин для ChatGPT ждёт проверки OpenAI. Сейчас прямое подключение требует свой MCP-сервер (в справке OpenAI полная поддержка подтверждена только для тарифов Business, Enterprise и Edu; при необходимости сначала включите Developer Mode в настройках ChatGPT).')}</p>}
        steps={[<>{onComputer}<Web href="https://chatgpt.com/plugins">chatgpt.com/plugins</Web>{T(', press + and choose Add custom MCP server.', ', tocá + y elegí Add custom MCP server.', ', нажмите + и выберите Add custom MCP server.')}</>, paste, yes]}
        after={
          <div className="mt-2.5 bg-ground px-3.5 py-3 text-[0.95rem]">
            <p><b className="font-semibold">{T('Don\'t see that button?', '¿No ves ese botón?', 'Нет этой кнопки?')}</b> {T('Claude works on its free plan (above), or use ChatGPT without connecting anything — paste this in ChatGPT, then upload the .ged file here:', 'Claude anda con su plan gratis (arriba), o usá ChatGPT sin conectar nada — pegá esto en ChatGPT y después subí acá el archivo .ged:', 'Claude работает на бесплатном тарифе (выше), либо используйте ChatGPT без подключения — вставьте это в чат, а потом загрузите файл .ged сюда:')}</p>
            <Code text={chatgptPrompt} />
          </div>
        }
      />
      <How name="Codex" steps={[<Code key="a" text={`codex mcp add bisnonno --url ${url}`} />, <Code key="l" text="codex mcp login bisnonno" />, yes]} />
      <How name="Cursor" steps={[<>{T('Add this to ', 'Agregá esto en ', 'Добавьте это в ')}<code>~/.cursor/mcp.json</code>:<Code text={JSON.stringify({ mcpServers: { bisnonno: { url } } })} /></>, T('In Settings, MCP, press Connect.', 'En Settings, MCP, tocá Connect.', 'В Settings, MCP нажмите Connect.'), yes]} />
      <How name={T('Another one', 'Otro', 'Другой')} guide="another" steps={[T('Look for "MCP" or "connectors" in its settings and add the address. It has to know how to sign in with OAuth.', 'Buscá "MCP" o "conectores" en sus ajustes y agregá la dirección. Tiene que saber entrar con OAuth.', 'Найдите в настройках «MCP» или «connectors» и добавьте адрес. Агент должен уметь входить через OAuth.')]} />
      <p className="mt-4"><b className="font-semibold">{T('Then tell it:', 'Después decile:', 'Затем напишите ему:')}</b></p>
      <Code setup="copied words" text={started ? T('Read my tree in Bisnonno and tell me where it\'s weakest.', 'Leé mi árbol en Bisnonno y decime dónde es más débil.', 'Прочитай моё древо в Bisnonno и скажи, где оно слабее всего.') : T('Let\'s start my family tree in Bisnonno. Ask me who I remember.', 'Empecemos mi árbol en Bisnonno. Preguntame a quién recuerdo.', 'Давай начнём моё древо в Bisnonno. Спроси, кого я помню.')} />
      <Small className="mt-3">{T('It can\'t save a date, a place or a parent without a source, mark a parent as proven, or see details of living people.', 'No puede guardar una fecha, un lugar o un padre sin fuente, ni dar a un padre por probado, ni ver datos de gente viva.', 'Он не может записать дату, место или родителя без источника, подтвердить родителя или увидеть подробности о живых.')}</Small>
    </>
  );
}
