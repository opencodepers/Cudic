# Changelog

All notable changes to Cudic are documented here. Releases are versioned
(`v1.0`, `v1.1`, `v1.2`) and each entry lists what was added, changed, or
fixed. Commits are referenced by short hash.

---

## Unreleased

**Collab rooms pair again — signaling is Cudic's own** (`server.js`, `studio/src/collab.ts`)

- Joining someone's room from another machine never connected: the client pointed y-webrtc at `wss://signaling.yjs.dev` and `wss://y-webrtc-signaling-eu.herokuapp.com`, and both are gone (`signaling.yjs.dev` has no DNS record at all). Tabs in one browser still found each other over BroadcastChannel, which is why the panel looked fine while a second person could not get in.
- `server.js` now answers the y-webrtc protocol at `/collab-signal` on the port it already serves: subscribe, unsubscribe and publish, scoped to a room topic, with 16KB frames and 240 messages per 10s per socket. Those sockets never join `allConnections`, so they get no lobby broadcasts. Local dev uses `ws://localhost:3000/collab-signal`, production resolves the API host through `apiBase()`, and the library's public server stays only as a fallback.
- A joiner no longer overwrites the room. The arriving tab published its own copy of the project before the host's files arrived, and the files map is last-writer-wins, so joining replaced the host's work with whatever the guest had open. Joining now waits for the room's first file, adopting the host's copy; after a 4s grace period it publishes, so a code that points at an empty room still fills.
- The status dot reports people instead of "the provider exists": ● with the peer count, ○ with "waiting for others". A room that never paired used to show green, which is what made this bug hard to see.

**Collab rooms are joined from the panel, and leaving no longer strands you** (`studio/src/collab.ts`)

- The Collab panel had no room-code field at all: clicking the people icon joined the project's own room, and the command palette was the only way into someone else's. The panel now opens on a join field — **Join** (Enter works), **Start a new session** — prefilled with the project's room or the room you were last in.
- **Leave session** used to tear the panel down and forget the code, so the only way back was a palette command and a code you had to still have. It now disconnects and leaves the panel on the join field with the code you just left in it.
- A rejoin no longer comes up empty: `lastSent` / `perceived` are cleared on leaving, so the next room receives the project's files instead of skipping them as already sent.
- A session's editor and document listeners are disposed when it leaves. Before, every join stacked another copy, so one keystroke was published to the room once per session you had ever been in.

**Cudic speaks eleven languages, from one set of pages** (`public/i18n.js`, `public/locales/`)

- English, Spanish, Portuguese, French, German, Polish, Dutch, Italian, Japanese, Korean and Simplified Chinese dictionaries in `public/locales/<code>/common.json`. No translated copies of pages and no URL per language: `t()` rewrites the page that is already open.
- The rail's new **Language** row opens a picker. Choosing a language rewrites the page in place, sets `<html lang>` and `dir`, and keeps the choice; `?lang=` works for a shared link.
- `localStorage['cudic.lang']` is the preference and every change overwrites it. Other open tabs follow through a `storage` listener, and an unknown code is ignored instead of stored.
- The rail, the account name and status, the theme tooltip, the Log in / Log out row and the sign-in menu read their words from the dictionaries, with the English text still in the markup as the fallback.
- Every served page loads `i18n.js` — the 34 rail pages before `sidebar.js`, the rest before `</body>`.
- **The gallery speaks it too:** title, both tabs (count kept), the hero and its two buttons, the weekly prompt tag and its button, the search box, Clear filters, and all five sort options. Game titles and descriptions stay as their creators wrote them.
- Dictionaries are cached per version (`locales/<code>/common.json?v=<LOCALE_V>`) and in `localStorage` under the same version. Without that, a browser kept the old English file after new keys landed and the page printed raw keys like `gallery.title` — the bug this release fixes. Bump `LOCALE_V` and `i18n.js?v=` together when keys change.
- **Prose pages can be translated too.** `data-i18n-html` takes a whole block — a paragraph with its links, a list item with its code — from the dictionary, so legal text keeps its markup while the words change; `<title>` follows the page language, and the docs section nav, breadcrumb and "on this page" list re-read the headings after a switch. Pages without the rail get a **Language** row of their own in the docs sidebar, because the picker used to be reachable only from the rail.
- **The privacy policy is translated into all eleven languages** (`locales/<code>/privacy.json`, 38 keys): headings, intro, every section, the service list, the cookie-choice button and the footer links. The English text stays in the markup as the fallback.
- **Terms and the licence follow, word for word** (`locales/<code>/terms.json`, 26 keys; `license.json`, 21 keys): every section of the terms keeps its headings and list markup, the licence keeps its `<code>Required Notice:</code>` line, and both pages switch in place. The licence has its own window and no docs sidebar, so it gained a Language button in the rail foot that opens the same picker.
- **The FAQ and the parents page wear the brand sheet** (`public/brand-doc.css`, linked from both): the same steel-blue desk, one charcoal window, orange signal, Geist type and mono labels as `brand-app.html`. The FAQ's questions are numbered like the brand sheet's sections; the parents hero, stage, buttons, cells and FAQ grid were remapped from the old lime/blue palette.
- **The FAQ and the parents page are translated, in all eleven languages** (`locales/<code>/faq.json`, 34 keys; `parents.json`, 87 keys). The FAQ covers the definition, the three buttons, all ten questions and answers, and the comparison table, whose cells are swapped a row at a time so the `.sb3` code sample survives. The parents page covers the hero and its ticker, all five sections, the four timestamped video notes, the six quick answers and the footer links. Both pages open the same language picker — the FAQ from a button in its top bar, the parents page from a Language button in the footer — and neither is a separate document per language.
- **Credits and accessibility follow** (`locales/<code>/credits.json`, 48 keys; `accessibility.json`, 25 keys): every licence line, every service entry and every known gap, with inline links and `<code>` intact. The credits section headings in the docs nav read from the dictionary too (`data-group-i18n`), so “The workbench” and “Art and type” translate with the rest of the page.
- Both remaining prose pages also got the picker where a reader would look for it: `faq.html` in the top bar beside "Cudic home", `parents.html` in the footer, because neither carries the rail or the docs sidebar.
- **Start here, the 404 page and the update log follow** (`locales/<code>/start.json`, 48 keys; `notfound.json`, 19; `updlog.json`, 20). Start's five steps and their link chips, the "where to go next" cards and the closing note; the 404's message, rail tooltips, skip link and footer; and the update log's heading, subscribe line, the moderator form (kind options and both placeholders) plus every status line — "Syncing…", "Synced — 3 new entries (12 fetched)", the empty and error states. Those live in the inline script, so they read through `t()` and the list repaints on a language switch instead of staying English; entry dates and times use the page locale too. Start and 404 grew a Language button in their header, while the update log keeps the rail's picker.
- **The five hub pages behind the rail follow** (`locales/<code>/home.json`, 29 keys; `search.json`, 24; `inbox.json`, 29; `notifications.json`, 11; `friends.json`, 37). Home's greeting, card titles, hide buttons and unread summary; search's tabs, placeholder, result groups and empty states; the inbox's filters, kind labels and read buttons; and the notification and friend rows, whose dates now format with the page locale. Everything those pages build in their inline scripts goes through `t()` and repaints on a language switch, so a reader never gets a half-translated list; the rail's own picker is still the switcher.
- The rail clips its own labels (`.sidebar .sidebar-item { overflow: hidden }`, `sidebar.css?v=28`), so a stale sheet or a narrow rail can never paint a long translation over the page.
- **Signing in speaks every language too** (`locales/<code>/auth.json`, 52 keys). The `/login` card covers both tabs, its fields, placeholders, the 6-digit code step, the reset panel, the GitHub and guest buttons, and the “why sign in” note; `/signup` covers the form, the age question with its under-13 explanation, and the confirmation toast. Everything the card says at runtime goes through `t()` as well — invalid credentials, code sent, resend failed, invalid code, reset link sent — so an error is in the language the reader chose. The welcome heading keeps its blinking caret because the dictionary value carries the markup, and both pages grew a **Language** button in the nav that opens the same picker, since neither carries the rail.
- **Shop, quests and theme packs are translated too** (`locales/<code>/shop.json`, 35 keys; `quests.json`, 82; `themes.json`, 157). The shop covers its tabs, balance pill, worn summary, every cosmetic card and its Buy / Wear / Take off / Need more states, with the empty shelf and sign-in messages. The quests board covers the hero, every quest card and its reward tag, the daily check-in, the guest card and the fine print. The themes page covers the hero, pack grid and sort options, the buy and report dialogs, and the whole pack builder — its three tabs, every field, placeholder, colour and scene label, the live-preview switch and the action row — plus the toasts and errors the page raises: “installed — looking sharp”, “Not enough coins”, “Report sent”, “Image must be under 10MB”, the delete confirmation. Copy that belongs to the community (pack names, descriptions, tags, quest titles, bonus notes) and product names stay as written. All three build their lists in script, so every runtime string goes through `t()` and the cards, builder labels and toasts repaint on `cudic:lang` instead of staying English behind translated chrome. The page behind “Download theme files” follows (`download.json`, 73 keys): its own rail, the three sections, the format rules with their `<code>` intact, the starter flow and the download card states, with the grid repainting on a switch.
- **The community pages follow** (`locales/<code>/projects.json`, 122 keys; `forums.json`, 86; `servers.json`, 84; `chat.json`, 149 plus `chatPolls`, `chatExtras`, `chatCommunity` and `chatPlanner` at 20/40/25/29). The project board, the forum, the server directory and chat all build their lists in script, so every runtime string goes through `t()` and repaints on `cudic:lang`: the project card's vote labels and times-ago, the board title and empty states, the thread rows, reply composer, label chips and delete confirmations, the server cards with their badges, member counts and actions, and chat's conversation list, message actions, pinned shelf, mod panel, report dialog and rules gate. The chat tools — polls, status and private notes, reminders and personal pins, folders and the profile card, scheduled messages and collections — raise their own prompts, toasts and panel copy from the dictionary too. Server names and descriptions, thread titles and replies, project entries and messages stay as their authors wrote them. `projects.js` and `client.js` were cache-bumped with their four chat modules.
- **The gallery and the player page follow** (`locales/<code>/games.json`, 66 keys; `game.json`, 188). The gallery's cards (Published/Draft, remix, creator, Play/Fork, play counts and live badge), Your Projects (theme packs, music tracks, creator stats and every confirmation), search and empty states, times-ago and the Continue playing shelf all read from the dictionary and repaint on `cudic:lang`. `view.html` covers the player chrome (scroll, fullscreen, share, fork, feature, clip), the first-run cover, notes and credits, comments with reply state, the devlog and playtest tools, save backup, feedback form, leaderboard, related shelves and remixes, the share/collection/invite/edit dialogs, the install nudge and the guest badge. The page boots after the dictionaries load and repaints its counts, ratings, live strip, follow/jam buttons, release line, shelves and comments on a switch; game titles, notes, credits, comments and creator names stay as written.
- **Settings and profile speak all eleven languages** (`locales/<code>/settings.json`, 265 keys; `customize.json`, 118; `servercustomize.json`, 81; `serverkit.json`, 65). `/profile` covers its section nav, the public-profile fields and every placeholder, security and email confirmation, the GitHub connection card, awards and cosmetics shelves, streak, invites, achievements, the delete-account dialog, analytics, liked games, collections, appearance, theme pack and the profile-page builder, plus the live preview aside and every save/upload/error toast. `/customize` — the page titled **User Settings** — covers all six panes (appearance, chat layout, sounds, conversation theme, theme packs, profile extras and widgets), its panels, options, placeholders and runtime messages, and its unsaved-changes footer. `/server-customize` covers server appearance, folders, badges, the welcome flow, the kit pane and commands, and the kit pane itself — channel icons, order, tags and welcome lines, categories, server tags, the game card, named presets, the invite page and backups — reads from `serverkit.json`. All three boot after the dictionaries load, and their lists, counters, empty states and connection cards repaint on `cudic:lang`; the settings shells (`settings-shell.js`) keep their pane switching. The awards/cosmetics catalogs and server-returned error strings remain English because they are server data, not page copy. `.cz-row label` now uses `word-break: keep-all` so Japanese and Chinese labels break at words instead of mid-word (`customize.css?v=4`).
- **The Server Kit pane had never drawn.** Its `paint()` built the pane's HTML and threw it away (`pane.replaceChildren() + …` discards the string), so `/server-customize` sat on “Loading…” forever. It now assigns the HTML it builds, which the translation pass needed in order to have any kit copy to check.
- **The cookie bar and the ad captions speak all eleven languages.** `consent.js` reads `consent.title`, `consent.body`, `consent.accept`, `consent.reject`, `consent.close`, the two advertising-status sentences and `ad.label` from `common.json` — the one namespace every page already loads — so the injected bar and the twelve pages with a hard-coded `.ad-cap` translate without declaring another namespace each. The landing page's own bar is wired with `data-i18n` and keeps its English body: `<html lang>` stays `en`, while the translated bar is stamped with the chosen language. An open bar repaints in place on `cudic:lang`, and reopening it after a choice translates the status sentence (“Werbung ist derzeit an.”) and the Close button. `consent.js?v=4` on all 54 pages that load it.
- **The signup confirmation block sent two codes.** `doSignUp()` ran the same four lines twice, and codes are single-use, so the second send invalidated the code already in the reader's inbox. It runs once now.
- **The rail no longer drops back to English on a warm cache.** `i18n.js` paints the page when its dictionaries resolve; with the dictionaries cached in `localStorage` that paint is a microtask, so it ran before `sidebar.js` had built the rail and the account row, leaving English labels, English hover tooltips and “Guest / Not signed in” until the next language switch. The rail now paints its own injected chrome after building it (`sidebar.js?v=39`, `i18n.js?v=4`), the language button's tooltip and `aria-label` come from `account.language`, and the Log out row from `account.logout`.
- **A page that is still English no longer claims another language.** `<html lang>` follows the chosen language only on pages that ship their own dictionary; the translated rail and account pieces on an untranslated page carry `lang="<chosen>"` themselves, so a screen reader pronounces the German rail correctly while the English body stays English instead of being read as German or Japanese.
- **Rail rows keep one height in every language.** The hidden label was still laid out, and Korean, Japanese and Chinese break between characters, so a single row grew to 40–100 px and left random gaps between the icons; English words wrapped at their spaces. Rows are now a fixed 36 px with `white-space: nowrap` on the label (`sidebar.css?v=28`). In the labels rail mode the floating account pill now clears the 188 px rail instead of covering its bottom rows (`customize.css?v=3`).
- **The leftovers follow** (`locales/<code>/pages.json`, 153 keys): hello, the onboarding redirect, the play/run iframe hosts, the embed cover, collections, public events, the server preview, the join card, the creator race and the Music Lab chrome. One shared namespace keeps a page's own copy small; each page declares `data-i18n-ns="pages"` and reads only its own dotted keys. These pages build their lists in script, so the runtime strings go through a local `t()` that keeps the English literal as the pre-dictionary fallback and repaints on `cudic:lang` — the event list, the collection rows and their visibility labels, the race podium and its countdown line, the join card's member count and next event, the embed errors — instead of leaving an English line under translated chrome. User content (game titles, server names and descriptions, tag lists) stays as written.
- **The creator page, the moderation queue and the grant console follow** (same `pages.json`, now 264 keys). The creator profile covers its back link, the follow button and follower count, the stats title and its note, the six stat tile labels, best-performing rows, the packs/games/comments headings with their counts, and the comment box with its “say something first” and “sign in to comment” replies. The moderation queue covers its filters, the four status labels, every report type, the moderator gate, the row action buttons, the “content gone” placeholder, the reason/by/date line and the confirm prompt. The grant console covers the search box, the message form, the weekly theme line and its result messages, the ban durations, the ban/unban buttons and their status lines, and the grant/revoke buttons with their confirmations. All three refetch or repaint on `cudic:lang`, so a list or a status line never stays English behind translated chrome.
- **The server community page follows** (`pages.json`, now 383 keys). Tabs and their aria labels, the back/open-server/next-models links, prompt of the day and weekly topic with their placeholders and Post/Post & pin buttons, the spotlight and its chooser, next-up and the three jump buttons, suggestions with their status options, LFG with slots, game nights, member cards with titles and warnings, the inactivity check, and the personal card — plus the relative-time words (“just now”, “3d ago”, “2mo”), which now come from the dictionary instead of being English fragments. The whole pack renders from script and re-renders on `cudic:lang`. `server-community.js?v=5`.
- **The server page follows** (`pages.json`, now 674 keys). The shell covers the server menu and its invite/members/settings items, the channel sidebar with bookmarks and catch-up, the topbar (Events, HQ, Tools, Customise with their tooltips), the composer and its placeholder, the rules and welcome cards, the message actions (react, pin, answer), the pinned shelf, the channel dash (next event, pinned count, temporary expiry), unread and expiry tooltips, and the system lines (joining, typing, offline, rules). The owner tools panel, Server HQ and the inline community dock translate too — every option, placeholder, confirm prompt and status line — and the channel list, dash and open channel repaint on `cudic:lang`. Modules bumped to `server-batch.js?v=2`, `server-tools.js?v=2`, `server-next.js?v=5`, `server-hq.js?v=2`.
- **The first five Next chat specimens follow** (`pages.json`, now 828 keys): threads, link previews, interactive messages, advanced reactions and typing previews, including their titles, blurbs, rationale, proof lines, ship gates and demo chrome. Specimen copy is looked up per id with the shipped English as the fallback, so specimens whose group has not landed yet keep rendering their original text. Sample chat messages and names stay English. `next-chat.js?v=3`, `next.js?v=8`.
- **The other ten Next chat specimens follow** (`pages.json`, now 1029 keys): polls, code colouring, catch-up summaries, notification intelligence, smart replies, message translation, channel permissions, the permission simulator, role inheritance and the moderation builder. The simulator's explanations and traces translate too, and seeded moderation rules are now stored as translation keys so a fresh workspace reads in the chosen language. `next-chat.js?v=5`, `next-core.js?v=6`. Sample messages, names, game titles and channel names stay English on purpose.
- **The Next workspace shell follows** (`pages.json`, now 755 keys). The intro and its live counts, the prerequisite note, the feature browser and its filters, the slate header and effort filter, the footer, the comments panel with its sign-in, loading and posting states, the stage chrome (live specimen, definition of done, ship gate), the reset button with its two-step confirm, and every toast. Counts are injected as spans so `next-slate.js` keeps updating them, and switching language repaints the shell in place. `next-core.js?v=5`, `next.js?v=7`.

**The race board finally draws** (`public/race.html`)

- `drawPodium()` appended to an `out` that was never declared, so it threw on every load with three or more racers. The `/api/race` reply arrived, the clock and the week line filled in, and then the board stayed empty behind “Could not load the race just now”. The string is declared now; the podium, the rows and last week's winners all render.

**The legal pages get the site's real ad zone** (`public/privacy.html`, `public/terms.html`)

- Privacy and terms pointed at a second leaderboard key at 320×50 that the network stopped filling, so the slot sat there empty while `/docs` and `/games` filled theirs. Both pages now use the same 728×90 zone as the rest of the site and `ads.js?v=2`; every language shows the same slot because the picker never touched the ad code.

**The parents tour plays again** (`server.js`, `public/parents.html`)

- The local server answered a `Range` request with the whole file and a 200. The tour MP4 keeps its `moov` index at the end, so Chrome asked for the tail, never got a 206, and reported the source as unsupported on both the old and the new page. Static files now serve `206` with `Content-Range`, `Content-Length` and `Accept-Ranges` (Vercel already did), and plain responses carry `Content-Length` too.
- The tour itself is a `<video controls>` now instead of a link to the raw file, so it plays and pauses in the page rather than navigating away.

**The stats overlay measures the download again** (`public/view.html`)

- The overlay's `payload` row read “—” on every game. The numbers came from resource timing, which reports 0 for a cross-origin response that does not send `Timing-Allow-Origin` — and the API lives on another host. They now come from the response itself: the decoded body size and the safelisted `Content-Length`, with resource timing kept as a same-origin fallback. 2048 reports 72.0 KB · 47.5 KB wire, so the gzip saving is finally visible.
- A game listed as an external build (an itch.io listing) has no Cudic runner in its frame, so the phone **Stats** button is no longer added there. It used to appear and do nothing, because the overlay belongs to the itch document, not to Cudic.

**The live count stops polling while you play** (`public/view.html`)

- The 15-second `…/live` poll kept running during play, where it updated `#livePill` — an element that measures 0 × 0 in play view, so every 15 s the page paid a request (~190 ms to the API) to write text nobody could see. It now skips while a game is in the card. Measured on the same page: production, 3 requests in 43 s of play; with the guard, 0.

**A closed stats overlay costs nothing again** (`public/cudic-stats.js`)

- The overlay sampled a frame every frame of every game from the moment it loaded, open or not, and sorted its sample window twice a second. It now starts sampling when it is opened and cancels the loop when it is closed, priming fps and 1% from `CudicPerf` so the first paint is real. One frame is still sampled at boot, which is what the “first frame” row reports. The numbers are identical (2048: 75 fps, 13.3 ms, 72.0 KB · 47.5 KB wire); the saving is a per-frame callback that no longer exists, not a visible speedup.

**The docs nav has one Community again** (`public/docs.html`)

- Sections were interleaved by group, so the nav read COMMUNITY, PLAY, COMMUNITY, PLAY, COMMUNITY… and the reading order no longer matched the chapters. Sections are ordered by group now — Build, API, Ship, Play, Community, Shop, Account, once each — and the numbering follows.
- The API page also notes the fourth place a game can run: a listing that is an external build, where none of Cudic's globals exist at all.

**The game API is a reference, not a sentence** (`public/docs.html`, `public/cudic.d.ts`)

- `CudicSave`, `CudicScores`, `CudicAch`, `CudicMulti` and `CudicMusic` were one line each in the middle of a feature list: no signatures, no return shape, no caps. The docs now have an **API** group with a page per helper — every call and its options, the fields it resolves with, the error codes it can return, and the limits (100 KB save, 32 players per room, 8 KB per message, ~200 sends per 10 s, scores a whole number 0–2147483647).
- A shared page states the model once: every account call goes frame → game page → API over `postMessage`, so the token never enters the sandbox, and a table says what each helper does on a game page, in a Studio preview and in an embed.
- `CudicScores`, `CudicAch`, `CudicStats`, `CudicTouch`, `CudicPad` and `CudicMusic` are now declared in `cudic.d.ts` beside `CudicSave`, `CudicMulti` and `CudicPerf`, with their result objects as named interfaces. The docs and the types finally describe the same surface.

**Embeds and keys have their own pages** (`public/docs.html`, `public/docpage.js`)

- Embeds were undocumented even though every game page's Share box hands out two snippets: there is now a Ship page with both, and an honest list of what an embed cannot do — saves stay in that visitor's browser, scores and achievements resolve as guests, and `CudicMulti.join()` reports an error because there is no game page to relay through.
- Play gains **Keys and buttons**: Ctrl+K, Alt+Shift+S and the phone's Stats button in one table, so the overlay is findable without reading a feature page.
- Two sections shared the `#palette` anchor (the command palette and the Ctrl+K palette), so one of them was unreachable by link; the command palette is now `#commands`.

**Stats have a button on a phone** (`public/view.html`, `public/docs.html`, `AGENTS.md`)

- The stats overlay had one way in, **Alt+Shift+S**, which a touch screen does not have — so on a phone there was no way to open it at all. A small **Stats** button now sits in the player's top-right corner once a game is running, in the corner the overlay itself does not use. It posts the same toggle the shortcut posts, shows an orange border while the overlay is open, and is hidden on a desktop, where the keys are already there.
- The Play docs now say how to open it on a computer and on a phone, and that nothing is entered beforehand: every line is a reading the platform takes while the game runs. A game that wants the numbers behind its own menu can call `CudicStats.toggle()`, `show()`, `hide()` and `isOpen()`.

**The project picker wears the current brand** (`studio/src/projects.ts`)

- The project picker still painted the retired v2 palette — a near-black panel, a lime kicker, a radial glow behind the title, a gradient thumbnail and a filled pill on every row. It now matches `design.md` v3: a `#222` window at 16 px, hairline-separated rows on one surface, Geist and Geist Mono, 6 px controls, and exactly one orange — the sign-in button, or the current project's 2 px edge and 14% tint.
- Status stopped writing over the count. Renaming, duplicating or a failed save used to replace “4 projects” with a sentence; it now has its own line, and the count stays put.
- Sign in opens in a new tab, because a same-tab hop threw away the project Studio had open, and the list refills itself when that tab signs in. A row's Published/Draft status prints once instead of twice.

**Studio's side panels wear the current brand** (`studio/src/collab.ts`, `studio/src/source-control.ts`, `studio/src/activity-bar.ts`, `studio/src/main.ts`)

- The Collab and Source Control panels still painted the retired v2 palette — ink canvas, lime buttons, square corners. They now use `design.md` v3: charcoal `#222` panel, `#FF8C1A` for the one primary action, `#343434` inputs and hairlines, Geist/Geist Mono labels, 6px radii.
- The activity-bar strip and the title-bar buttons use the same tokens, so the tabs, the panels and Save agree on the accent instead of mixing lime with the site's orange.
- Opening Collab while Source Control was open (or the reverse) left the second panel underneath the first, so its tab looked like it did nothing. Each Cudic tab now closes the other panel first.

**Cudic is source-available, not proprietary** (`LICENSE`, `LICENSE.md`, `README.md`, `public/credits.html`, `cli/package.json`)

- The all-rights-reserved notice is replaced by the [PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0): anyone may read, modify and share Cudic's code for noncommercial purposes — personal projects, study, teaching, hobby games, charities and public bodies — but nobody may sell it or build a paid, ad-supported or otherwise commercial product from it.
- `LICENSE.md` carries the plain-English version, and the CLI package now declares the same licence instead of MIT, so the npm package cannot be sold either.

**The console stays quiet for signed-out visitors** (`public/index.html`, `public/sidebar.js`, `public/auth-nav.js`, `public/theme-toggle.js`, `public/customize-runtime.js`, `public/theme-engine.js`)

- An access token left in `localStorage` by a session that expired while the tab was closed used to be sent anyway: the landing page alone answered with a handful of 401s for its profile, notification and appearance reads. Each opportunistic call now treats an expired token as signed out, so it makes no request at all; a session Supabase can still refresh is unaffected.
- The landing page's own profile call used a relative `/api/profile`, which on Vercel 404s (the API lives on Render). It now resolves the same API host as every other page.

**Games load lighter, and you can see the numbers** (`lib/routes/games.js`, `public/run.html`, `public/view.html`, `public/cudic-stats.js`, `public/cudic-prefetch.js`)

- A published game's build is gzipped and revalidated with an ETag: a repeat visit answers `304` instead of re-sending the whole project, and the first visit costs a fraction of the bytes. A signed-in response stays private, because it carries your own like and rating.
- The gallery warms the game under the pointer, so pressing play opens a build the browser already has.
- The player batches console forwarding — a game logging every frame used to cross the sandbox boundary sixty times a second — and no longer builds a base64 copy of a binary that already has a storage URL.
- **Alt+Shift+S** over any game opens a stats overlay: fps, frame time, 1% low, canvas resolution and pixel ratio, GPU, JS heap, and this run's payload, parse, decode, rewrite and first-frame timings. The same keys close it; it never takes a click.
- Game frames take keyboard focus on load and on click, so a game that ignored WASD until you clicked twice now responds on the first press.

**CudicPerf: a game can read its own frame budget** (`public/cudic-perf.js`, `public/cudic-stats.js`)

- Every player frame now injects `CudicPerf`, with `quality` (`high`/`balanced`/`low`) already decided from cores, memory, pixel ratio and Save-Data before the game's first line runs — plus `ratio`, `fit(canvas)` for the canvas backing store, and measured `fps`/`low`.
- It steps one preset down after three slow seconds and never climbs back by itself, so a preset cannot flap between high and low. A game that pins one with `setQuality()` stops the tuner and reads `CudicPerf.auto` as false.
- The Alt+Shift+S overlay gained a quality row, so the preset and the ratio it hands the game sit next to the fps they are meant to explain.
- Declared in `cudic.d.ts`, documented under Play, and `run.html`'s cache version is v11 in both hosts.

**The brand sheet pins the list row** (`public/brand-app.html`, `design.md`)

- New section 11, "A row is the list": a live selectable list (Mono key, sans subtitle, right-aligned tabular value), the anatomy of the row, and the card-stack version marked as what not to build.
- The numbers table gained the row spec (52 px, 2 px signal edge, Raised hover, no per-row radius), `design.md` §6 gained the part, and the sections after it renumbered 12–15 so the sheet reads in order again.

**Logo exports** (`public/cudic-assets/brand/`)

- The asset pack carries the mark as PNGs now: 16 to 1024px squares in cream, ink, lime and blue, a Geist wordmark, a lockup and four social tiles. Everything is rendered from the existing vector, so there is no second-hand copy of the logo going around.

**Consent bar and menus wear the sheet** (`public/consent.js`, `public/cudic-menu.js`, `public/index.html`)

- The consent bar is a bottom sheet now: drag handle, cookie mark, one headline, supporting copy and two actions, built from the brand sheet's flat panel, hairline border, 3px corners and Geist. It stacks full-width on a phone with 44–48px targets, visible focus rings and no motion when the visitor asked for less.
- Buttons use Material 3 state layers for hover and press, the primary action is the signal fill, and the saved answer is marked with an inset ring instead of small print.
- The right-click menu follows the same rules at the sheet's own density: 252px wide, 6px inset, 40px reaction tiles, 7px rows with 16px leading icons, edge-to-edge dividers and a 160ms scale-in that stops under reduced motion. Material 3 supplies the hover and press state layers and the signal-coloured focus ring; the height stays with the sheet, because a message menu carries eleven actions and would run taller than a laptop screen at the spec's 48dp.
- The landing page draws its bar from the same stylesheet, so the two cannot drift apart.

**Cookie settings you can change** (`public/consent.js`, `public/sidebar.js`, `public/privacy.html`)

- The bottom of the rail and the advertising section of `/privacy` now carry a Cookie settings control. It reopens the banner with your current answer marked, so consent is a choice you can revisit instead of a one-time click.
- Turning ads off there reloads the page, because an ad script that has already loaded cannot be unloaded — the reload is what actually stops it. Turning them back on applies immediately.
- First visits behave as before: one banner, and Reject all stays the same size as Accept all.

**Ads: consent before the network script** (`public/*.html`, `public/sidebar.js`, `tools/check-ad-consent.mjs`, `tests/test_consent_export.py`)

- The Adsterra units on chat, music, privacy, profile, servers, terms, themes and view now use the same consent-gated `data-ad-key` slots as docs and games. Their hardcoded `bellnewyork.org` tags are gone, so no ad-network code runs before the visitor allows advertising — the path that could redirect a first-time visitor.
- The stale `bauval.org` units are out of the landing backup, and a regression test keeps hardcoded ad scripts from returning.
- The rail's AdSense library now waits for the same cookie, so opening a signed-in page no longer pulls Google's ad script on the first visit.
- The loader feeds one zone at a time, so the two slots on a game page each keep their own dimensions instead of sharing the last `atOptions`.
- A browser test loads every page with an ad slot and fails if a single ad-network request goes out before advertising is accepted; it then accepts advertising and checks the detector still sees the request.

**Brand sheet: pointers and the real right-click menu** (`public/brand-app.html`)

- Section 08 adds all ten cursors in fluid or pixel and cream or ink, using the shipped SVGs. Hovering a tile tries the cursor; clicking copies its `cursor:` declaration. The four-pack note and fallback keyword are on the page.
- A live Cudic message menu shows quick reactions, Add Reaction, Reply, Copy Text, Pin, Bookmark and Create Reminder. Right-click or Enter opens it; arrows move, Escape and outside clicks close it.
- Layers, Voice, Parts and Specs move down one number, and the rail gains a Cursors link.

**Voice guide: name the noun, cut the pitch** (`public/brand.html`, `public/brand-app.html`)

- The brand kit's voice section and the issue 01 archive sheet now share one test: swap in another product; if the line still works, it says nothing. Both add four rules (name the noun, one idea per sentence, sentence case, claims need a number or a date).
- The archive sheet's Don't column drops the generic "seamless universe" examples for product-specific weak copy about an easy editor, sharing creations, a growing community and a tool that does it all. Its banned list adds unleash, elevate, effortless, all-in-one and dream, and names the next-level / whether-you're / at-your-fingertips patterns.
- No product page copy changed; the brand kit and archive are guidance pages.

**Daily and Five wear the sheet** (`lib/daily.js`, `public/docs-sheet.css`)

- `/daily` and `/five` now use the floating window the docs use: a desk gap on all four sides, the Cudic brand rail with a `daily` / `five` tag, one scrolling column, and the same dark and light palettes. No more full-width standalone bar.
- The daily pick is a card: game title, creator, blurb, an orange Play pill, Share card and Browse all games. The five is a numbered card list with thumbnails and play counts.
- The rail links jump inside the window, and phones get the docs drawer instead of a separate layout. Streak tracking and the share card work exactly as before.
- The copy on both pages is plain and specific: the pick, the streak and the share card say what they do, and the five explains how it is ordered. The docs gain "The daily and the five" covering the hash, the day number, the local streak, the share card and the five's play-count order.

**Sheet: desk gap on all four sides, and a real light mode** (`public/docs-sheet.css`, `public/docpage.js`)

- The window floats again: 16px of desk above, below and beside it (8px on phones), and the main column scrolls inside the fixed window instead of the page. The sidebar and on-this-page rail stay put and the footer ends at the window edge, not the viewport edge.
- **Light mode works.** The sheet now has two palettes: charcoal window/white text/orange accents in dark, cream window/ink text/darker orange small accents/sky-blue links in light. It follows both `data-theme` (the site's toggle) and `prefers-color-scheme`, and the brand mark swaps cream → ink.
- Section switches reset the inner pane's scroll, and the old page-scroll thumb is hidden because nothing scrolls at page level any more.
- The floating theme toggle is no longer a detached square: it is a quarter-round tab cut from the window's bottom-right corner (54px, 46px on phones), with the arc facing the content and the right angle flush with the panel.

**Legal pages, matched to the docs sheet** (`public/docs-sheet.css`, `public/privacy.html`, `public/terms.html`, `public/accessibility.html`, `public/credits.html`, `public/docs.html`)

- The docs shell's CSS moved out of `docs.html` into **`/docs-sheet.css`**, linked by the docs page, the three legal pages and the credits page so the desk, window, chip nav, orange signal and 760px reading column can't drift apart.
- **Credits** joins them with a `credits` tag; it has no h3s either, so its on-this-page column stays collapsed.
- **Privacy**, **Terms** and **Accessibility** now wear the same sheet: steel-blue desk, floating charcoal window, a 60px brand row with a page tag (`privacy`, `terms`, `a11y`), the compact Back chip and numbered section chips. The ad sits above the footer on privacy and terms, so the footer is genuinely last.
- Legal pages have no `h3`s, so the on-this-page column had nothing to list. `docpage.js` now marks the grid `.no-subtoc` and it collapses to two columns instead of leaving an empty dark panel beside the article.
- Accessibility was quietly broken before: `docpage.css` hides `article section`, and its hand-written nav never registered with `docpage.js`, so its sections stayed hidden. It now has a real `#docNav`, `#backBtn`, a populated on-this-page column and `docpage.js` itself — five sections, one visible at a time, verified in the browser.

**Docs, wearing the theme-files sheet** (`public/docs.html`)

- The docs shell now sits on the same steel-blue desk as `/themes-download`: one floating charcoal window, a 60px header with an orange **docs** tag, mono section captions and the orange signal on numbers, active nav rows and focus rings. Cards, code, tables, notes and steps share the sheet's radii and raised fills.
- The restyle rides `docpage.css`'s existing tokens, so `docpage.js` keeps its sidebar routing, deep links, mobile drawer and on-this-page list untouched. Section content is unchanged.
- The sidebar is part of the sheet now: section rows are rounded chips with mono numbers, the active row is an orange-tinted chip, and Back is a compact button instead of a full-width bar.
- Fixed a shell bug the restyle exposed: the four server/inbox sections sat after `</article>` and after the footer, so they were never routed and always rendered below it. They now live at the end of the Play group inside the article, which puts the footer and ad at the true end of the page and lets the sticky sidebar run the full viewport without a desk gap underneath.
- Measure and motion: article content is capped at 760px for a readable line length, section switches reset instantly instead of smooth-scrolling the page, and the six-step fade-in is replaced with a 220ms ease. (The shell's scrolling became an inset window with its own pane in the newer sheet entry above.)

**Theme files: free packs save as `.ctheme` downloads** (`public/themes-download.html`, `vercel.json`, `server.js`, `public/themes.html`, `public/docs.html`, `tests/test_themes_download.py`)

- New **`/themes-download`** sheet, built on the `brand-app.html` desk-and-window layout, lists the published theme packs with their real palette, author and download count.
- Any free pack saves as **`<slug>.ctheme`** — the canonical text from `ctheme.js` — so a theme can be kept, read, or pasted into the builder. Paid packs link to the store instead; their manifest never leaves the gate. Downloading a file does not install it and does not count as an install.
- A valid **`starter.ctheme`** (Geist, calm motion, city-night scene) downloads from the page for anyone starting a pack.
- When the store has no published rows, the page falls back to the packs that ship in `public/packs/` (currently Anime City Night) instead of showing an empty shelf. Paid and third-party packs never enter that fallback.
- Linked from the Theme store hero and the Themes docs section; the Vercel rewrite and the local redirect both land it, and `tests/test_themes_download.py` guards the route, the inbound links and the download wiring.

**Credits page, with the workbench named** (`public/credits.html`, `vercel.json`, `server.js`, `public/docs.html`, `tests/test_credits.py`)

- New **`/credits`** page lists what Cudic is built on and under which licence: VS Code's open-source workbench and Monaco (MIT, © Microsoft) through Codingame's browser bindings, Lucide (ISC), Kenney's CC0 art, TurboWarp's Scratch loader, the Geist/Geist Mono and Satoshi type, and the libraries and hosted services the site leans on. It also says plainly that Cudic is not affiliated with or endorsed by Microsoft.
- Linked from the Docs credits section; a rewrite and the local redirect land it on Vercel and Render alike, so it 404s on neither.
- `tests/test_credits.py` fails if the page loses a named attribution or licence, links to an insecure external URL, or stops being routed by either host.

**Arcade: Signal Lost** (`public/arcade/signal-lost.html`, `public/arcade/signal-lost.core.js`, `server.js`, `tests/test_signal_lost.py`)

- A playable survival game at **`/signal-lost`**: you are the last cursor in a corrupted build. Four enemy types plus a cookie-banner boss, eight upgrades, a sector every few kills and a boss every fourth, dash with invincibility, local best score, keyboard and touch controls.
- The tuning is its own file — seeded RNG, XP curve, spawn gating, upgrade pool, derived stats — so `tests/test_signal_lost.py` exercises exactly what the browser loads. A "small numbers tweak" that empties the upgrade pool, unlocks the late enemies at sector 1 or makes maxed stats worse fails a test instead of shipping.
- No API, no database, no coins: playing it cannot pay out or be farmed.

**Growth rewards: eight hooks, all server-verified and farm-resistant** (`lib/rewards.js`, `lib/storage-budget.js`, `lib/routes/games.js`, `lib/cosmetics.js`, `server.js`, `public/quests.html`, `supabase/migrations/20261122140000_rewards.sql`)

- **Invitee welcome** — 50 coins, paid when the invitee publishes their first game, not when they sign up. A signup bonus is the cheapest thing to farm; a published game is not.
- **Invite ladder** — 3 credited invites unlock a one-time +15 MB grant and the **Scout** title; 10 unlock +25 MB and the **Recruiter** badge. Storage lives in `storage_grants` (one row per source), so a retried claim inserts nothing and deleting a row takes the space back.
- **Fork credit** — +25 coins to the original maker and +10 to the forker, once per fork, and only after the fork is **published** and has **3 distinct signed-in players**. Forking 40 projects and collecting is not a strategy; getting three people to play each fork is.
- **Play milestones** — 25/100/250 coins at 10/100/1,000 plays, each requiring 3/10/50 distinct signed-in players first, keyed by `plays:<n>` + game id so a game can never pay the same step twice.
- **Scratch import** — 100 coins once per account, alongside the existing `bolt` flair.
- **7-day play streak** — 100 coins per week when `daily_plays` shows seven distinct days; the browser streak cannot be trusted with a payout, so the play route writes the server-side days.
- **Weekly quests** — comment on 3 games by other makers (40), play 5 different games with at least 3 by other makers (30), ship an update to a game published before this week (50). Once per UTC week, keyed by the Monday date.
- **Server growth** — 100 coins per server once 5 non-owner members have stayed 7 days.
- Every payout checks the deed from rows on the server, then writes a `coin_ledger` row (or a `storage_grants` row) whose key is the receipt: a retry, a second tab or a redeploy cannot pay twice. Claims are rate-limited to 10/minute and need a confirmed email. The bonus cards appear on `/quests`; a database without the migration answers 503 for bonuses and leaves the one-time quests untouched.
- Needs `supabase/migrations/20261122140000_rewards.sql` (`storage_grants`, `daily_plays`, RLS closed).

**Audit fixes: browser chrome follows the theme, Enter respects IME, and the editor's CDN assets are verified** (`public/*.html`, `public/mobile.css`, `public/docpage.css`, `public/editor.html`, `public/projects.html`, `public/client.js`, `public/grant.html`, `public/race.html`, `public/server.html`, `public/next-core.js`)

- Every hand-written page now declares `color-scheme` and the shared CSS ties it to `data-theme`, so scrollbars, form controls and autofill follow dark and light instead of staying light in dark mode. `brand-app.html` already did this and is unchanged.
- Enter in the message search, the Studio AI box and the grant search now ignores keystrokes that are still composing, so confirming a CJK candidate no longer submits the field.
- The six pinned CDN assets in the editor and the projects board carry `integrity`, `crossorigin` and `referrerpolicy`, so a tampered CDN response is refused rather than executed.
- 47 `innerHTML = ''` clears use `replaceChildren()`, the race podium/rows/past-winners lists build one string instead of reparsing per row, four `slice().sort()` calls use `toSorted()`, the server ready gate uses `Promise.withResolvers()`, and `NX.clone` uses `structuredClone()`.
- Two links that simulated an underline with `border-bottom` now use real `text-decoration` with thickness and offset, so they follow text wrapping.

**Invite links pay in storage, and only for real new accounts** (`lib/referrals.js`, `lib/storage-budget.js`, `lib/routes/games.js`, `server.js`, `public/login.html`, `public/profile.html`, `supabase/migrations/20261122120000_referrals.sql`)

- Every account can share `/login?ref=<code>`. When a **new** account (a week old or newer, then confirmed) joins through it, the inviter gets **10 MB of storage and 100 coins** — up to 10 invites, so +100 MB and 1,000 coins at most. The storage is counted from `referrals` rows and the coins are a ledger row keyed by the invitee, so neither a stored counter nor a retry can drift from or double-pay the truth.
- **Self-invites are matched by person, not by id.** The link now remembers the inviter's normalised email (Gmail dots and `+tags` collapse, so `m.e+2@gmail.com` reads as `me@gmail.com`), a hash of the browser that asked for it, and a hash of the connection it came from. A claim is refused when any of those match the invitee's — the same laptop, the same wifi, or the same mailbox under a new address. Attempts are also capped at 12 per connection per day.
- Storage plus coins, because storage is what a creator runs out of and 100 coins is a real cosmetic (the same payout as publishing a first game) without being endless. The claim is fenced to confirmed, recently-created accounts with one claim per account — burner emails cannot farm it the way an open sign-up bonus could.
- The save path now asks for the cap per account (`storageCapFor`), so the extra space is enforced where storage is counted. A referral read that fails falls back to the base 250 MB instead of blocking a save.
- Profile gains an **Invite makers** card with the link, a copy button and the running count (invites, bonus, used of cap). `/login?ref=` remembers the code until the claim settles, then clears it.
- Needs `supabase/migrations/20261122120000_referrals.sql`. Until it runs, both routes answer 503 `referrals_unavailable` and the card stays hidden; saving is unaffected.

**Server banner focus, and a Next slate that matches what shipped** (`lib/routes/customize.js`, `lib/routes/pack.js`, `public/server.html`, `public/server-customize.html`, `public/server-customize.js`, `public/server-preview.html`, `public/next.html`, `public/next.js`, `public/next-slate.js`, `server.js`, `vercel.json`)

- Server appearance now stores a **banner focus** (0–100, default 50, the same rule as the profile banner), so a wide header image no longer crops the server name. Server settings adds a focus slider plus **Remove header banner** and **Remove chat background** buttons; both clear the field and leave the save explicit.
- The public server page now answers at **/s/&lt;id&gt;/welcome** as well as **/preview/&lt;id&gt;**, and paints the owner's header banner with the same focus value. It still carries the rules, public events and Join button, and still omits member names.
- `/next` drops the seven server moves the product already shipped — banners (101), theme presets (104), channel icons (106), category icons (107), server fonts (109), the welcome page (110) and channel ordering (113) — and every slate count now reads from the remaining 61 rows instead of hardcoded text.

**Next: shipped models are tagged, and the index rolls at 50** (`public/next.html`, `public/next.js`, `public/next-core.js`, `public/next-server.js`, `public/next.css`)

- A model that has already shipped now carries a **Shipped** tag in the index row and the stage kicker. Shipping one is a one-line change: add `added: 'YYYY-MM-DD'` to its feature object.
- The index renders at most 50 models. When a new model takes the registry past 50, the oldest shipped model retires first (ties follow registration order); unshipped ideas only retire if nothing shipped is left to remove.
- Topbar, tab, intro, jump and footer counts now read from the visible registry instead of fixed numbers, searching `shipped` finds tagged models, and deep links to a retired model fall back to the first visible one.

**Post-audit fixes: ads wait for consent, brand sheet labelled, gallery and docs accessibility** (`public/brand-app.html`, `public/ads.js`, `public/games.html`, `public/docs.html`, `public/docpage.js`, `DESIGN.md`)

- Ad zones on `/games` and `/docs` now load only after **advertising** consent. The banner/native tags moved from inline `<script>`s in the markup to `data-ad-key` / `data-ad-script` frames that `/ads.js` fills; before consent the frame is hidden, after consent the same cookie and `cudic-consent` event drive injection, and an unfilled slot still collapses.
- GSAP is served from `/vendor/gsap.min.js` instead of jsDelivr, so the gallery no longer depends on third-party JS for its transitions.
- Gallery tabs expose `role="tab"` + `aria-selected` and the grid announces its count (or its empty state) through a polite live region.
- Docs TOC marks the current section with `aria-current`; the typed `→`, `☰` and `✕` glyphs became inline Lucide icons.
- `brand-app.html` now says plainly that it is the **issue 01 archive** of the pre-v2 orange-on-steel identity, and `DESIGN.md` records the same. In the sheet: rail targets 44 px, `will-change` removed from resting elements, reduced-motion keeps colour/opacity feedback instead of a global 0.01 ms kill, accordion/error no longer animate layout properties, decorative cube SVGs are `aria-hidden`, the toast stays 4.2 s, and the dead “bottom dock” comment is gone.

**Server page: the server name gets its own top bar** (`public/server.html`)

- The channel sidebar now opens with a server header: chevron, server name, and quick members/settings icons. The chevron opens a menu holding the server icon, member count and kit tags, plus **Copy invite link** (when the server has an invite code), **Members** and **Server settings**.
- The header sits on a banner: the owner's **Header banner** image when set, otherwise a violet gradient built from the server accent. White title, chevron and tools keep contrast over both.
- `/server-customize` now has separate **Chat background** and **Header banner** fields (appearance `background` vs `banner`), each with its own live preview strip, so the chat wallpaper and the rail header no longer compete for one image. `cleanTheme` accepts `banner` alongside `accent` and `background`.
- The bar stays fixed while the channel list scrolls, and the menu closes on Escape, an outside click, or any action. Mobile keeps the same bar inside the slide-out sidebar.

**Next: ten new server specimens, and the slate now says what is added** (`public/next-server.js`, `public/next-core.js`, `public/next-slate.js`, `public/next.js`, `public/next.css`, `public/next.html`)

- Ten new working models take the workspace to 40: server preview (#184), customisable welcome page (#110), join questions (#191), channel ordering (#113), channel tags (#123), member spotlights (#138), looking-for-group board (#156), connection info (#162), game nights (#170) and the moderation dashboard (#193). Each has seed state, a live specimen and an action map that writes through `NX.commit`.
- The slate now carries a status flag on each row: **Added** on the ten that have a model, **Partial** on the five partly shipped, **Modelled** on seven whose shape an existing chat specimen already covers. Flags are searchable, and the index groups by name so new specimens join their existing sections instead of starting a second header.

**App chrome: inline Lucide icons replace typed glyph controls** (`public/*.html`, `public/*.js`, `server.js`, `lib/routes/*.js`, `supabase/migrations/20261120120000_project_vote_fix.sql`)

- Chat, editor, auth, profile, race, project, server and settings controls now draw add, close, back/forward, check, vote and move icons as inline Lucide SVGs instead of OS-dependent font glyphs. `/collections` mounts the shared rail again.
- Duplicate badge, race-week, race-play and changelog writes are idempotent. A first-day session heartbeat now filters a null streak date with `is`, so Postgres no longer receives `""` as a date. The project-vote SQL now qualifies its counters and has a forward migration replacing the ambiguous function; apply it to Supabase to clear the `column reference "upvotes" is ambiguous` errors.

**Projects board: a weekly public leaderboard for things made anywhere** (`public/projects.html`, `public/projects.css`, `public/projects.js`, `lib/routes/projects.js`, `supabase/migrations/20261119130000_projects.sql`)

- A new `/projects` board lists websites, games, tools and other projects from anywhere, not only Cudic. Submit from the topbar or hero, filter by category, search names/tags/domains, and sort by this week or all time. No paid placement or paid ranking.
- Signed-in, confirmed accounts get one up/down vote per project per week, changeable or removable. Weekly score is net votes since Monday 00:00 UTC; the lifetime upvotes/downvotes stay on the project row and the detail page, so a weekly reset never erases the original score. Owners cannot vote on their own project.
- Each project has a detail page with the full description, outbound link, maker, weekly/all-time scores and a comment thread. Reads are public; writes require a signed-in, confirmed account. `projects`, `project_votes` and `project_comments` are additive and RLS-closed, and `cast_project_vote` updates the weekly row and lifetime counters atomically.
- The board uses Motion (`motion.dev`) for the first-card reveal and vote feedback, with reduced-motion support; the page and its state remain usable if the library does not load.

**Next comments: feedback under every model** (`public/next.html`, `public/next.js`, `public/next.css`, `lib/routes/next.js`, `supabase/migrations/20261119120000_next_comments.sql`)

- Every Next specimen now has a comment thread directly under the stage. The thread follows the selected feature, keeps a draft while you move between features, and shows the live count.
- Reads are public. Posting requires a signed-in, confirmed account and is capped at 20 comments an hour; `next_comments` is additive and RLS-closed, and the API answers 503 until the migration runs.

**Community reliability: direct page loads, CORS and UTC event times** (`public/server-community.js`, `public/server-community.html`, `public/server-next.js`, `public/server.html`, `lib/routes/pack.js`, `server.js`)

- `/server-community` now gets its session from `auth.js` after the rail was removed, so a valid signed-in browser no longer lands on “Sign in to open a server community.”
- Community API responses and 401s now carry CORS, replacing the browser’s “Failed to fetch” with the real status.
- The full page runs without the site rail and keeps a Back button to the server. LFG and game-night start fields are entered in local time and converted to ISO UTC before they are sent, so schedules no longer shift by the server’s timezone.
- A URL with no `sid` prefers the last server you opened only while it is still in your server list, then falls back to the first server.

**Community dock: ten server tools now open inside the server page** (`public/server.html`, `public/server-next.js`, `public/server-next.css`)

- A floating **Community** pill at the bottom-right opens a live dock instead of squeezing another button into the server top bar: member cards, your per-server card, spotlight, daily and weekly prompts, suggestions and votes, LFG, game nights, warnings, inactivity and channel labels.
- The dock resolves the server from the page object or the URL, so `/server/<id>` and `?id=` both keep their id after a refresh.
- `/server-community` with no `sid` now picks one of the signed-in user's servers from `/api/home` and rewrites the URL, and its content fills the normal page panel instead of shrinking to the width of its tabs.
- The dock reads and writes the same community-pack API as the full page, including owner/mod boundaries, and keeps the full page one click away in its header.

**Supabase log cleanup: scheduled posts, bad profile IDs and missing media** (`server.js`, `lib/routes/planner.js`, `lib/routes/pack.js`)

- Scheduled messages now join their conversations through the real `scheduled_messages_lobby_fk` constraint, so the planner list and the 30-second send sweep stop returning 400.
- A public profile URL with a non-UUID id returns 404 before any of its seven reads run, instead of raising `22P02` for every UUID column.
- An unknown music track or public server now uses `maybeSingle()` and returns 404, not a PostgREST 406.
- A malformed bearer token is dropped before routing, so a corrupted browser session reads as signed out instead of repeating `bad_jwt` 403s against Supabase.

**Phone shell: app pages fit phones, game player stops collapsing** (`public/mobile.css`, all `public/*.html`)

- Every page now loads a phone-only stylesheet. On phones and coarse-pointer screens the desktop rail becomes a scrollable bottom bar (Home, Games, Chat, Servers and Notifications first, with the account avatar as the profile tab), page panels run edge to edge under the safe area, and the gallery becomes a two-column touch layout. The sheet is scoped to mobile and touch queries, so desktop rails, margins, panels and grids are unchanged.
- The game player gets its own full-width touch layout: the rail is hidden, `.game-layout` no longer keeps its desktop `width: 0`, and the player fills the phone instead of leaving the blue page background with only the rail visible.

**Next server slate: every unshipped move is on the page** (`public/next.html`, `public/next.css`, `public/next-slate.js`)

- `/next` now indexes the 68 server moves from the 101–200 slate that are unshipped or partial and do not yet have a working model. The 15 server models above cover the rest of the 83 incomplete server items; the 17 fully shipped rows are omitted. Search and S/M/L filters narrow the slate, and each row opens to its dependency and risk.

**Next workspace: thirty working models** (`public/next.html`, `public/next.css`, `public/next-core.js`, `public/next-chat.js`, `public/next-server.js`, `public/next.js`)

- A new `/next` workspace turns the thirty-item chat/server slate into interactive specimens. A searchable index groups the work into Talk, Trust, Place, People and Play; each specimen has a live control, a one-sentence rationale, two acceptance checks and its dependency. Chat specimens cover threads, link previews, interactive messages, custom reactions, DM typing previews, DM polls, syntax colouring, catch-up summaries, notification intelligence, smart replies, translation, channel permissions, the permission simulator, role inheritance and the moderation builder. Server specimens cover backgrounds, forum channels, galleries, the member directory, the Minecraft widget, tags, age labels, server statuses, favourites, activity, profile colours, competitions, teams, tournaments and custom emoji.
- The workspace is a model, not a schema migration: state lives in this browser and resets from the topbar. The production gate is written on every specimen, and the two foundations (F2 permission resolver, F6 attachment policy) are called out before the list. `/next` is linked from chat and the server community page.
- The Next controls use Lucide SVG instead of `★`/`☆`/`←`/`→`/`×`/`✓` glyphs, and the custom emoji specimen uses real colour emoji with a reduced-motion-safe pop; `AGENTS.md` records the no-text-icon rule, the emoji-effect rule, and native-emoji DM input.

**App brand kit** (`public/brand-app.html`)

- A new `/brand-app.html` documents the app surface alongside the landing kit at `/brand.html`: the steel-blue desk, floating charcoal window, 60 px icon rail, one orange signal, Geist and Geist Mono type, app components, motion and voice. The public landing and docs keep their existing system.
- Both brand kits now use inline SVG for arrows and close controls and plain key labels in menu examples; no typed glyphs or emoji are used as interface chrome. `/brand-app.html` also gained a UI bench: a motion study built on the real Lucide `sparkles` icon, whose four strokes trace in sequence before a light chases the outline and a dashed ring, its satellite and the ripples keep their own clock; an icon-to-label hover study; and 50 live component states. The first 30 cover toggles, tabs, accordion, rating, reaction and copy; the second shelf adds a number input, password reveal, 4-digit code input, combobox, tag input, dropdown menu, inline edit, dismissible banner with undo, async button, field error with retry, poll option, message row, typing dots, link preview, removable attachment, table row, sort header, colour swatches, filter chips and a seat meter — each with real state. All fifty now animate their transitions rather than snap: spring-scaled presses, staged layer and row entrances, a height-eased accordion, cross-fading password icons, bumped counters, a collapsing error line, exit animations for the banner and attachment, and staged seat fills. `prefers-reduced-motion` drops every one of them to a 1 ms cut.

**Server tools: channel types, polls, Q&A, bookmarks, join questions, feeds and backups** (`lib/routes/batch.js`, `public/server-batch.js`, `public/events.html`, `public/moderate-servers.js`, `public/server-directory.js`, `supabase/migrations/20261115200000_server_batch.sql`)

- **Announcement channels** let the owner and mods post while everyone else reads; the composer is hidden for members and the send path refuses the message even if a client re-enables it. **Q&A channels** add an Answer action on each message: the asker or a mod marks it resolved, the message gets an answered badge, and the answered shelf keeps resolutions above history.
- **Polls** post into any server channel or DM with two to ten options, one vote per member, changeable until it closes. Anonymous polls count the vote without revealing the voter, and neither view ever returns another member's identity. The create dialog has add-option, Cancel and Close controls and also closes on the backdrop or Escape.
- **Channel bookmarks** are private, live in their own sidebar group and are re-checked against the server on every read. The server's **game card** now renders under its name with a copy button.
- **Join questions**: up to three per server, required on the invite page and readable only by owners and mods in the new **server moderation** section of `/moderate` — members, warnings, bans, slow channels, audited actions and join answers per server.
- **Game feeds** are managed from Server settings: paste a game id, pick a channel, Follow, and Remove rows in the list. A publish posts one link into that channel. **Weekly backups** keep the last four JSON snapshots of the server identity, channels, roles, events, presets, nights, LFG, suggestions and prompts, downloadable from Server settings.
- **/events** lists upcoming public game nights and events across public servers; directory cards gain **featured artwork** (falling back to the banner) and the next public event. The directory topbar links **Events**, public cards link **Preview**, private cards link their **Invite page**, and invite copying now gives the shareable `/join/<code>` address.
- **Prompts** can be posted from the Community dock or full page into a chosen channel, with a one-click **Post & pin** for the weekly topic. Nickname changes reject staff-like names and write an audit row.
- **DM polls** reuse the same poll/vote rows from the chat page; the additive `20261121120000_dm_polls.sql` only relaxes `server_polls.server_id` so a DM poll can exist without a server. Until it is applied, DM poll creation answers 503 instead of writing a half-row.
- Every write is additive, owner-checked where it changes the server, and degrades to a clear “needs the migration” answer until the SQL has run.

**Community pack: member cards, prompts, suggestions, LFG, nights, warnings and labels** (`lib/routes/pack.js`, `public/server-community.html`, `public/server-community.js`, `public/server-preview.html`, `public/server-favourites.js`, `supabase/migrations/20261115190000_community_pack.sql`)

- **Member cards** are per server: nickname (which replaces the account name on that server's messages), a short status, an intro with up to four tags, an owner-granted title, and a joined date that marks anniversaries. One member spotlight per server sits at the top of the community page.
- **Daily prompts and weekly topics** give the room something to answer. Any member can post a **suggestion**; every member gets one vote per suggestion, and owners and mods move suggestions through open, planned, done and declined.
- **LFG** posts carry a game, note, slot count and optional start time; authors and mods can remove them. **Game nights** are scheduled by owners and mods, and a night marked public is a **public event** on the invite page and the new public **preview** at `/preview/<id>`.
- **Warnings** carry a reason and stay unread as a banner until the member acknowledges them. **Content labels** (spoiler, NSFW, art, build, event) appear on channels in the sidebar, and spoiler channels ask before opening.
- **Favourites** put a private star on any directory card with a Favourites filter, and owners get an **inactivity** read that lists members who have not posted in 30–180 days. Nothing is removed automatically.
- Every table is additive and cascades from its server; the API answers “needs the migration” until the SQL has run, and each page degrades to an empty section rather than an error.

**Server Kit: icons, order, welcome lines, presets and a real invite page** (`lib/routes/kit.js`, `public/server-kit.js`, `public/join.html`, `public/server.html`, `public/server-customize.html`, `supabase/migrations/20261115180000_server_kit.sql`)

- **Channels** carry a four-character icon, up to three tags and a welcome line. The icon replaces the `#` in the sidebar, the first tag rides beside the name, and the welcome line appears as a system line above history every time the channel opens. Owners reorder the list with up and down buttons and save the order in one request; every channel id is re-checked against the server before it is written.
- **Categories** take an icon, and the server page shows it before the folder name.
- **Server identity** gains up to five tags under the member count, a game card (address plus note) and a font choice — sans, mono, serif or rounded, all system stacks with no webfont request.
- **Named theme presets** store an accent, background and font under a name, up to eight per server, with Apply and Delete. Applying one replaces the server theme only; members keep their own pack.
- **Invite pages** at `/join/<code>` show the server's name, description, tags, member count and rules to anyone with the code, with one Join button that signs the visitor in first if needed. The rules gate still runs after joining; channels and members stay private.
- The whole batch is additive and re-runnable; every write degrades to a clear “needs the migration” message until the SQL has run, and the server page keeps its old rendering before then.

**One inbox, one search, one home** (`lib/routes/hub.js`, `public/inbox.html`, `public/search.html`, `public/home.html`, `supabase/migrations/20261115170000_inbox_search_home.sql`)

- **Universal inbox** at `/inbox` puts unread DMs and every notification kind in one list, newest first, with filters for unread, messages and notices. A DM counts as unread until you open it in chat; notices keep their place after being read. **Mark all read** clears the notification rows and the DM read state in one request.
- **Cross-server search** at `/search` searches messages across the conversations you belong to and the public channels of your servers, plus people, public servers and published games. The lobby list comes from membership rows, never from the client, so search cannot be pointed at a channel you cannot open. A trigram index keeps the contains-match affordable on the free tier.
- **Home dashboard** at `/home` is five cards — unread, servers, upcoming events, your games and friends' activity — built from rows that already exist. Cards can be hidden and the choice is stored per account; **Show all cards** restores them.
- The sidebar gained Home, Inbox and Search, both deploy targets rewrote the three new paths, and the whole batch degrades to a hidden section before the migration runs.


**Ten chat and server tools land together** (`lib/routes/hq.js`, `public/server-hq.js`, `public/server.html`, `public/client.js`, `public/cudic-menu.js`, `public/cudic-palette.js`, `supabase/migrations/20261115160000_chat_hq.sql`)

- **Server HQ** gives every member one panel for the room's pulse: members, channels, messages in the last seven days, active channels and a 30-day leaderboard. It reads existing messages rather than adding a second activity store, so the numbers are honest about their sample.
- **Temporary channels** can be created for 1–168 hours. Expired channels disappear from the list without deleting their messages, and the row carries its expiry. This is owner-only and degrades to a normal channel before the migration runs.
- **Bulk channel edit** lets an owner select several channels and change topic, slow mode or privacy at once. Every id is checked against the server before one update and one audit row.
- **Introductions** are per server: a member can save a 400-character card that only that server sees. The migration is additive and the panel says when it has not run yet.
- **Channel dashboard** at the top of a channel now shows the next event with calendar download, the pinned count and a temporary channel's expiry. **Catch up** in the sidebar lists the three channels with the most unread messages.
- **Fenced code blocks** in chat and server messages get a language label and a copy button. The code is escaped before it reaches the DOM; the button copies the rendered text, not an attribute.
- **Add to Calendar** on the message menu downloads an `.ics` for any message, with the text and a link. The date/time prompt defaults to the next hour.
- The command palette now lists channels and conversations under **Jump to** and offers **Server HQ** when the page has one.

**Servers becomes a directory you can search** (`public/servers.html`, `public/servers-motion.js`)

- The public directory now has a live search over server names and descriptions, a result count that reads "3 of 8" while filtering, a clear button and a no-match state with its own clear action. Sorting still works on top of the filtered list.
- The intro now does something: **Browse servers** scrolls to the directory and **Create a server** opens the create modal. Three totals — public servers, members and online now — replace the decorative-only intro, and they animate in after the heading rather than popping in at first paint.
- The topbar's invite field and **Join** button are one quiet control group, **New server** is no longer a two-line button, and Enter in the invite field submits. On narrow screens the action row gets its own line instead of squeezing the title.
- Public cards drop the redundant **Public** badge and only carry **Yours** where it means something. Cards no longer show a pointer cursor when the card itself does nothing, focus rings were added for keyboard users, and the duplicate "No servers yet" panel below the two empty grids is gone.
- A failed load now replaces the skeletons with a Try again action instead of leaving the page loading forever. Every server fetched is still rendered through the existing escaped card builder.

**Chat's tool row and side panels get the site's skin** (`public/chat.html`)

- Search, Extras, Organise, Plan and Mod are one pill shape with a signal hover instead of five differently-padded buttons. The panels they open — Extras, Organise, Plan and message search — are re-skinned as site cards: hairline border, panel-raised headers, mono uppercase section labels, fields that match the rest of the app, and primary/secondary buttons using the theme's signal colour. Styling only; the panels' behaviour is untouched.

**Motion (motion.dev) lands on chat** (`public/chat-motion.js`)

- Chat messages and system lines rise in with a short Motion spring as they paint — live messages and history alike — driven by a MutationObserver on the message list. The right-click menu scales in from the cursor and the reaction grid expands with it. The library loads on demand from jsDelivr (about 20 kB), is skipped entirely under `prefers-reduced-motion`, and the page falls back to no animation if the CDN is unavailable.

**Server cards get real counts and a proper design** (`lib/routes/servers.js`, `public/servers.html`)

- **Your servers** always read "0 members · 0 online" because `/api/servers/mine` returned neither field. Both server endpoints now share one decorator that counts memberships and live sockets, and an owner whose membership row is missing still counts once, so a legacy server cannot show zero. Public servers you own now also appear in the **Public servers** directory with a **Yours** badge and Open chat instead of a Join button, instead of disappearing from discovery.
- Cards were rebuilt around identity, copy, facts and actions: initial-based icon fallbacks when an icon URL is broken, a compact invite chip instead of a black input, a hairline meta row with a live dot, one consistent button family, and equal-height cards whose action rows line up.
- The meta row now carries a small overlapping stack of up to four member avatars, owner first, with initials as the fallback when a member has no avatar. `/api/servers` and `/api/servers/mine` return `member_preview` from one membership query plus one lookup of those user rows; the full roster is never sent with the directory.
- The page gained a flat colour pass without gradients: every server hashes to one of five muted accents used by its icon tile, hover edge and avatar tint; the count is a signal pill. Light mode uses darker versions of the same five accents for contrast.
- The directory now follows the discovery layout: a wide indigo intro with an uppercase heading, and cards built around a solid accent cover with oversized initials and an icon overlapping its lower edge. Owned servers use a shorter cover in the rail; loading skeletons mirror the new card shape.
- The intro is now animated: the heading splits into letters that stagger up with a blur, the subtitle and orange rule follow, the panel tilts toward the pointer, letter hover lifts each character, and a canvas field of five-colour particles drifts and links around the content. Decorative rings and chips move behind it. `servers-motion.js` still disables all of it under `prefers-reduced-motion` and falls back to a static hero if the Motion CDN is unavailable; card entrance and hover also gained a little scale and lift.

**The Servers page becomes a directory, not a banner** (`public/servers.html`)

- Content is now centred at a readable width instead of stretching edge to edge. The oversized gradient hero is a compact intro strip, and the page splits into a 320px **Your servers** rail beside the public directory, so one server no longer leaves a wide dead field. Section headers share a row, the sort control sits beside **Public servers** rather than floating at the far page edge, empty grids get a proper dashed placeholder with a create action, and cards are equal-height with clamped descriptions and aligned action rows. Below 900px the rail stacks above the directory.

**Motion comes to the Servers page** (`public/servers-motion.js`)

- Server cards rise in as **Your servers** and **Public servers** paint, including the batch that replaces the skeleton cards after `loadServers()`, with a short stagger per render. The create and rules modals fade and scale in when opened. Uses the same on-demand jsDelivr load as chat, is skipped under `prefers-reduced-motion`, and leaves the page working if the CDN is unreachable.

**Right-clicking a chat message opens a message menu** (`public/cudic-menu.js`)

- The site-wide right-click menu gains a Discord-style message view: four quick reactions, an expandable reaction grid, Reply (quotes into the composer), Copy Text, Pin Message, Bookmark (DMs), Create Reminder, Copy Conversation Link, Speak Message and a red Report Message. Actions reuse the chat client's own globals and API routes, so pins repaint the room and reports open the existing modal. The old hover row (＋ Remind Keep Collect Edit History Pin) is gone from the message; reaction chips still show, and Edit, History and Collect moved into the menu. Pin now reads the message's state and shows **Unpin Message** on pinned rows, sending the explicit target (the API sets the flag rather than toggling it, so the old always-true request could never unpin). Right-clicking anywhere else still shows the link/copy/back menu, and text fields keep the native menu.

**Anime City Night stops coming back after removal** (`public/theme-engine.js`, `public/profile.html`, `public/themes.html`, `migration/theme-pack-clear-seeded.sql`)

- Every account created before the pack default was dropped still carried `pack_slug = 'anime-city-night'`, so the engine repainted the neon scene from the account row on every reload even after **Remove** or **Uninstall** — the removal only cleared the current tab. The stored value is cleared live for those rows, and removal now writes the tombstone locally before touching the account: if the save fails, that browser keeps the plain look instead of obeying the stale slug, and the marker is dropped as soon as the clear is accepted. Both removal buttons now await the account write and say when it failed instead of claiming success.

**Customization batch: layout, density, fonts, themes, folders, widgets, badges and commands** (`supabase/migrations/20261115150000_customization.sql`, `lib/routes/customize.js`)

- New **Customization Studio** at `/customize`: interface font, text size and line height, compact density, icon/expanded/floating rail, glass panels, reduced motion, channel list layout, a named chat-layout editor, per-type notification tones, private DM/channel accent themes, and a theme-pack creator with publish. Profile extras add up to twelve public widgets, a banner focal point, animated banners and a profile-only pack. Server owners get `/server-customize`: accent/banner, nested channel folders, custom member badges, a three-step welcome flow, and declarative `/commands` with cooldowns. Public widgets and badges render on `/creator`; channel descriptions now support safe bold, code and https links. Migration applied live.

**Planner batch: scheduled posts, edit history, collections, events and quiet hours** (`supabase/migrations/20261115140000_planner.sql`, `lib/routes/planner.js`)

- Chat gained a **Plan** panel: schedule a message (or an owner-only server announcement) up to 30 days ahead and cancel it before it sends; collect any message into a named private collection that snapshots its text; edit your own message within 24 hours and read the previous versions with timestamps. Server Tools now lists **events** for every member — owners/mods create them, members RSVP, the channel header shows the next one, going members get 15-minute and 1-minute inbox reminders, and each event downloads as an `.ics` calendar file. Profiles gained an **introduction** and **quiet hours** (UTC): during quiet hours the inbox row is still written, only push is held. All six tables and the new user/message columns are applied live.

**The next ten: profiles, folders, filters, friend activity and server tools** (`supabase/migrations/20261115130000_community_tools.sql`, `lib/routes/community.js`)

- Chat gained an **Organise** panel: private DM folders (create, file the open DM, filter the list), a **peer card** with public bio/status/shared interests/mutual servers/recent games, and extra message-search filters (sender, date range, links only). Server channels now carry optional **descriptions**, and typing lines can show the first few words in channels (never DMs, and a profile switch turns it off). The Friends page has an opt-in **Friend activity** shelf backed by `/api/activity/friends`. Server owners/mods get **Tools**: channel descriptions, reusable **channel templates**, an **audit log**, and JSON **backup/restore** for channels, roles and bans. Servers also earn one-time **milestones** — 100 members, one year and 10,000 messages — with a system post and an owner badge. Everything additive; all five tables and both user columns are applied live.

**Ten small chat features ship in one Extras panel** (`public/chat-extras.js`, `lib/routes/extras.js`)

- Chat now has an **Extras** button beside Search. It holds a custom status (emoji + 60 characters, shown with a DM), a read-receipt opt-out that hides seen ticks for both sides, private notes about a DM peer, message reminders delivered to the inbox, personal DM pins separate from room-wide pins, shared-interest hints, and an optional in-browser notification tone. Server channels also show unread badges in their channel list, and the command palette gained a Chat extras entry. The two new badges — Chatter (100 messages) and Socialite (10 friends) — are awarded server-side. Notes, reminders and pins need `20261115120000_chat_extras.sql`; until it is applied the rest of the panel still works and those sections say so.

**The landing page leads with the goal** (`public/index.html`)

- The hero opened with "A browser studio for making games, sites, and themes" — a category, not a purpose, and one that quietly promised sites and themes to someone who came to make a game. It now opens with the goal: get a game out of your head and into a link, then says how in the same paragraph — write it in Studio, press Run, publish it, and the link opens straight into a playable game. The social card, the Twitter card and the Organization structured data carry the same goal instead of the old category line.

**The platformer starter stops dropping you through the floor** (`public/studio-templates/platformer.json`)

- The starter platformer's landing test added the fall speed twice: it compared the position the player had already moved to against a second prediction of where they were going, so the only landing it would accept was inside a window `s.y .. s.y + 2 - vy` — empty once gravity passes 2px a frame. Every run sailed through the floor and reset, and no platform ever caught anyone. It now compares against the position the player actually came from, so the floor and all four raised platforms catch a fall at any speed, and jumping up through a platform still works.

**Terms say what they actually mean**

- **A takedown and appeals address exists** (`public/terms.html`, `public/privacy.html`, `public/accessibility.html`): `nathen.t2023@gmail.com` is now the rights-holder, defamation, appeals and data-request contact in the Copyright section, the reports section, the new user-content section, the general provisions and the privacy policy — previously the site told people to ask "through the site chat", which is not a takedown channel.
- **Accessibility statement at `/accessibility`** (`public/accessibility.html`, `server.js`, `vercel.json`): what is in place (titles, labels, contrast rule, motion off switch, text-not-colour errors, sandboxed games), the known gaps (dense Studio, near-threshold tertiary text, drag-and-drop without a keyboard path, user-made games), and how to report a barrier — explicitly not a conformance claim.
- **CSP in Report-Only** (`server.js`, `vercel.json`, `/api/csp-report`): the app still ships inline scripts and inline handlers, so enforcement would break it; the header now collects violations instead, and the endpoint logs them rate-limited per sender. Vercel sends the same header because Render headers never reach the static pages.
- **Reject all is as easy as Accept all** (`public/consent.js`, `public/index.html`): the refusal button now matches the consent button in size, weight and border, and the hard-coded AdSense loader was removed from page heads — `consent.js` injects it only when the advertising flag is true.
- **Privacy policy covers lawful bases, retention and processors** (`public/privacy.html`): contract / consent / legitimate interests / legal obligation, how long each category lives (including 10-minute codes, 12-month moderation records and 30-day backup rollover), and every processor named — Supabase, Vercel, Render, Cloudflare Turnstile, Google (AdSense and GTM), Adsterra — with the profile Download button named as the access route.
- **Written Online Safety Act records exist** (`compliance/illegal-content-risk-assessment.md`, `compliance/childrens-risk-assessment.md`): dated, reviewed quarterly, mapping each illegal-content vector — game art, game code, metadata, chat, DMs, profiles, theme packs — to the actual measures (report queue, moderation log, 48-hour target, sandboxed player, prohibited-content terms), and the children's assessment stating plainly that there is no age assurance yet and what the remediation plan is. A generic template would be weaker than this; the gaps are the useful part.
- **Creators can appeal a removal** (`public/terms.html` §18): 30 days to appeal, 5 working days to acknowledge, 14 days to decide, three possible outcomes with the rule named — and appeals never delay illegal-content action.
- **Signup records an age group instead of turning under-13s away** (`public/signup.html`, `public/auth.js`): the previous gate was a required "I am 13 or older" checkbox, which contradicted the terms and privacy policy — both already allow under-13s with a parent or guardian's agreement, as Scratch and similar studios do. Signup now asks which applies (13 or over, or under 13 with permission), accepts either, and stores the answer as `age_group` in the account's metadata so restricted defaults can key off it later. Terms §2 and the privacy policy's Children section say the same thing, and the children's risk assessment is updated to be explicit that this is a declaration, not age assurance.

**A gallery you can walk with a keyboard, threads under comments, and numbers a creator can use**

- **Keyboard browsing on the gallery** (`public/gallery-keys.js`, `public/games.html`): `j`/`k` (or the arrow keys) move a visible selection through the cards, `Enter` opens the selected game, `/` jumps to the search box, `Escape` clears it. Cards are now Tab stops with `role="link"` and a real focus ring, the selection is announced through a polite live region, and the handler refuses to run while you are typing in search or when a modal is open — it adds a class, it never traps focus. Bumped script tag is `gallery-keys.js?v=1`.
- **Comments reply to each other** (`supabase/migrations/20261114120000_game_comment_replies.sql`, `server.js`, `public/view.html`): `game_comments` gained a nullable `parent_id` that cascades on delete, the API checks the parent belongs to the same game before trusting it, and the page nests one level under the comment being answered — a reply to a reply stays under the same top comment. The person replied to gets a notification of its own kind, deleting a comment removes its replies, and a database that has not run the migration yet still serves flat comments and posts them without nesting instead of erroring.
- **Creator stats on the creator page** (`server.js` `/api/creator/stats`, `public/creator.html`): all-time plays, signed-in players, players in the last seven days, likes, comments, forks, and the five best-performing games. It counts what `game_plays`, `game_likes`, `game_comments` and `games.forked_from` actually hold; a per-day chart and an average session are deliberately absent because neither is stored, and the card says so instead of inventing a number.
- **The creator page is part of the site again** (`public/creator.html`): it was the last page with its own private palette and no rail. It now uses `sidebar.css`, the same `data-page="games"` shell as `/games` and `/view`, and the shared tokens (`--panel-raised`, `--line`, `--text-primary`, `--radius-lg`) — light/dark, accents and theme packs apply to it like everywhere else, and the profile banner, awards, cosmetics and per-page custom CSS still paint.

**Studio's title bar is Cudic's, not VS Code's** (`studio/src/main.ts`)

- The workbench was injecting its own layout cluster next to Cudic's Save: a blue primary-sidebar toggle and an empty window-app icon that both read as a second save button, two unlabelled panel/secondary-sidebar squares, and a Customize Layout picker. They are now hidden by their accessible names, with an observer so they stay hidden when the bar re-renders. Nothing is lost — the sidebar (`Ctrl+B`), panel (`Ctrl+J`) and the View menu still toggle every part; only the duplicated chrome is gone. Rebuilt Studio (`cd studio && npm run build`), verified in headless Chrome that the remaining title-bar actions are Projects, Preview, Save and Exit.

**User content is explicitly not the operator's** (`public/terms.html`): a new *Content posted by users* section states that games, packs, messages and comments are written by users, are not authored, pre-verified, monitored or endorsed by the operator, and that reports via the in-app Report button reach a human queue and are actioned expeditiously. Paired with a UCTA carve-out in *Limitation of liability* — nothing excludes liability for death or personal injury from negligence, fraud, or anything else the law does not allow — so the cap stays enforceable instead of being struck out wholesale.

**Consent before tracking, a real data export, and no more gambling creatives**

- **Google Tag Manager waits for consent on every page** (`public/consent.js`, 40 pages): the container used to load from each page's `<head>` before anyone had a say — AdSense was behind the `cudic_consent` cookie, analytics was not, and a visitor landing directly on `/docs` or `/chat` never saw a banner. Every page now loads `/consent.js`, which injects GTM only when the cookie allows analytics or advertising, re-checks on the `cudic-consent` event, and draws a compact bottom banner on pages that had none (the landing keeps its own, marked `data-cudic-consent-bar`). Frames skip the banner so an embed never covers a game. Consent now records `analytics` alongside `advertising`, and "Essential only" writes both as false.
- **`GET /api/account/export` and a Download button** (`server.js`, `public/profile.html`): the right of access and portability without an inbox round-trip. One authenticated JSON file — profile row, games, theme packs, messages, forum and game comments, ratings, likes, saves, collections, notifications, follows, badges, achievements, coin ledger — with any table that a clone has not migrated listed in `omitted` instead of failing the export. The profile's account card has the button; anonymous calls answer 401, exactly like the rest of the account API.
- **Adsterra stays — it is the only ad revenue until AdSense is approved** (`public/*.html`): the slots keep filling `.ad-frame` containers exactly as before. AdSense is still in review, so a page pulling Adsterra would earn nothing; the gambling-creative concern only becomes a policy risk once AdSense serves, and the fix for that is category blocking in the Adsterra dashboard, not deleting the zone. `ads.js` continues to collapse a slot that never fills, and the consent gate above covers analytics regardless of which ad network fills.

**New accounts start on the plain look**

- **The Anime City Night pack is no longer preinstalled on new signups** (`migration/theme-pack-no-default.sql`, `public/profile.html`, `public/themes.html`, `public/theme-engine.js`): `users.pack_slug` was declared `DEFAULT 'anime-city-night'` back in `migration/new-schema-v2.sql`, and `handle_new_user()` inserts only id/user_id/display_name/avatar_url — so the column default painted the pack onto every fresh account, and `/themes` then listed a pack nobody installed. The migration drops the default, so a new row is NULL until someone installs from `/themes`; existing choices are untouched. Removing a pack also stuck only in the tab that did it: `/themes` saved through `/api/profile` with a nested `{ profile: { pack_slug } }` body, which the endpoint parses as top-level and ignored, and the engine's own save swallowed non-2xx answers, so the next reload re-applied the pack from the account row. Both now send the shape the API reads and warn when a save fails, and the profile's **Theme pack** card has a **Remove** button beside the pack name — a pack overrides the light/dark toggle above it, so "Theme: light" looked broken while one was installed.

**A bot check where it costs something**

- **Signup codes, password resets and account deletion now prove they are human** (`server.js`, `public/turnstile.js`, `public/login.html`, `public/profile.html`): Cloudflare Turnstile guards the three paths a script would abuse — `/auth/send-code`, the deferred `/api/auth/confirm-signup` and `/api/auth/reset-password` — plus `DELETE /api/account`, which keeps its typed code and hold. The widget renders `interaction-only`, so it stays invisible unless Cloudflare wants a click, and tokens are single-use: the widget is reset after each send and re-requests one before a delete. No keys means no gate — with `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` unset every route answers exactly as it did before, which is how local dev and the test suite run. The public site key is served at `/api/turnstile`, which `public/turnstile.js` asks on the API host (`WS_URL`, exactly like the rest of the pages) because the Vercel frontend and the Render backend are separate origins — the same-origin path does not exist on the Vercel host, so no page hardcodes a key, the secret never leaves the server, and a Cloudflare error fails closed: a blocked signup beats an open mail relay. Delete still answers 401 before the gate, so anonymous callers learn nothing new.

**Clips that actually record**

- **The Clip button no longer films a black screen** (`public/cudic-clip.js`, `public/run.html`): the recorder composited the game's canvas with `drawImage`, and a WebGL canvas created without `preserveDrawingBuffer` is cleared the moment the browser composites it — so the clip came back black, or frozen on the one frame that survived. The canvas is now tapped with its own `captureStream` into a hidden `<video>`, and frames are drawn from that, so what was recorded is what the player saw, for 2D and WebGL alike. The tap's tracks and element are torn down when the clip finishes, recording waits (max 1.5s) for a real frame before it starts, and the script tag is versioned (`?v=2`) so browsers fetch the fix instead of the cached clip script.

**More like this, ranked**

- **One shelf engine instead of two rules** (`lib/related.js`, `server.js`, `tools/prerender-games.mjs`): "More like this" now scores candidates by shared tags first, then wording that describes the mechanics, then remix kinship, with most played as the floor — so a game nobody tagged still gets a strip instead of an empty card. The live API and the crawlable `/game/<id>/` pages run the same engine and agree on the order (score, then plays, then id), and the static pages went from a four-pick tag filter to six ranked picks. A game never recommends itself, unpublished rows never rank, and another creator's games stay on the "More from this creator" shelf. Both shelves draw as project cards — cover art from `/g/<id>/thumb`, title, creator and plays — instead of a text link list, and the art is a URL rather than the base64 thumbnail this route deliberately avoids shipping.

**Updates in plain English**

- **Every push says what changed** (`tools/discord-update.mjs`, `.github/workflows/discord-updates.yml`): a push to `main` posts the `Updates:` line from each of its commits to `DISCORD_WEBHOOK_UPDATES` — the words written when the change was made, sent as they are, with any sentence that names git, commits, branches, GitHub, deploys, webhooks or bots dropped, so `#updates` never reads like a build log. No model and no key: a push with no `Updates:` line stays quiet rather than announcing a chore, and `--fallback` posts the subjects as sentences instead, and `--note "…"` says a line that was missed at commit time without rewriting a branch that has already been built. `--dry` prints the message instead of sending it. `#updates` is a forum, so each push opens a post named after the note's first sentence.

**The server talks to Discord**

- **First publish announces itself** (`lib/discord.js`, `server.js`): when a game flips from draft to published, the server posts one embed to `DISCORD_WEBHOOK_GAMES` — title, blurb, and the game's cover (the shared default cover when it has no art), linking `/g/<slug>`. Re-saving a live game stays quiet, and an unset or failing webhook changes nothing about the publish.
- **Uptime is reported, not spammed** (`tools/discord-status.mjs`, `.github/workflows/discord-status.yml`): a ten-minute cron probes `/arcade` and `/` from outside, records the result, and posts to `DISCORD_WEBHOOK_STATUS` only when the state changes — down, degraded, or back up with the minutes it was out. `--dry` prints the message instead of sending it.

**Cards that go where they point**

- **Shared slugs no longer blank a card** (`lib/slug.js`, `server.js`): game URLs come from titles, so nine projects called "Untitled Project" all saved `slug: untitled-project` and three of them were published. `/g/untitled-project` then matched more than one row, `.single()` errored, and the 404 landed in the `<img>` — a broken-image box instead of the cover, with a card link that went nowhere. The share route now picks one published row deterministically, `/arcade` and `/five` link a shared slug by that game id, and new games claim the first free slug (`untitled-project-2`, …).

**Every game has a cover**

- **No more blank cards** (`lib/default-thumb.js`, `public/default-thumb.svg`): a game that never uploaded a thumbnail now gets one shared Cudic cover instead of an empty box. `/g/<slug>/thumb` and `/api/games/:id/thumbnail` serve it (real art still wins), so the gallery, `/arcade`, `/daily`, `/five`, forum cards, profiles and the Studio project picker all fill in with no client change. `has_thumb` now answers "does this thumbnail URL return an image?", which is always true.
**Account from the terminal**

- **Password reset in the CLI** (`cli/cudic.mjs`): `cudic password reset --email you@example.com` mails a 6-digit code through the same `/auth/send-code` endpoint the site uses, and `cudic password reset --email … --code 123456 --password <new>` trades it for a new password via `/api/auth/reset-password` — hashed code, 10-minute expiry, 5 attempts, burned on use. Signed-in users skip the code with `cudic password change --password <new>`, and `cudic verify` sends or enters the signup confirmation code. Covered by `tests/test_cli_account.py` and documented under the CLI section of `public/docs.html`.

**Play it now**

- **`/daily` is one game a day** (`lib/daily.js`, `server.js`): the pick is a hash of the UTC date over the published games, so there is no rotation table to fall out of date and every host agrees. The page is real HTML with a real link, keeps a streak in `localStorage` (a gap resets it rather than punishing it), and exports a 1200×630 card through `navigator.share({ files })` with a download fallback. `GET /api/daily` returns the same pick for clients.
- **`/five` names five games** instead of handing you a grid — the most-played published games with a description and a link each, so "what do I play?" has an answer that fits on one screen.
- **Phone mode** (`public/view.html`, `public/embed.html`): `viewport-fit=cover`, a `100dvh` player that is the whole screen, safe-area padding, `touch-action: manipulation` and `overscroll-behavior: contain` so a swipe cannot drag the page out from under the game, and a landscape rule that drops the chrome entirely.
- **The first 30 seconds get a cover** (`public/view.html`): a game's first visit waits behind one Play button with its title and a how-to-play line guessed from its own source (`GET /api/games/:id/howto`), then never appears again for that game. The player frame is not navigated until Play, so the cover cannot burn the time it exists to save.
- **Install offered after the second play**, once per device, in a bar that calls the captured `beforeinstallprompt` and names the two taps Safari requires instead of pretending it has one.
- **Guests get a name**: a stable `Swift Otter`-style identity in `localStorage`, shown under the player and labelled honestly — scores still need an account, and the badge links to sign-in.
- **Creators can take the game elsewhere**: `GET /api/games/:id/export` reassembles the project into one self-contained `.html` (scripts and styles inlined, credit in the head) from the Share dialog, which is the shape itch.io and CrazyGames accept as an upload.

**Get found**

- **`/arcade` is the crawlable catalogue** (`lib/arcade.js`): every published game as real HTML with a real link on every card, plus `ItemList` structured data. `/games` builds its cards in JavaScript, so a crawler sees an empty page there; this is the page search engines can actually follow. It is written into `public/arcade.html` on every Vercel deploy by `tools/prerender-games.mjs` and served live from Render at `/arcade`, added to the sitemap and linked from every game page.
- **Game pages share themselves** (`tools/prerender-games.mjs`): Share (native sheet), Post on X and Copy link, all pointing at `/g/<slug>` so an unfurl shows the game instead of a generic Cudic card. The `Make your own game` link carries `utm_source=gamepage`.
- **The funnel is measurable** (`public/funnel.js`): GTM was on 41 pages and pushed no custom events. It now receives `cudic_page_view`, `game_view`, `play_start`, `share_click`, `signup_start` and `signup_complete`; `window.cudicTrack(name, params)` is exposed for `game_publish` from Studio.
- **Embeds attribute back** (`public/embed.html`): the "Made in Cudic" chip points at the game's own `/g/<id>` page instead of the bare player, and the pre-play cover carries a `build your own` link.

**Install Cudic**

- **Cudic installs as an app**: every page now declares a web app manifest (`public/manifest.webmanifest`) with 192/512/maskable icons cut from the logo plus an `apple-touch-icon`, so Chrome, Edge and Safari offer *Install* / *Add to Home Screen* and launch Cudic in its own window on the ink background. The service worker still has no fetch handler, so the installed app is the live site — nothing is cached and a deploy can never serve a stale page.

**Continue playing**

- **The gallery remembers where you were**: `/games` opens with a **Continue playing** shelf — the last eight games this account opened, newest first, each card stamped with how long ago you played it (`2h ago`, `3d ago`). It reads a new `game_plays` table filled by `POST /api/games/:id/play`, so the shelf follows the login across devices instead of the browser; it hides itself for guests and empty accounts, and unpublishing a game drops it from the shelf.
- **The play ping now carries the session** (`public/view.html`), which is what makes the shelf account-bound: guests still bump `play_count` with no auth header.

**Playtests, RSS, gamepads and a site-wide palette**

- **Playtest links**: a game page now has an owner-only **Playtest link → Create 7-day link**. The server signs an expiring token, so anyone holding the URL can play the unpublished build without it appearing in the gallery, search or your profile. Testers get a feedback box; their notes land in the game's devlog card under **Playtest feedback**, visible only to the creator.
- **Update log RSS**: `/updlog` is now subscribable at `/updlog.xml` (RSS 2.0, newest 50 entries, anchors on every post). A Vercel rewrite points the feed at the API, so readers work without an account.
- **Gamepad support (`CudicPad`)**: every player frame now loads `cudic-pad.js`. Games can poll `CudicPad.get()` for axes/buttons or subscribe to `buttondown`, `buttonup`, `axischanged`, `connect` and `disconnect`; no parent-page mediation, and nothing leaves the sandboxed frame.
- **Ctrl+K command palette**: press `Ctrl+K` (or `⌘K`) on any main page to jump to a page or search games, creators and forum threads live. The palette loads with the rail, so no per-page setup; it is also on `/docs`, creator pages, `/faq` and `/parents`.

**See inside**

- **See inside now opens the read-only editor**: the control was a `<button>` whose only navigation was an assigned `href` property, which buttons ignore, so clicking it did nothing. It is a real anchor to `/studio?id=…&readonly=1` now, and the read-only view boots from it.
- **See inside really is read-only**: the flag stopped saves, publishes and deletes, but the Monaco editor still accepted keystrokes that could never be persisted. Every code editor is now locked on boot and on creation, with a “fork this game to edit” message.

**Project picker**

- **Switch projects from Studio**: a **Projects** button in the title bar lists every project owned by the signed-in account, with its last-edited time and Draft/Published state. Picking one saves the open project first, then reloads Studio at the selected project, so switching never silently drops work; a failed save keeps you where you are. Signed out, the dialog links to sign-in, and a failed list request offers Retry.
- **Manage projects without leaving Studio**: **New project** opens the starter picker and begins a clean project (not the old draft, and never read-only), **Rename** edits a project name in place, and **Duplicate** makes a draft copy with the same assets without opening the gallery. Starting a new project still saves the open one first, and a failed save aborts the move.

**Studio icons**

- **Cudic's chrome uses Lucide line icons**: the Collab and Source Control activity tabs, Preview / Save / Exit, and the panels' copy, branch, refresh, remote and close controls now use the same 24px line icons behind 21st.dev's icon browser instead of ad-hoc SVGs and text glyphs. The Cudic mark and VS Code's own codicons/file icons stay as they are.

**Update log sync**

- **“Sync from GitHub” works in production again**: the button read `GITHUB_TOKEN`, an env var this project never sets, so every moderator got the red “Set GITHUB_TOKEN in Render env” error. It now accepts `GITHUB_TOKEN` or `GITHUB_PAT`, falls back to the signed-in moderator's connected GitHub account, and syncs the public repo with no token at all — so a moderator without a GitHub connection is not blocked. It also fetches `opencodepers/Cudic` instead of the old `nathent2023-glitch/Cudic` owner, which 404s even with a valid token. `GITHUB_REPO` can point a fork elsewhere.
- **Synced entries name their author**: the webhook and sync used to write `by Sophi` into `body`, so a card showed “by Sophi” and “team” at once. Commits now store `author_name` (migration plus a narrow backfill of the synthetic bodies), and the card shows `Sophi · time` with no duplicate line.

**Landing page polish**

- **The closed mobile menu is no longer a keyboard trap**: it sat at `right:-260px` but stayed tabbable, so Tab walked through invisible links; it is now `visibility:hidden` when closed and visible when open, the burger is 44×44 on mobile with hover/open states and `aria-controls`, its label flips to “Close menu”, and Escape closes the drawer and both dropdowns and puts focus back on the burger. A skip-to-content link now lands on `<main id="mainContent">`.
- **Signed-in nav keeps its icon**: the profile refresh wrote `textContent`, which deleted the user icon and made the follow-up `img` lookup dead; it now updates a `.navlabel` span, so the name and the icon both survive.
- **Motion and hover follow the user's settings**: reduced-motion now also stops the hero caret blink, the rocket fly, the mascot wave and the doodle hop, and drops the section fades; hover lifts are disabled on touch (`hover:none`), and headings and leads use `text-wrap:balance` / `pretty` so lines break deliberately instead of orphaning a word.

**Source Control**

- **An import is now a connection, not a copy**: importing a repository used to leave the project tracking nothing, so the repo could move on and the game never knew. Saving a project that came from GitHub now sends its source, the server verifies it can read the repository with your token, and records the repo, its default branch and its owner as the login allowed to deploy. That repo's next commit on that branch deploys a release — with no push from Studio. Repos that cannot be read with your token are ignored, and a database without the deploy columns saves normally by dropping them and retrying.
- **Forks share their assets instead of copying them**: a fork used to duplicate every stored object into a new prefix, so one 40MB game forked 500 times meant 20GB of storage. A fork now records `asset_owner` — the game whose prefix holds the bytes — and points its manifest there. Deleting a game copies its prefix into each child and rewrites that child's manifest before the bytes go away; if a copy fails, the bytes stay. Databases without the column still fork by copying, so the old path remains correct, just expensive.
- **The asset picker fails soft**: it made two network calls to the upstream Kenney repo and an empty result was the only failure mode. It now degrades per half — a rate-limited 3D index no longer costs you the image library — and falls back to the 679 icons committed under `/assets/kenney`, which are served from this site and carry their own URLs. Cards say `CC0 1.0 · Kenney`, and the bundled manifest finally records its license and author.
- **Game outline**: `Cudic: Game outline` writes `outline.json` (loop, scenes with goal/win/lose/next, mechanics, what to add after) and a matching `DESIGN.md`, then regenerates the markdown from the JSON on request. It is the one file the AI panel can read to know what you are building.
- **[/start](https://cudic.vercel.app/start)**: the five-step path — template, run, remember, art, ship — each step linking the single page that covers it, instead of handing a beginner the whole docs page and hoping.
- **Fixed: AI sessions never saved**. `/api/ai/sessions` selected and updated `users.ai_sessions`, a column no table had — the select errored into an empty list and every save was rejected. The column now exists as `jsonb not null default '[]'`.
- **Fixed: play counts never moved and asset storage pointed at a missing bucket**. `/api/games/:id/play` called `bump_play_count`, an RPC no migration ever created, so `games.play_count` stayed frozen and the 100-play `viral`/`renowned` awards could never fire; the function now exists and returns the new count. Every asset read/write, GitHub snapshot and fork copy uses `storage.from('game-assets')`, but production only had a stray upload policy and no bucket — Supabase answered `NoSuchBucket`. Both buckets are now declared in `migration/storage-buckets.sql`, and a test refuses an RPC or bucket that no migration declares.
- **Fixed: sidebar initials fallback and a sticky auto-scroll bug**. `sidebar.js` called `initials(...)` inside `fetchProfile`, where no such function existed — the only `initials` was a string in another callback — so the throw was swallowed and anyone without an avatar kept the JWT-derived letters instead of their display name. There's now one `initialsOf(name)` helper for both paths. In `client.js`, older-message pagination swapped `scrollToBottom` for a no-op and restored it after the loop; a throw mid-insert left it disabled for the rest of the session, so the restore now lives in `finally`.
- **Fixed: saves failed after the split**. The storage-usage cache moved into `lib/storage-budget.js`, but the save handler still referenced the old module-scope name. Every save wrote correctly and then threw while building the response: HTTP 200 with `{"error":"Something went wrong."}` and no game payload, since 19:45 UTC. The module now owns invalidation via `forgetStorageUsage(userId)`, and a test refuses a bare cache reference in `server.js`. Found by exercising a real publish in production.
- **Fixed: published releases served no files**. `latestRelease` selected `id, label, files, manifest, created_at` and dropped `game_id`, but `revisionFilesOf` filters `revision_blobs` by `row.game_id` — so the blob lookup matched nothing and every release handed players an empty project. Publishing a probe game against production exposed it; the select now carries `game_id`, and a test pins that column so a narrower select cannot regress into blank games.
- **The server split, second cut**: the award catalog, the cosmetic shop and the daily login streak moved into `lib/cosmetics.js` and `lib/streak.js`, both factories over the Supabase client. Shop prices, slot caps and the earned-or-bought title union now live in one file with the resolution logic that reads them; the streak keeps its race-safe optimistic update and ledger-idempotent `streak:<date>` payout. `server.js` is down to 8,177 lines, and its route chain still owns every handler.
- **The server split, first cut**: `server.js` no longer owns everything. Web push, the per-account storage budget and the `/view.html` share-card rewrite moved into `lib/push.js`, `lib/storage-budget.js` and `lib/share-card.js` — each a factory that takes the Supabase client, so no module reaches for a global. The route chain, ordering invariants and startup stay in `server.js`, now 8,279 lines; the modules keep the same behaviour and their own file notes.
- **Polish and structure pass**: rail pages finally have a keyboard focus ring (`:focus-visible`, theme-aware `--signal`) instead of none; docs deep links land below the sticky rails (`scroll-margin-top` on anchored sections and headings); `docpage.css` is one version everywhere (`?v=7`) instead of docs on v6 and the rest on v4, and the shared-asset gate now covers it so it cannot drift again. The docs sidebar groups its 31 sections into Build / Ship / Play / Community / Shop / Account rather than one flat list. Structurally, the preview document builder left `glox.ts`: `studio/src/preview.ts` now owns inlining, multi-file module mapping, `package.json` pins, TypeScript and asset URLs, so the editor shell is just shell.
- **Publishing is gated on tests**: `Ship` and `Publish project` run the project's tests first and refuse a red build, naming the failing tests (or the file that would not load); a run that cannot finish also blocks, because silence is not a pass. The publish request carries the counts, and `PUT /api/games/:id` rejects a release that reports failures with `tests_failed` before it flips `published` — so a stale Studio build cannot ship red either. `_release.json` records the counts the build shipped with.
- **TypeScript build step**: `.ts` / `.tsx` files compile to a sibling `.js` (marked `// generated from …`) on Save, with `index.html` and import specifiers repointed at the output; the preview does the same build in memory, so an unsaved edit still runs. `.d.ts` is never compiled, a hand-written `.js` is never replaced, and a compile failure stops the save instead of shipping broken code.
- **Project tests**: `Cudic: Run project tests` runs `*.test.js` (or anything under `tests/`) in a sandboxed frame with `test()`, `assert()` and `assert.equal()`, awaits async tests, reports in a `Cudic tests` output channel, and kills a hung run after 30s. Tests build through the same step as preview and publish.
- **Types on by default**: new projects get `cudic.d.ts` in the workspace, so `CudicSave` and `CudicMulti` are typed from the first file.
- **npm deps are pinned by `package.json`**: a project that declares `dependencies` now gets an import map built from that file at the version the author wrote (`"react": "^18.3.1"` → `esm.sh/react@18.3.1`), in the preview and in the published game, with `react-dom/client`-style subpaths resolving through the same pin. Ranges that cannot be pinned (`"*"`, `"latest"`) fall back to the CDN default, and a hand-written importmap still wins. Plain parse/pin helpers live in `npmutil.ts`; `run.html` mirrors them.
- **Typed runtime SDK**: `public/cudic.d.ts` declares `CudicSave` and `CudicMulti` (rooms, peers, events, queued sends) so projects get real signatures in the editor instead of `any`. Documented under npm packages.
- **Landing page is no longer themed**: packs restyle the app pages, not `/`. `sidebar.js` doesn't inject the engine there and the engine itself bails on `.landing`, so an installed pack can't repaint the front door, swap its fonts or its icons. The light/dark toggle still works everywhere. Docs copy updated from "restyle the whole site" to match.
- **Ownership holes closed**: a revision id was being treated as permission. Restore checked that the revision was yours but not that the game in the path was, so your snapshot could be written into somebody else's project; delete had no ownership check at all, so any signed-in account could drop another creator's history — live releases included. Restore now requires the revision *and* the game to be yours, delete is owner-scoped, and the storage insert policy no longer lets any authenticated account upload into any game's folder: the first path segment has to be a game you own.
- **See inside**: a published game now has a read-only view of its code alongside Fork. `?readonly=1` boots Studio with the real files, the real preview and no way to save, publish, ship, delete or change the thumbnail, with the label in the title bar instead of a surprise when Ctrl+S does nothing. Nothing new is stored and no project is created — looking is free and leaves no trace, and the write guards on the server stay the real fence.
- **Insert asset links images instead of copying them**: the picker used to download the CC0 file and register its bytes in the project, so every sprite was storage that also got duplicated by every fork. It now inserts an `<img>` pointing at the asset — the copy this site ships, or jsDelivr for the rest — and copies nothing. The project, the fork of the project, and the storage budget all stay unchanged. 3D models still copy: a `.glb` resolves its textures relative to itself.
- **A storage budget per account**: nothing stopped a creator from filling the bucket one game at a time. Saving now counts every distinct prefix the account owns and refuses a save that would cross 250MB (`STORAGE_CAP_BYTES` overrides it), with the used and total numbers in the message. Shared prefixes count once, so the cost of a fork is zero here too — and the Studio save toast says how much of the budget is gone.
- **Push to deploy**: a published game now names the repository it ships from (`games.github_repo`, plus the publish branch and the GitHub login that pushed it), so a commit to that repository becomes the next release. The webhook reads the pushed commit's tree through the git-data API — blobs raw, text only, capped — and ships it with the commit subject as the release notes and the sha as the source. Three guards keep it honest: the game must be published, the push must be to the publish branch, and the pusher must be the GitHub login that pushed from that project, so a fork or a pull request cannot release under your name. Until the `20261108120000_game_github_deploy` migration is applied the mapping write logs once and pushes carry on working exactly as before.
- **Publishing is a release, not a switch**: publish used to flip a boolean on the live row, so every save silently changed what players got and nothing could say which build they were on. A publish now snapshots the files into `project_revisions` labeled `release vN` with a `_release.json` carrying the notes and source, and the play page serves that snapshot while the row stays the working draft — save freely, ship on purpose. No schema change: it rides the revision tables that already exist, and a game published before releases existed keeps serving its row. The game page shows a `vN` chip, when it updated, and the notes, and **Ship** in Studio does save → notes → publish → link in one action. Source Control also reports how many commits are ahead of the last push and asks before a push, naming the files it will send.
- **The IDE is called CIDE**: Cudic + IDE. The window title, the workbench's title-bar indicator and the browser tab all read CIDE, and the top-left corner of the title bar carries Cudic's mark next to the name — the old purple Glox cube is gone from the chrome.
- **The activity bar emptied itself**: the previous pass appended Cudic's tabs into the workbench's own `ul.actions-container`. The workbench keeps that list and its action objects one-for-one, so a foreign row desyncs it; the next re-render fails part-way and takes Explorer, Search and the rest of the column with it, leaving only account and settings. Collab and Source Control now live in their own strip directly under the workbench's icons — sibling, never child — one 48px row each, so nothing VS Code re-renders can remove them, and they cannot corrupt its bookkeeping.
- **Collab and Source Control were missing from the bar**: the strip that holds them was mounted beside `.content`, which is `height:100%` — so it sat below a full-height box, off the bottom of the activity bar, and both icons were simply not on screen. It now mounts inside `.content`, directly after `.composite-bar` and under the workbench's own icons, which is where the 48px rhythm puts them.
- **Top-bar buttons did nothing, and the Collab panel hid every other tab**: the title bar is a window drag region, so Preview / Save / Exit rendered there looking finished while swallowing every click. They are mounted in the workbench's own `.titlebar-right` cluster with pointer events re-enabled, and a command that fails now says which one failed instead of dying in a rejected promise. The Collab and Source Control panels are overlays on the sidebar, so picking Explorer, Search or anything else below them looked like a dead tab; selecting another activity-bar tab now hides them. A tab that the workbench dropped while rebuilding the bar is also re-attached, which is why Source Control could be missing from the bar entirely.
- **Studio chrome, from review**: the browser tab has Cudic's icon; the Collab and Source Control tabs are now real activity-bar action items instead of `bottom:76px`/`bottom:128px` guesses, so they are spaced with the built-in icons and no longer sit on top of the account avatar; the activity bar uses the site palette (`#0d0e10` ground, `#b8f23a` accent) through the workbench's own theme variables; and **Preview / Save / Exit** sit in the title bar, where the review said people look for them.
- **Source Control** in the activity bar (branch icon, above Collab) is real Git, not a stand-in for it: `isomorphic-git` writes actual objects and refs, so commits have real SHA-1s and parents, history is the commit graph, branches are refs, and checking one out replaces the workspace files with that commit's tree.
- Every project gets its own repository, found by project id (or the draft key) and never by title — renaming a project keeps its history. A GitHub import records `origin`, so the panel initialises the repository and points it at the repo it came from the first time it opens; a project with neither a repository nor a source gets an explicit **Initialise repository** button and **Set GitHub remote…**.
- **"Sign in required" while clearly signed in**: Studio sent the raw `access_token` from localStorage, and a Supabase access token expires an hour after sign-in, so a tab left open kept sending a valid-looking JWT the server rejected. Repository reads and writes now refresh the session with the stored refresh token (and save the new session back) before asking for anything, so an old tab or a woken-up machine no longer looks signed out.
- **The repository now travels with the project.** IndexedDB is per browser and per origin, so history made on one machine was invisible on the next — a second device (or the same one after clearing site data) offered "Initialise local repository" again. Signed in, the repository's own files (`objects`, `refs`, `HEAD`) are stored with the project and restored before the panel decides there is no repository, so history, branches and `origin` follow the account. One JSON snapshot per project, kept in the assets bucket under `game-git/<project id>.json` — no schema change. Signed out, or an unsaved draft, stays local-only.
- The panel reports a real status matrix (`U`/`M`/`D`), the current branch (click to switch or create), and `origin`.
- **Push to GitHub** is a real write: the server builds blobs, a tree, a commit whose parent is the branch tip, then moves the ref — fast-forward only, and `base_tree` means an imported subfolder never deletes the rest of the repository. **Create GitHub repository…** makes the remote on the connected account and pushes the first commit itself (`Initial commit from Cudic`), because a repository made without `auto_init` shows GitHub's empty "Quick setup" page and reads like a failure. One click now leaves a repository that already holds the project.
- The first push to an empty repository failed with "GitHub answered 409 while reading the branch": GitHub answers **409** ("Git Repository is empty") rather than 404 for a branch that does not exist yet. Both now mean "no parent", so the commit is created without parents and the ref is created instead of updated.
- **Push to GitHub** still failed on a repository with no commits, now with "GitHub answered 409 while uploading index.html". Reading the branch was only the first half: GitHub refuses every git-data write (blob, tree, commit) on an empty repository, because there is no object database yet. The first push now creates that first commit through the **Contents API**, which does work on an empty repository, and then pushes the rest of the project as one normal commit; a 409 anywhere else says what GitHub actually refused instead of quoting a status code.
- **Commit looked broken while Push worked**: the two buttons asked different questions — Commit wanted a change, Push wanted only a remote — so a clean tree left Commit greyed and Push clickable, and pushing there uploaded the same files to GitHub again as a second commit. Push is now disabled when the remote already holds the commit HEAD points at (the tooltip names that commit), the Changes list re-reads itself on every file save instead of waiting for the refresh button, and a push records the files it published as a commit in the local repository, so HISTORY stops saying "No commits yet" right after a successful push.
- **`node tools/check-console.mjs`** is the gate the suite could not be: it runs `tests/run_tests.py`, boots Cudic on a spare port and walks Studio plus every top-level page in `public/` — 38 pages in about two minutes — in headless Chrome over the DevTools protocol, failing on console errors, uncaught page exceptions or failed loads and naming the page that produced them. `--pages /a,/b` narrows the sweep; one page's errors never hide another's. No npm dependency: Node's own WebSocket speaks the protocol, and the server and browser are killed on the way out. Its first run found two: the textmate worker destructuring `applyStateStackDiff` from undefined inside `@codingame/monaco-vscode-textmate-service-override` 37.1.0 (upstream — reported under KNOWN with that reason), and the AI panel probing the local model servers it knows (`localhost:11434` Ollama, `localhost:1234` LM Studio) when neither is running. `--strict` fails on warnings too, `--no-baseline` enforces the KNOWN list, `--all` prints every message.
- **New tagline**: *Write a game. Send a link.* The old line named the category; this one names the two moves Cudic makes — you write, you ship — and says in six words what the product is for. Updated on the landing page (title, social cards, meta description, hero line and structured data) and in the brand kit.
- **Signed-out pages asked for account data anyway**: `/collections` fetched `/api/collections?mine=1`, and `/shop` fetched `/api/profile` and `/api/cosmetics`, all with no session — a 401 in the console for a list that could only ever be empty. Each now checks for a session first and shows its empty state, and collections says *Sign in to keep collections.* instead of requesting nothing useful.
- **Exit** landed on the 404 page. The button went to `/account`, and the account page is `/profile` — the site has no `/account` route. It now goes where every other link in the app points.
- **Initialise local repository** and **Create GitHub repository…** are different things and the panel now says so: the first makes a Git repository inside this browser, the second makes one on your GitHub account. Neither is a step the other implies.
- **Creating a repository** failed with "Failed to fetch" while GitHub was never called: Studio sent `credentials: 'include'`, and the API answers `Access-Control-Allow-Origin: *` — a pair browsers refuse outright. Auth rides the `Authorization` header, so the credentials flag is gone from every Studio call, and a real network failure now names the API host it tried.
- **Initialise repository** no longer looks dead: the browser filesystem (`lightning-fs`) is a CommonJS class, so `import { FS }` was `undefined` and the constructor threw into a message that was rendered inside the hidden half of the panel. It is resolved from either export now, and any failure is shown in the panel and as a notification.

**A New menu that opens**

- **New** in the gallery did nothing, and neither did the gallery: the menu is a React island, and the page's own script grabbed its button before the island had rendered, so `newDropBtn.addEventListener` threw on `null` and took the rest of that script with it — the cards stayed on their skeletons and the sort control was never wired either. The handler is delegated from `document` and looks the elements up per click, so mount order cannot break the page again.

**Connect GitHub**

- **Profile → Connections → Connect GitHub** links a GitHub account for the repo access public import can't have: private repos, and later committing back. Signing in with GitHub and connecting it are separate — one proves who you are, the other grants read access to your repositories, and the card says so before you approve anything.
- The OAuth token is sealed with AES-256-GCM under `GITHUB_TOKEN_KEY` and no endpoint ever returns it: `/api/github/connection` answers with the GitHub username and the scopes you granted, and the read route does not even select the sealed column. **Disconnect GitHub** deletes the row.
- A token without repo scope is rejected with a sentence that says what to do, because a token left over from GitHub sign-in looks perfectly valid until you try to read a repo with it. Without `GITHUB_TOKEN_KEY`, or before the migration is applied, the card shows a plain notice instead of an error and public import keeps working untouched.

**Connecting when you signed in with GitHub**

- **Connect GitHub** no longer goes quiet for the accounts most likely to use it. Supabase will not link a GitHub identity that already exists, so a user who signed in with GitHub got an error with no token, no stored row and a card still reading "Not connected". That case now takes the sign-in-with-repo-scope path instead — same GitHub consent screen, nothing to link — and the card repaints to *Connected as …* the moment the token is saved rather than on the next reload.
- The card also stops lying about three states: a guest is asked to sign in instead of being offered a Connect button that cannot work, a 401 reads as "your session expired" instead of "not connected", and a return from GitHub that arrives without a token says so rather than looking like the click did nothing.

**Opening one game out of a repo**

- The folder picker shows every folder with its own entry page and how many files it holds, and you can type a path as the answer. Typing a name that is not there no longer looks like Esc: the import says which folder it could not find and names the closest real one — `seedgames/snake` now gets "did you mean seed-games/snake?".
- A folder the branch does not have is reported as a missing folder with the folders that do exist, instead of "only CI config or lockfiles". Enter on a highlighted row now accepts in the repo picker as well as the folder picker.

**Private repos in Studio asked the wrong host**

- Studio is served from the static site, where `/api/*` is a 404, but the connected-repo calls (repo picker, folder tree, file download) used relative paths and so asked the static host for them. The picker therefore failed every time and fell back to the paste box, which only knows public repos — the reason a connected repo could not be opened. They now go through the same `apiBase()` as every other call.

**Picking a folder in a repo**

- Pressing Enter on the highlighted folder used to close the picker and import nothing: the accept handler read `selectedItems`, which only fills once a row has been clicked, instead of `activeItems`. Enter on the highlighted row is an accept now, as it looks.
- The confirmation names the folder that was opened (`owner/repo@main → games/snake — 12 file(s)`) and the entry page is revealed in the explorer, so an import cannot land invisibly while the tree still shows the old files.

**Private repos in Studio**

- Once GitHub is connected, **Cudic: Open from GitHub** reads private repos too. jsDelivr only sees public code, so the listing and the bytes come from Cudic's own server — `GET /api/github/repos`, `/api/github/tree` and `/api/github/file` — which spends the connected account's GitHub quota instead of the deployment's shared 60 requests an hour, and returns file paths and bytes only, never the token.
- `ghOpen()` is the decryption half of the seal: the sealed row is opened inside the request, `last_used_at` is stamped, and a row that no longer decrypts (rotated key) answers "reconnect GitHub" instead of a server error.
- With GitHub connected, **Cudic: Open from GitHub** now opens a picker of the account's repositories — private ones first, with fork/archived and the description beside each name — instead of asking you to type a repo you can only half-remember. **Paste a link instead… (any public repo)** sits at the bottom of the list — someone else's public repo is one pasted URL away, connection or not — and a signed-out or unconnected user still gets the paste box directly, so public import is untouched. The listing comes from `/api/github/repos` with a session cookie; a failed listing falls back to the paste box rather than showing an error.
- The picker passes the repo's default branch to the importer, so the server no longer spends a request discovering it for the repos it lists.
- Public repos are unchanged: the CDN path is tried first, so an anonymous import still makes no authenticated request and only failures fall through to the server. Budgets and the file-selection heuristics are the same for both paths.


**Open a project from GitHub**

- **Cudic: Open from GitHub** (command palette, File menu, right-click in the Explorer or editor) pulls a public repo into Studio as a normal project: `owner/repo`, a full `github.com/...` link, or a `/tree/<branch>/<subfolder>` link for repos holding more than one game. A `/blob/` link imports the folder that holds the file. `/studio?github=owner/repo` does the same from a shared link, so a README can point straight at a working Studio session.
- **Folder picker for monorepos.** A repo holding several demos used to import whichever folder had the shallowest `index.html` — arbitrary, and silent. Cudic now reads the file list first and, when more than one folder has an entry page, asks which one to open (`(repo root)` included, junk directories excluded). A single candidate skips the question, a `/tree/…/subfolder` link is treated as the answer, and Esc imports nothing rather than guessing.
- The listing behind the picker is the same public-then-connected path the import uses (`resolveListing`), so a private monorepo gets the picker too — one extra listing request, the same `/api/github/tree` call the import makes anyway.
- Imported files are a snapshot — nothing is written back to GitHub, and the next Save stores your own Cudic copy. Public repos need no sign-in, no token and no OAuth, which is why this ships before the Connect GitHub setting.
- The file list comes from jsDelivr rather than the GitHub API: GitHub allows 60 requests an hour per IP and the Render deployment egresses from one IP for every user, so a GitHub-API import would stop working within minutes. jsDelivr has no such cap and is the same CDN published games load from. The GitHub API is used once, only to find the default branch of a repo that has neither `main` nor `master`.
- Budgets match Import files (400 files, 8MB each, 25MB total); `node_modules`, dot-folders and lockfiles are skipped, and the folder holding the shallowest `index.html` is preferred so a monorepo still opens something runnable. Repos over the CDN's 50MB limit fail with a message pointing at the subfolder route. Private repos wait for the GitHub connection — the error says that rather than failing silently.
- Docs gained a section; checks: full suite green, `studio` build green.


**The CLI is installable with npm**

- `cli/` is now its own publishable package with `bin` entries for `cudic` and `cudic-mcp`, `engines: node >=18`, MIT licence, keywords and a README written for the npm page. It still has zero runtime dependencies, so one global install is the whole setup.
- The package ships as **`cudic-cli`**: npm rejects the bare name `cudic` with *“Package name too similar to existing package cuid”*. The commands are unchanged (`cudic`, `cudic-mcp`), so `npm i -g cudic-cli` and `npx cudic-cli games` are what users type.
- v1.0.1 also registers a `cudic-cli` bin. With only `cudic` and `cudic-mcp`, `npx cudic-cli` failed with *“could not determine executable to run”* — npx can only infer a bin when one matches the package name. Installed users still get the short `cudic` command.
- The root package is marked `private: true` so the server can never be published to the registry by accident — only `cli/` ships.
- Docs gained an install paragraph (npm, npx, `npm i -g ./cli` from a clone); verified by packing the tarball, installing it globally into a temp prefix and running both bins.

**Ops console**

- `/ops` (moderators only) is a single-page health view: uptime, memory (rss + heap), database latency and reachability, live WebSocket clients, in-memory rate-limit buckets, and counts for users, games/published, forum threads, project snapshots, API keys, push devices and inbox rows. It self-refreshes every 15s, and has Copy report for pasting into an incident thread.
- Backed by `GET /api/ops/status` (moderator-gated, counts are `head` requests so no rows cross the wire), so the same numbers are available to curl. Un-run migrations report 0 rather than breaking the payload.
- Checks: full suite green; e2e unchanged and passing.

**Web push notifications and a public activity stream**

- Real Web Push on top of the existing inbox: every `notify()` now also fans out to the user's browsers via a VAPID-signed message, so comments, replies, friend requests and awards arrive as notifications even with the tab closed. `migration/push.sql` adds `push_subscriptions` (pruned automatically when a push service answers 404/410) and a single-row `push_config` holding the VAPID keypair — generated once in the database, so pushes work on Render with no new env vars and subscriptions survive restarts.
- `public/sw.js` is a deliberately cache-free service worker: it renders pushes and focuses (or opens) `/notifications` on click.
- Routes: `GET /api/push/config` (public key, `enabled`), `POST /api/push/subscribe`, `POST /api/push/unsubscribe`, `POST /api/push/test` (3/hour). The Notifications page gains an “Enable push” button.
- `GET /api/activity?limit=` exposes the existing `activity` feed publicly (kind, text, time, creator name) — only lines creators already made public.
- Checks: full suite green; the service worker, migration and both endpoint families are pinned by tests.

**Ranked full-text search across games, threads and creators**

- `migration/search.sql` adds `search_tsv` to `games` and `forum_threads`, maintained by triggers (title/description/tags and title/body), GIN indexes, a backfill, and ranked SQL functions `search_games(q, lim)` / `search_threads(q, lim)` returning a `score`. This replaces `ilike('%q%')`, which could not use an index and ranked nothing.
- `GET /api/search?q=&type=all|games|threads|people&limit=` returns the three lists in one call (games ranked by relevance then plays; creators by name), degrades to a title `ilike` if the migration is missing, and caches for 30s. CLI: `cudic search "<text>" [--type …] [--json]`.
- Checks: full suite green; e2e asserts a freshly published game is findable through ranked search.

**Deep, content-addressed project history with diffs**

- Snapshots no longer store a full copy of every file. Each distinct file body is stored once in `revision_blobs` (migration/revision_blobs.sql) and the revision row keeps a `manifest` of path → hash, so a one-line edit costs a few bytes instead of a whole project copy. The retention cap moved from 20 snapshots to 100 because history is cheap now. Legacy rows keep `files` and hydrate exactly as before; if the blob table is missing the server falls back to plain copies.
- New `GET /api/games/:id/revisions/:revId/diff?against=current|prev|<revId>` returns added/removed/changed files with sizes (`?file=<path>` returns both bodies), and `restore` now rehydrates a manifest snapshot back into `games.files`.
- CLI: `cudic diff [dir] [rev] [--against …]` and `cudic log` (alias for `revisions`). Docs updated.
- Checks: full suite green; e2e asserts the snapshot row carries a manifest (no whole-copy `files`) and that `diff` names the edited file.

**Scoped API keys and a Cudic MCP server**

- `api_keys` (migration/api_keys.sql) holds sha256-hashed keys with labels, scopes (`projects:read`, `projects:write`, `profile:read`), last-used and revocation; 12 active per account; keys can never mint keys. `GET/POST /api/keys` and `DELETE /api/keys/:id` manage them from a browser session only, and the new `userOf(req)` resolver accepts either a Supabase JWT or a `cudic_…` key so `/api/games` (create/save/delete/mine/read) and `/api/profile` work for both — browser sessions keep full access, keys are checked against their scopes (403 names the missing one).
- CLI: `cudic key create "label" [--scopes …]` prints the key once, `cudic key list` shows last use/revocation, `cudic key revoke <id>`; `cudic login --key cudic_…` and `CUDIC_API_KEY=` let agents run with no password and no hourly expiry.
- `cli/cudic-mcp.mjs` is a dependency-free MCP server over stdio: `cudic_list_projects`, `cudic_get_game`, `cudic_push_project`, `cudic_publish_project`, `cudic_search`, wired to the same API key. Docs: new "Agents & API keys" section.
- Checks: full suite green; end-to-end key create → push with only the key → read-only key refused a push → revoke → 401, plus an MCP initialize/tools handshake.

**Cudic CLI: edit existing projects, read code, profile edits, local backups**

- Round-trip editing: `pull` brings the saved project down (backing up your local files first), `ls` lists files with sizes, `cat <path>` prints one file's code, `push` sends the edits back. `unpublish` hides a project again and `rm --yes` deletes it — a bare `rm` prints what it would delete and exits 1.
- Local undo: every `push`/`pull`/`recover` copies the version about to be overwritten into `.cudic-backups/<timestamp>/` (newest 10, never uploaded). `backups` lists them, `recover latest` puts one back. Separate from the server-side `snapshot`/`revisions`/`restore` that Studio also uses.
- Profile edits from the terminal: `profile` prints name, bio, avatar, follower/following/friend counts and awards; `profile set --name/--bio/--interests/--avatar/--avatar-clear` writes through `PUT /api/profile` (same validation as the site, including the avatars-bucket-only avatar rule).
- No server changes. Checks: e2e covers profile, ls/cat, pull, backups/recover, unpublish and rm; suite green.

**Cudic CLI grows browsing, downloads, forums, shop, docs and snapshots**

- Beyond create/push/publish, the CLI now reads the rest of Cudic from a terminal: `games` (gallery search/sort/tag), `get <id>` (downloads a game's text files, pulls its binary assets from public storage and writes a `CUDIC.md` naming the author and source), `forums` + `thread <id>`, `docs [section|--search]` (the help pages rendered as plain text), and `shop` / `shop buy <code>` / `shop equip <slot> <code>|--off` with balance and owned markers. Studio parity: `snapshot`, `revisions` and `restore` drive the same `project_revisions` endpoints Studio's Save-snapshot uses. Gallery, forums, threads and docs work signed out (`--json` available on all of them); shop and snapshots need the account. No server changes — these are the existing public endpoints. Checks: 221+ tests pass.

**Cudic CLI: build and publish projects from a terminal**

- `cli/cudic.mjs` is a dependency-free (Node 18+) client for the project API, so agents and terminals can work without a browser: `login` (email+password → refreshable token in `~/.cudic/config.json`, or `CUDIC_TOKEN` for one-shot runs), `whoami`, `list`, `new` (starter index.html/style.css/game.js), `push` (create or update from a folder), `publish` (with `--tags`), `open`. Project ids live in `.cudic.json` inside the folder, so later pushes don't repeat them. It reuses `POST /api/games` and `PUT /api/games/:id` exactly as Studio does — no new server surface, so verification gates, tags and publish hooks all behave the same. Docs: new "Building from a terminal" section in `public/docs.html` plus `cli/README.md`. Checks: 216/216 tests pass.

**Google tag on every page**

- The Google tag (`GTM-PSGJNQWB`) is now in the `<head>` of all 40 HTML pages under `public/` and in the server-rendered `/g/:id` page, so page views and events report to the container without a per-page wrapper. Legacy/backup pages carry it too; the Google verification file is untouched (it has no `<head>`). Checks: 216/216 tests pass.

**Race loads on Vercel; the weekly digest stops re-sending + bounce storm**

- `/race` now imports `config.js` and derives its API base from `WS_URL`: pages served as static files (Vercel) call `/api/race` on the Render host, while localhost still uses same-origin. Before this the deployed page hit `/api/race` on Vercel (which has no API) and printed "Could not load the race just now".
- The weekly digest's "already sent this week" marker now also lives in Supabase (one sentinel `email_codes` row), because Render's free tier wakes a fresh container with an empty disk — every wake re-sent the whole week's mail, and every fake address bounced a delivery failure back to the sender. Current week is seeded so the deployed build skips it.
- The digest never mails test/harness addresses (example.*/examp1e.dev/freebuff.dev, test/probe/buffy local parts), the 8 stray probe accounts were deleted from Supabase, and `vercel.json` gained the missing `/race` rewrite. Checks: 216/216 tests pass (run #79).

**Shop and race get the standard tab shell**

- `/shop` and `/race` now use the same chrome every tab has: rail on the left, the floating page panel, a plain topbar (page name + utility), and normal content scrolling inside the panel. `/shop` gets the coin balance pill in the topbar and one hairline item grid with flat mono buttons and mono per-item labels (the brand-kit look); `/race` keeps its week strip, podium, board, winners and rules cards inside the shell and gets a rail entry highlight via `data-page="race"`. No invented heroes, no promo fluff on either.
- JS logic untouched on both pages (buy/equip flows and the race loader are byte-identical); visual layout only. New AGENTS.md §4 rule pins the standard page shell so bespoke page scaffolds don't creep back in. Checks: 216/216 tests pass (run #72).

**Creator race + a personal weekly digest**

- Two habit-formers, sharing one stats pipe. The **creator race** (`/race`, also in the rail) scores every creator on the thing jams don't measure: whether people keep playing what you ship. One point per *unique* player per published game per week — Monday 00:00 UTC, the same clock as the jam and the digest. The page shows the live top 20, medal podium, a countdown to the reset, last week's winners, and your own position when signed in.
- Week rollover pays out **automatically** (lazy, idempotent per `race_weeks` row so it can never double-pay): #1 — 500 coins + the **Race Champion** title, #2 — 300 coins + **Race Podium** badge, #3 — 150 coins + **Race Podium**. Winners also get an inbox notification.
- The **Monday digest email** now leads with the creator's own numbers — "your games got N race points, M new hearts, K remixes last week" — followed by the race winners and the existing theme/jam/follows sections. That's the pull-back notification that works without the site open.
- Scoring ledger: new `race_plays` table (play endpoint inserts one row per counted play, deduped per week/game/salted-IP-hash; settlement in `race_weeks`). **Requires `migration/race.sql` in Supabase before deploying.** Anti-gaming: replays dedupe, plays stay rate-limited per IP+game per hour, no personal data stored.
- Checks: 216/216 tests pass (5 new: /api/race shape, /race page + pretty route).
**Faster gallery: cached /api/games list — on the server and in the browser**

- Each gallery hit was doing three sequential Supabase roundtrips (the rows page, a 200-row published-games tag scan for the chips, and like counts for the visible cards) before it could answer. Those three results are identical for every viewer, so the list now serves from an in-memory cache (`server.js`): 30s TTL keyed by `sort|q|tag|offset`. Measured on the dev server: 0.56s cold → 0.006s warm with a byte-identical payload. Entries stay bounded (max 100 keys, ~50 rows each, thumbnails already stripped), so a gallery of hundreds of games costs a few MB of server memory at the absolute worst — pages stay 50 games however big it grows.
- The page also paints from the browser: `/games` repaints instantly from a `localStorage` snapshot of the last view for the exact same sort/tag/search page (kept 10 minutes), then fetches fresh data behind it and swaps in only if something changed — like hearts and live player counts always refresh. First-ever visit still pays the full load.
- Fresh content is never held back: every gallery-affecting write (create, update/publish, delete, fork, feature-toggle, moderator unpublish, revision restore) calls `gamesListCacheClear()` immediately, so the TTL is only a safety net for changes the server doesn't witness (e.g. direct DB edits). The signed-in viewer's own like hearts are still computed per request — never cached server-side.
- Checks: 211/211 tests pass.
**Fixed: Ctrl+S in the Studio now actually saves the project**

- A Discord member reported saving failing with "Null extension description" (Oct 29, still broken after the Nov 2 updates). Root cause on the current build: `Ctrl+S` was **not bound to anything Cudic** — the built-in `workbench.action.files.save` runs instead, and since the studio never wires up the files service that verb is a silent no-op (and on the older deployed bundle its extension-host save path surfaced the "Null extension description" toast). The palette command `Cudic: Save project` (Ctrl+Shift+P → save) always worked, which is why saved projects kept succeeding once users found the menu.
- Fix: `initUserKeybindings` in `studio/src/main.ts` now also binds `ctrl+s` → `glox.saveProject`, so the keystroke runs the real Cudic save instead of the dead built-in. Verified end-to-end in headless Chrome: typing in the editor and pressing Ctrl+S fires `POST /api/games` (200) + `PUT /api/games/:id` (200) and shows the `Cudic: Saved "..."` toast.
- Checks: 211/211 tests pass; docs Studio tables now note `Ctrl+S` for Save project.

**Share clips — a "Clip" button on every game page**

- **Record ~8 seconds of any canvas game** straight from the game page: no screen-recorder, no editing. The clip is 30fps, capped at 1280px on the long edge, and lands in the browser as WebM (MP4 where the browser can encode it) with the game's title, its creator, the Cudic address, a score chip and a lime progress bar drawn on top.
- **The recorder lives inside the player frame** (`public/cudic-clip.js`, injected into the game document by `run.html`). The player iframe is sandboxed without `allow-same-origin` — deliberately, so games can't reach the account token — which means the game page can't touch the canvas. The frame records its own canvas onto a composite buffer, then posts the finished Blob back over the existing postMessage bridge, so no game needs to change a line.
- **Score overlay comes from the real leaderboard:** the page remembers the last value a game submitted through `CudicScores` (dispatched as a `cudic-score` event) and asks for it in the clip header; games that never submit scores simply get no chip.
- **Honest fallbacks:** no `MediaRecorder` → the Clip button never appears (the frame acks capability first via `cudic-clip-ready`); a DOM-only game with no `<canvas>` → an explicit "nothing to record" line instead of a silent no-op; a frame that never answers → a 14-second backstop message. Nothing is uploaded, the blob URL is revoked on the next clip, and the panel asks sharers to credit the creator.
- Checks: 211/211 tests pass, including a page-sweep entry for `/cudic-clip.js` and `ShareClip` regression pins (recorder stays in the frame, sandbox stays closed, object URLs released).

**Cosmetics shop — coins that buy a look (`/shop`)**

- **Six cosmetic slots, no gameplay effect:** frames around the avatar (7), profile banners (6), profile-wide effects (5), name effects (5), titles (6) and chat emoji packs (4). Everything is bought with existing coins and nothing touches gameplay or costs real money — this is what quest, streak and jam coins now have to spend on once theme packs are owned.
- **Server-authoritative catalogue:** `COSMETICS` in `server.js` holds every price and label (`GET /api/cosmetics` serves it), so the page can't be tricked into a cheaper buy. Ownership is `user_cosmetics` (`migration/cosmetics.sql`), and worn items reuse the existing `users.equips` jsonb with six new single-value slots (`fr/tn/ef/ne/em`, plus `ti` which merges with earned award titles into the same two-title cap).
- **Buying is bounded like theme packs:** verified accounts only, daily-spend and buys-per-hour limits read from the coin ledger, the ownership row is claimed before `spend_coins('cosmetic_buy')` (a second tab gets `already:true` — never a double charge) and is rolled back if funds fall short.
- **One renderer, two pages:** new `public/cudic-cosmetics.js` draws frames, banners, effects, name styles and titles; profile.html uses it for the live preview in the new `#sec-cosmetics` equip card, and creator.html uses the same `CudicCosmetics.paint()` for what visitors see — no drift between the preview and the public page.
- **Nav + routes:** Shop in the rail (bag icon), `/shop` served from `server.js` and rewritten on Vercel, docs gained a **Shop — cosmetics** section and the Coins page now names both sinks.
- Checks: 207/207 tests pass (`/shop` and `/shop.html` in the page-sweep test); server render route and Vercel rewrite verified.

**Site-wide popups (`cudic-modals.js`): external-link gate + media lightbox**

- **External-link gate:** on all 31 content pages, clicking a link to another origin opens a "You're leaving Cudic" check — it names the destination host, explains that outside Cudic the moderation team doesn't check what's there ("at your own risk"), and offers "Visit" / "Stay on Cudic" plus a per-host "don't warn me this session" checkbox (sessionStorage). Ctrl/Shift- and middle-clicks and downloads bypass the gate, as do links inside the site.
- **Media lightbox:** same-origin links to image/video files (and standalone images ≥220px that aren't inside links) open the file inside an overlay instead of navigating — video gets a controls player, pictures get a zoom with an error line if the file is gone.
Foreign-origin image/video links go through the gate instead of in-page loading, and third-party embeds are never auto-mounted.
- **Video-element clicks open the modal too:** clicking an inline `<video>` (not inside a link) pauses it and opens the lightbox instead of the native surface play/pause — one consistent click target per page. The parents-page player reflects this: native controls came off, the frame is a click-to-open preview wrapped in a keyboard-reachable link, and playback happens in the modal player.
- **Motion now follows brand.html:** steps() easing only — overlay fades in over 0.24s steps(5) and out over 0.16s steps(4); the card rises 16px in steps(7); a 4px lime **progress swoosh** draws under the header on every open (0.5s steps(7)); a one-shot lime **ring bloom** steps around the card (0.8s steps(5)); body lines rise 14px in staggered steps(5) at 60/120/180ms; the header kicker carries the brand's blinking lime caret; buttons fill-flip with a `→` that steps 4px on hover and never lift or glow; ✕ steps up 2px on hover. Everything stops under `prefers-reduced-motion`.
- **Build:** one shared script `public/cudic-modals.js` (delegated capture-phase listener, idempotent), injected before `</body>` on every user-facing page — game runners (`/run`, `/play`), the Studio (`editor.html`), auth/setup pages, the game iframe (`embed.html`) and legacy/verify files are intentionally left out. Escape, ✕ and outside-click all close; focus returns to the trigger.
- Checks: script + tag verified served on `/view` and `/faq`; 203/203 tests pass.

**YouTube Short embedded on the parents/teachers page**

- **Video section added to `/parents`:** a new "See it in 30 seconds" section between "What it is" and "For teachers" — the 0:30 brand Short (Scratch import → Studio → saves/multiplayer/publish → live link) in a framed 9:16 player, next to a scene-by-scene breakdown with timestamp captions and Studio/play CTAs.
- **Asset:** `public/parents-short.mp4` (12 MB) — a real mp4 file; the section was deliberately not placed on the homepage.
- **Dev-server mime fix:** `server.js` static map gained `.mp4 → video/mp4` and `.webm → video/webm` (previously `application/octet-stream`); production (Vercel) already served video correctly.

**Fix: template servers showed "no channels" (silent select error)**

- **Root cause:** `migration/pins-reactions-slowmode.sql` had never been applied to the current Supabase project, so `lobbies.slow_seconds` didn't exist. Every channels query errored on the unknown column — and the `/api/servers/:id/channels` GET discarded the error (`const { data }`), rendering `{channels: []}`. A freshly created Gaming-template server had all four channels in the DB but displayed none.
- **Fix:** the migration is applied to the live project (verified: general, clips, lfg, off-topic now return), and the endpoint fails loudly — a `500 {error}` + console log instead of an innocent-looking empty list, so the next missing-column bug can't hide again.
- Migration run via the Supabase Management API against project `qgcydphkaujomxyzwcht`.

**Fix: owned public servers rendered twice on /servers**

- **Cause:** `loadServers()` pushed every public server (owned ones included) into the “Public servers” grid, and owners also got their server in “Your servers” via `/api/servers/mine` — one server, two cards. Verified the same fetch sequence with a throwaway account before/after: `dup present: false` now.
- **Fix:** the public grid skips ids already in the own list (`mineSet`), so a server shows once — in “Your servers” for its owner, in “Public servers” for everyone else. Joined-but-not-owned servers stay in Public.
- Also removed the leftover `probetest` server (debug probe artifact) from the live DB, channels and members included.

**Server space page (`/server/<id>` — servers grow their own room)**

- **Servers now live at `/server/<id>`, separate from `/chat` and in the same visual capsule** as themes/quests/DMs (site sidebar rail, `page-panel`, same chat styling). Inside it: a Discord-style left rail (server icon + name + member count, back link, channel list with `#` rows and 🔒 privates) and the live message stream on the right — same message recipe as chat: own-message bubbles, markdown-lite + emoji shortcodes, reactions with the quick picker, pinned shelf, slow-mode note, typing indicator, and online count.
- Deep-link friendly: non-members hitting a public server URL auto-join; rules-required servers get the accept overlay inline before sending works. Private servers without membership point back to the browse page.
- Route wired twice: `vercel.json` rewrite (`/server`, `/server/:id` → server.html) and the mirrored redirect in server.js for local dev.
- The `/servers` browse page's "Open chat" buttons now open the server space; `/chat` keeps DMs (and still lists channels for unified access).
- Lean by design: reporting and the mod panel stay on `/chat` — this page is the room, not the admin desk.
- Tests: 202 pass (`python tests/run_tests.py`, run #53).

**Server-chat small features batch: pins, reactions, slow mode, owner/mod tools**

- **Pinned messages.** The author of a message (DMs included) and a server's owner/mods can pin/unpin any message in a server channel; `messages.pinned` rides the normal history select, so history rows show the pinned outline. A `?pinned=1` fetch on the GET messages endpoint powers the pinned shelf above the chat; shelf rows scroll to and flash the message. Live `pin` WS events repaint open rooms without a reload.
- **Emoji reactions.** A quick picker (👍 ❤️ 😂 🎉 🔥 👀 ✨ 👎) opens from the ＋ button on any message; one row per (message, user, emoji) in the new `message_reactions` table means re-reacting can't double-count. Chips show counts and flip to signal your own reaction; per-room `GET /api/messages/reactions` repaints reopened chats, and live `react` WS events keep open rooms in sync.
- **Slow mode.** Channel PATCH accepts `slow_seconds` (0–600, 0 = off); the server enforces the gap between a member's messages in server channels, and the chat shows a one-line hint when a channel has slow mode on.
- **Owner/mod tools in the chat.** The Mod button (owner/mods only) opens a roster panel: make/demote mods (owner-only), kick (owner or mods, mods can't kick each other), and ban/unban — bans remove membership and JOIN refuses banned ids. The server enforces every one of these rules; the panel just surfaces them.
- Migrations: `migration/pins-reactions-slowmode.sql` (pinned column, message_reactions, lobbies.slow_seconds) and `migration/server-roles.sql` (server_bans). No direct-PostgREST path; written only through server.js with the service key.
- Tests: 202 pass (`python tests/run_tests.py`, run #52).

**Tagging in the publish flow (gallery filter + "More like this" activation)**

- **Publish modal gains a tags row.** The editor's publish modal gets a tags input with one-tap suggestion chips (platformer, puzzle, clicker, horror, arcade, retro) — chips fill/clear the comma list, capped at 3; loading an existing game prefills its tags. Both the create (POST) and update (PUT) paths now send them.
- **Studio publishes ask for tags too.** The `Cudic: Publish project` command shows a one-line prompt (up to 3, comma-separated); Enter-to-skip publishes untagged and never blocks.
- **Server: one sanitizer, two call sites.** `sanitizeTags()` (lowercase, letters/digits/dashes, dedupe, ≤8) now runs on both create and edit, replacing the PUT-only inline copy — a new game's first publish is immediately gallery-filterable, and raw tag strings can never reach the column.
- **Docs updated:** the stale "tags come from Studio project fields" line is replaced with the publish-modal + Studio-prompt reality.
- Tests: new pin class `TaggingInPublishFlow` (server sanitizer single-source, editor chips + readModalTags, Studio prompt, docs mention).

**Game-page next-up shelves + week leaderboard (shelves feature batch)**

- **"More from this creator" + "More like this" shelves on every game page.** New public endpoint `GET /api/games/:id/related` returns the maker's other published games (by recency) plus published games sharing a tag (by plays, excluding the same maker). Rendered as two side cards below the leaderboard, thumbnail-free like the gallery list, titles/names as DOM text so a crafted title can't inject markup. Finishing a game now leads one click to the next.
- **"This week" leaderboard tab.** The game page board gains an All time / This week toggle; `GET .../scores?range=week` filters server-side on `updated_at >= Monday 00:00` (reuses the jam's `weekStartISO` rule). Tabs only appear once a game actually has scores.
- **Weekly digest email — audited, already built.** Confirmed the Monday digest job exists in server.js (`weeklyDigest`): theme + last week's jam winners + 3 newest games from followed creators, sent to confirmed accounts only, half-hourly check with a `digest.json` once-per-week marker so redeploys can't re-send. No code change; pinned by a regression test so it can't quietly vanish.
- Tests: new pin class (`RelatedShelvesAndWeekBoard`). Docs.html saves section updated.

**Joystick mode for CudicTouch (`J=on` / `{ joystick: true }`, version 2)**

- `CudicTouch` can now swap the D-pad cluster for a drag-anywhere analog-
  feel joystick: press anywhere in the square base and steer — the knob
  follows in clamped steps and the 8 compass sectors emit the right key
  pairs, so diagonals (up-right etc.) are first-class press combinations,
  not lucky multitouch.
- Key safety built in: a dead zone at the centre releases all direction
  keys, crossing sectors releases exactly the keys that dropped out of
  the pair (verified: left→down releases ArrowLeft before ArrowDown),
  pointerup/leave re-centres and releases everything, and `unmount()`
  flushes held stick keys too — a keyboard-driven game never sees a key
  stick down.
- Same key contract as the D-pad (document-level `keydown`/`keyup` with
  `key`, `code`, legacy `keyCode`/`which`), same pixel styling with lime
  knob/hints. Usage: `data-cudic-touch="auto:J=on"` on the script tag,
  or `CudicTouch.mount({ joystick: true })`. Version bumps to 2; docs,
  cookbook guide and example tags updated.

**On-screen touch controls for games (`CudicTouch`, `cudic-touch.js`)**

- The #1 reason players bounce off game links on phones is missing keys.
  One script tag (`<script src="/cudic-touch.js?v=1"
  data-cudic-touch="auto"></script>`) adds a pixel-styled on-screen D-pad
  (arrows; WASD via `D=wasd`) plus a lime A button (Space by default).
  Desktop never sees it — the pad mounts only on touch-first screens
  (`pointer: coarse`), so nothing changes for mouse/keyboard players.
- Buttons turn taps into ordinary document-level `keydown`/`keyup` events
  carrying `key`, `code` and a legacy `keyCode`/`which` (pinned on the
  instance, since KeyboardEvent constructors don't set them), so games
  that already listen for arrows/WASD/Space play unedited. One press =
  one keydown, one release = one keyup — no auto-repeat, matching real
  keys. Multitouch D-pad corners give diagonals. Short `navigator.vibrate`
  pulse on press where the phone allows it (skipped by the mount option).
- Works everywhere a game runs with no mediator: the pad lives inside
  the game's own document, so the sandboxed live player, Studio previews
  and file:// all behave the same (unlike the parent-mediated shims).
- API: `CudicTouch.auto()` (mount-if-touch), `mount({...})` (forced, with
  `{ dpad, keys, buttons: [{ key, label, accent }] }` options), `show()`,
  `hide()`, `unmount()`, `mounted`. Custom key mapping comes free via the
  `data-cudic-touch="auto:A=Space,B=z,D=wasd"` attribute.
- Docs: new "Touch controls for phones" section in docs.html; the
  Cookbook platformer guide gains a full "Play it on a phone" section.

**Teachers & parents landing page (`/parents`)**

- New static landing at `/parents` (aliased from `/teachers`) written for
  teachers and parents: what Cudic costs (nothing, no paid tier - copying
  the FAQ), school-laptop/browser-only story, Scratch `.sb3` import for
  existing lessons, one-click publishing as class-jam motivation, and an
  honest parents section (moderation + `/api/reports` reporting, usernames
  only, drafts unpublished by default).
- Fully brand-`brand.html` styled, not a sidebar.css page: ink/cream/lime/
  blue tokens with light-mode swap, hairline cell grid, section numbers,
  big mark on the blue stage, platform pixel icons from
  `/cudic-assets/icons/svg/` (`<use>` refs), and steps() micro-interactions
  (hero rise, reveal-on-scroll `.rv`, hop-on-hover icons, blinking cursor,
  check-ticker marquee). Reduced-motion honored.
- Routes wired in `vercel.json` + `server.js` local mirror; linked from
  the FAQ CTA row and a new docs.html FAQ item. No database, no backend
  changes - pure static page.

**In-game achievements shim** (uncommitted)

- Games can now award achievements: `CudicAch.unlock('speedrun')` (via
  `cudic-ach.js`) records each player's first unlock per game, verified
  server-side through the same mediated pass-through as scores and saves
  (the game frame never holds the session).
- New `game_achievements` table (`migration/achievements.sql`), one row
  per (game, player, code) — the primary key is the dedupe, so re-calling
  `unlock()` is a quiet no-op (`first: false`), never an error.
- `POST/GET /api/games/:id/achievements` in server.js: POST is gated by
  the same verified + seat + rate limits as scores (codes are locked to
  short slugs server-side); GET is public (code + holder counts only,
  no ids). Signed-out players get a guest ack so the game can show
  "sign in to earn achievements" instead of a failure.
- Earned achievements surface on profiles: both the self-view profile
  payload and the public creator profile ship the 12 most recent unlocks
  (with the game title), and profile.html has a Game achievements card.

**Game devlog posts** (uncommitted)

- A game can speak in its own voice: `GET/POST/DELETE
  /api/games/:id/devlog`, markdown text posts capped at 8000 chars and
  5 posts per game. Public to read on published games, writeable only by
  the game's creator (seat + verified + rate limited).
- Posting pings the follow feed (`logActivity 'devlog'`), so followers
  get notified patch-note-style.
- The game page has a Devlog card: posts render as plain text (never
  markup), the composer only appears for the owner, and owners can
  delete their own posts. New table `game_posts` (`migration/devlog.sql`).

**Weekly digest email** (uncommitted)

- Verified accounts get one email every Monday: the current jam theme,
  last week's winner tally, and up to 3 newest published games from
  creators they follow (the follow-shelf data, in your inbox).
- `weeklyDigest()` in server.js — module-level job next to the purge job,
  half-hourly interval, once-per-week marker in `digest.json` so a
  redeploy cannot re-send the week. waits for a configured mail transport
  (Gmail → Resend → Brevo, same chain the verification codes use) before
  spending the marker. Read-only by design: the winner tally never pays
  anything — settleJam stays the only payer. Confirmed accounts only
  (`userUnconfirmed` filter), 500 accounts/run cap, 250 ms between sends.
- Regression pins in `WeeklyDigestEmail` (once-per-week marker,
  confirmed-only, no `grant_coins`, three content sections); AGENTS.md +
  docs.html + changelog.

**AI playtester — /review before publishing** (uncommitted)

- New slash command in the Cudic AI panel: `/review` seeds a playtester task
  — boot the game with `run_preview()`, read its runtime errors through the
  new `get_preview_errors()` tool, read the entry file for context, then
  reply with a checklist only (runtime errors with file+line, broken
  file/asset references, controls wired to nothing, save flow) ending in a
  "ready to publish" / "fix first" verdict. The prompt forbids file edits —
  review is a report, not a rewrite.
- The errors feed is new plumbing in glox.ts: CAPTURE_SNIPPET (injected in
  every preview frame) forwards `error`, `unhandledrejection` and
  `console.error` up over the existing capture postMessage channel
  (`cudic:'perr'`); the host keeps a 20-entry buffer that `mount()` drains
  on every frame reload, so `get_preview_errors` always reports exactly the
  current run. Tool is agent/edit mode + openai-chat providers, like the
  rest of the toolbox.
- Studio build verified (`npm run build`); regression pins in
  `PlaytesterReview` (test_regressions.py) cover the command, the frame→host
  pipeline and the tool registration; docs.html, AGENTS.md, changelog.

**Login streak** (uncommitted)

- Every day your seat claims or heartbeats (i.e. any signed-in visit) counts
  a day in `users.streak_days`, server-side UTC. The chain continues when
  the last active day was yesterday and resets to 1 after a gap; a same-day
  revisit no-ops.
- Each new day pays bonus coins through `grant_coins` with the ledger reason
  `streak:<date>` — idempotent, so a redeploy can never double-pay a banked
  day. Bonus = 5 + streak days, capped at 25 (day 1 → 6 coins).
- Migration `migration/streak.sql`: `last_active_day date` +
  `streak_days integer not null default 0` on `public.users`.
- The self-view profile payload ships `streak_days`; the public `/api/user`
  projection deliberately omits it (login cadence is private). profile.html
  gains a **Login streak** tab card (`#sec-streak`) that reads the counter
  and hides itself when the field is absent.
- AGENTS.md documents the ride-on-session-beats design; regression pins
  cover claim/heartbeat wiring, race/double-pay safety, payload privacy and
  the shelf (`LoginStreak` in `test_regressions.py`).

**Follow from the game page** (uncommitted)

- The game page's author row now has the same Follow/Following ✓ toggle the
  creator page has — tap the name of anyone whose game you like and their
  future publishes land on your homepage “New from creators you follow”
  shelf. Guests get bounced to sign-in; owners are not offered the button
  for themselves. Initial state comes from the profile endpoint's
  `viewer_follows`, never a guessed default.

**Real share cards on the play link** (uncommitted)

- Sharing `/view.html?id=…` — the URL people copy from the address bar — used
  to unfurl with one generic Cudic card everywhere (`og.png`, static title).
  The static-file server now rewrites that page's head per game at serve
  time (`decorateViewHead` in server.js): real title + " by <creator>" in
  `<title>`, the game's description in og/twitter/description tags, and the
  game's card art via the stable `/g/<slug>/thumb` share URL when it has a
  thumbnail. No-thumbnail games keep the generic card (and honest 1200×630
  dimensions). Cached 60s per game so unfurl bursts don't hammer Supabase;
  unpublished or unknown games serve the file untouched. /g/:id remains for
  slug shares and scrapers.

**Weekly game jam + follow-feed shelf on the homepage** (uncommitted)

- **Game jams**: the weekly build theme now doubles as a jam. Signed-in
  players vote for published entries from the game page (⬆ button — one
  vote per person per week, and voting for another entry *moves* the vote),
  `GET /api/jam` serves public standings, and the Monday rollover pays the
  top three (150 / 75 / 40 coins via `grant_coins`, idempotent through the
  ledger reason `jam:<week>:<place>`) plus the **Jam Champion** badge, with
  notifications and the trio pinned to a homepage **winner spotlight** shim
  that rides `GET /api/weekly` (`jam.winners`). Migration:
  `migration/jam-votes.sql` (`jam_votes`, RLS-closed, server-only).
- **Follow-feed shelf**: `GET /api/feed/games` returns the newest published
  games from creators the viewer follows (thumbnail-free cards, same shape
  as the gallery) and the homepage renders a *New from creators you follow*
  shelf. Distinct path from the older activity feed `/api/feed`, whose
  route and consumer are untouched.
- Vote response now distinct for guests: the game-page button prompt-signs
  in rather than erroring.
- Docs: `docs.html` gains a **Game jams** section; AGENTS.md documents the
  jam endpoints, one-vote semantics and lazy settle; regression tests cover
  the swap rule (`test_jam_vote_endpoints_exist`) and shelf routing
  (`test_follow_feed_endpoint`, gates in `test_api_gates.py`).

**Cudic AI panel — user-tuned prompts + brand skin** (uncommitted)

- **System prompt addendum** (`AiSettings.sysExtra`, 4000-char cap): write what
  you want in the options screen's yellow-box editor (tone, formatting, project
  conventions), hit save, and the agent + autocompletion both follow it from
  the next message. It rides `systemPrompt()` right after the built-in
  discipline block, before any skill pack, so both halves read coherently.
  `/status` shows a bare `✎ override` whenever the addendum is non-empty.
- **Panel re-skinned to the Cudic brand kit** (Geist / Geist Mono, routes like
  `/brand.html`): square corners, no /active pill, status line now discloses
  the active mode instead of a session pill, loaded via Google Fonts in the
  options iframe (no float leaks — the iframe's sandbox keeps the rest of the
  Studio native).

**Cudic AI agent upgrade** (uncommitted)

- Multi-session chat: `/session` lists every transcript with a search bar, and
  switches, renames, creates or deletes them (20 max). Transcripts persist
  through panel reloads and sync to the signed-in account via the new
  `/api/ai/sessions` endpoint (migration: `migration/migration-ai-sessions.sql`
  adds `users.ai_sessions`).
- `/model` is now a searchable picker that only shows models from providers
  you've actually connected (key saved, free, or local engine), and
  `/connect` lists only the providers you haven't set up yet and jumps
  straight into key entry. Top bar shows the active session label.
- Run-preview fix: when the agent called `run_preview` with no Preview tab
  open, Studio threw a toast outside the panel ("pane not ready yet, reopen
  Cudic Preview") and the preview never came. `gloxRun`/`gloxRunPython` now
  open the pane themselves (`ensurePreviewPanes()` in glox.ts) and only warn
  if the pane truly cannot mount.
- The chat panel is now a real agent: tool budget raised 4 → 12 rounds and six
  new tools next to `save_file`/`read_file` — `list_files`,
  `search_project` (regex over the whole project), `delete_file`,
  `rename_file`, `run_preview` (opens/reloads the Cudic Preview pane), and
  `snapshot` (headless project checkpoint via the revisions feature, so risky
  rewrites are restorable).
- `ask_user` tool: the agent can ask a question mid-task and the chat renders
  the existing answer cards (this was the planned use — the message type
  already existed with no sender).
- Modes, persisted in settings and cycled with `/mode`: **agent** (default,
  everything above), **edit** (file writes only), **ask** (chat, no tools).
  `/status` shows the mode. Editing save/__delete__ guards: never deletes
  package-lock.json or the project's last HTML entry point.
- `revisions.createSnapshot(auto, label)` exports the snapshot command with a
  dialog-free headless path; the File-menu behaviour is unchanged.
- **MCP connector** (`studio/src/cudic-ai/mcp.ts`): external tool servers plug
  into the agent over Streamable HTTP. From the `/mcp` screen paste a server
  URL (+ optional bearer token); the handshake (initialize → notifications →
  tools/list) exposes up to 20 tools per server (6 servers) as
  `mcp_sN_<tool>` calls merged into the agent roster. Catalogs cache for 10
  min and refresh in the background; SSE and plain-JSON replies both parsed.
  Schema size is capped (4 KB) so one sloppy server can't blow the context,
  tools/call results flaten to text with images/resources surrogated, and keys
  ride only the Authorization header (never enter the chat). `/mcp` screen +
  composer chips show per-server tool counts; `edit` mode keeps MCP off.

**Studio Music tab (pick, don't compose)** (uncommitted)

- Studio gains a Music tab (bottom panel, command palette → “Cudic Music:
  Open library”). Composing stays in the Music Lab — the tab is a read-only
  picker: your saved tracks, or a search across every signed-in user's
  tracks, so games can soundtrack with someone else's beat too.
- Picking a track writes `music.json` into the project (id + title + author)
  and shows the one-line integration. No data leaves the two new public
  endpoints: `GET /api/music/browse?q=` (titles + authors, no owner ids) and
  `GET /api/music/:id/public` (one track's playable data, 1-min cache).
- New `public/cudic-music.js` game helper: `CudicMusic.play(trackId)` loops
  the track inside the game frame (no token involved), waits for the first
  click/keypress when autoplay blocks audio, `CudicMusic.stop()` /
  `.volume(0..1)` to control it.

**Game leaderboards** (uncommitted)

- One-call leaderboards for published games: `⟨script src="/cudic-scores.js?v=1"⟩` and
  `CudicScores.submit(score)` / `CudicScores.top(10)`. Same sandbox shape as
  CudicSave — the game frame never holds a token; view.html mediates, and
  signed-out players are told to sign in (guest ack) rather than being able to
  forge scores.
- Server: `GET /api/games/:id/scores` is public (top-50 max, rows carry names
  only, never ids); `POST` is signed-in + seat-checked + email-verified and
  keeps each player's best run — a replay never lowers it. Table
  `game_scores` (PK `game_id,user_id`) via `migration/game-scores.sql`, RLS
  closed; reads/writes go through server.js only.
- Game pages render a "Leaderboard" card once a game has scores (hidden
  otherwise), built as DOM nodes like the live-player strip.

**Weekly build theme + community spotlight shelf** (uncommitted)

- New weekly challenge: the homepage now carries a builder theme for the week
  (`/api/weekly`). Cudic auto-picks a random theme every Monday (never the same
  twice in a row); moderators can set one by hand from the mod tools page
  (`/grant` → "Weekly build theme"). A mod-set theme lasts exactly its week.
  The theme doubles as the gallery tag, so "see this week's entries" is just
  the games page filtered on it. State lives in `server/weekly.json`
  (gitignored; a fresh deploy simply auto-picks again).
- Homepage spotlight: a "Community picks" shelf built from the existing
  moderator feature mechanism (`games.featured`), served by a new public
  `GET /api/games/featured` (8 cards). Moderators feature/unfeature a game
  from its game page — the Feature button appears only after the profile
  endpoint reports `is_moderator`; the endpoints still re-check membership.
- Moderator access expanded: the two team Proton accounts are in the
  `moderators` table.

### Fixed
- Themes page showed "Install" on an already-active pack: the page painted
  its buttons before the theme engine's async boot finished, so it read no
  active slug. `applyPack`/`clearPack` now fire a `cudic:theme-changed`
  event and the page re-renders on it. Also fixed the "reset to default"
  button calling `refreshButtons()`, a function that never existed. (on `master` past `v1.2`)

**Staged snapshots in Studio** (uncommitted)

- `Cudic: Save snapshot` used to capture the saved project row wholesale. It
  now behaves like a commit: it diffs the workspace against the newest
  snapshot and opens a checklist (new / changed / deleted, all pre-checked).
  Unchecking a file keeps its previous snapshot's copy, so the stored state is
  always "last snapshot + exactly what was staged", and `Restore a previous
  version` still replaces the project wholesale — including unstaged deletions.
- First snapshot of a project, a "no changes since last snapshot" state, or a
  fetched-last-snapshot failure all skip the checklist and behave as before;
  accepting the dialog with nothing checked aborts.
- Server: `POST /api/games/:id/revisions` accepts an owner-supplied staged
  `files` map (string values only, path ≤ 300 chars, ≤ 500 files, 4MB body
  cap). Invalid/absent payload falls back to the saved project row. The 20-
  snapshots-per-project ring is unchanged.
- Staging algorithm unit-tested (stage-test: full stage = working tree,
  nothing staged = previous snapshot, partial = base + staged change,
  checked deletion deletes, unchecked deletion persists).

---

**Sandbox hardening: games can no longer see the parent's token** (uncommitted)

- It was stated everywhere that published games run `sandbox="allow-scripts"`
  (opaque origin), yet `view.html:619` and `embed.html:108` still passed
  `allow-same-origin` with that frame — so game code *could* reach the parent
  origin and read the Supabase auth token out of its `localStorage`. The flag is
  gone from both parents; `run.html`'s header comment already said it was never
  an option.
- A truly opaque frame throws `SecurityError` on any raw `localStorage` access,
  which killed games that read a "best score" at load. `public/run.html` now
  installs an in-memory `localStorage` shim, and installs it **two** places:
  once in run.html's own boot script (so `/theme-toggle.js`, which runs there
  before the game document is written and touches localStorage, no longer
  throws), and again inside the `fwd` payload as `lsShim` for the written game
  document. Both installs use `Object.defineProperty(window, 'localStorage', …)`
  — the old dotted assignment to that getter-only property silently did nothing,
  which was the "localStorage error in shim".
- The shim is memory only, per page load: a score kept in plain `localStorage`
  survives while the frame lives but not a reload. Games that want persistent
  progress still use `CudicSave` (and its Studio-preview host).
- Verified headlessly against the running server: game code runs, console
  relay works, parent `localStorage` and DOM are both blocked with
  `SecurityError`, and the shim itself round-trips values (`LS-TEST 42`).
- `public/profile.html` retries its token read once after 600ms before showing
  the "session may have expired" notice — a fresh login's session write can
  land after the page's first read.
- Cache-bust bumped to `run.html?v=9` in `view.html` / `embed.html`.

---

**Audit-fix + additions batch** (`1fa91dd`) — security, reliability, AI memory,
reconnect, save backup, related games.

### Added
- AI multi-turn memory (last 8 exchanges ride along in `ai:chat`).
- WebSocket reconnect with exponential backoff (5 tries) + auto re-join.
- Save backup/restore on the game page (JSON download + file restore).
- "You might also like" internal links on prerendered game pages.
- Studio `package.json` pins all `@codingame/*` deps to 37.1.0.

### Fixed
- XSS: chat avatar, servers icon, profile Liked list (escapeHtml now quotes;
  server-side avatar/icon URL validation).
- Unpublished drafts no longer leak via `/api/games/:id` or `/:id/thumbnail`
  (404 for non-owners; Studio `bootProject` sends the owner token).
- WS message listeners in view.html/editor.html check `e.source`.
- `?token=` scrubbed from URL after read on 4 pages; OAuth redirect no longer
  carries a live JWT.
- Malformed `%` in pack routes no longer crashes the process (`safeDecode`).
- `readBody` bounded (default 1MB; larger for projects/scratch/AI); oversized
  bodies answer 413.
- Outer try/catch on `handleRequest` so one route bug can't kill the process.
- Chat flood guard (60 msgs/10s per account) + typing cap; conversation-dirty
  fan-out throttled to 1/5s.
- Conversation sidebar parallelized; private servers beyond page-1 fetched for
  members; lobby list hides DM/channel names.
- Reset-code scan loop expanded 3 -> 50 pages.
- Game field caps (title/desc/credits/scene/thumbnail) + thumbnail size cap.
- Saves PUT errors now surface as 500 instead of silent success.
- Generic error strings (no internal Supabase details leaked).
- Model service override duplicate removed; baseOverride preserved on model
  switch; chat render throttled via rAF.

### Changed
- `client.js` bumped to v10 (quote-aware escapeHtml).

---

**AdSense verification · gallery + type refresh · magic email codes ·
embeddable games**

### Added

**Chat history stopped disappearing** (uncommitted)
- `cleanupNonPersistent()` ran at boot +1 min and every 2h, deleting every
  message older than 2h in any lobby with `persistent = false` — which was
  **every** channel and DM, since the chat rebuild defaulted that column to
  false while its own header promised "everything persistent". History was
  being emptied on a timer. The sweeper is gone; only the moderator
  `delete_message` action removes a message now, and every existing lobby was
  backfilled to `persistent = true` (the column is vestigial).
- That same query also returned the **oldest** 100 messages (`order asc` +
  `limit 100`), so a busy room showed its first 100 for ever and never the
  recent ones. `GET /api/messages` now takes the newest 100 and flips them
  back to oldest-first for the client — matching `client.js`'s "only ever
  holds the last 100".

**Preview saves are test saves** (uncommitted)
- `CudicSave` had no host inside Studio's preview: the sandboxed frame asked its
  parent, got no answer, fell back to a local mirror a sandboxed frame isn't
  allowed, and lost everything silently. `glox.ts` now mediates
  (`registerPreviewSave`, twin of the multiplayer bridge), giving the preview
  its own storage slot — keyed by project id, working signed out, and never
  touching the cloud row a player or the author has. Testing can't overwrite
  real progress; live saves are still tested on the game page.

**In-game multiplayer** (uncommitted)
- `public/cudic-multi.js` gives a published game a room: `CudicMulti.join('code')`
  → `net.send(obj)`, `net.on('open'|'peers'|'msg'|'error')`, `net.id`, `net.leave()`.
  Same security shape as `cudic-save.js`: the sandboxed game frame holds neither
  the login token nor a socket — the host page owns one connection per game room
  and relays. Room codes are optional (`'main'` by default), so private sessions
  come for free. The Studio preview hosts rooms too now
  (`registerPreviewMulti` in `studio/src/glox.ts`), joining `<project>:preview`
  so you can test multiplayer while building, without touching the published
  game's rooms.
- `server.js` serves anonymous game rooms over the existing WebSocket
  (`multi_join` / `multi_msg` / `multi_leave`) — guests can play along, unlike chat
  which gates on sign-in. Caps: 32 per room, 8 KB per message, and **per
  connection** 20 joins/min + 200 messages/10s, with a loose per-IP backstop
  (400 joins/min, 8000 msgs/10s) so one school NAT no longer shares one budget.
  A game room never touches `lobbies`/`clients`, so chat, seats and the lobby
  list are unaffected.
- Players are named by the server: a join may carry the login token, and a
  verified one shows `users.display_name` (plus the account id, kept on the host
  page for reporting). Guests are `'Guest'`, a client-supplied name is ignored,
  and a peer id already in the room is replaced — so a name or a session cannot
  be cloned.
- "Playing now" shows up for free: `liveCount()` over the in-memory rooms rides
  on the existing `GET /api/games` and single-game responses, so gallery cards
  get an ember badge and the game page gets a live pill that switches to the
  exact per-room peer list once the game joins. No polling, no new endpoint.
- Game chat is unreviewable after the fact (nothing is stored), so the game
  page's "playing now" strip reports a **player's account** through the existing
  report modal (`window.CudicReport.open`), with copy that asks for the details
  because the note is the only evidence a moderator gets. Guests have no account
  to report.
- Outside any host page (a local .html file, plain embed, `play.html`) there is
  nothing to relay through, so `join()` reports an error instead of going quiet —
  the host handshake is page-local, not a network timeout.
- Found while wiring the above: `view.html` sent cloud saves as
  `Bearer undefined` (a Supabase session has `access_token`, not `token`), so
  signed-in cloud saves silently never reached the server.

**Studio: guest guide + restore points** (uncommitted)
- Signed-out builders are told once, on Studio boot, that the project lives in
  this browser only — with "Export .zip" and "Sign in" buttons. The
  save-when-signed-out warning offers the same two exits instead of a dead end.
  New command `glox.restoreSnapshot` (palette + File menu) picks from a ring of
  10 restore points per project, most recent minute-by-minute, and reloads into
  the chosen one; the state left behind stays selectable.

**Multi-file ES modules in previews *and* published games** (uncommitted)
- A relative `import './x.js'` between project files is rewritten to an
  import-map id (`cudic~<path>`) targeting a `data:` URL of that file, gathered
  transitively including cycles — same algorithm in `studio/src/npmutil.ts`
  (preview) and `public/run.html` (player), so a published game matches what
  you tested. Merged into the project's own `<script type="importmap">` when
  present. Legacy single-file projects take the byte-identical old path.
- Limits: CSS `@import './y.css'` between files, and paths built in JS
  (`new URL('./a.png', import.meta.url)`); JSON imports need `with { type: 'json' }`.

**Game reporting** (plan.md 2.1, first slice — uncommitted)
- `POST /api/reports` accepts `content_type: 'game'`: published games by
  id (owners may also flag their own draft), same 5 reason values as packs,
  so both land in one review queue. Pack flow untouched, no migration.
- New `report-button` React island on game pages: Report button + modal
  (reason select, details, sign-in prompt for guests), revealed after the
  game loads. Sweep/send-state styling adapted from the `cudic-test`
  button library (`ShineButton`/`LoadingButton`) in `.isl-` CSS.
  Islands rebuilt, `games.html` + `view.html` pinned at `?v=5`.
- v1 omits evidence upload for game reports; `/themes` keeps picture upload.

**Message/user reporting + moderation queue** (plan.md 2.1–2.2 — uncommitted)
- `POST /api/reports` accepts `message` (reporter must see the room) and
  `user` (no self-reports); 20/hour rate limit. Chat gains a hover Flag
  button on others' messages with a message/sender report modal. Message
  ids flow via history select + a `message_saved` WS patch keyed by client
  `cid`, so broadcast latency is unchanged. `client.js` → `?v=6`.
- New mod-only endpoints (allowlist in `moderators` table):
  `GET /api/reports/mine`, `GET /api/reports/queue` (status/type filters,
  content previews), `POST /api/reports/:id/action` (dismiss, reviewing,
  actioned, unpublish game/pack, delete message — all audited in
  `moderation_actions`). Minimal `/moderate` page for the queue.
- Requires running `supabase/migrations/20261014120000_moderation.sql`
  and inserting your auth UUID into `moderators`; pre-migration the queue
  safely 403s. `docs.html` reports section updated.

**Music cloud tracks + unified Your Projects** (uncommitted)
- New `music_tracks` table + `/api/music` CRUD: signed-in users sync
  tracks to their account (debounced, localStorage mirror), guests stay
  local. Track title/picker/New/Delete/sync status in the Lab topbar,
  `?track=` deep links, track switching via reload.
- Your Projects tab now lists Studio projects, unpublished theme drafts
  (with `/themes?edit=` deep link into the builder), and music tracks.
- Pack rows grew up: all own packs listed under Theme packs with
  Published/Draft badges plus Edit, Publish/Unpublish, and Delete —
  same actions as Studio project cards.
- Button effects pass (ported library LiquidFillButton/ShineButton, no
  Tailwind on classic pages): danger-red liquid fill from the cursor on
  the Report island button, theme Delete buttons, and Studio card
  Delete/Unpublish; shine sweep on gallery Play buttons. Islands at `?v=6`.

**Cloud-save load race fix** (uncommitted)
- Fresh page loads raced the cloud-save fetch: the game asked before the
  parent had an answer, concluded "no save", and bests read 0. The parent
  now reports `loading` while fetching (8s safety cap) and the save
  library re-asks instead of giving up. (`view.html` mediator +
  `cudic-save.js`; embed's local-only path untouched and compatible.)

**Loading rings removed** (uncommitted)
- The shared page-loading veil and the player % gauge are gone again —
  pages are back to skeletons plus the plain "Loading…" player overlay.
  (`pring.css`/`pring.js` deleted, all hooks reverted.)

**GitHub-login double fix** (uncommitted)
- Fresh OAuth logins minted a seat then heartbeated instead of claiming,
  403ing as a phantom "signed in on another device" whenever any other
  live seat existed. `bootSeat(true)` now claims. (`auth.js`)
- Raw `atob()` on base64url JWT payloads throws on `-`/`_`, silently
  leaving signed-in users (GitHub metadata hits this ~1 in 14 tokens)
  showing as Guest. Sidebar rail and classic editor now decode
  base64url-safe. (`sidebar.js` → `?v=13` everywhere.)

**Email-only signup + password reset** (uncommitted)
- Signup asks for email only; a random placeholder holds the account
  until the wizard sets the real password. New "Forgot password?" flow
  (code + new password, `POST /api/auth/reset-password`) doubles as the
  rescue for closed tabs — it also confirms the email. No migration.
- Wizard password step keeps trimmed compare (no more phantom
  mismatches) and a plain-English same-as-current error.
- Every auth await (verify, reset, sign-in, session, code send) now races
  a 15–30s timeout: a dropped connection (e.g. a deploy restart mid-click)
  surfaces "taking too long — try again" instead of spinning forever.
- Verify/reset/profile fetches retry once on dropped connections, and the
  login + welcome pages pre-warm the sleeping host on load — the timeouts
  above are now a backstop that should never fire, not the fix.

**True deferred registration** (uncommitted)
- `POST /api/auth/confirm-signup` creates the auth row (pre-confirmed)
  only after the code proves the inbox — signup itself only sends mail,
  so nobody is ever registered without verifying. Returning logins keep
  the classic verify path; double submits return exists-and-sign-in.
  Verified end-to-end locally (wrong code/short pw/good code, row burn,
  profile trigger, cleanup).
- Fixed the wizard Finish "Nothing to update": the PUT handler read
  `setup_done` off the raw body string instead of the parsed JSON.
- Fixed the endless "Confirm email" spinner: `run()` set a "loading" status
  and never cleared it, so the code screen (reached from inside signup, or
  sign-in when verification is pending) rendered its button permanently
  `disabled` with a spinner — the click never even fired. Success paths now
  release the status unless they already moved it to "ok". This was the real
  cause of the "button circles forever" reports, not the deploy restarts.
- Login + welcome now follow `config.js`'s rule: on localhost they call the
  local backend, elsewhere Render. They previously hardcoded Render, so any
  brand-new endpoint 404'd (no CORS → "Failed to fetch") when testing locally.
  Full flow verified locally end-to-end: signup → code → account created →
  wizard (username/password/style) → chat, `setup_done` flipped true.

**Welcome wizard + delete-my-account** (uncommitted)
- New `/welcome` setup wizard (`cudic-test`, re-exported): Username for
  everyone, Password for email accounts, Style accent pick — non-skippable
  pages, no back doors in the UI. Display-name field removed from signup.
  Entry fenced at login boot, post-auth routing, and classic chat OAuth
  return (explicit `setup_done === false` only, so old rows and missing
  profiles fall through to chat).
- `users.setup_done` (migration `20261015120000_profile_setup.sql`,
  grandfathered true; new signups false), surfaced in GET /api/profile
  and flippable once via PUT.
- Profile Security gains Delete my account: leaving message, type-the-
  shown-code, press-and-hold confirm. `DELETE /api/account` (seat-checked)
  best-effort purges storage then deletes the auth user (rows cascade,
  same path as the purge). No captcha provider: the code + hold *is* the
  bot gate; Turnstile stays a follow-up needing Cloudflare keys.

**Creator avatars in gallery + game pages** (uncommitted)
- The games list and single-game endpoints now select the owner's
  `avatar_url`; cards and the game page show the picture with an initial
  fallback. (Cards showed initials because the API never asked for it.)

**Back navigation on railless pages** (uncommitted)
- Terms, Privacy, and Guide pages (all `data-no-rail`) gain a ← Back
  button (history-aware, falls back to home) plus a Cudic home link.

**Terms page + profile nav and analytics** (uncommitted)
- New long-form `/terms` page (routes in `server.js` + `vercel.json`,
  sitemap entry). Profile sticky nav gains an Analytics section (creator
  stat tiles + top games via `/api/creator/stats`) and a Site group
  linking Privacy, Guide, and Terms.

**Profile page rebuild** (uncommitted)
- Docs-style three-column layout: sticky tab nav (Profile, Security,
  Coins, Analytics, Liked, Appearance) showing one section at a time with
  the live "What others see" preview always visible, plus a Site group
  (Privacy, Guide, Terms). Email confirmation moved under Security; all
  existing IDs and flows untouched.

**Login spotlight fix** (uncommitted, `cudic-test` + re-export)
- The form card's MagicCard spotlight was permanently painted (inline
  opacity beat the hover gating) in dark `#262626` — invisible on dark,
  a dirty smudge on light. It now appears only on hover and follows the
  theme (graphite on dark, soft signal-tint on light). Rebuilt export
  copied to `public/` (`login.html`, `index.html`, `_next`).
- Follow-up: dark spotlight softened (0.45 opacity, 180px radius) after
  it read too intense on hover.

**Creator dashboard v1** (uncommitted, backend + Your Projects)
- `GET /api/creator/stats`: per-game plays/likes/comments/forks,
  per-pack downloads/sales/revenue, balance + receipts, open reports.
- Creator overview section with stat tiles and top-5 games. No migration.
- Requires running `supabase/migrations/20261014130000_music_tracks.sql`;
  pre-migration the music section stays empty without errors.

**Coin anti-abuse caps** (plan.md 2.3 — uncommitted, backend only)
- Ledger-read daily spend (1000), seller daily earnings (10000), and
  purchase velocity (10/hour) caps on pack buys, each a 429 with a plain
  message. Free/repeat buys exempt. No migration; tipping/paid-game rules
  arrive with those features.

**Google AdSense verification** (`f1bc10d`, `fb142d3`)
- Account-level `adsbygoogle.js` snippet site-wide (static heads + sidebar
  injection), `ads.txt` with the publisher ID, `/privacy` page + routes,
  ownership `<meta>` tag. Site verified; review requested with all
  sensitive categories blocked. Adsterra slots paused meanwhile.

**Magic email codes** (`15327eb`, migration `20261011120000_email_codes.sql`)
- 6-digit codes over our own mail stack replace the magic-link flow
  (in-memory tokens retired): `POST /auth/send-code` (hashed, 10-minute
  expiry, Resend → SMTP fallback, rate-limited) + `POST /auth/verify-code`
  (constant-time compare, 5 attempts then burn, flips `email_confirm`).
- Soft enforcement via `needVerified()`: publish/unpublish/delete games,
  comments, packs, reports, server create, and WS join/send 403 with
  `email_unconfirmed` for unconfirmed email signups. GitHub OAuth and
  pre-existing accounts exempt. Reads, playing, browsing stay open.
- Login card flips to a code screen after signup (resend + cooldown);
  profile gains a verify card for anyone who closes the tab mid-flow.
- Hard gate, total coverage: login + chat boot bounce unconfirmed accounts
  to the code screen (`GET /auth/verification-required`); **every**
  authenticated write (likes, DMs, friends, quests/coins, packs, saves,
  servers, channels, AI proxy, forks, imports) 403s `email_unconfirmed`
  via `needVerified()` — reads, play counts, and the session machinery
  stay open. A daily sweep deletes email accounts still unconfirmed after
  24h (GitHub + pre-code accounts exempt; everything cascades).
- Mail goes HTTPS-only: Gmail API first (own Gmail account, `gmail.send`
  scope, `GMAIL_*` env — no domain, phone, or card), Resend SDK second,
  Brevo API third (coded but unconfigured — its phone/address verification
  is a non-starter). Render's free tier seals outbound SMTP ports, so
  nodemailer's SMTP path was deleted.

**Embeddable games** (`embed.html`, `/embed` route)
- Chromeless player: cover (thumbnail/title/author + ember play button),
  sandboxed `run.html` boot on click, local-only saves (no sign-in nudge
  inside other sites' pages), one honest play-count per click, "Play on Cudic"
  return link. Unpublished games get a notice, never the player.
- `/embed.html` exempted from `X-Frame-Options` (everything else keeps
  `SAMEORIGIN`); `/embed` rewrites in `vercel.json` + `server.js`.
- Share modal on game pages: link row + fixed `485×402` and responsive
  `100%×400` iframe snippets with copy buttons; drafts see link-only.

**Gallery + type refresh** (`9c44757`)
- Tag chips removed everywhere (gallery toolbar, game page); toolbar
  rebuilt as one row (title removed, search grows, sort pinned).
- Satoshi body + Epilogue headings (theme-pack lists, engine map, server
  allowlist, and design docs updated to match).
- Global squircle corners (`corner-shape: squircle`, circles exempt).
- Docs remade as reference layout (section nav, breadcrumb, sub-TOC,
  hash routing); docs + privacy pages drop the rail (`data-no-rail`).
- Single-seat sessions: pages claim only when minting fresh, normal loads
  heartbeat (no more phantom "other instance" kicks); second tabs stand
  down silently with no banner.

**Next.js landing page** (built in `cudic-test`, shipped as static files)
- `/` replaced with the new landing: kinetic title, dock nav with hover
  labels, flying-in sections, tilt cards, magnetic buttons, and a fixed 3D
  backdrop streaming 7 Kenney CC0 models from the asset library.
- Static export (`out/`) copied to `public/` (`index.html`, `_next/`,
  `models/`); old page kept unrouted at `index-legacy.html`. No server,
  API, or other-page changes; immutable cache on `/_next/static/*` and
  `/models/*`, `index.html` stays no-store.
- Theme toggle reads/writes the site's own `glox_theme` preference
  (dark default) so packs and other pages keep working.
- Cookie consent: bottom banner (Reject / Choose / Accept) + full settings
  modal (Essential locked, Preferences, Advertising), choice in a
  `cudic_consent` cookie; AdSense script loads only after advertising
  consent; footer gains a Cookie settings link.

**Next.js login page** (same `cudic-test` static-export pipeline)
- `/` login replaced with a Magic UI + Canvas UI build: particle Kenney
  model stage (push-around particles, 7s rotation), meteor/particle
  backdrop, MagicCard spotlight form, shimmer submit, animated
  sign-in/create tabs, shake-on-error, confetti success burst.
- Real auth, not the demo: same Supabase project (sessions carry over),
  Render API for codes, hard email gate (unconfirmed lands on a matching
  6-box code screen with resend cooldown), GitHub OAuth → `/chat`,
  guest → `/chat`. Old page kept unrouted at `login-legacy.html`.

### Fixed

- `GET /api/games/liked` always 404'd — the route sat below the generic
  `/api/games/:id` handler, which swallowed it. Moved above; profile liked
  games list works again.
- Malformed `?token=` values no longer burn Supabase lookups (JWT shape
  check client + server; instant 401).
- Gallery script killed by a dangling `async` after the tag-listener
  removal — grid loads again.
- Embed cover bugs found in testing: gradient overlay swallowing Play
  clicks (`pointer-events: none`) and `display:flex` overriding `hidden`.

### Changed

- `sidebar.js` → v11, `sidebar.css` → v23, `theme-engine.js` → `?v=1`.
- Rail icons render at full `--text-primary` for contrast.
- `privacy.html` pins `sidebar.js?v=11` (was v8); sitemap gains `/login`
  and `/privacy`; endpoint docs drop the deleted `/auth/verify`,
  `/api/lobby` and `/api/lobby/persistent` routes.
- Rail brand is the raw C mark (no wordmark, no chip), linking `/` for
  guests and `/games` for signed-in users; `sidebar.css` → v24,
  `sidebar.js` → v12.

- **Four more `/next` slate moves now have a working model.** Custom role
  icons (#108), announcement channels (#115), question-and-answer channels
  (#118) and member warning history (#194) are full specimens in
  `next-server.js`, each with its own state and its refusals: a glyph another
  role already holds is refused, a duplicate announcement title is refused,
  the accept-answer controls are absent for anyone but the asker or a mod, and
  the warning record switches to the member view without the moderator note.
  The slate's Added count moves from 8 to 12 and the index from 40 to 44
  models (`next-server.js?v=5`, `next-core.js?v=7`, `next.js?v=9`,
  `next-slate.js?v=4`). The four new specimens are English until the server
  pass, which is next in the queue.

---

## v1.2 — 2026-10-09

**Studio file viewers · IndexedDB auto-save · searchable Kenney library**

The biggest release yet. Studio grows a real file-viewer pane (3D models,
PowerPoint, spreadsheets, zip), a browser-database auto-save so a frozen tab
no longer loses work, and a searchable Kenney asset library spanning 48,192
images and 4,812 3D models. Also lands the Glox → Cudic rename, the Cudic AI
panel, theme packs, Studio on Vercel, cloud saves, single-seat sessions,
virtual coins, a chat rebuild, and the Music Lab.

### Added

**Studio file viewers** (`studio/src/glox.ts`)
- `.glb` 3D model viewer — three.js `GLTFLoader`, camera auto-fit, grid,
  spin + wireframe toggles. Resolves Kenney's external textures (e.g.
  `Textures/colormap.png`) via the `parse()` base path, since a bare `blob:`
  URL cannot resolve relative texture URIs.
- `.pptx` viewer — `@aiden0z/pptx-renderer` (DOM rendering, selectable text,
  `RECOMMENDED_ZIP_LIMITS` guard for untrusted files).
- `.xlsx` / `.xls` viewer — SheetJS with clickable sheet tabs.
- `.zip` viewer — JSZip entry listing.
- `mimeOf()` returns real office types (docx/pptx/xlsx/xls) so published games
  serve and download them correctly.

**IndexedDB auto-save safety net** (`studio/src/project.ts`, `main.ts`)
- Snapshots the live editor state to IndexedDB every 15s, plus on tab-hide
  (`visibilitychange`) and tab-close (`beforeunload`).
- Restores on boot, so a frozen tab does not cost unsaved work.
- Clears on save/publish so a stale local copy cannot clobber a newer
  published version.
- Binary-safe: `Uint8Array` survives via structured clone (localStorage
  cannot hold assets). Unsaved text is read from the live Monaco models
  (`vscode.workspace.textDocuments`) overlaid on the provider's files.

**Searchable Kenney library** (`studio/src/kenney.ts`)
- Searchable picker over 48,192 images + 4,812 `.glb` models, fetched at
  runtime from the upstream repo — never committed to this codebase.
- Images insert an `<img>` at the cursor; `.glb` models land as project
  files.
- Pinned upstream tree SHA for the 3d index; images track the branch.

**Studio on Vercel** — build Studio on Vercel and serve `/studio`; binary
assets end-to-end with a `games/mine` endpoint and a Your Projects tab.

**Preview assembly** — project-aware preview assembly that inlines local
css/js, a native icon preview toolbar, canvas-bitmap thumbnail capture, and
canonical URLs switched to `cudic.vercel.app`.

**Cloud saves & sessions** — account-bound cloud game saves, single-seat
sessions (one live seat per account), X-Seat through CORS preflight.

**Cudic AI panel** — the Cudic AI panel in the workbench, premade AI skills,
project file tools, and a terminal AI panel with runtimes, pack builder,
seed games, and legacy scene conversion.

**Theme packs** — community theme packs with a builder and store, pack
reports, and a coins ledger + schema.

**Chat rebuild** — chat rebuilt on servers, channels, DMs, and friends;
lobbies removed; strict sign-in.

**Gallery** — findable gallery with tags, trending, likes, and play counts;
catalog heroes with sort; gallery cards; denser sidebars; a share loop with
share button and thumbnail endpoint.

**Sidebar & theme** — dark mode by default, collapsed rail with tooltips,
page panels, Web Awesome loader.

**Music Lab** — Music Lab at `/music`, plus accent persistence across
navigation and a custom accent color.

**Landing & auth** — marketing landing page, `/login` split, SEO foundations,
rebuilt login page with Fredoka/Nunito fonts, Baloo 2 rail wordmark, an
email-verification system (Resend + Supabase confirm, Gmail/SMTP/Supabase
fallbacks), and a user-ID system with publish modal.

**Scratch import** — import Scratch projects (`.sb3` or shared link) into
Studio.

**Kenney icon library** — Kenney CC0 icon library with a Studio insert
command (later superseded by the searchable library above).

**Seed games** — chess and tic-tac-toe seed games with a Stockfish service
(chess later archived).

**Docs** — docs page, `product.md`, refreshed `AGENTS.md`.

### Changed

- Renamed product **Glox → Cudic** (visible strings only; command IDs and
  storage keys unchanged).
- Cache-busted game loads; Studio/editor read the API base correctly on
  production; theme packs moved to `/packs` so `/themes` serves the store.

### Fixed

- `document.write` player, version handshake, cache discipline, asset-only
  guard; XML-invalid comments stripped from thumbnail capture; editor content
  no longer hidden behind the sidebar; OAuth callback flows finished; broken
  fluid.js/gsap references stripped; inline-script comments converted so
  pages parse; Supabase loader made a singleton.

### Commit log (v1.1 → v1.2)

- `8ad08f2` feat: Studio file viewers, IndexedDB auto-save, searchable Kenney library
- `3a5ccd4` chore: archive chess, remove from the main site
- `f36546f` fix: download Stockfish instead of apt, which cannot run on Render
- `1b7f777` feat: chess and tic-tac-toe seed games, Stockfish service
- `351ec10` feat: Kenney CC0 icon library with a Studio insert command
- `f844f15` fix: allow X-Seat through CORS preflight
- `300cfda` style: flatten tag filters and likes into text, not pills
- `a3767ca` feat: findable gallery with tags, trending, likes and play counts
- `b62ff27` feat: docs page, plus quest claim button fix
- `723453d` feat: import Scratch projects into Studio
- `a88f2f0` feat: minimal Baloo OG images plus transitive remix credit
- `aadd145` fix: Studio and editor read API base correctly on production
- `8e659f3` fix: cache-busted game loads plus button base classes
- `c7d8bd3` feat: unremovable remix credit plus single-game embed fix
- `70cda2c` feat: account-bound cloud game saves
- `8eba9c9` feat: single-seat sessions plus Duo-style seed games
- `37be268` chore: ignore local-only noise
- `8f9a871` feat: terminal AI panel in bottom bar, runtimes, pack builder, seed games, legacy scene conversion
- `ec81886` feat: virtual coins, community theme packs with builder and store, pack reports
- `d84b95c` feat: coins ledger plus theme-pack and report schema
- `a272fa1` feat: catalog heroes with sort, gallery cards, denser sidebars, custom accent picker
- `2d0b86d` feat: dark mode by default, collapsed rail with tooltips, page panels, Web Awesome loader
- `923a7c0` feat: rebuild chat on servers, channels, DMs and friends; remove lobbies; strict sign-in
- `e8d147b` docs: add product.md; update AGENTS.md
- `4c0128d` feat: Music Lab at /music; fix accent persistence
- `5958aa9` feat: rebuild login page, Fredoka/Nunito landing fonts, Baloo 2 rail wordmark
- `7a74296` feat: premade AI skills and project file tools in Cudic panel
- `d9492bd` fix: strip XML-invalid comments in thumbnail capture; switch canonical URLs
- `c6a2d3c` fix: refresh session for Your Projects tab; capture canvas bitmaps
- `5842287` feat: redesign landing page as light editorial layout
- `b7363c6` chore: refresh /studio screenshots
- `2949f79` fix: move theme packs to /packs
- `52fd7c5` add share loop: share button, thumbnail endpoint
- `06c86dd` docs: refresh AGENTS.md
- `d3cb2dc` feat: marketing landing page, /login split, SEO foundations
- `7de42e7` feat: project thumbnails, full model catalogs, rail brand animation
- `17b6043` feat: Cudic AI panel, theme packs store, sidebar push-aside, editor context menus, gallery motion
- `5add766` feat: rename product Glox to Cudic
- `ef7c1a5` fix: document.write player, version handshake, cache discipline
- `cde9d8c` feat: per-game comments + publish toggle
- `d90d474` feat: native icon preview toolbar, project-aware preview assembly
- `6c933f0` fix: preview assembly inlines local css/js
- `500c479` feat: build Studio on Vercel, serve /studio
- `0adf1de` fix: gallery Your Projects accepts ?token= URL sessions
- `bbe3be9` feat: studio binary assets end-to-end, games/mine endpoint
- `c690040` feat: owner-only editing
- `fe9f27c` fix: bake game id into card click handler
- `3fb83a0` fix: studio reads login session
- `32fdc2f` feat: studio run/import/markdown fixes, XSS + rate-limit hardening
- `e0520fa` fix: getSupabase always returns promise
- `df98e6c` fix: serve email from profile API
- `800bcf7` feat: generic SMTP fallback
- `77a4ce1` feat: Gmail SMTP fallback
- `76e24c2` feat: Supabase-native verification fallback
- `04cae32` fix: single client-first auth token source
- `bf7a8a4` fix: OAuth failure diagnostics toast
- `dfc4967` fix: handle both OAuth callback flows
- `61468c5` fix: finish GitHub OAuth
- `9ba802c` feat: studio IDE, profile page, auth routing cleanup
- `1d92b7c` Merge branch 'fix-inline-scripts'
- `e35dfd8` feat: Scratch-inspired palette, local route parity
- `af0e112` Merge branch 'fix-inline-scripts'
- `fc38bc9` feat: light-only sunny theme, single-card sidebar
- `3f6c004` chore: redact secrets into gitignored .env
- `90e28fe` chore: redact secrets into gitignored .env
- `c8fb2c7` one line 7.7kb fix
- `7f39547` fix: convert // comments to block comments in minified inline scripts
- `fc1bccb` fix: make Supabase loader singleton + error handling
- `b4b5ad9` fix: strip broken fluid.js/gsap references

---

## v1.1 — 2026-09-18

**Stable Split Sidebar**

A 57-commit push focused on the sidebar, chat, and publishing. The sidebar was
reworked into a split, theme-proof design; chat grew servers, group chats, and
history persistence; a user-ID system and publish modal landed; and the UI was
rebuilt per `design.md` with fluid GSAP motion.

### Added

- Split sidebar into two cards with a gap and rounded corners; top brand as a
  single theme-proof SVG.
- Chat rebuilt on servers — user-owned group chats (max 3), visibility,
  invites, a server page, and a sidebar.
- Chat history persistence (creator toggles persistent vs 24h auto-delete).
- User-ID system (unique numeric ID per user, editable display name, profile
  API).
- Publish modal with thumbnail, description, and credits; gallery shows
  thumbnails.
- Fluid GSAP animations — stagger, hover, sidebar expand, modals, chat.
- Full UI redesign per `design.md` — color tokens, Space Grotesk/Inter fonts,
  signal accent, SVG icons, two-panel auth, empty states, light mode.
- Google site-verification files.
- Nine Circles font for logo branding.

### Changed

- Sidebar made fixed-position overlay; content fills full width; labels hide
  cleanly when collapsed; icons center; widened to 72px.
- Home shows a lobby picker instead of auto-joining Welcome; logged-in users
  auto-join Welcome.
- Public servers join without a code (owner-only persists); guest messages can
  save (nullable user_id); welcome/hello persist by default.

### Fixed

- Brand always visible and high-contrast; GSAP fluid overlays removed; logo
  reverted to clear Space Grotesk; chat font/contrast; server lobbies hidden
  from Active; WebSocket closes on page leave (ghost lobbies); sidebar nav
  preserves URL params; content fills width; both PKCE and implicit OAuth
  flows; stale-CSS cache busts.

### Commit log (v1.0 → v1.1)

- `601791a` feat: split sidebar into 2 cards with gap + rounded corners
- `c4ba9d6` fix: force brand always visible, cache bust v5
- `ed9eef4` fix: brand shows on hover, stays solid white
- `beed8be` fix: force brand visible solid white, cache bust v4
- `6db5659` fix: remove all GSAP fluid overlays and effects
- `b40800a` fix: strip overlays - solid white logo
- `762ef7d` fix: keep brand visible when collapsed, boost contrast
- `88dd964` fix: make brand high-contrast white with black outline
- `fd93695` fix: logo back to clear Space Grotesk
- `f5ad57b` fix: revert headings to Space Grotesk
- `cf4a5f7` feat: logo always white with dark outline
- `ee01e3e` feat: stretch brand area
- `a2e41d7` fix: chat without lobby redirects; add Nine Circles font
- `f58d668` feat: dedicated lobbies panel
- `1b8e92d` fix: cube logo stroke visible when collapsed
- `ee5949b` fix: light mode text contrast, sidebar spacing
- `7cdba98` fix: clearer chat font
- `29a3b26` fix: hide server lobbies from Active; ws closes on page leave
- `aca139b` feat: google verification html file
- `bce3378` feat: google site verification meta tag
- `9f738ea` feat: fluid GSAP animations
- `a355f7b` feat: collapsed Your servers label becomes a divider
- `94f1e47` fix: prevent squish - hide collapsed labels
- `b3f3dd3` fix: remove Home/Editor from sidebar
- `2e3f3ed` fix: keep avatar + servers visible when collapsed
- `73e536c` fix: hide collapsed label so icon centers
- `0fe4972` fix: ensure icons perfectly centered when collapsed
- `93a814d` fix: center icons when collapsed
- `5661bd2` fix: widen collapsed sidebar 60->72px
- `408d591` fix: sidebar auto hover expand, public servers show
- `0e0e4ed` fix: public servers join without code, persist for owners
- `8ff937d` fix: persist welcome/hello by default
- `136f790` feat: servers - user-owned group chats, invites, server page
- `85f2411` feat: chat history persistence
- `ecd42ae` feat: game cards show creator name, avatar, user ID
- `8bcdabf` fix: modal buttons use addEventListener
- `c63542f` fix: Save = quick save, Publish = modal
- `276133a` feat: publish modal with thumbnail, description, credits
- `fd56836` feat: user ID system
- `84b4e62` fix: home shows lobby picker, add logout button
- `702d9ff` chore: cache bust CSS
- `e002964` fix: handle both PKCE and implicit OAuth flows
- `cdb866e` fix: cache bust stale CSS
- `2b17338` fix: editor content hidden behind sidebar
- `5941487` fix: sidebar nav preserves URL params
- `f044169` fix: chat/games fill full width
- `24f5825` feat: logged-in users auto-join Welcome lobby
- `f5cf26a` feat: full UI redesign per design.md
- `630d2b9` fix: sidebar is now fixed-position overlay
- `38b1169` fix: content fills full width
- `0d2a388` fix: sidebar layout - body is flex row
- `b491bdc` fix: hide chat sidebar by default
- `3ea3a58` feat: sidebar navigation + redesign all pages
- `2f3b953` fix: pass access_token from OAuth callback
- `1697c1d` refactor: remove Scripts/Material tabs
- `16c6178` feat: packages system - built-in materials, shaders, scripts
- `b9b6faa` feat: split panel layout system with draggable splitters

---

## v1.0 — 2026-09-16

**Full Editor (pre-panel refactor)**

The initial 40-commit release. Ships the Glox real-time chat product and a
Unity-style game editor with a Three.js 3D viewport, hierarchy, properties,
materials, scripting, save/publish, and a gallery. Auth is Supabase OAuth
with email verification.

### Added

- Initial product: Glox real-time chat lobbies (Vercel/Render split).
- Game editor — Three.js 3D viewport, hierarchy, properties panel, save/publish.
- Material system (Standard/Phong/Lambert/Toon/Custom Shader).
- Right-click context menus everywhere (hierarchy, viewport, file explorer);
  folders in the file tree.
- Undo/redo, file explorer, script attach/delete, console.
- Camera system — Directional/Spot/Ambient/Hemisphere lights,
  Gradient/Starfield/Solid skyboxes, camera preview, frustum visualization,
  play mode locked to scene camera, camera Attach-To dropdown.
- Sandboxed play mode with a `document.write` player and version handshake.
- Gallery page + nav tabs; games table schema + CRUD API.
- Sidebar navigation across all pages; dark/light mode toggle; lobby picker.
- Email verification (Resend + Supabase confirm); Supabase OAuth; persistent
  messages and message history; WebSocket heartbeat.

### Fixed

- Play-mode race condition; iframe srcdoc ordering; transform helper crash;
  inline `onclick` replaced with `addEventListener`; viewport sizing with
  ResizeObserver; context-menu stopPropagation; lobby user dedup; token=
  undefined in URL; CORS headers for verification email.

### Commit log (root → v1.0)

- `54cf2b7` release: pre-panel-refactor snapshot (v1.0)
- `b683e54` feat: play mode locked to scene camera
- `7cd0c3b` fix: clear iframe srcdoc before setting src
- `d68c0d6` fix: play mode race condition
- `6999616` feat: camera frustum visualization, camera preview
- `b1fd696` feat: lights, skyboxes, context menu, file tree
- `974e25d` fix: stopPropagation on contextmenu handlers
- `801701c` fix: restore .panel-tabs CSS
- `92ff35d` feat: right-click context menus, folders
- `aed2a76` feat: undo/redo, file explorer, material system
- `fc465af` fix: remove transform.getHelper() crash
- `6a2de4c` fix: buttons wired via addEventListener
- `5848509` feat: Unity-style editor — Monaco scripting, sandboxed play
- `0a1f26a` fix: brighter scene, visible grid, ground plane
- `e88b45d` feat: Game Editor + Gallery buttons to chat sidebar
- `85bd4c3` fix: add /games and /editor routes to vercel.json
- `37cdb37` feat: game editor + gallery page + nav tabs
- `81313b8` feat: games table schema + CRUD API
- `bdaa83d` fix: deduplicate lobby users + token=undefined
- `818f43e` fix: WebSocket heartbeat to kill ghost lobby connections
- `611b7f7` fix: re-check verification status when tab regains focus
- `7275134` fix: add CORS headers for verification email
- `f170283` fix: make Resend email failure non-blocking
- `21408cb` feat: email verification system
- `25297fd` feat: add 3D canvas background to chat page
- `a06f289` fix: lock card center with position fixed
- `0be681f` Remove tagline, keep panel centered
- `7924e58` Pixel art canvas UI with new color palette
- `454b8ef` Fix lobby count not updating on homepage
- `4409185` Show account created then auto-login after signup
- `36a9b13` Fix WS_URL, OAuth callback, client-side code exchange
- `52c7218` Restyle to clean zinc + blue palette, drop purple slop
- `a7e98ef` Merge login + lobby into single split-layout page
- `937ec13` Redesign login page with split layout and dark theme
- `b7899ae` Add rewrites for login and index pages
- `dd7a3a6` Add real Supabase credentials
- `ad64d03` Add Supabase: OAuth, persistent messages, message history
- `6f29bbc` Set WS_URL to Render backend
- `5cbd8c5` Add Vercel/Render split deployment configs
- `4d06379` Initial commit: Glox real-time chat lobbies
