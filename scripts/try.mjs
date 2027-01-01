// The whole website on this computer, with an invented person: pnpm try (after pnpm build).
// SHUT=1 tries it as if the browser couldn't reach the storage.
// It prints a link to come in and the address for agents. It's the real app: only what's behind it is a stand-in. Nothing is kept, and nothing real is touched.
import { createServer } from 'node:http';
import { standIn } from './stand-ins.mjs';

const port = Number(process.argv[2] ?? 4331), { answer, door } = await standIn({ storage: `http://localhost:${port + 1}`, allow: process.env.SHUT ? '' : `http://localhost:${port}` });
createServer(async (req, res) => {
  // /in?somebody comes in as somebody else.
  const who = /^\/in(?:\?(\w+))?$/.exec(req.url);
  if (who) return res.writeHead(302, { Location: `/app/#in=${await door.link(`${who[1] ?? 'try'}@example.com`)}` }).end();
  return answer(req, res);
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/in   comes in as an invented person\nhttp://localhost:${port}/mcp  is for agents`));
