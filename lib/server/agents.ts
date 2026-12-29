import { whole } from './request';
import { outside } from './wired';

/** Agents from outside: everything they ask for goes through lib/server/mcp.js. */
export function agents(r: Request) { const { request, url, ip } = whole(r); return outside()(request, ip, url); }
