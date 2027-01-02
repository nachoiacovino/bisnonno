// The Model Context Protocol, by hand and without dependencies: https://modelcontextprotocol.io/specification/2026-07-28
// It speaks the version without sessions, and the older ones that start with initialize. Nothing is remembered between messages.
import { GUIDE } from './guide.js';
import { ModelError } from './model.js';
import { Refused } from './shared.js';
import { PageError } from './web.js';

const NEW = ['2026-07-28'], OLD = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const ME = { name: 'bisnonno', title: 'Bisnonno', version: '0.1.0', websiteUrl: 'https://bisnonno.com' };
const META = 'io.modelcontextprotocol/';
class Wrong extends Error { constructor(code, message, status = 400, data) { super(message); Object.assign(this, { code, status, data }); } }

/** tools(): the ones this agent may use. call(name, args): what it says. Refusals go back as text, so the agent can fix them. */
export function speaker({ tools, call }) {
  async function use({ name, arguments: args } = {}) {
    if (typeof name !== 'string') throw new Wrong(-32602, 'Which tool?');
    try {
      const said = await call(name, args ?? {});
      if (said === null) throw new Wrong(-32602, `Unknown tool: ${name}`);
      return { content: typeof said === 'string' ? [{ type: 'text', text: said }] : said, isError: false };
    } catch (e) {
      if (e instanceof Wrong || e.needs) throw e;
      if (e?.name === 'Conflict') return { content: [{ type: 'text', text: 'Not done: Something else changed the tree while saving. Try again.' }], isError: true };
      if (!(e instanceof Refused || e instanceof PageError || e instanceof ModelError || e.kind === 'said')) { console.error('mcp:', name, e); return { content: [{ type: 'text', text: 'Something broke on our side, and nothing was changed. Try again in a minute.' }], isError: true }; }
      return { content: [{ type: 'text', text: `Not done: ${e.message.replaceAll('ask_person', 'save_task')}` }], isError: true };
    }
  }
  /** One message in, { status, body } out. body is null when nothing has to be said. */
  return async function answer(m, header = () => undefined, http = false) {
    const id = m?.id, asks = id !== undefined;
    let modern = false;
    try {
      if (!m || typeof m !== 'object' || Array.isArray(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string' || (asks && typeof id !== 'string' && typeof id !== 'number')) throw new Wrong(-32600, 'That is not a JSON-RPC message.');
      if (!asks) return { status: 202, body: null };
      const meta = m.params?._meta ?? {}, said = meta[`${META}protocolVersion`], head = header('mcp-protocol-version');
      modern = said !== undefined || NEW.includes(head) || m.method === 'server/discover';
      if (modern && http) {
        const name = header('mcp-name'), plain = /^=\?base64\?(.*)\?=$/.exec(name ?? '')?.[1];
        const off = head !== said ? 'MCP-Protocol-Version' : header('mcp-method') !== m.method ? 'Mcp-Method' : m.method === 'tools/call' && (plain === undefined ? name : Buffer.from(plain, 'base64').toString('utf8')) !== m.params?.name ? 'Mcp-Name' : null;
        if (off) throw new Wrong(-32020, `Header mismatch: ${off} is missing or says something else than the message.`);
      }
      if (modern && !NEW.includes(said)) throw new Wrong(-32022, 'Unsupported protocol version', 400, { supported: [...NEW, ...OLD], requested: said ?? null });
      if (modern && typeof meta[`${META}clientCapabilities`] !== 'object') throw new Wrong(-32602, `_meta needs ${META}clientCapabilities.`);
      if (!modern && http && head && !OLD.includes(head)) throw new Wrong(-32022, 'Unsupported protocol version', 400, { supported: [...NEW, ...OLD], requested: head });
      const fresh = (ms) => (modern ? { ttlMs: ms, cacheScope: 'private' } : {});
      let result;
      if (m.method === 'server/discover') result = { supportedVersions: NEW, capabilities: { tools: {} }, instructions: GUIDE, ...fresh(3_600_000) };
      else if (m.method === 'initialize' && !modern) result = { protocolVersion: OLD.includes(m.params?.protocolVersion) ? m.params.protocolVersion : OLD[0], capabilities: { tools: {} }, serverInfo: ME, instructions: GUIDE };
      else if (m.method === 'ping' && !modern) result = {};
      else if (m.method === 'tools/list') result = { tools: tools(), ...fresh(300_000) };
      else if (m.method === 'tools/call') result = await use(m.params);
      else throw new Wrong(-32601, `There is no ${m.method.slice(0, 80)} here.`, modern ? 404 : 200);
      return { status: 200, body: { jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...result, _meta: { [`${META}serverInfo`]: ME } } : result } };
    } catch (e) {
      if (e.needs) return { status: 403, needs: e.needs, body: { jsonrpc: '2.0', id, error: { code: -32000, message: e.message } } };
      if (!(e instanceof Wrong)) console.error('mcp:', e);
      const w = e instanceof Wrong ? e : new Wrong(-32603, 'Something broke on our side.', 500);
      return { status: w.status, body: { jsonrpc: '2.0', id: id ?? null, error: { code: w.code, message: w.message, ...(w.data && { data: w.data }) } } };
    }
  };
}

/** One message on each line, for an agent that starts Bisnonno itself. */
export async function overLines(answer, input = process.stdin, output = process.stdout) {
  let rest = '';
  for await (const chunk of input.setEncoding('utf8')) {
    rest += chunk;
    const lines = rest.split('\n');
    rest = lines.pop();
    for (const l of lines) if (l.trim()) {
      let m; try { m = JSON.parse(l); } catch { m = null; }
      const { body } = await answer(m);
      if (body) output.write(`${JSON.stringify(body)}\n`);
    }
  }
}
