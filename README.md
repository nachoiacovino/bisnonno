# Bisnonno

Find your ancestors with an AI that shows its work. It asks what your family remembers, searches, reads old records and draws the tree. It runs on your computer with your ChatGPT plan, and it's free and open source.

![An invented family in Bisnonno](docs/tree.png)

*Bisnonno* is Italian for great-grandfather. It works for families from anywhere, in English, Spanish and Russian. The page you share with them also speaks Portuguese and German.

This is an early version. Check what it tells you.

## Start

You need [Node.js](https://nodejs.org) 22.18 or newer, and [pnpm](https://pnpm.io).

```sh
git clone https://github.com/nachoiacovino/bisnonno.git && cd bisnonno
pnpm install
pnpm demo    # look around with an invented family, no account needed
pnpm start   # your own
```

The first time it takes a minute to get ready, and again after an update. It opens in your browser. Press **Continue with ChatGPT**, or use an OpenAI API key. Then tell it who you remember.

**Already have a tree?** Choose **Bring a tree I already have**, or drop the file on the page. It reads GEDCOM, which Ancestry, MyHeritage, Geni, Gramps and most programs can export, as `.ged` or `.zip`. Your links come in as *probable* until you check a document (the ones you had already proven in Bisnonno stay proven), impossible ones are set aside with the reason, and you choose who the tree starts from. It also points out dates that don't fit, people who may be there twice, and parents with no document. It reads old encodings (ANSEL, DOS, Windows, UTF-16) and turns Hebrew and French Republican dates into ours, with the original next to them. It works before you sign in. Importing again replaces the tree and keeps the old one in your folder.

**Have your own agent?** Claude, ChatGPT, Codex, Cursor and others can do the research and keep the tree up to date here, by the same rules. Tell it to start `node /path/to/bisnonno/bin/bisnonno.js --mcp`, for example:

```sh
claude mcp add bisnonno -- node "$PWD/bin/bisnonno.js" --mcp
codex mcp add bisnonno -- node "$PWD/bin/bisnonno.js" --mcp
```

**Don't want to install anything?** Two parts of it are also on bisnonno.com:

- [The app](https://bisnonno.com/app/), for working on a tree with your own agent. *Your AI* has the steps for each one. There your tree is stored on our server, and no AI reads it unless you connect one or ask us to search for you, and you can turn that off in Settings.
- [The page to share a tree](https://bisnonno.com/tree/), for looking at one you already have, and showing it to your family. It also has a map, pictures and stories when the file brings them. Opening and printing need no account, and the file stays in your browser. The link for your family needs a free account, which stores the tree the same way as the app. Your family doesn't need one.

## When your family reads another language

Ask your agent to translate the tree before you share it. It sees which texts are still missing in Russian, Portuguese, German, Spanish or English, and saves each one next to the original. Then choose the language of the link you send: each relative can get their own.

## How it avoids fooling you

AI is good at finding somebody with the right name who isn't your ancestor. So some rules are in the code and not only in the instructions:

- **Only you can say that a parent is proven**, and only after there's a document to read. An agent can mark it for you when you tell it that you read it, if you allow that in Settings. If your family knew them, say so: it counts too, and it says *the family knows* instead. The AI can say *probable* or *lead*. Leads stay out of the tree.
- **A document has to be seen.** It can't cite a record that nobody opened.
- **A second AI rereads every page** behind a parent link, in a separate call that never sees our answer. Plain code compares the two readings. If they name different parents, the link leaves the tree until you look. It uses the same model, so both can still make the same mistake.
- **"I found nothing" needs a control:** somebody it did find in the same book, the same way. Every search is listed, so nobody repeats it.
- **Every date says what it stands on**, or that it has no source yet. An agent from outside can't save one without a source.
- **Impossible families are refused:** a father aged five, a mother who died before the birth or was over 60, somebody who is their own grandfather. A rough date like "before 1850" never makes anybody impossible on its own.

## When a paper isn't online

It writes the letter for you: to the town hall or the archive, in their language, with a translation and the address, and it says where the address comes from. Under *To do*, open it in your email, copy it, or ask your own agent to send it. An agent has to show it to you first. What you sent waits there until they answer.

## Sites it doesn't open

FamilySearch, Ancestry, MyHeritage, Geneanet, Antenati and a few others don't want robots. For those it gives you the link and tells you what to look for. Paste a screenshot or drop the downloaded page in the chat, and it reads it.

Everywhere else it reads one page at a time, waits between visits, follows `robots.txt`, and leaves when a site says no. The list is in [`lib/web.js`](lib/web.js).

## Where your family's data goes

This is about the app on your computer.

- **On your computer:** the tree, the chat and your pages are normal files in `~/Bisnonno`, and nothing is counted. Your sign-in is in `~/.config/bisnonno`. Nothing comes to us.
- **To OpenAI:** what you write, the pages you add, and the tree, so it can answer. In a tree of more than 120 people it gets the closest ancestors and looks up the rest when it needs them. For people marked as living it gets the name, sex and place in the family. Anything else you write about them in the chat goes too.
- **To the sites it searches:** the names, places and dates it looks for.
- **To an agent you connect:** the tree, without the details of living people. It goes to whoever makes that agent.
- **When you download the tree:** living people go out as "Living", without their photos, and family memories are left out. The rest goes: events, map, stories and, if you want, photos and scans.

The AI can't run commands or touch other files. All it can do is in [`lib/agent.js`](lib/agent.js).

## Not there yet

Several agents at once, joining two whole trees, Claude and other models, a second reading by a different model, and a version you install without a terminal.

## Work on it

A [Next.js](https://nextjs.org) app with React, Tailwind and [shadcn](https://ui.shadcn.com) components.

```sh
pnpm dev     # the app while you change it: http://127.0.0.1:3500/tree/
pnpm build   # the app, as it runs
pnpm try     # after a build: the app online, on this computer, with an invented person and a database in memory
pnpm test && pnpm typecheck && pnpm lint
```

| | |
|---|---|
| `app/` | the addresses: `/app/`, `/tree/`, `/connect/`, `/mcp` and `/api/` |
| `components/app/` | the app: `state.ts` is what it knows, `online.tsx` what it only has online, `computer.tsx` what it only has on a computer |
| `components/shared/` | the shared tree, for the family |
| `components/tree/` | what both show the same way: the tree, the map, people, papers, photos |
| `components/ui/` | buttons, windows and boxes to write in |
| `lib/fan.js`, `lib/map.js` | draw the tree and the map |
| `lib/tree.js` | the family and its rules |
| `lib/family.js` | keeps it in a folder |
| `lib/second.js` | the second reading |
| `lib/prompt.js` | how it interviews and searches |
| `lib/tools.js`, `lib/mcp.js` | what an agent of yours can do, and how it talks to Bisnonno |
| `lib/web.js` | reading pages politely |
| `lib/import.js`, `lib/gedcom.js` | trees in and out |
| `lib/auth.js` | [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) |
| `lib/computer.js` | the server on your computer |
| `lib/server/` | the server online. `.env.example` says what it needs |
| `lib/server/research.js`, `scripts/research.mjs` | how whoever runs the website adds to the tree of somebody who allows it, without signing in as them |
| `styles/colours.css` | every colour, light and dark |
| `lib/look.ts` | light, unless somebody chooses dark or the same as the device |
| `guides/` | how to interview, search and read old records. An agent asks for them with `research_guide` |
| `demo/` | the invented family |

The other pages of bisnonno.com, such as its guides and its privacy page, are a separate website that isn't open source. Links to them from here go there.

## Good places to start

- **[A family tree file that comes in wrong](https://github.com/nachoiacovino/bisnonno/issues/1).** Every program writes them a little differently. You can help without writing code, but don't post your real file: it has living people in it.
- **[Another language](https://github.com/nachoiacovino/bisnonno/issues/2).** It speaks English, Spanish and Russian, and the shared page also Portuguese and German. Say which one you'd like before you start.
- **[Claude and other models](https://github.com/nachoiacovino/bisnonno/issues/3).** The app on your computer only works with OpenAI for now.

Do you know the archives of a country well? The guides about countries are by Stas Kulesh, so [send it there](https://github.com/sliday/genealogy-research) and more people get it. We bring them here from time to time.

Pull requests are welcome. bisnonno.com runs from this repo: what gets merged into `main` is published. After a change in `guides/`, run `node scripts/guides.mjs`, which makes `lib/guides.json`, the file the app reads.

## License

[MIT](LICENSE). Some parts are by others:

- The guides in `guides/world/` are by [Stas Kulesh](https://github.com/sliday/genealogy-research), also MIT.
- `guides/open-archives.md` and the inline handwriting-uncertainty checks adapt ideas from [Ethical Genealogy Agent Kit](https://github.com/starl3xx/ethical-genealogy-agent-kit) by starl3xx, also MIT.
- The fonts, Old Standard TT and Source Serif 4, are under the SIL Open Font License.
- The outlines of the map are from [Natural Earth](https://www.naturalearthdata.com), in the public domain.
