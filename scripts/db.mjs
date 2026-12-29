// Creates the tables. Usage: DATABASE_URL=... node scripts/db.mjs
import { readFileSync } from 'node:fs';
import pg from 'pg';
const c = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL });
await c.connect();
await c.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
console.log((await c.query("select table_name from information_schema.tables where table_schema = 'public' order by 1")).rows.map((r) => r.table_name).join(' '));
await c.end();
