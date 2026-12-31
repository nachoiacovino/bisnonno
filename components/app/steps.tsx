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
const How = ({ name, guide = name, steps }: { name: string; guide?: string; steps: ReactNode[] }) => <Collapsible className="mt-2" onOpenChange={(open) => { if (open) setup('opened', guide); }}><CollapsibleTrigger className="py-1"><b className="font-semibold">{name}</b></CollapsibleTrigger><CollapsibleContent><ol data-guide={guide} className="list-decimal space-y-1.5 pl-5">{steps.map((x, i) => <li key={i}>{x}</li>)}</ol></CollapsibleContent></Collapsible>;
export function Steps() {
  const started = useStore(app, (x) => !!x.s?.family.root), url = `${location.origin}/mcp`, yes = T('A page of Bisnonno opens. Choose what it may do and press Connect.', 'Se abre una página de Bisnonno. Elegí qué puede hacer y tocá Conectar.', 'Откроется страница Bisnonno. Выберите, что ему можно, и нажмите «Подключить».'), paste = T('Paste the address from above.', 'Pegá la dirección de arriba.', 'Вставьте адрес, указанный выше.'), onComputer = T('On a computer, open ', 'En una computadora, abrí ', 'На компьютере откройте ');
  useExternalSync(() => setup('seen'), [], 'servidor');
  return (
    <>
      <p className="mt-3">{T('Every agent needs this address:', 'Todos los agentes necesitan esta dirección:', 'Любому агенту нужен этот адрес:')}</p><Code text={url} setup="copied address" />
      <How name="Claude" steps={[<>{onComputer}<Web href="https://claude.ai/customize/connectors">claude.ai/customize/connectors</Web>{T(' and choose Add custom connector.', ' y elegí Add custom connector.', ' и выберите Add custom connector.')}</>, paste, T('Press Connect next to Bisnonno.', 'Tocá Connect al lado de Bisnonno.', 'Нажмите Connect рядом с Bisnonno.'), yes, T('In a chat, press + and turn Bisnonno on.', 'En un chat, tocá + y activá Bisnonno.', 'В чате нажмите + и включите Bisnonno.')]} />
      <How name="Claude Code" steps={[<>{T('In the terminal: ', 'En la terminal: ', 'В терминале: ')}<Code text={`claude mcp add --transport http --scope user bisnonno ${url}`} /></>, <Code key="l" text="claude mcp login bisnonno" />, yes]} />
      <How name="ChatGPT" steps={[<>{onComputer}<Web href="https://chatgpt.com/plugins">chatgpt.com/plugins</Web>{T(', press + and choose Add custom MCP server.', ', tocá + y elegí Add custom MCP server.', ', нажмите + и выберите Add custom MCP server.')}</>, paste, yes, T('OpenAI decides which plans can do this. On some, it can only read.', 'OpenAI decide qué planes lo permiten. En algunos, solo puede leer.', 'Какие подписки это позволяют, решает OpenAI. На некоторых можно только читать.')]} />
      <How name="Codex" steps={[<Code key="a" text={`codex mcp add bisnonno --url ${url}`} />, <Code key="l" text="codex mcp login bisnonno" />, yes]} />
      <How name="Cursor" steps={[<>{T('Add this to ', 'Agregá esto en ', 'Добавьте это в ')}<code>~/.cursor/mcp.json</code>:<Code text={JSON.stringify({ mcpServers: { bisnonno: { url } } })} /></>, T('In Settings, MCP, press Connect.', 'En Settings, MCP, tocá Connect.', 'В Settings, MCP нажмите Connect.'), yes]} />
      <How name={T('Another one', 'Otro', 'Другой')} guide="another" steps={[T('Look for "MCP" or "connectors" in its settings and add the address. It has to know how to sign in with OAuth.', 'Buscá "MCP" o "conectores" en sus ajustes y agregá la dirección. Tiene que saber entrar con OAuth.', 'Найдите в настройках «MCP» или «connectors» и добавьте адрес. Агент должен уметь входить через OAuth.')]} />
      <p className="mt-4"><b className="font-semibold">{T('Then tell it:', 'Después decile:', 'Затем напишите ему:')}</b></p>
      <Code setup="copied words" text={started ? T('Read my tree in Bisnonno and tell me where it\'s weakest.', 'Leé mi árbol en Bisnonno y decime dónde es más débil.', 'Прочитай моё древо в Bisnonno и скажи, где оно слабее всего.') : T('Let\'s start my family tree in Bisnonno. Ask me who I remember.', 'Empecemos mi árbol en Bisnonno. Preguntame a quién recuerdo.', 'Давай начнём моё древо в Bisnonno. Спроси, кого я помню.')} />
      <Small className="mt-3">{T('It can\'t save a date, a place or a parent without a source, mark a parent as proven, or see details of living people.', 'No puede guardar una fecha, un lugar o un padre sin fuente, ni dar a un padre por probado, ni ver datos de gente viva.', 'Он не может записать дату, место или родителя без источника, подтвердить родителя или увидеть подробности о живых.')}</Small>
    </>
  );
}
