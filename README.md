# Cudic

**Cudic** is a browser tool for building and playing small games and sites: chat lobbies, a game gallery, a scene/game editor, theme packs, and a VS Code workbench shell at `/studio` with peer-to-peer collaborative editing.

> Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE) — read it, change it and share it; you cannot sell it or build a commercial product from it. See [LICENSE.md](LICENSE.md) for the short version.

## Surfaces

| Route | What it is |
|---|---|
| `/` | Marketing landing |
| `/login` | Auth (email/password + GitHub, guest mode) |
| `/chat` `/lobbies` | Chat lobbies |
| `/games` `/view` | Game gallery + play page |
| `/editor` | Classic editor (legacy, dark IDE chrome) |
| `/studio` | **Cudic Studio** — VS Code workbench (Vite + monaco-vscode-api). Where active work happens |
| `/docs` | Knowledge base — features, Studio guide, command palette, collab editing |
| `/themes` | Theme pack store |
| `/profile` | Profile (display name, avatar, bio, interests, theme, likes) |
| `/servers` `/moderate` `/music` | Community servers, moderation queue, account music tracks |
| `/server-community` | Community pack for one server: member cards, prompts, spotlight, suggestions, LFG, nights, warnings, inactivity and labels |
| `/preview/<id>` | Public server preview and public game-night event |

Two editors exist: `/editor` (classic, dark) and `/studio` (workbench, dark IDE chrome). `design.md` v2 governs the classic pages; both editors stay dark.

### Community pack

Every server has a community layer, opened from the floating **Community** pill on `/server/<id>` or at `/server-community?sid=<id>`. The dock carries ten tools: members, your card, spotlight, prompts, suggestions, LFG, nights, warnings, inactivity and channel labels. The full page keeps the reader-facing overview and longer forms; both read and write the same role-checked `/api/servers/<id>/community` API. See [`docs #community-pack`](https://cudic.vercel.app/docs#community-pack).

## Stack

- **Backend**: Node + `server.js` — one hand-rolled HTTP server (static files, REST API, WebSocket, email verification, AI proxy). No Express. `ws` for realtime, `@supabase/supabase-js` for auth + DB + storage, `nodemailer`/`resend` for verification mail.
- **Frontend**: plain HTML/CSS/JS in `public/` — no framework, no bundler for classic pages.
- **Studio**: Vite 6 → `public/studio/` (gitignored build output), monaco-vscode-api 37.x. Collab editing is Yjs + y-webrtc over public signaling (P2P — no relay on our servers).
- **Islands**: React components compiled to a single IIFE bundle (`public/islands/`) for interactive bits inside classic pages.

## Getting started

```powershell
npm install
npm start          # node server.js → http://localhost:3000
npm run dev        # same

# Studio build (required before testing /studio changes — output is gitignored)
cd studio
npm run build      # → ../public/studio/
npm run dev        # vite dev server

# Islands (React components in classic pages — output IS committed)
cd islands
npm run build      # → ../public/islands/
```

Shell is PowerShell; use `;` not `&&`. Restart `server.js` after editing it (no hot reload). Rebuild Studio after editing `studio/src/`; rebuild + commit islands after editing `islands/src/`. Bump `?v=N` cache-busters on shared scripts after editing them.

## Environment

Core variables (in gitignored `.env` — never commit):

```
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_KEY
PORT
```

Optional: `GMAIL_CLIENT_ID/CLIENT_SECRET/REFRESH_TOKEN/SENDER`, `RESEND_API_KEY`, `GITHUB_CLIENT_SECRET`. `.env.example` lists the core four.

## Database

Supabase project `opimjwmgmzwapkzgxvhk`. Schema in `supabase/schema.sql`, dated migrations in `supabase/migrations/`. Key tables: `users`, `lobbies`, `messages`, `games`, `game_comments`, `servers`, `server_members`, `active_sessions`, `game_saves`, `theme_packs`, `music_tracks`.

## Deployment

| | |
|---|---|
| Frontend | Vercel → `https://cudic.vercel.app` |
| Backend | Render → `https://glox-o7rr.onrender.com` (PORT=10000) |
| Build | `cd studio && npm ci && npm run build` |
| Deploy | Push `master` → both auto-deploy |

## Documentation

- `AGENTS.md` — everything an agent needs to work in this repo (architecture, auth pattern, AI panel, Studio, gotchas). Read it before touching code.
- `design.md` — design system source of truth (palette, type, icons, cursors, motion).
- `PROJECT_MEMORY.md` — credentials index + user preferences.
- `public/cudic-assets/README.md` — asset/cursor pack manual.

## License

[PolyForm Noncommercial 1.0.0](LICENSE) — source-available: use, modify and
share it for noncommercial purposes; no selling or commercial use. The short
version is in [LICENSE.md](LICENSE.md).

## Discord

The Cudic server posts into two channels through webhooks, so no bot process has
to run on the host. Both variables are optional — unset means nothing is sent.

| Variable | Channel | Sent by |
|---|---|---|
| `DISCORD_WEBHOOK_GAMES` | `#announcements` | `server.js` — one embed per game, on its first publish |
| `DISCORD_WEBHOOK_STATUS` | `#website-status` | `.github/workflows/discord-status.yml` |
| `DISCORD_WEBHOOK_UPDATES` | `#updates` | `.github/workflows/discord-updates.yml` |

Announcements carry the game's blurb and its `/g/<slug>/thumb` cover (the shared
default cover when it has no art) and link to the game page. Saving a game that
is already live stays quiet, and a failing webhook never fails the publish.

`.github/workflows/discord-status.yml` runs `tools/discord-status.mjs` every ten
minutes, probing `/arcade` (the app) and `/` (the static front) from outside. It
posts only when the state changes — down, degraded, or back up with how long it
was out — so an outage shows up once instead of as a stream of "still up".

Run the reporter by hand:

    node tools/discord-status.mjs --dry     # print the message, post nothing
    node tools/discord-status.mjs --force   # post the current state even if unchanged

### #updates

Every push to `main` posts the `Updates:` line from each of its commits to
`#updates` — one short message, in the words written when the change was made.
There is no model, no API key and nothing to keep running: `tools/discord-update.mjs`
reads the commits in that push, takes their `Updates:` lines as they are, and
drops any sentence that names tooling (git, commits, branches, GitHub, deploys,
webhooks, bots) so the channel never reads like a build log. A push with no `Updates:` line stays quiet
rather than announcing a chore; `--fallback` posts the commits' subjects as
sentences instead.

Write the line at the end of a commit message:

    Updates: Games without artwork now get a cover instead of an empty box.

`#updates` is a forum channel, so each push opens its own post, named after the
first sentence of the note (a text channel ignores the name and just gets the
message).

Run it by hand:

    node tools/discord-update.mjs --dry --range HEAD~3..HEAD

Repository setup: add `DISCORD_STATUS_WEBHOOK` and `DISCORD_WEBHOOK_UPDATES` as
Actions **secrets**, and `SITE_URL` as an Actions **variable** if the public
origin is not `https://cudic.vercel.app`. On Render, add `DISCORD_WEBHOOK_GAMES`
to the service's environment.
