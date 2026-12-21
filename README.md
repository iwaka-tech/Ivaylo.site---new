# Ivaylo.site (new version)

A personal website and blog with an animated 3D "cosmic" background, a live multiplayer layer that shows other visitors on the page in real time, and a small CMS for articles.

## Features

- **3D background**: particles and force fields built with Three.js / React Three Fiber, using curl noise
- **Live visitors**: a WebSocket server shows other people who are on the site at the same time
- **Blog**: articles with media, comments and up/down votes
- **Admin panel**: login with a hashed password (bcrypt) and cookie sessions; create, edit and delete articles; upload images and video to Cloudinary
- **Database**: SQLite locally, Turso (libSQL) in production

## Tech stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, React Router, Zustand, Three.js / React Three Fiber, Motion
- **Backend**: Node.js, Express, `ws` (WebSockets), libSQL / Turso, Cloudinary, Multer
- **Deployment**: Dockerfile plus configs for Fly.io, Render and Vercel

## Getting started

Requirements: Node.js 20+.

```bash
npm install
cp .env.example .env   # then fill in the values you need
npm run dev            # starts the Express server and the Vite frontend
```

Environment variables (see `.env.example`):

| Variable | Required | Description |
|---|---|---|
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | no | Turso database. If left empty, a local `database.sqlite` file is used |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | for uploads | Cloudinary account for images and video |
| `ADMIN_USER`, `ADMIN_PASSWORD` | first run | Admin account created on an empty database. Without `ADMIN_PASSWORD` a random one is printed once in the logs |
| `SITE_URL` | no | Public URL used in `sitemap.xml` / `robots.txt` (default `https://ivaylo.site`) |

## API overview

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/articles` | List articles |
| `GET` | `/api/articles/:id` | One article |
| `POST/PUT/DELETE` | `/api/articles/:id` | Manage articles (admin) |
| `GET/POST` | `/api/articles/:id/comments` | Read and add comments |
| `POST` | `/api/articles/:id/vote`, `/api/comments/:id/vote` | Vote |
| `POST` | `/api/login`, `/api/logout` | Admin session |
| `GET` | `/api/health` | Health check |
| `GET` | `/robots.txt`, `/sitemap.xml` | SEO |

## How it was built

The project was started in Google AI Studio and developed with the help of AI tools.

<!-- TODO (Ivaylo): write 2-4 sentences in your own words: what you changed or built yourself, what was hard, what you learned. Recruiters read this part. -->
