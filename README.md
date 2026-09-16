# StarLegion: Epoch of Schism

Sci-fi RTS demo: landing page + playable browser game (Three.js).

**Live static demo (no card, always online):**  
https://vin2314.github.io/content-curator/

**Play VS AI:** https://vin2314.github.io/content-curator/#/play

> Static demo runs fully in the browser. Online multiplayer needs a live Node server and is hidden in this build.

**Repository:** https://github.com/vin2314/content-curator

## Stack

- React + Vite + TailwindCSS + Three.js
- Express + WebSocket (full-stack multiplayer mode)
- Static demo mode for GitHub Pages

## Local (full stack)

```bash
npm install
npm run dev
```

## Local static demo

```powershell
$env:VITE_STATIC_DEMO="true"; $env:VITE_BASE="/"; npm run build:pages
npx serve dist/public
```

## Why GitHub Pages

Full Node + WebSocket free hosts often ask for a card or kill heavy builds.  
GitHub Pages is free, no card, and perfect for a shareable UI + single-player demo.
