// The names of what a page can say was used. The pages take them from here and lib/server/usage.js lets nothing else out, so what counts is written in one place.

const AGENTS = ['Claude', 'ChatGPT', 'Codex', 'Cursor', 'Gemini', 'Copilot', 'Grok', 'Perplexity', 'Windsurf', 'Zed'];
/** Which agent it is. It names itself, so only a name we know counts. */
export const agentOf = (name) => AGENTS.find((a) => String(name).toLowerCase().includes(a.toLowerCase())) ?? 'another';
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
export const PROBLEM_AT = ['make link', 'update link', 'link language', 'gather', 'save old file', 'comment', 'sign out', 'import', 'photo', 'app'];
