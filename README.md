# Path of Exile 2: Conquerors of Wraeclast — Atlas War Map & OBS Overlay

![Conquerors of Wraeclast Banner](public/images/hero-banner.jpg)

A zero-cost, open-source community web app, **interactive 2D & 3D Atlas War Map**, **OBS/Twitch Browser Source Overlay**, **GitHub Actions 5-minute historical collector**, and **Discord Webhook alert engine** for the official *Path of Exile 2: Conquerors of Wraeclast* Endgame Castles API.

**Live Production App:** https://poe2-conquerors-war-map.vercel.app  
**OBS Overlay Builder:** https://poe2-conquerors-war-map.vercel.app/overlay/setup

Supports all four official leagues out of the box:
- **Conquerors of Wraeclast** (`conquerors`)
- **SSF Conquerors of Wraeclast** (`ssf`)
- **HC Conquerors of Wraeclast** (`hc`)
- **HC SSF Conquerors of Wraeclast** (`hc-ssf`)

---

## Features

- **Live Interactive 2D & 3D Atlas War Map:** Switch instantly between a fast **2D SVG War Map** and a lazy-loaded **Three.js 3D Atlas** with procedural faction biomes (Ezomyte pine highlands & snowy peaks, Maraketh desert dunes, Karui coastal islands & water), distinct 3D fortresses with flickering fire braziers, golden dashed terrain-following trails, fullscreen mode, and four telemetry layers (*Factions*, *Strength*, *Commanders*, *Contested Heatmap*).
- **Tactical Graph Radar:** Client-side graph analysis for **Ezomyte**, **Maraketh**, and **Karui** — ranks **Priority Soft Targets**, **Vulnerable Defenses**, and **Strategic Chokepoints** (Tarjan articulation points + Brandes betweenness centrality).
- **Historical Timelapse & Rankings:** GitHub Actions polls the GGG API every 5 minutes and stores compact diffs, timelapse frames, and capture heatmaps in a dedicated orphan `data` branch — zero external database required.
- **OBS / Twitch Stream Overlay (`/overlay` & `/overlay/setup`):** Transparent Browser Source HUD with 3 layouts (`compact-bar`, `mini-map`, `full-hud`), faction highlight, and personal streamer/guild account tracking.
- **Automated Discord Alerts:** Rich faction-colored Discord embeds with deep-links back to the exact castle on the map for captures, Blood Moon surges, sieges, or watched guild accounts.

---

## OBS / Twitch Overlay Setup

Open **`/overlay/setup`** on your deployed site to customize your HUD with a live transparent preview, or paste `/overlay` directly into OBS Studio as a **Browser Source**:

| Layout (`?layout=`) | Recommended OBS Size | Best For |
|---|---|---|
| `compact-bar` | `560 × 96` | Top or bottom stream ticker bar |
| `mini-map` | `360 × 360` | Corner live faction territory map |
| `full-hud` | `420 × 280` | Mini-map + faction crests + streamer castle tracker |

### Query Parameters

```text
https://poe2-conquerors-war-map.vercel.app/overlay?league=conquerors&layout=full-hud&faction=Ezomyte&account=YourName%231234&opacity=0.92&scale=1
```

- `league`: `conquerors` | `ssf` | `hc` | `hc-ssf`
- `layout`: `compact-bar` | `mini-map` | `full-hud`
- `faction`: `Ezomyte` | `Maraketh` | `Karui` (optional highlight)
- `account`: Account name/tag to highlight your held castles (optional)
- `opacity`: `0.2` to `1.0`
- `scale`: `0.75` to `1.5`

---

## Free Deployment (Vercel + GitHub Actions)

### 1. Deploy Web App & Overlay on Vercel ($0)
1. Fork or push this repository to GitHub.
2. Import the repository on [Vercel](https://vercel.com/new) (Next.js is detected automatically).
3. Optional environment variables on Vercel:
   - `GITHUB_REPO`: `<your-github-user>/<your-repo-name>` (auto-detected on Vercel Git deploys, used to read historical JSONs from the `data` branch).
   - `GITHUB_DATA_RAW_BASE`: Optional custom raw base URL override.

### 2. Enable 5-Minute History Collector & Discord Alerts ($0)
Copy the included workflow template at `docs/collect.workflow.yml` to `.github/workflows/collect.yml` in your repository. On its first run, it automatically creates an orphan `data` branch and records snapshots every 5 minutes without cluttering `main`.

To enable **Discord Webhook** notifications in your GitHub repository settings:
1. Go to **Settings → Secrets and variables → Actions**.
2. Add **Repository Secret**:
   - `DISCORD_WEBHOOK_URL` — Your Discord channel webhook URL.
3. Optionally add **Repository Variables**:
   - `DISCORD_LEAGUES` — Comma-separated slugs (default: `conquerors`, e.g. `conquerors,hc`)
   - `DISCORD_EVENTS` — Event types (default: `blood_moon_start,under_attack_start,capture`)
   - `DISCORD_WATCH_ACCOUNTS` — Comma-separated account tags to filter alerts for yourself or your guild
   - `PUBLIC_APP_URL` — Your Vercel URL (e.g. `https://poe2-war-map.vercel.app`) for clickable castle links in Discord embeds

---

## Local Development

```bash
npm install
npm test          # Run Vitest unit test suite
npm run collect   # Fetch live snapshots locally into ./data
npm run dev       # Start Next.js dev server at http://localhost:3000
npm run lint      # Run ESLint
npm run build     # Build production bundle
```

---

## Disclaimer

This is an unofficial fan-made community tool powered by the public Path of Exile 2 Endgame Castles API (`https://web.poecdn.com/api/endgame-castles/`). It is not affiliated with or endorsed by Grinding Gear Games.
