# ivaylog

A personal website and blog with an animated 3D "cosmic" background, a live multiplayer layer that shows other visitors on the page in real time, and a small CMS for articles.

## Features

- **3D background**: particles and force fields built with Three.js / React Three Fiber, using curl noise
- **Live visitors**: a Durable Object with WebSockets shows other people who are on the site at the same time
- **Blog**: articles with media, comments and up/down votes
- **Themes**: six colour themes, one of them light; the colours are in `src/index.css`, the list in `src/lib/theme.ts`
- **Mini-games**: an arcade, a daily word, 2048 in space and a memory game in `src/games`; best results stay in the visitor's browser
- **Games from other sites**: iDev.Games and Lichess, loaded only after a click; to add one, add an entry in `src/games/external.ts`
- **Direct chat**: visitors write to the admin from any page and get the answer live or on their next visit; it can be turned off in the admin panel, which also shows how much it is used; new messages can also go to a Discord channel, where every visitor gets a thread, and be answered from there
- **MCP server**: Claude can list, write and edit articles at `/api/mcp`; the key goes in the `Authorization: Bearer` or `x-api-key` header. Its `upload_media` tool shows an upload box in the chat (an MCP App), because Claude can't pass on files attached to a chat
- **Admin panel**: login with a hashed password (bcrypt) and cookie sessions; create, edit and delete articles; upload images and video to Cloudinary
- **Database**: Cloudflare D1 (SQLite), with a local copy for development

## Tech stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, React Router, Zustand, Three.js / React Three Fiber, Motion
- **Backend**: Cloudflare Workers, Hono, D1, Durable Objects, Cloudinary
- **Hosting**: Cloudflare's free plan

## Getting started

Requirements: Node.js 22+.

```bash
npm install
cp .dev.vars.example .dev.vars   # then fill in the values you need
npm run dev                      # the site, the worker and a local database
npm run lint                     # type checks
```

| Secret | Required | Description |
|---|---|---|
| `ADMIN_USER`, `ADMIN_PASSWORD` | yes | Admin login. The password works until you change it from the admin panel |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | for uploads | Cloudinary account for images and video |
| `DISCORD_WEBHOOK_URL` | no | Webhook of a private Discord channel that gets new chat messages |
| `DISCORD_BOT_TOKEN` | no | Token of a Discord bot, for answering from that channel. After adding it, press „Пробвай Discord“ in the admin panel: it connects the bot |
| `MCP_KEY` | no | At least 32 random characters. Whoever has it can publish articles through the MCP server |

The site's name and address are in `site.config.ts`.

## Deploying

```bash
npx wrangler login
npx wrangler d1 create ivaylog              # put the database_id it prints in wrangler.jsonc
npm run db:remote                           # create the tables
npm run deploy
npx wrangler secret put ADMIN_PASSWORD      # and the other secrets
```

The address `ivaylog.pages.dev` is a small Cloudflare Pages project in `pages/` that passes every request to the worker. Pages builds it from this repository: root directory `pages`, output `public`, no build command.

To copy the data from the old Turso database, fill in `.env` (see `.env.example`) and run this once, on empty tables:

```bash
node --env-file=.env scripts/export-turso.mjs
npx wrangler d1 execute ivaylog --remote --file migration.sql
```

Forgotten admin password: set a new `ADMIN_PASSWORD` secret, then remove the saved one:

```bash
npx wrangler d1 execute ivaylog --remote --command "DELETE FROM settings WHERE key = 'admin_pass'; DELETE FROM sessions"
```

## API overview

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/articles` | List articles |
| `GET` | `/api/articles/:id` | One article |
| `POST/PUT/DELETE` | `/api/articles/:id` | Manage articles (admin) |
| `GET/POST` | `/api/articles/:id/comments` | Read and add comments |
| `POST` | `/api/articles/:id/vote`, `/api/comments/:id/vote` | Vote |
| `POST` | `/api/upload-signature` | Signature for a direct upload to Cloudinary (admin) |
| `POST` | `/api/login`, `/api/logout` | Admin session |
| `GET/POST` | `/api/chat` | A visitor's own conversation |
| `GET/PUT` | `/api/admin/chat` | All conversations and the chat's switch (admin) |
| `GET/POST/DELETE` | `/api/admin/chat/:id` | One conversation (admin) |
| `POST` | `/api/admin/discord-test` | Tests Discord, connects the bot and says what is wrong (admin) |
| `POST` | `/api/discord` | Calls from Discord, signed by it: the answers |
| `POST` | `/api/mcp` | MCP server for articles (needs `MCP_KEY`) |
| `GET` | `/api/mcp/upload` | The upload box as a page, opened with a link from `upload_media` that works for an hour |
| `GET` | `/api/live` | WebSocket for the live visitors |
| `GET` | `/api/health` | Health check |
| `GET` | `/robots.txt`, `/sitemap.xml` | SEO |

## How it was built

The project was started in Google AI Studio and developed with the help of AI tools.

<!-- TODO (Ivaylo): write 2-4 sentences in your own words: what you changed or built yourself, what was hard, what you learned. Recruiters read this part. -->
