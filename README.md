# Sarthak Sontakke — Windows XP Desktop Portfolio

A responsive, zero-build portfolio styled like a Windows XP desktop. The taskbar tracks open and minimized windows, desktop shortcuts and the interactive **Start menu** launch windows on demand, and every window can be dragged, resized, minimized, maximized (including title-bar double-click), and closed smoothly without modal popups.

## What's Inside

- **`Welcome.exe`** — Overview, highlights, and quick actions.
- **`Bliss.exe`** — Interactive Three.js 3D Windows XP meadow walk with WASD/mouse camera controls, Auto Walk, a transparent bottom-right **Sit** toggle (`C` key) that seats characters on the grass, automatic small-display detection with a transparent PSP-style 4-arrow walk pad for phones, sky cycle & presets (`XP Bliss Day`, `Sunset`, `Night`), selectable characters (`Boy`, `Girl`, `Both`), and a looping ambient soundtrack (`bliss-music.mp3` + **Relaunch Music**).
- **`Projects` Explorer (`C:\Users\Sarthak\Projects`)** — Curated **Top Picks (10)** and **All Projects (19)** covering all shipped GitHub repositories and hackathon/client builds, with live search, category tabs, clickable keyword tags, and an inline **"What I Did" Properties** inspector pane.
- **`GitHub.exe`** — `@TitanXS75` repository index (all 15 public repositories) and an interactive **Keywords & Stack Matrix** that cross-filters projects.
- **`Recycle Bin`** — Interactive thought & feedback dropbox ("recycled for future learning") persisted in `localStorage`, updating the desktop and window icon from empty to full with an optional Gmail send shortcut.
- **`About Me`** — Experience, flagship builds, education, recognition (SIH 2025 Winner, Aavishkar Zonal), and core stack.
- **`Contact`** — Direct contact details and an email composer with Gmail fallback and copy-to-clipboard support.
- **`Readme`** — Quick navigation guide.

## Run it

**VS Code Live Server**
1. Open `S/` in Visual Studio Code.
2. Right-click `index.html` and choose **Open with Live Server**.

**Python local server**
1. Open a terminal in `S/`.
2. Run `python -m http.server 5500`.
3. Open `http://localhost:5500`.

No build step or package installation is required.

## Files

- `index.html` — desktop shell, boot screen, taskbar, Start menu container, and CSP headers
- `style.css` — Windows XP Luna theme, Start menu, Explorer toolbar, inspector pane, Recycle Bin, transparent Bliss touch/Sit HUD, and responsive layout
- `script.js` — encoded portfolio dataset (`PAYLOAD`), window manager, Projects Explorer, GitHub index, Recycle Bin, and Start menu logic
- `bliss.js` — Three.js 3D meadow scene, terrain/grass/flower/cloud shaders, character walk & sit poses, small-display 4-arrow touch pad, sky cycle, and `bliss-music.mp3` / Web Audio soundtrack for `Bliss.exe`
- `vendor/` — bundled `three.min.js` runtime
- `assets/` — avatar, Bliss wallpaper variants, `bliss-music.mp3`, Recycle Bin empty/full SVGs, and folder/text icons
