# Path of Exile 2: Conquerors of Wraeclast — War Map, Tactical Radar, Collector & OBS Overlay

**Date:** 2026-12-17  
**Status:** Draft for Review  
**Repository / Directory:** `poe2-conquerors-war-map`  
**Language:** English (EN)  
**Hosting Target:** Vercel (Web App, API Proxy, OBS Overlay) + GitHub (Public Repo, GitHub Actions 5-min Historical Collector & Discord Webhooks)

---

## 1. Purpose & Success Criteria

Build a complete, zero-cost, open-source community platform for the *Path of Exile 2: Conquerors of Wraeclast* endgame castles API (`https://web.poecdn.com/api/endgame-castles/<league>`).

**Core user outcomes:**
1. Inspect the live faction war across all four official leagues (`Conquerors of Wraeclast`, `SSF Conquerors of Wraeclast`, `HC Conquerors of Wraeclast`, `HC SSF Conquerors of Wraeclast`) on an interactive Atlas map.
2. Identify tactical opportunities (frontline soft targets, vulnerable defenses, strategic chokepoints) via client-side graph analysis.
3. Replay war history via a Timelapse player, contested heatmap, event feed, and leaderboards powered by an automated GitHub Actions collector storing compact data in a dedicated `data` branch.
4. Receive automated Discord Webhook notifications for Blood Moon events, castles under attack, captures, and watched accounts/guilds.
5. Add a transparent, customizable live HUD to OBS / Twitch via `/overlay` and configure it visually via `/overlay/setup`, with full setup instructions in the GitHub `README.md`.
6. Present the entire experience in an authentic *Path of Exile 2: Conquerors of Wraeclast* dark-fantasy aesthetic with bespoke local artwork for the Atlas and the three factions (**Ezomyte**, **Maraketh**, **Karui**).

**Constraints:**
- Official GGG API has no CORS headers (`Access-Control-Allow-Origin` absent) and caches responses for ~5 minutes (`Cache-Control: max-age=299`). All browser traffic must go through a cached server-side proxy (`/api/castles`).
- Total operating cost must be `$0` on Vercel Hobby + GitHub Free tiers, with no external database required.

---

## 2. System Architecture

```text
+-------------------------------------------------------------------+
|  GGG Official API (web.poecdn.com/api/endgame-castles/<league>)   |
|  4 Leagues | ~21 KB JSON | 5-min CDN cache | No CORS              |
+-----------------------+------------------------+------------------+
                        |                        |
       (1 req / 5 min)  |                        | (every 5 min via cron)
                        v                        v
+-------------------------------+    +------------------------------+
|  Vercel (Next.js App Router)  |    |  GitHub Actions Collector    |
|  - /api/castles (CDN 5m cache)|    |  - scripts/collect.ts        |
|  - /api/history (CDN 5m cache)|<---|  - Diffs snapshots (lib/diff)|
|  - / (War Map/Radar/Rankings) |    |  - Commits to `data` branch  |
|  - /overlay (OBS Browser Src) |    |  - Fires Discord Webhooks    |
|  - /overlay/setup (Builder)   |    +------------------------------+
+-------------------------------+
```

### Data Flow & Storage (`data` Branch)
To keep `main` clean of automated commits, `scripts/collect.ts` (run by `.github/workflows/collect.yml` every 5 minutes) writes compact JSON files to a separate orphan `data` branch:

- `data/<league-slug>/latest.json` — Most recent validated snapshot (`meta` + `data`).
- `data/<league-slug>/events.json` — Rolling feed of the latest 500 war events (`capture`, `blood_moon_start`, `blood_moon_end`, `under_attack_start`, `under_attack_end`).
- `data/<league-slug>/timelapse.json` — Compact timestamped frames (`t`, faction totals, and per-castle compact state `[index, factionCode, strengthInt, commanders, flagsMask]`), capped to the latest 720 frames (~2.5 days at 5-min intervals or downsampled hourly for older frames) to keep payload under ~250 KB.
- `data/<league-slug>/stats.json` — Pre-computed `heatmap` (capture count per castle index), `topConquerors` (historical capture count per account), and `factionTimeline` (timestamped faction territory counts).

When `data` branch does not yet exist or is unreachable (for example during initial local dev before the first workflow run), `/api/history` gracefully returns an empty-but-valid history structure seeded with the current live snapshot so the UI, Timeline chart, and Longest Held leaderboard work immediately on day 1.

---

## 3. Domain Modules & Boundaries

All core logic lives in small, focused, unit-tested TypeScript modules under `src/lib/`:

| Module | Responsibility | External Dependencies |
|---|---|---|
| `src/lib/leagues.ts` | Official league registry (`slug`, `apiName`, `shortLabel`), URL encoding, and strict allowlist validation. | None |
| `src/lib/types.ts` | Canonical TypeScript interfaces for raw GGG payload, normalized `Castle`, `WarSnapshot`, `WarEvent`, `TimelapseFrame`, `HistoryBundle`, and `OverlayConfig`. | None |
| `src/lib/poe-api.ts` | Fetches and validates GGG API JSON, normalizes `flags` (`bloodMoon`, `underAttack`, plus raw keys), clamps `relative_strength`, and computes faction summary counts. | `fetch` |
| `src/lib/tactics.ts` | Pure graph analysis: frontline edge detection, vulnerability scoring for **Soft Targets** & **Vulnerable Defenses**, Tarjan articulation points & betweenness centrality for **Strategic Chokepoints**, and **Longest Held** / **Account Holdings** rankings. | None |
| `src/lib/diff.ts` | Compares previous and next `WarSnapshot`, emits deterministic `WarEvent[]`, updates `heatmap` & `topConquerors`, and encodes/decodes compact `TimelapseFrame` entries. | None |
| `src/lib/discord.ts` | Filters `WarEvent[]` by league/event-type/watched-accounts, builds Discord embed payloads with faction colors and deep-links (`/?league=...&castle=...`), and posts to webhook with rate-limit batching (max 10 embeds/message). | `fetch` |
| `src/lib/overlay.ts` | Parses, validates, and serializes `/overlay` query parameters (`league`, `layout`, `faction`, `account`, `opacity`, `scale`, `refresh`) with safe defaults. | None |
| `src/lib/history.ts` | Fetches pre-computed history JSON from `GITHUB_DATA_RAW_BASE` (defaulting to configured repo `data` branch) or local `data/` directory in dev, with graceful empty fallback. | `fetch` / `fs` |

---

## 4. API Routes (Vercel Next.js App Router)

### `GET /api/castles?league=<slug>`
- Validates `league` against `LEAGUES` allowlist (defaults to `conquerors`). Returns `400` on unknown slug.
- Fetches GGG endpoint with 8s timeout and User-Agent header.
- Returns `{ snapshot, summary, stale: false }` with headers:
  `Cache-Control: public, s-maxage=300, stale-while-revalidate=60`
- On GGG failure/timeout, attempts fallback to `data/<slug>/latest.json` and returns `{ snapshot, summary, stale: true, error }`, or `502` JSON error if no fallback exists.

### `GET /api/history?league=<slug>`
- Validates `league` against allowlist.
- Loads `events.json`, `timelapse.json`, and `stats.json` from `lib/history.ts`.
- Returns `{ league, events, timelapse, stats, hasHistory }` with `Cache-Control: public, s-maxage=300, stale-while-revalidate=120`.

---

## 5. User Interface & Visual Design

### Theme & Local Artwork (`public/images/`)
Authentic *Path of Exile 2: Conquerors of Wraeclast* dark-fantasy War Room palette:
- **Surfaces:** Obsidian `#0a0b0e`, Deep Iron `#12141a`, Forged Slate `#191c24`, Brass/Gold accent `#c89b3c`, Blood Moon Crimson `#dc2626`.
- **Faction Identity:**
  - **Ezomyte** (*River Keep*): Glacial Steel Blue `#4ea8de` / Silver
  - **Maraketh** (*Desert Rampart*): Burnished Amber Gold `#e09f3e` / Sand
  - **Karui** (*Island Stronghold*): Volcanic Crimson `#d64545` / Carved Jade `#2a9d8f`
- **Typography:** `Cinzel` (display headers & faction titles), `Inter` (UI), `JetBrains Mono` (coordinates, timestamps, counts).
- **Generated Local Assets (`public/images/`):**
  - `atlas-bg.png` — Dark obsidian-and-parchment Wraeclast war table backdrop texture.
  - `crest-ezomyte.png` — Ezomyte River Keep silver/steel fortress emblem.
  - `crest-maraketh.png` — Maraketh Desert Rampart gold/sand citadel emblem.
  - `crest-karui.png` — Karui Island Stronghold obsidian/crimson/jade crest.
  - `hero-banner.png` — Wide *Conquerors of Wraeclast* atmospheric war banner for README & header backdrop.

### Main Application (`/`)
1. **War Room Header:**
   - Brand crest + title (*Conquerors of Wraeclast — Atlas War Map*), 4-league switcher, proportional 3-faction domination bar with faction crests and castle counts, active alert badges (Blood Moon / Under Attack counts), next-refresh countdown, and direct button to **OBS Overlay Setup**.
2. **Tab 1 — Live War Map:**
   - Interactive SVG War Map with smooth wheel-zoom, drag-pan, reset/fit controls, and deep-link support (`?league=conquerors&castle=42`).
   - Renders all castles at `(block_x, block_y)` with adjacency edges (`adjacent_castle_indices`). Frontline edges (connecting different factions) render with a bright contested highlight.
   - Layer switcher: **Factions**, **Strength**, **Commanders**, **Contested Heatmap**.
   - Filter bar: search by `account`, castle `#index`, or `(x, y)` coordinates; quick toggles for faction filter, frontline-only, and active flags.
   - Castle Inspector Drawer: displays faction artwork crest, owner `account`, time held since `captured`, `relative_strength` meter, `commanders`, active flags, tactical role (Frontline / Interior / Chokepoint), and clickable adjacent castles that pan & focus the map.
3. **Tab 2 — Tactical Radar:**
   - Perspective faction selector (`Ezomyte`, `Maraketh`, `Karui`).
   - Three structured tactical boards powered by `lib/tactics.ts`:
     - **Priority Soft Targets:** enemy frontline castles adjacent to the selected faction, ranked by lowest vulnerability resistance (`relative_strength` + normalized `commanders`).
     - **Vulnerable Defenses:** friendly frontline castles most exposed to enemy neighbors with low defense.
     - **Strategic Chokepoints:** graph articulation points and top betweenness-centrality castles whose loss severs faction territory.
   - Clicking any row jumps straight to that castle on the Live War Map.
4. **Tab 3 — Timeline & Rankings:**
   - **War Timelapse:** interactive scrubber + Play/Pause + speed selector (`1x`, `4x`, `10x`) replaying historical frames on the map alongside a stacked faction-dominance timeline chart.
   - **Live Event Feed:** chronological stream of captures, Blood Moon surges, and sieges (with clear empty-state message until the first collector diff is recorded).
   - **Leaderboards:**
     - *Longest Held Castles* (derived directly from live `captured` timestamps — populated immediately on day 1).
     - *Top Accounts by Current Holdings* (live count of castles & total commanders per account — populated immediately on day 1).
     - *Most Contested Castles* & *Top Historical Conquerors* (populated from `stats.json`).

---

## 6. OBS / Twitch Overlay (`/overlay` & `/overlay/setup`)

### `/overlay` (OBS Browser Source)
- Strictly transparent background (`background: transparent`), no scrollbars, no header/footer chrome, auto-refreshes every 5 minutes via `/api/castles`.
- Supports three layouts via `?layout=`:
  - `compact-bar` (recommended OBS size `560x96`): sleek dark-gold PoE2 faction dominance bar + counts + Blood Moon / Under Attack alert pills.
  - `mini-map` (recommended OBS size `360x360`): live glowing faction territory node map + mini faction score header.
  - `full-hud` (recommended OBS size `420x260`): faction crests + scores + mini-map + optional watched streamer `account` castle tracker.
- Query params: `league`, `layout`, `faction`, `account`, `opacity` (`0.2`–`1`), `scale` (`0.75`–`1.5`).

### `/overlay/setup` (Interactive Builder)
- Split-screen live preview (over a toggleable dark/checkerboard/gameplay-sim backdrop) + form controls for every parameter.
- Generates exact OBS Browser Source URL with one-click copy, displays recommended width/height per layout, and shows 3-step OBS setup instructions.

---

## 7. Collector & Discord Alerts

- **Script:** `scripts/collect.ts` (runnable via `npm run collect` locally and via `.github/workflows/collect.yml` every 5 minutes).
- **Environment variables (all optional for local/fork flexibility):**
  - `DISCORD_WEBHOOK_URL` — Enables Discord embed notifications.
  - `DISCORD_LEAGUES` — Comma-separated league slugs to notify (default: `conquerors`).
  - `DISCORD_EVENTS` — Comma-separated event types (default: `blood_moon_start,under_attack_start,capture`).
  - `DISCORD_WATCH_ACCOUNTS` — Optional comma-separated account names/tags to highlight or filter for personal/guild alerts.
  - `PUBLIC_APP_URL` — Base URL of the deployed Vercel site for clickable castle links in Discord embeds.
- **Workflow safety:** `.github/workflows/collect.yml` uses `concurrency` locking so overlapping runs never corrupt `data`, creates the orphan `data` branch automatically on first run if absent, and only commits when snapshot/event files actually changed.

---

## 8. Error Handling & Testing Strategy

- **Unit Tests (Vitest):**
  - `src/lib/__tests__/leagues.test.ts` — Allowlist validation & URL generation.
  - `src/lib/__tests__/poe-api.test.ts` — Payload normalization, unknown/malformed field resilience, flag parsing (both object keys and boolean/truthy values).
  - `src/lib/__tests__/tactics.test.ts` — Frontline detection, soft-target scoring, vulnerable defense ranking, Tarjan articulation points & chokepoint detection on synthetic graphs.
  - `src/lib/__tests__/diff.test.ts` — Capture detection, Blood Moon / Under Attack transitions, timelapse compact frame encode/decode round-trip, rolling cap & heatmap accumulation.
  - `src/lib/__tests__/discord.test.ts` — Event filtering (league/type/watched account), embed payload formatting, batch splitting (>10 embeds).
  - `src/lib/__tests__/overlay.test.ts` — Query param parsing, clamping, invalid value fallback, URL serialization.
- **Verification before completion:**
  - `npm test` (all Vitest suites green)
  - `npm run lint` (zero errors)
  - `npm run build` (clean Next.js production build)
  - Live local server check verifying `/api/castles`, `/`, `/overlay`, and `/overlay/setup` render properly against real GGG API data.
