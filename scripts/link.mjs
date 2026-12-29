// A link that lets somebody in once, for when email isn't working. Usage: DATABASE_URL=... APP_SECRET=... node scripts/link.mjs <email>
import pg from 'pg';
import { door } from '../lib/server/door.js';
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
console.log(`https://bisnonno.com/app/#in=${await door({ db: c, secret: process.env.APP_SECRET }).link(process.argv[2])}`);
await c.end();
