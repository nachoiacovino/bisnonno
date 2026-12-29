// Signing in with Google. Nothing is kept between going and coming back except a short cookie.
import { createHash, randomBytes } from 'node:crypto';
import { Refused } from '../tree.js';

const no = (code, message = 'Google didn\'t let you in. Try again.') => Object.assign(new Refused(message), { code });

export function google({ id, secret, ask = fetch }) {
  const random = () => randomBytes(32).toString('base64url');
  return {
    /** Where to send the person, and what to remember until they're back. */
    go(back) {
      if (!id || !secret) throw new Error('GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is missing');
      const [state, nonce, verifier] = [random(), random(), random()];
      const to = new URLSearchParams({ client_id: id, redirect_uri: back, response_type: 'code', scope: 'openid email', state, nonce, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account' });
      return { to: `https://accounts.google.com/o/oauth2/v2/auth?${to}`, trip: [state, nonce, verifier].join('.') };
    },
    /** Who came back. The answer comes straight from Google over https, so its signature doesn't need checking. */
    async back(params, trip, back) {
      const [state, nonce, verifier] = String(trip ?? '').split('.');
      if (!verifier || params.get('state') !== state) throw no('google');
      if (params.get('error')) throw no(params.get('error') === 'access_denied' ? 'cancelled' : 'google');
      const r = await ask('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: params.get('code') ?? '', client_id: id, client_secret: secret, redirect_uri: back, code_verifier: verifier }), signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(`Google said ${r.status}`);
      const c = JSON.parse(Buffer.from(String((await r.json()).id_token).split('.')[1] ?? '', 'base64url').toString('utf8'));
      if (!['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || c.aud !== id || c.nonce !== nonce || !(c.exp * 1000 > Date.now()) || !c.sub || c.email_verified !== true) throw no('google');
      return { sub: String(c.sub), email: c.email };
    },
  };
}
