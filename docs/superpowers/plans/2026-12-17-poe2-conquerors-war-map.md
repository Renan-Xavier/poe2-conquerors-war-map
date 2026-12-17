# PoE2 Conquerors of Wraeclast War Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a zero-cost, open-source Next.js web application, OBS/Twitch overlay, GitHub Actions historical collector, and Discord alert engine for the *Path of Exile 2: Conquerors of Wraeclast* endgame castles API.

**Architecture:** Next.js App Router deployed on Vercel serves the live War Map, Tactical Radar, Timeline/Rankings, transparent `/overlay` + `/overlay/setup`, and 5-minute CDN-cached `/api/castles` & `/api/history` routes. A scheduled GitHub Actions workflow (`scripts/collect.ts`) polls all four leagues every 5 minutes, computes diffs/timelapse/stats into an orphan `data` branch, and dispatches optional Discord webhook embeds.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Vitest, Lucide React, Node 24 (`tsx` for scripts), Vercel, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-17-poe2-conquerors-war-map-design.md`

## Global Constraints

- UI copy, overlay text, code comments, and `README.md` must be **English (EN) only**.
- Support all 4 official leagues via strict allowlist: `Conquerors of Wraeclast` (`conquerors`), `SSF Conquerors of Wraeclast` (`ssf`), `HC Conquerors of Wraeclast` (`hc`), `HC SSF Conquerors of Wraeclast` (`hc-ssf`).
- All browser requests must go through `/api/castles` or `/api/history` with `Cache-Control: public, s-maxage=300, stale-while-revalidate=60` (GGG API has no CORS headers and caches for ~5 min).
- Zero external paid services or databases required; local generated artwork lives in `public/images/`.
- All unit tests run via `npm test` (Vitest); production verification requires `npm test`, `npm run lint`, and `npm run build` passing cleanly.

## Review Focus

1. **Malformed/unknown GGG payload fields** (unexpected faction string, `flags` as `null` or snake_case/camelCase keys like `blood_moon`/`under_attack`) must normalize safely without throwing — pinned in Task 2.
2. **Disconnected graphs & dangling `adjacent_castle_indices`** (small leagues like `hc-ssf` with 9 castles or neighbor indices missing from `data`) must not crash Tarjan articulation points or produce `NaN` vulnerability scores — pinned in Task 3.
3. **Day-1 initial collection (`prevSnapshot === null`) & missing `data` branch** must seed baseline without emitting 99 fake capture events and return valid `hasHistory: false` fallback — pinned in Tasks 4 and 6.
4. **Discord webhook limits & filtering** (>10 events in one tick must batch into chunks of at most 10 embeds; unset webhook or zero matched events must make zero `fetch` calls) — pinned in Task 5.
5. **Hostile or out-of-range `/overlay` query params** (`opacity=99`, `scale=-2`, unknown `layout`/`league`) must clamp safely and fall back to allowlisted defaults — pinned in Task 6.

---

### Task 1: Project Scaffold, Config & League Registry

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `eslint.config.mjs`, `.gitignore`, `vercel.json`
- Create: `src/lib/types.ts`
- Create: `src/lib/leagues.ts`
- Test: `src/lib/__tests__/leagues.test.ts`

**Interfaces:**
- Consumes: none
- Produces:
  - `src/lib/types.ts`: `Faction` (`"Ezomyte" | "Maraketh" | "Karui" | "Unknown"`), `LeagueSlug` (`"conquerors" | "ssf" | "hc" | "hc-ssf"`), `LeagueDef`, `CastleFlags`, `Castle`, `FactionCounts`, `WarSummary`, `WarSnapshot`, `WarEventType`, `WarEvent`, `CompactCastleTuple`, `TimelapseFrame`, `HistoryStats`, `HistoryBundle`, `OverlayLayout`, `OverlayConfig`
  - `src/lib/leagues.ts`: `LEAGUES: readonly LeagueDef[]`, `DEFAULT_LEAGUE_SLUG: LeagueSlug`, `resolveLeague(slug?: string | null): LeagueDef | null`, `getLeagueOrDefault(slug?: string | null): LeagueDef`, `buildGggCastlesUrl(league: LeagueDef): string`

- [ ] **Step 1: Scaffold Next.js + TypeScript + Tailwind v4 + Vitest config files and install dependencies**

Create `package.json` with scripts `dev`, `build`, `start`, `lint`, `test` (`vitest run`), `collect` (`tsx scripts/collect.ts`), plus `next`, `react`, `react-dom`, `lucide-react`, and devDependencies `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/postcss`, `vitest`, `tsx`, `eslint`, `eslint-config-next`. Run `npm install`.

- [ ] **Step 2: Create `src/lib/types.ts` with all canonical domain interfaces**

Define exact types matching spec sections 2–6.

- [ ] **Step 3: Write failing test `src/lib/__tests__/leagues.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { buildGggCastlesUrl, getLeagueOrDefault, LEAGUES, resolveLeague } from "../leagues";

describe("leagues registry", () => {
  it("exposes all four official Conquerors leagues", () => {
    expect(LEAGUES.map((l) => l.slug)).toEqual(["conquerors", "ssf", "hc", "hc-ssf"]);
  });

  it("returns null for unknown or path-traversal slugs", () => {
    expect(resolveLeague("../etc")).toBeNull();
    expect(resolveLeague("standard")).toBeNull();
    expect(getLeagueOrDefault("unknown").slug).toBe("conquerors");
  });

  it("builds properly encoded GGG CDN URLs", () => {
    const hcSsf = resolveLeague("hc-ssf")!;
    expect(buildGggCastlesUrl(hcSsf)).toBe(
      "https://web.poecdn.com/api/endgame-castles/HC%20SSF%20Conquerors%20of%20Wraeclast"
    );
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/leagues.test.ts`
Expected: FAIL because `../leagues` does not exist.

- [ ] **Step 5: Implement `src/lib/leagues.ts`**

Implement `LEAGUES`, `DEFAULT_LEAGUE_SLUG = "conquerors"`, `resolveLeague`, `getLeagueOrDefault`, and `buildGggCastlesUrl`.

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run src/lib/__tests__/leagues.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json next.config.ts postcss.config.mjs vitest.config.ts eslint.config.mjs .gitignore vercel.json src/lib/types.ts src/lib/leagues.ts src/lib/__tests__/leagues.test.ts
git commit -m "feat: scaffold Next.js app, core types, and league registry"
```

---

### Task 2: GGG API Client, Normalization & Summary

**Files:**
- Create: `src/lib/poe-api.ts`
- Test: `src/lib/__tests__/poe-api.test.ts`

**Interfaces:**
- Consumes: `LeagueDef`, `Castle`, `CastleFlags`, `Faction`, `WarSnapshot`, `WarSummary` from `src/lib/types.ts`; `buildGggCastlesUrl` from `src/lib/leagues.ts`
- Produces:
  - `normalizeFlags(rawFlags: unknown): CastleFlags`
  - `normalizeFaction(raw: unknown): Faction`
  - `parseRawCastlesPayload(raw: unknown, league: LeagueDef): WarSnapshot`
  - `summarizeSnapshot(snapshot: WarSnapshot): WarSummary`
  - `fetchLiveCastles(league: LeagueDef, fetchImpl?: typeof fetch): Promise<{ snapshot: WarSnapshot; summary: WarSummary }>`

- [ ] **Step 1: Write failing test `src/lib/__tests__/poe-api.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { resolveLeague } from "../leagues";
import { normalizeFlags, parseRawCastlesPayload, summarizeSnapshot } from "../poe-api";

describe("poe-api normalization", () => {
  const league = resolveLeague("conquerors")!;

  it("normalizes snake_case and camelCase flag variants and null flags safely", () => {
    expect(normalizeFlags(null)).toEqual({ bloodMoon: false, underAttack: false, rawKeys: [] });
    expect(normalizeFlags({ blood_moon: true, under_attack: 1 })).toEqual({
      bloodMoon: true,
      underAttack: true,
      rawKeys: ["blood_moon", "under_attack"],
    });
    expect(normalizeFlags({ bloodMoon: true, custom_event: true })).toEqual({
      bloodMoon: true,
      underAttack: false,
      rawKeys: ["bloodMoon", "custom_event"],
    });
  });

  it("handles unknown factions, clamps strength, and computes faction summary", () => {
    const snap = parseRawCastlesPayload(
      {
        meta: { last_update: "2026-12-17T03:00:00Z" },
        data: [
          {
            index: 0,
            block_x: -2,
            block_y: 12,
            captured: "2026-12-14T12:00:00Z",
            faction: "Ezomyte",
            account: "Hero#1234",
            relative_strength: 1.4,
            commanders: 24,
            adjacent_castle_indices: [1],
            flags: { blood_moon: true },
          },
          {
            index: 1,
            block_x: 3,
            block_y: 5,
            captured: "2026-12-15T12:00:00Z",
            faction: "VaalMystery",
            account: "Rogue#9999",
            relative_strength: -0.2,
            commanders: -5,
            adjacent_castle_indices: [0],
            flags: {},
          },
        ],
      },
      league
    );
    expect(snap.castles[0].relativeStrength).toBe(1);
    expect(snap.castles[0].flags.bloodMoon).toBe(true);
    expect(snap.castles[1].faction).toBe("Unknown");
    expect(snap.castles[1].relativeStrength).toBe(0);
    expect(snap.castles[1].commanders).toBe(0);

    const summary = summarizeSnapshot(snap);
    expect(summary.totalCastles).toBe(2);
    expect(summary.counts.Ezomyte).toBe(1);
    expect(summary.counts.Unknown).toBe(1);
    expect(summary.bloodMoonCount).toBe(1);
    expect(summary.underAttackCount).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/poe-api.test.ts`
Expected: FAIL because `../poe-api` does not exist.

- [ ] **Step 3: Implement `src/lib/poe-api.ts`**

Validate payload structure (`Array.isArray(raw.data)`), normalize faction against `"Ezomyte" | "Maraketh" | "Karui"` else `"Unknown"`, detect blood moon (`blood_moon`, `bloodMoon`, `bloodmoon`) and under attack (`under_attack`, `underAttack`, `underattack`, `attacked`) truthy keys, clamp `relative_strength` to `[0, 1]`, floor negative `commanders` to `0`, and fetch with an 8s `AbortSignal.timeout(8000)` + descriptive `User-Agent`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/__tests__/poe-api.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/poe-api.ts src/lib/__tests__/poe-api.test.ts
git commit -m "feat: add GGG castles API client and payload normalizer"
```

---

### Task 3: Graph & Tactical Radar Engine

**Files:**
- Create: `src/lib/tactics.ts`
- Test: `src/lib/__tests__/tactics.test.ts`

**Interfaces:**
- Consumes: `Castle`, `Faction` from `src/lib/types.ts`
- Produces:
  - `EdgeInfo` (`{ from: number; to: number; contested: boolean }`)
  - `TacticalTarget` (`{ castle: Castle; adjacentFriendlyCount: number; adjacentEnemyCount: number; vulnerabilityScore: number }`)
  - `ChokepointInfo` (`{ castle: Castle; isArticulation: boolean; betweenness: number; degree: number; factionCut: boolean }`)
  - `AccountHolding` (`{ account: string; faction: Faction; castles: number; totalCommanders: number; avgStrength: number; castleIndices: number[] }`)
  - `buildUniqueEdges(castles: Castle[]): EdgeInfo[]`
  - `getFrontlineIndices(castles: Castle[]): Set<number>`
  - `computeSoftTargets(castles: Castle[], perspective: Faction): TacticalTarget[]`
  - `computeVulnerableDefenses(castles: Castle[], perspective: Faction): TacticalTarget[]`
  - `computeChokepoints(castles: Castle[], perspective?: Faction): ChokepointInfo[]`
  - `computeLongestHeld(castles: Castle[], nowMs?: number): Array<{ castle: Castle; heldMs: number }>`
  - `computeAccountHoldings(castles: Castle[]): AccountHolding[]`

- [ ] **Step 1: Write failing test `src/lib/__tests__/tactics.test.ts`**

Test:
1. Frontline & soft targets: bridge graph `0(Ezomyte) -- 1(Maraketh, str 0.1, cmd 2) -- 2(Maraketh, str 0.9, cmd 100)` + `0 -- 3(Karui, str 0.8, cmd 50)`: from Ezomyte perspective, castle `1` ranks ahead of `3` as top soft target, and `2` is excluded (not adjacent to Ezomyte).
2. Articulation points / chokepoints on a barbell graph `0-1-2-3-4` where `2` is the bridge node: `computeChokepoints` marks `2` with `isArticulation: true` and highest `betweenness`.
3. Disconnected graph with a dangling neighbor index (`adjacentIndices: [999]`): must ignore `999`, return finite scores (no `NaN`), and compute `computeLongestHeld` + `computeAccountHoldings` accurately.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/tactics.test.ts`
Expected: FAIL because `../tactics` does not exist.

- [ ] **Step 3: Implement `src/lib/tactics.ts`**

Build index map `Map<number, Castle>`, filter adjacency lists to existing castle indices only, implement Brandes' unweighted betweenness centrality + Tarjan's articulation points (handling disconnected components), vulnerability score formula combining `(1 - relativeStrength) * 0.65 + (1 - normalizedCommanders) * 0.35 + enemyNeighborBonus`, and leaderboard sorters.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/__tests__/tactics.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/tactics.ts src/lib/__tests__/tactics.test.ts
git commit -m "feat: add graph analysis and tactical radar engine"
```

---

### Task 4: Historical Diff Engine, Timelapse Codec & Stats

**Files:**
- Create: `src/lib/diff.ts`
- Test: `src/lib/__tests__/diff.test.ts`

**Interfaces:**
- Consumes: `WarSnapshot`, `WarEvent`, `TimelapseFrame`, `HistoryStats`, `Faction` from `src/lib/types.ts`
- Produces:
  - `MAX_EVENTS = 500`, `MAX_TIMELAPSE_FRAMES = 720`
  - `diffSnapshots(prev: WarSnapshot | null, next: WarSnapshot): WarEvent[]`
  - `encodeTimelapseFrame(snapshot: WarSnapshot): TimelapseFrame`
  - `decodeTimelapseFrame(frame: TimelapseFrame): Array<{ index: number; faction: Faction; relativeStrength: number; commanders: number; bloodMoon: boolean; underAttack: boolean }>`
  - `updateHistoryState(current: { events: WarEvent[]; timelapse: TimelapseFrame[]; stats: HistoryStats }, prevSnapshot: WarSnapshot | null, nextSnapshot: WarSnapshot): { events: WarEvent[]; timelapse: TimelapseFrame[]; stats: HistoryStats; newEvents: WarEvent[]; changed: boolean }`
  - `createEmptyStats(): HistoryStats`

- [ ] **Step 1: Write failing test `src/lib/__tests__/diff.test.ts`**

Test:
1. `diffSnapshots(null, next)` returns `[]` (no fake capture storm on Day 1) while `updateHistoryState` still records the initial timelapse frame and `factionTimeline` point (`changed: true`).
2. `diffSnapshots(prev, next)` detects: faction capture (`capture`), same-faction owner change (`capture`), Blood Moon start/end, Under Attack start/end.
3. `encodeTimelapseFrame` -> `decodeTimelapseFrame` round-trip preserves faction, strength (2-decimal integer scaling `0..100`), commanders, and both flag bits (`bloodMoon = 1`, `underAttack = 2`).
4. `updateHistoryState` increments `stats.heatmap[index]` and `stats.topConquerors[account]` on captures and enforces `MAX_EVENTS` / `MAX_TIMELAPSE_FRAMES` rolling caps.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/diff.test.ts`
Expected: FAIL because `../diff` does not exist.

- [ ] **Step 3: Implement `src/lib/diff.ts`**

Use faction codes `0=Ezomyte, 1=Maraketh, 2=Karui, 3=Unknown` and bitmask `bloodMoon=1, underAttack=2` for compact timelapse storage. Only append a new timelapse frame when `next.lastUpdate !== lastFrame.t`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/__tests__/diff.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/diff.ts src/lib/__tests__/diff.test.ts
git commit -m "feat: add snapshot diffing, timelapse codec, and history aggregator"
```

---

### Task 5: Discord Alert Engine, History Loader & GitHub Actions Collector

**Files:**
- Create: `src/lib/discord.ts`
- Create: `src/lib/history.ts`
- Create: `scripts/collect.ts`
- Create: `.github/workflows/collect.yml`
- Test: `src/lib/__tests__/discord.test.ts`

**Interfaces:**
- Consumes: `WarEvent`, `LeagueSlug`, `HistoryBundle`, `WarSnapshot` from `src/lib/types.ts`; `LEAGUES` from `src/lib/leagues.ts`; `fetchLiveCastles` from `src/lib/poe-api.ts`; `updateHistoryState`, `createEmptyStats` from `src/lib/diff.ts`
- Produces:
  - `src/lib/discord.ts`: `DiscordConfig`, `filterDiscordEvents(events: WarEvent[], config: DiscordConfig): WarEvent[]`, `buildDiscordEmbeds(events: WarEvent[], publicAppUrl?: string): DiscordEmbed[]`, `sendDiscordAlerts(events: WarEvent[], config: DiscordConfig, fetchImpl?: typeof fetch): Promise<{ sentBatches: number; sentEvents: number }>`
  - `src/lib/history.ts`: `loadLeagueHistory(slug: LeagueSlug): Promise<HistoryBundle>`, `loadFallbackLatestSnapshot(slug: LeagueSlug): Promise<WarSnapshot | null>`
  - `scripts/collect.ts`: CLI script updating `data/<slug>/{latest,events,timelapse,stats}.json` for all 4 leagues and sending Discord alerts when `DISCORD_WEBHOOK_URL` is configured.

- [ ] **Step 1: Write failing test `src/lib/__tests__/discord.test.ts`**

Test:
1. Filters events by `leagues`, `eventTypes`, and optional case-insensitive `watchAccounts` (matching either `account` or `previousAccount`).
2. Builds embeds with faction-specific decimal color codes (`Ezomyte=0x4ea8de`, `Maraketh=0xe09f3e`, `Karui=0xd64545`, Blood Moon override `0xdc2626`) and clickable `url` when `publicAppUrl` is set.
3. Splits 23 events into 3 POST calls (`10`, `10`, `3` embeds) and makes 0 `fetch` calls when `webhookUrl` is empty or filtered events are empty.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/discord.test.ts`
Expected: FAIL because `../discord` does not exist.

- [ ] **Step 3: Implement `src/lib/discord.ts`, `src/lib/history.ts`, `scripts/collect.ts`, and `.github/workflows/collect.yml`**

In `.github/workflows/collect.yml`:
- Schedule `*/5 * * * *` + `workflow_dispatch`.
- `concurrency: { group: collect-war-data, cancel-in-progress: false }`.
- Check out `main`, fetch or create orphan `data` branch in a `./data` worktree, run `npm ci` + `npm run collect`, and commit/push only if `git status --porcelain` inside `./data` is non-empty.
- Pass optional `secrets.DISCORD_WEBHOOK_URL`, `vars.DISCORD_LEAGUES`, `vars.DISCORD_EVENTS`, `vars.DISCORD_WATCH_ACCOUNTS`, `vars.PUBLIC_APP_URL`.

- [ ] **Step 4: Run test to verify it passes and smoke-test `npm run collect` locally (into a gitignored temp dir)**

Run: `npx vitest run src/lib/__tests__/discord.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/discord.ts src/lib/history.ts scripts/collect.ts .github/workflows/collect.yml src/lib/__tests__/discord.test.ts
git commit -m "feat: add Discord webhook alerts, history loader, and Actions collector"
```

---

### Task 6: Overlay Config Serializer & Next.js API Routes

**Files:**
- Create: `src/lib/overlay.ts`
- Create: `src/app/api/castles/route.ts`
- Create: `src/app/api/history/route.ts`
- Test: `src/lib/__tests__/overlay.test.ts`

**Interfaces:**
- Consumes: `OverlayConfig`, `OverlayLayout`, `Faction` from `src/lib/types.ts`; `resolveLeague`, `getLeagueOrDefault` from `src/lib/leagues.ts`; `fetchLiveCastles`, `summarizeSnapshot` from `src/lib/poe-api.ts`; `loadLeagueHistory`, `loadFallbackLatestSnapshot` from `src/lib/history.ts`
- Produces:
  - `src/lib/overlay.ts`: `OVERLAY_LAYOUTS`, `LAYOUT_DIMENSIONS`, `DEFAULT_OVERLAY_CONFIG`, `parseOverlayConfig(params: Record<string, string | string[] | undefined>): OverlayConfig`, `buildOverlayPath(config: OverlayConfig): string`
  - `GET /api/castles?league=<slug>` -> JSON `{ snapshot, summary, stale, error? }` with `Cache-Control: public, s-maxage=300, stale-while-revalidate=60`
  - `GET /api/history?league=<slug>` -> JSON `HistoryBundle` with `Cache-Control: public, s-maxage=300, stale-while-revalidate=120`

- [ ] **Step 1: Write failing test `src/lib/__tests__/overlay.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { buildOverlayPath, parseOverlayConfig } from "../overlay";

describe("overlay config", () => {
  it("clamps out-of-range numbers and rejects invalid layouts/leagues", () => {
    const cfg = parseOverlayConfig({
      league: "../etc",
      layout: "xss",
      faction: "Invalid",
      opacity: "99",
      scale: "-2",
      account: "  Exile#1234  ",
    });
    expect(cfg).toEqual({
      league: "conquerors",
      layout: "compact-bar",
      faction: null,
      account: "Exile#1234",
      opacity: 1,
      scale: 0.75,
    });
  });

  it("round-trips valid config through URL query params", () => {
    const original = parseOverlayConfig({
      league: "hc-ssf",
      layout: "full-hud",
      faction: "Karui",
      account: "Streamer#7777",
      opacity: "0.85",
      scale: "1.2",
    });
    const path = buildOverlayPath(original);
    const search = Object.fromEntries(new URLSearchParams(path.split("?")[1]));
    expect(parseOverlayConfig(search)).toEqual(original);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/overlay.test.ts`
Expected: FAIL because `../overlay` does not exist.

- [ ] **Step 3: Implement `src/lib/overlay.ts`, `src/app/api/castles/route.ts`, and `src/app/api/history/route.ts`**

Validate `?league=` strictly against `resolveLeague` (return HTTP 400 when an explicit invalid slug is passed; default to `"conquerors"` when omitted). On GGG error in `/api/castles`, attempt `loadFallbackLatestSnapshot` before returning 502.

- [ ] **Step 4: Run all unit tests**

Run: `npm test`
Expected: All 5 test suites PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/overlay.ts src/app/api/castles/route.ts src/app/api/history/route.ts src/lib/__tests__/overlay.test.ts
git commit -m "feat: add overlay config parser and cached castles/history API routes"
```

---

### Task 7: Bespoke *Conquerors of Wraeclast* Artwork & Dark-Fantasy Shell

**Files:**
- Create: `public/images/hero-banner.png`, `public/images/crest-ezomyte.png`, `public/images/crest-maraketh.png`, `public/images/crest-karui.png`, `public/images/atlas-bg.png`
- Create: `src/lib/theme.ts`
- Create: `src/app/layout.tsx`, `src/app/globals.css`
- Create: `src/components/WarHeader.tsx`

**Interfaces:**
- Consumes: `Faction`, `LeagueSlug`, `WarSummary` from `src/lib/types.ts`; `LEAGUES` from `src/lib/leagues.ts`
- Produces:
  - `src/lib/theme.ts`: `FACTION_THEME` (colors, crest path, stronghold subtitle, Tailwind utility classes per faction)
  - `WarHeader` component displaying Conquerors of Wraeclast hero banner, league switcher, 3-faction domination bar with crests, active Blood Moon / Under Attack badges, refresh countdown, and `/overlay/setup` link.

- [ ] **Step 1: Generate bespoke *Conquerors of Wraeclast* artwork using `image-generator` and copy into `public/images/`**

Generate dark-fantasy PoE2-inspired assets (no text baked into crests/textures so UI remains crisp):
1. `hero-banner.png` (wide grimdark fantasy fortress siege over an ancient Atlas map, obsidian stone and burnished gold accents).
2. `crest-ezomyte.png` (Ezomyte River Keep heraldic silver-steel & glacial blue shield emblem on dark transparent-friendly obsidian background).
3. `crest-maraketh.png` (Maraketh Desert Rampart burnished gold & bronze spear/sun-arch emblem on dark obsidian background).
4. `crest-karui.png` (Karui Island Stronghold carved crimson obsidian & glowing jade tribal fortress emblem on dark obsidian background).
5. `atlas-bg.png` (subtle dark obsidian ancient cartography parchment texture for war table background).

- [ ] **Step 2: Create `src/lib/theme.ts`, `src/app/globals.css`, `src/app/layout.tsx`, and `src/components/WarHeader.tsx`**

Load `Cinzel`, `Inter`, and `JetBrains_Mono` via `next/font/google`, configure CSS variables (`--bg-obsidian`, `--accent-gold`, faction colors, Blood Moon pulse animation), and support transparent body override for `/overlay`.

- [ ] **Step 3: Verify TypeScript compiles cleanly**

Run: `npx tsc --noEmit`
Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add public/images src/lib/theme.ts src/app/layout.tsx src/app/globals.css src/components/WarHeader.tsx
git commit -m "feat: add Conquerors of Wraeclast artwork, theme, and war room header"
```

---

### Task 8: Interactive Live War Map & Castle Inspector

**Files:**
- Create: `src/components/WarMapCanvas.tsx`
- Create: `src/components/CastleInspector.tsx`
- Create: `src/components/WarDashboard.tsx`
- Create: `src/app/page.tsx`

**Interfaces:**
- Consumes: `Castle`, `Faction`, `LeagueSlug`, `WarSnapshot`, `WarSummary`, `HistoryBundle` from `src/lib/types.ts`; `buildUniqueEdges`, `getFrontlineIndices`, `computeChokepoints` from `src/lib/tactics.ts`; `FACTION_THEME` from `src/lib/theme.ts`; `WarHeader` from `src/components/WarHeader.tsx`
- Produces:
  - `WarMapCanvas`: interactive SVG Atlas map with wheel-zoom, drag-pan, reset/fit button, layer modes (`factions | strength | commanders | heatmap`), frontline edge highlighting, pulsing rings for Blood Moon / Under Attack, search highlighting, and timelapse frame override support.
  - `CastleInspector`: right-hand drawer showing faction crest, account owner, time held, relative strength bar, commanders, active flags, tactical tags, and clickable adjacent castles.
  - `WarDashboard` + `src/app/page.tsx`: main tabbed war room syncing `?league=` and `?castle=` query params, auto-refreshing every 5 min with live countdown.

- [ ] **Step 1: Implement `src/components/WarMapCanvas.tsx`**

Compute coordinate bounds from `(blockX, blockY)` with safe padding (even for 9-castle HC SSF), render `atlas-bg.png` subtle grid, draw adjacency edges (contested frontline edges brighter/dashed gold-crimson), draw castle fortress nodes sized by commanders/chokepoint status, and support smooth pan/zoom + click selection.

- [ ] **Step 2: Implement `src/components/CastleInspector.tsx`**

Display selected castle telemetry, formatted hold duration, faction crest image, flags, and clickable neighbor pills that select & center the neighbor castle.

- [ ] **Step 3: Implement `src/components/WarDashboard.tsx` and `src/app/page.tsx`**

Fetch `/api/castles` and `/api/history` for the active league, wire search/filter controls, tab navigation (`Live War Map`, `Tactical Radar`, `Timeline & Rankings`), and placeholders for the two tabs built in Task 9.

- [ ] **Step 4: Verify TypeScript & Next.js build**

Run: `npx tsc --noEmit`
Expected: 0 errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/WarMapCanvas.tsx src/components/CastleInspector.tsx src/components/WarDashboard.tsx src/app/page.tsx
git commit -m "feat: add interactive Atlas War Map and castle inspector"
```

---

### Task 9: Tactical Radar & War Timeline / Rankings Tabs

**Files:**
- Create: `src/components/TacticalRadar.tsx`
- Create: `src/components/TimelineRankings.tsx`
- Modify: `src/components/WarDashboard.tsx`

**Interfaces:**
- Consumes: `computeSoftTargets`, `computeVulnerableDefenses`, `computeChokepoints`, `computeLongestHeld`, `computeAccountHoldings` from `src/lib/tactics.ts`; `decodeTimelapseFrame` from `src/lib/diff.ts`; `WarMapCanvas` from `src/components/WarMapCanvas.tsx`
- Produces:
  - `TacticalRadar`: perspective faction selector (`Ezomyte`, `Maraketh`, `Karui`) + 3 interactive tactical boards (*Priority Soft Targets*, *Vulnerable Defenses*, *Strategic Chokepoints*) with click-to-focus on map.
  - `TimelineRankings`: interactive **War Timelapse** player (Play/Pause, `1x/4x/10x`, timeline scrubber, inline replay map), SVG stacked faction-dominance chart, recent **War Event Feed**, and **Leaderboards** (*Longest Held*, *Top Accounts*, *Most Contested*, *Top Historical Conquerors*).

- [ ] **Step 1: Implement `src/components/TacticalRadar.tsx`**

Use `computeSoftTargets`, `computeVulnerableDefenses`, and `computeChokepoints`, displaying vulnerability bars, neighbor counts, strength/commanders, and clicking any castle triggers `onFocusCastle(index)` switching to the Live War Map centered on that castle.

- [ ] **Step 2: Implement `src/components/TimelineRankings.tsx`**

Implement interactive Timelapse playback decoding `history.timelapse` frames (or showing the seeded live snapshot with a clear "Collector active — frames accumulate every 5 min" banner on Day 1), SVG faction dominance area chart, event feed with faction/flag badges, and all 4 leaderboards.

- [ ] **Step 3: Wire both components into `src/components/WarDashboard.tsx`**

Replace tab placeholders with `TacticalRadar` and `TimelineRankings`.

- [ ] **Step 4: Verify TypeScript & unit tests**

Run: `npm test` and `npx tsc --noEmit`
Expected: All tests PASS, 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/TacticalRadar.tsx src/components/TimelineRankings.tsx src/components/WarDashboard.tsx
git commit -m "feat: add Tactical Radar, War Timelapse, and leaderboards"
```

---

### Task 10: OBS / Twitch Overlay, Setup Builder, README & End-to-End Verification

**Files:**
- Create: `src/components/OverlayView.tsx`
- Create: `src/app/overlay/page.tsx`
- Create: `src/app/overlay/layout.tsx`
- Create: `src/app/overlay/setup/page.tsx`
- Create: `src/components/OverlaySetupBuilder.tsx`
- Create: `README.md`

**Interfaces:**
- Consumes: `parseOverlayConfig`, `buildOverlayPath`, `LAYOUT_DIMENSIONS` from `src/lib/overlay.ts`; `FACTION_THEME` from `src/lib/theme.ts`; `LEAGUES` from `src/lib/leagues.ts`
- Produces:
  - `/overlay`: transparent OBS Browser Source HUD supporting `compact-bar`, `mini-map`, and `full-hud`, auto-polling `/api/castles` every 5 min.
  - `/overlay/setup`: live interactive OBS overlay configurator with transparent/gameplay preview backdrop, recommended dimensions, and 1-click URL copy.
  - `README.md`: complete English GitHub guide (features, screenshots/hero banner, OBS Browser Source setup, 1-click Vercel deploy, GitHub Actions + Discord Webhook secrets guide, GGG fan-made disclaimer).

- [ ] **Step 1: Implement `src/app/overlay/layout.tsx`, `src/components/OverlayView.tsx`, and `src/app/overlay/page.tsx`**

Ensure `/overlay` forces `background: transparent !important` and `overflow: hidden` so OBS Browser Source renders cleanly with zero scrollbars or opaque background box.

- [ ] **Step 2: Implement `src/components/OverlaySetupBuilder.tsx` and `src/app/overlay/setup/page.tsx`**

Provide live iframe/component preview over toggleable backgrounds (Checkerboard, Dark Gameplay, Bright Scene), all query param controls, recommended OBS width/height badge, and one-click copy URL button.

- [ ] **Step 3: Write comprehensive English `README.md`**

Include hero banner (`public/images/hero-banner.png`), feature overview, OBS Browser Source setup table (`compact-bar` `560x96`, `mini-map` `360x360`, `full-hud` `420x260`), Vercel deployment instructions, GitHub Actions `data` branch + Discord Webhook secrets table, and local dev commands.

- [ ] **Step 4: Run full verification suite (`npm test`, `npm run lint`, `npm run build`) and live smoke check**

Run:
1. `npm test` — all Vitest suites green.
2. `npm run lint` — zero lint errors.
3. `npm run build` — clean production build.
4. Start production server (`npm run start`), curl `/api/castles?league=conquerors`, `/`, `/overlay?layout=full-hud`, `/overlay/setup`, verify HTTP 200 and live castle JSON, then stop server.

- [ ] **Step 5: Commit**

```bash
git add src/components/OverlayView.tsx src/components/OverlaySetupBuilder.tsx src/app/overlay/layout.tsx src/app/overlay/page.tsx src/app/overlay/setup/page.tsx README.md
git commit -m "feat: add OBS overlay, setup builder, and GitHub README"
```
