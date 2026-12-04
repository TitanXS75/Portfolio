(() => {
  const clock = document.querySelector('#clock');
  const stage = document.querySelector('.stage');
  const tasks = document.querySelector('.tasks');
  const bootScreen = document.querySelector('#boot-screen');
  const bootFill = document.querySelector('.boot-track i');
  const desktop = document.querySelector('#desktop');
  const taskbar = document.querySelector('#taskbar');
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
      const mailto = `mailto:sarthak.sontakke05@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=sarthak.sontakke05@gmail.com&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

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
        gmailLink.rel = 'noreferrer';
        gmailLink.textContent = 'open in Gmail';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'form-note-btn';
        copyBtn.textContent = 'Copy message';
        copyBtn.addEventListener('click', async () => {
          const text = `To: sarthak.sontakke05@gmail.com\nSubject: ${subject}\n\n${body}`;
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
