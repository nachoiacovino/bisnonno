// One request to OpenAI's Responses API, read as a stream until it says it finished.
export class ModelError extends Error {
  constructor(code, message, status) { super(message); this.code = code; this.status = status; }
}

const pause = (ms, signal) => new Promise((ok, no) => {
  const t = setTimeout(ok, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true });
});

export async function* events(body) {
  const decoder = new TextDecoder();
  let rest = '';
  for await (const chunk of body) {
    rest += decoder.decode(chunk, { stream: true });
    const parts = rest.split(/\r?\n\r?\n/);
    rest = parts.pop();
    for (const p of parts) {
      const data = p.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
      if (data && data !== '[DONE]') yield JSON.parse(data);
    }
  }
}

/** What they chose, or the first one that isn't a special size: with a key they pay for it. */
export function usual(models, chosen) {
  const id = (models.find((m) => m.id === chosen) ?? models.find((m) => !/-(pro|mini|nano|chat|max)\b/.test(m.id)) ?? models[0])?.id;
  if (!id) throw new ModelError('no_models', 'This account has no models available.');
  return id;
}

export class Model {
  constructor({ auth, base = 'https://api.openai.com/v1', wait = 2000 }) { Object.assign(this, { auth, base, wait }); }

  async #send(path, init, signal) {
    for (let renewed = false; ; renewed = true) {
      const token = await this.auth.token({ force: renewed });
      let r;
      try { r = await fetch(this.base + path, { ...init, headers: { ...init?.headers, Authorization: `Bearer ${token}` }, signal }); } catch (e) {
        if (signal?.aborted) throw e;
        throw new ModelError('offline', 'Could not reach OpenAI. Check your connection.');
      }
      if (r.status !== 401 || renewed || this.auth.status().mode !== 'plan') return r;
    }
  }

  async #fail(r) {
    const text = await r.text().catch(() => '');
    let body = {};
    try { body = JSON.parse(text); } catch { /* not every refusal is JSON */ }
    const e = body.error ?? {};
    throw new ModelError(e.code ?? `http_${r.status}`, e.message ?? (typeof body.detail === 'string' ? body.detail : `OpenAI answered ${r.status}.`), r.status);
  }

  async list() {
    const r = await this.#send('/models', {}, AbortSignal.timeout(20_000));
    if (!r.ok) await this.#fail(r);
    const body = await r.json();
    if (body.models) return body.models.filter((m) => m.visibility === 'list').map((m) => ({ id: m.slug, name: m.display_name ?? m.slug }));
    // An API key gets the full catalogue: keep the general models and leave out dated copies and the ones made for doctors, lawyers or security.
    const ids = (body.data ?? []).map((m) => m.id).filter((id) => /^gpt-[5-9](\.\d+)?(-[a-z]+)?$/.test(id) && !/audio|realtime|image|search|transcribe|tts|codex|cyber|rosalind/.test(id)).sort().reverse();
    // They pay for it, so the newest middle one goes first and is the one they get unless they choose. The biggest costs four times as much.
    const first = ids.find((id) => id.endsWith('-sol'));
    return [...(first ? [first] : []), ...ids.filter((id) => id !== first)].map((id) => ({ id, name: id }));
  }

  async respond({ input, tools, instructions, model, signal, onText }) {
    const body = JSON.stringify({ model, instructions, input, tools, store: false, stream: true, include: ['reasoning.encrypted_content'] });
    for (let attempt = 0; ; attempt++) {
      let started = false;
      try {
        const r = await this.#send('/responses', { method: 'POST', body, headers: { 'Content-Type': 'application/json' } }, signal);
        if (!r.ok) await this.#fail(r);
        const items = [];
        for await (const e of events(r.body)) {
          if (e.type === 'response.output_text.delta') { started = true; onText?.(e.delta); }
          else if (e.type === 'response.output_item.done') items.push(e.item);
          else if (e.type === 'response.completed') return { items: items.length ? items : e.response.output ?? [], usage: e.response.usage };
          else if (e.type === 'response.failed' || e.type === 'error') { const x = e.response?.error ?? e.error ?? e; throw new ModelError(x.code ?? 'failed', x.message ?? 'The model stopped with an error.'); }
          else if (e.type === 'response.incomplete') throw new ModelError('incomplete', 'The answer was cut off. Try a smaller question.');
        }
        throw new ModelError('dropped', 'The connection dropped before the answer finished.');
      } catch (e) {
        if (signal?.aborted) throw e;
        // Only try again when nothing was shown yet and the trouble looks temporary.
        const again = !started && attempt < 2 && (e.status >= 500 || ['dropped', 'offline', 'subscription_sharing_usage_unavailable', 'server_error'].includes(e.code) || e instanceof TypeError);
        if (!again) throw e;
        await pause(this.wait * 2 ** attempt, signal);
      }
    }
  }
}
