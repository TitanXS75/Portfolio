(() => {
  const clock = document.querySelector('#clock');
  const stage = document.querySelector('.stage');
  const iconsNav = document.querySelector('.icons');
  const sky = document.querySelector('.sky');
  const tasks = document.querySelector('.tasks');
  const bootScreen = document.querySelector('#boot-screen');
  const bootFill = document.querySelector('.boot-track i');
  const desktop = document.querySelector('#desktop');
  const taskbar = document.querySelector('#taskbar');

  const ALLOWED_HOSTS = new Set(['titanxs75.github.io', 'localhost', '127.0.0.1', '[::1]', '']);
  const PAYLOAD = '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';
  const KEY = 'sXP$9k!vQ2#mL7@pR4';

  function isBlockedEnvironment() {
    try {
      if (window.self !== window.top) return 'framed';
    } catch {
      return 'framed';
    }
    if (navigator.webdriver === true) return 'automation';
    if (/HeadlessChrome|PhantomJS|SlimerJS|Nightmare/i.test(navigator.userAgent || '')) return 'automation';
    if (window.__nightmare || window._phantom || window.callPhantom || window.__puppeteer_evaluation_script__) return 'automation';
    if (window.location.pathname.includes('/preview/')) return 'clone';
    const host = (window.location.hostname || '').toLowerCase();
    if (!ALLOWED_HOSTS.has(host) && !host.endsWith('.titanxs75.github.io')) return 'origin';
    return null;
  }

  function showGuardNotice(reason) {
    if (!bootScreen) return;
    const loading = bootScreen.querySelector('.boot-loading');
    if (loading) loading.remove();
    const notice = document.createElement('p');
    notice.className = 'guard-notice';
    if (reason === 'origin' || reason === 'clone' || reason === 'framed') {
      notice.append('This portfolio is only available at ');
      const link = document.createElement('a');
      link.href = 'https://titanxs75.github.io/Portfolio/';
      link.textContent = 'titanxs75.github.io/Portfolio';
      link.rel = 'noopener noreferrer';
      notice.append(link, '.');
    } else {
      notice.textContent = 'Protected session. Please open in a standard browser.';
    }
    bootScreen.append(notice);
  }

  function decodePayload() {
    const raw = atob(PAYLOAD);
    const bytes = new Uint8Array(raw.length);
    const keyBytes = new TextEncoder().encode(KEY);
    for (let i = 0; i < raw.length; i++) {
      bytes[i] = raw.charCodeAt(i) ^ keyBytes[i % keyBytes.length];
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function supportsWebP() {
    try {
      const canvas = document.createElement('canvas');
      return canvas.toDataURL('image/webp').startsWith('data:image/webp');
    } catch {
      return false;
    }
  }

  const blockReason = isBlockedEnvironment();
  if (blockReason) {
    showGuardNotice(blockReason);
    return;
  }

  let data;
  try {
    data = decodePayload();
  } catch {
    showGuardNotice('error');
    return;
  }

  if (iconsNav) iconsNav.innerHTML = data.icons;
  if (stage) stage.innerHTML = data.stage;
  if (sky && data.bg) {
    const bgUrl = supportsWebP()
      ? (window.innerWidth >= 1400 ? data.bg.hi : data.bg.lo)
      : data.bg.fb;
    sky.style.setProperty('--sky-bg', `url("${bgUrl}")`);
  }

  document.addEventListener('contextmenu', (event) => {
    if (event.target.closest('img')) event.preventDefault();
  });
  document.addEventListener('dragstart', (event) => {
    if (event.target.closest('img')) event.preventDefault();
  });

  const windows = [...document.querySelectorAll('.win[data-window-name]')];
  let activeWindow = null;
  let frontWindow = 80;
  const hideTimers = new Map();
  const boundsTimers = new Map();
  const dragStates = new Map();

  function finishHiding(win) {
    window.clearTimeout(hideTimers.get(win));
    hideTimers.delete(win);
    win.classList.remove('is-hiding', 'is-opening', 'is-minimizing', 'is-closing');
    win.hidden = true;
    updateMaximizedState();
  }

  function animateBounds(win, change) {
    window.clearTimeout(boundsTimers.get(win));
    win.classList.remove('is-bounds-animating');
    win.style.removeProperty('transition');
    win.style.removeProperty('transform');
    win.style.removeProperty('transform-origin');
    const from = win.getBoundingClientRect();
    change();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = win.getBoundingClientRect();
    if (!from.width || !from.height || !to.width || !to.height) return;
    const x = from.left - to.left;
    const y = from.top - to.top;
    const scaleX = from.width / to.width;
    const scaleY = from.height / to.height;
    if (Math.abs(x) < 1 && Math.abs(y) < 1 && Math.abs(scaleX - 1) < .01 && Math.abs(scaleY - 1) < .01) return;
    win.classList.add('is-bounds-animating');
    win.style.transition = 'none';
    win.style.transformOrigin = 'top left';
    win.style.transform = `translate(${x}px, ${y}px) scale(${scaleX}, ${scaleY})`;
    win.getBoundingClientRect();
    window.requestAnimationFrame(() => {
      win.style.transition = 'transform 280ms cubic-bezier(.2, .75, .25, 1)';
      win.style.transform = '';
    });
    boundsTimers.set(win, window.setTimeout(() => {
      win.classList.remove('is-bounds-animating');
      win.style.removeProperty('transition');
      win.style.removeProperty('transform');
      win.style.removeProperty('transform-origin');
      boundsTimers.delete(win);
    }, 320));
  }

  function finishBoot() {
    if (!bootScreen) return;
    bootScreen.classList.add('is-done');
    window.setTimeout(() => {
      bootScreen.remove();
      document.body.classList.remove('is-booting');
      if (desktop) desktop.inert = false;
      if (taskbar) taskbar.inert = false;
    }, 280);
  }

  function startBoot() {
    if (!bootScreen) return;
    document.body.classList.add('is-booting');
    if (desktop) desktop.inert = true;
    if (taskbar) taskbar.inert = true;
    if (bootFill) bootFill.addEventListener('animationend', finishBoot, { once: true });
    bootScreen.classList.add('is-loading');
    window.setTimeout(finishBoot, 2900);
  }

  function syncTaskbar() {
    if (!tasks) return;
    tasks.replaceChildren();
    windows.forEach((win) => {
      if (win.dataset.windowState === 'closed') return;
      const task = document.createElement('button');
      task.className = 'task';
      task.type = 'button';
      task.dataset.windowTask = win.id;
      task.textContent = win.dataset.windowName;
      task.setAttribute('aria-pressed', String(!win.hidden && activeWindow === win.id));
      task.setAttribute('aria-label', `${win.hidden ? 'Restore' : 'Switch to'} ${win.dataset.windowName}`);
      tasks.append(task);
    });
  }

  function updateMaximizedState() {
    const maximized = Boolean(stage && stage.querySelector('.win.is-maximized'));
    const active = windows.some((win) => !win.hidden && win.id === activeWindow);
    if (stage) stage.classList.toggle('has-maximized-window', maximized);
    if (stage) stage.classList.toggle('has-active-window', active);
    document.body.classList.toggle('window-maximized', maximized);
  }

  function startDragging(event, win) {
    if (event.button !== 0 || event.target.closest('button') || win.classList.contains('is-maximized') || window.innerWidth <= 560) return;
    activate(win);
    const rect = win.getBoundingClientRect();
    const currentX = Number.parseFloat(win.dataset.dragX || '0');
    const currentY = Number.parseFloat(win.dataset.dragY || '0');
    dragStates.set(win, {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: rect.left - currentX,
      originY: rect.top - currentY,
      currentX,
      currentY,
      moved: false,
    });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveWindow(event, win) {
    const drag = dragStates.get(win);
    if (!drag || drag.pointerId !== event.pointerId) return;
    const rawX = drag.currentX + event.clientX - drag.startX;
    const rawY = drag.currentY + event.clientY - drag.startY;
    const rect = win.getBoundingClientRect();
    const nextX = Math.max(10 - drag.originX, Math.min(window.innerWidth - rect.width - drag.originX - 10, rawX));
    const nextY = Math.max(10 - drag.originY, Math.min(window.innerHeight - rect.height - drag.originY - 10, rawY));
    if (!drag.moved && Math.abs(nextX - drag.currentX) + Math.abs(nextY - drag.currentY) < 3) return;
    drag.moved = true;
    win.dataset.dragX = String(nextX);
    win.dataset.dragY = String(nextY);
    win.style.setProperty('--drag-x', `${nextX}px`);
    win.style.setProperty('--drag-y', `${nextY}px`);
  }

  function stopDragging(event, win) {
    const drag = dragStates.get(win);
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragStates.delete(win);
  }

  function activate(win) {
    if (!win) return;
    windows.forEach((candidate) => {
      if (candidate !== win && candidate.classList.contains('is-maximized')) {
        animateBounds(candidate, () => candidate.classList.remove('is-maximized'));
        const maximize = candidate.querySelector('[data-window-action="maximize"]');
        if (maximize) maximize.setAttribute('aria-pressed', 'false');
      }
    });
    window.clearTimeout(hideTimers.get(win));
    hideTimers.delete(win);
    const wasHidden = win.hidden;
    win.classList.remove('is-hiding', 'is-opening', 'is-minimizing', 'is-closing');
    win.hidden = false;
    win.dataset.windowState = 'open';
    activeWindow = win.id;
    frontWindow += 1;
    win.style.zIndex = String(frontWindow);
    if (wasHidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      win.classList.add('is-opening');
      const finishOpen = () => {
        window.clearTimeout(hideTimers.get(win));
        hideTimers.delete(win);
        win.classList.remove('is-opening');
      };
      win.addEventListener('animationend', (event) => {
        if (event.target === win) finishOpen();
      }, { once: true });
      hideTimers.set(win, window.setTimeout(finishOpen, 280));
    }
    updateMaximizedState();
    syncTaskbar();
  }

  function hideWindow(win, state) {
    if (!win) return;
    if (win.hidden || win.classList.contains('is-hiding')) return;
    win.dataset.windowState = state;
    const finish = () => finishHiding(win);
    const shouldAnimate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (shouldAnimate) {
      win.classList.add('is-hiding', state === 'closed' ? 'is-closing' : 'is-minimizing');
      win.addEventListener('animationend', (event) => {
        if (event.target === win) finish();
      }, { once: true });
      hideTimers.set(win, window.setTimeout(finish, state === 'closed' ? 220 : 240));
    } else {
      finish();
    }
    if (win.classList.contains('is-maximized')) {
      animateBounds(win, () => win.classList.remove('is-maximized'));
    }
    win.style.removeProperty('z-index');
    const maximize = win.querySelector('[data-window-action="maximize"]');
    if (maximize) maximize.setAttribute('aria-pressed', 'false');
    if (activeWindow === win.id) {
      const next = windows.find((candidate) => !candidate.hidden && candidate !== win);
      activeWindow = next ? next.id : null;
    }
    updateMaximizedState();
    syncTaskbar();
  }

  function updateClock() {
    if (!clock) return;
    clock.dateTime = new Date().toISOString();
    clock.textContent = new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date());
  }

  updateClock();
  window.setInterval(updateClock, 30_000);
  windows.forEach((win) => {
    win.dataset.windowState = win.hidden ? 'closed' : 'open';
    if (!win.hidden && !activeWindow) activeWindow = win.id;
    const titlebar = win.querySelector('.titlebar');
    if (!titlebar) return;
    titlebar.addEventListener('pointerdown', (event) => startDragging(event, win));
    titlebar.addEventListener('pointermove', (event) => moveWindow(event, win));
    titlebar.addEventListener('pointerup', (event) => stopDragging(event, win));
    titlebar.addEventListener('pointercancel', (event) => stopDragging(event, win));
  });
  syncTaskbar();
  startBoot();

  document.addEventListener('click', (event) => {
    const task = event.target.closest('[data-window-task]');
    if (task) {
      const win = document.getElementById(task.dataset.windowTask);
      if (!win) return;
      if (!win.hidden && activeWindow === win.id) {
        hideWindow(win, 'minimized');
      } else {
        activate(win);
      }
      return;
    }

    const control = event.target.closest('[data-window-action]');
    if (control) {
      const win = control.closest('.win');
      if (!win) return;

      const action = control.dataset.windowAction;
      if (action === 'minimize') {
        hideWindow(win, 'minimized');
      } else if (action === 'close') {
        hideWindow(win, 'closed');
      } else if (action === 'maximize') {
        activate(win);
        const maximized = !win.classList.contains('is-maximized');
        animateBounds(win, () => win.classList.toggle('is-maximized', maximized));
        control.setAttribute('aria-pressed', String(maximized));
        updateMaximizedState();
      }
      return;
    }

    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target || !target.classList.contains('win')) return;
    event.preventDefault();
    activate(target);
    if (target.classList.contains('is-maximized')) {
      animateBounds(target, () => target.classList.remove('is-maximized'));
      const maximize = target.querySelector('[data-window-action="maximize"]');
      if (maximize) maximize.setAttribute('aria-pressed', 'false');
      updateMaximizedState();
    }
    window.requestAnimationFrame(() => {
      target.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      });
    });
  });

  const contactForm = document.querySelector('#contact-form');
  const contactStatus = document.querySelector('#contact-status');
  if (contactForm) {
    contactForm.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!contactForm.reportValidity()) return;
      const formData = new FormData(contactForm);
      const name = String(formData.get('name') || '').trim();
      const sender = String(formData.get('email') || '').trim();
      const subject = String(formData.get('subject') || '').trim();
      const message = String(formData.get('message') || '').trim();
      const body = `From: ${name}\nReply to: ${sender}\n\n${message}`;
      const recipient = data.email;
      const mailto = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${recipient}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

      const mailLink = document.createElement('a');
      mailLink.href = mailto;
      mailLink.rel = 'noopener';
      document.body.append(mailLink);
      mailLink.click();
      mailLink.remove();

      if (contactStatus) {
        contactStatus.replaceChildren('Opening your email app… If nothing opened, ');
        const gmailLink = document.createElement('a');
        gmailLink.href = gmailUrl;
        gmailLink.target = '_blank';
        gmailLink.rel = 'noopener noreferrer';
        gmailLink.textContent = 'open in Gmail';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'form-note-btn';
        copyBtn.textContent = 'Copy message';
        copyBtn.addEventListener('click', async () => {
          const text = `To: ${recipient}\nSubject: ${subject}\n\n${body}`;
          try {
            await navigator.clipboard.writeText(text);
            copyBtn.textContent = 'Copied!';
          } catch {
            copyBtn.textContent = 'Copy failed';
          }
        });

        contactStatus.append(gmailLink, ' or ', copyBtn);
      }
    });
  }
})();
