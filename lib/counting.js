// The names of what a page can say was used. The pages take them from here and lib/server/usage.js lets nothing else out, so what counts is written in one place.

/** @type {[string, RegExp][]} */
const AGENT_MATCH = [
  ['Codex', /codex/i],
  ['Claude', /claude|anthropic/i],
  ['ChatGPT', /chatgpt|openai/i],
  ['Cursor', /cursor/i],
  ['Copilot', /copilot/i],
  ['VS Code', /vs ?code|visual studio code/i],
  ['Windsurf', /windsurf|codeium/i],
  ['Gemini', /gemini/i],
  ['Antigravity', /antigravity/i],
  ['OpenClaw', /openclaw/i],
  ['OpenCode', /opencode/i],
  ['Cline', /\bcline\b/i],
  ['Roo', /\broo(?:\b|[-_])/i],
  ['Zed', /\bzed(?:\b|[-_])/i],
  ['Goose', /\bgoose(?:\b|[-_])/i],
  ['Raycast', /raycast/i],
  ['Cherry Studio', /cherry ?studio/i],
  ['LibreChat', /librechat/i],
  ['Le Chat', /le ?chat|mistral/i],
  ['Grok', /\bgrok(?:\b|[-_])/i],
  ['Perplexity', /perplexity/i],
  ['mcp-remote', /mcp[- ]remote/i],
];
const AGENTS = AGENT_MATCH.map(([name]) => name);
/** Which agent it is. It names itself, so only a name we know counts. */
export const agentOf = (name) => AGENT_MATCH.find(([, x]) => x.test(String(name ?? '')))?.[0] ?? 'another';
/** The agents by name, and any other. */
export const EVERY_AGENT = [...AGENTS, 'another'];

/** Where it was: signed in, its settings, the door, the page where an agent asks to come in, a family's link, a file somebody opened, or the invented family. */
export const WHERE = ['app', 'settings', 'door', 'connect', 'link', 'file', 'demo'];
export const TABS = ['check', 'tree', 'relatives', 'map', 'pictures', 'stories', 'questions', 'todo', 'chat', 'family'];

/** Buttons, by what they do. In the page each one has its name in data-press, and useCounting (hooks/use-counting.ts) says when it's pressed. */
export const PRESSES = [
  // At the top and around the tree.
  'share', 'family', 'comments', 'settings', 'next connect', 'next close', 'see as family', 'print or excel', 'open another', 'start a tree', 'who are you',
  // Looking around.
  'person', 'place', 'picture', 'everybody', 'cousins', 'timeline', 'stories', 'about a branch', 'about a question', 'about a task', 'answer question',
  // About somebody.
  'add photo', 'remove photo', 'same person', 'start from here', 'sources and proof',
  // Coming in and bringing a tree.
  'google', 'look without account', 'choose file', 'where is my file', 'invented family', 'language',
  // The family's link.
  'make link', 'copy link', 'stop sharing', 'save old file', 'show my tree', 'bring everything',
  // Letters and things to do.
  'email it', 'copy letter', 'i sent it', 'task done', 'open site', 'let ai send it',
  // The agent.
  'how to connect', 'what changed', 'undo', 'disconnect', 'searches',
  // In settings.
  'sign out', 'download tree', 'download with photos', 'download everything', 'delete account', 'help',
];
/** What somebody chose in Settings, and to what. */
export const SETTINGS = ['emails', 'counting', 'research', 'agent can prove', 'language', 'look'];
export const CHOSEN = ['on', 'off', 'en', 'es', 'ru', 'light', 'dark', 'device'];

/** The steps that agents have instructions for (components/app/steps.tsx). */
export const GUIDES = ['Claude', 'Claude Code', 'ChatGPT', 'Codex', 'Cursor', 'another'];
/** How far somebody gets with the instructions. After this, our server says the rest: agent_asked, agent_connected, agent_worked. */
export const SETUP = ['seen', 'opened', 'copied address', 'copied command', 'went there', 'copied words'];
/** What they see when the agent sends them to us. */
export const QUESTION = ['sign in first', 'asked', 'expired', 'failed', 'done'];
/** What didn't work, by its code, never by what it said. */
export const PROBLEMS = ['lost', 'busy', 'failed', 'enter', 'wrong file', 'another'];
/** Which action hit a problem, by fixed words only. */
export const PROBLEM_AT = ['make link', 'update link', 'link language', 'gather', 'save old file', 'comment', 'sign out', 'import', 'photo', 'begin', 'app'];
/** Why an agent call was refused, by fixed category only (never the error text). */
export const STOP_WHY = ['schema', 'rev', 'source', 'year', 'duplicate', 'dates', 'living', 'proven', 'limit', 'missing', 'other'];
/** Classifies a Refused message into one fixed word in STOP_WHY. */
export function stopWhy(said = '') {
  const m = String(said).replace(/^Step \d+ \(\w+\): /, '').split('\n')[0];
  if (/too many|too long|too big|at a time|as many pages/i.test(m)) return 'limit';
  if (/give the rev|changed .* since you read/i.test(m)) return 'rev';
  if (/has to be |is missing:|There is no \S+ here\. It takes |^[a-z0-9_.[\]]+ is [a-z0-9_-]+(?:, [a-z0-9_-]+)+(?: or [a-z0-9_-]+)?\.$/i.test(m)) return 'schema';
  if (/None of those sources says \d{4}/i.test(m)) return 'year';
  if (/has no source|nobody has seen here|only stands on a web page|needs a page|needs the page|needs its page|needs at least one source|needs its address|nothing would say it|Say who told you|open_page first|memory, with who said it/i.test(m)) return 'source';
  if (/already exists|already there as the|Two parents are already|already on their list|already a family/i.test(m)) return 'duplicate';
  if (/before the birth|years old|born \d+ years? later|dates or people is wrong|own ancestor|cannot be|after the death|parent and child/i.test(m)) return 'dates';
  if (/is living|somebody living|Is .+ alive|living people/i.test(m)) return 'living';
  if (/proved|checked this link|hasn't allowed|Show the person|Ask the person|only lets you read|family's page|put there by hand/i.test(m)) return 'proven';
  if (/There is no |does not exist|no longer exists|not here|isn't there|not a page|is lost|not a picture|no guide|not found|no change|needs a control|Fill in|made nothing before/i.test(m)) return 'missing';
  return 'other';
}
