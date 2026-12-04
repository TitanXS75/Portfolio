# Sarthak — Windows desktop portfolio

A responsive, no-build portfolio styled like a Windows desktop. The taskbar shows open windows rather than pinned shortcuts; closing a window removes its taskbar button, while minimizing keeps a button for restoring it. Desktop shortcuts reopen closed windows. There are no modal popups.

The windows can be dragged by their title bars and resized from their lower-right corners; the middle button toggles maximize/restore. Minimize, close, maximize, and restore actions animate smoothly. Each page load starts with a Windows XP-inspired boot screen; its progress bar fills before the desktop appears. Only the welcome Notepad is open at startup; use the desktop shortcuts to open other windows. Maximized windows fill the desktop area above the taskbar and lock page scrolling. Only one window can be maximized at a time.

## Run it

**VS Code Live Server**
1. Open this folder in Visual Studio Code.
2. Right-click `index.html` and choose **Open with Live Server**.

**Python local server**
1. Open a terminal in this folder.
2. Run `python -m http.server 5500`.
3. Open `http://localhost:5500`.

No build step or package installation is required.

## Customize

- Replace `assets/sarthak-full.png` with your own portrait.
- Replace the email address in `script.js` and `index.html` with your own. The contact form opens a prefilled message in the visitor's default email app.
- Update project names, descriptions, links, and tags in `index.html`.
- Adjust the Windows desktop styling and responsive layout in `style.css`.
- `script.js` keeps the taskbar clock up to date.

## Files

- `index.html` — desktop folders, portfolio sections, and project content
- `style.css` — Windows-style desktop, windows, and taskbar
- `script.js` — taskbar clock
- `assets/` — avatar, wallpaper, and folder/text icons
