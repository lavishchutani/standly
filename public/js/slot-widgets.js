// Compact draggable slot widgets for Preview and Wallpaper views.
// In compact mode, Notes and Work Timer become floating glass pills that
// can be dragged to screen corners where they snap into small icons.
// Tapping the icon restores the slot; tapping the slot opens its panel
// with existing full widget functionality.
//
// SKILL.md compliance:
// P1: aria-labels + keyboard enter/escape on every state
// P2: 44px min touch targets, no hover-only
// P7: prefers-reduced-motion honored via CSS transitions

const SlotWidgets = {
  _slots: [],
  _inited: false,

  init() {
    if (this._inited) return;
    this._inited = true;
    const layer = document.getElementById('slot-widgets-layer');
    if (!layer) return;

    this._createSlot(layer, 'notes', 'Tasks', 'top-right');
    this._createSlot(layer, 'timer', 'Work', 'bottom-right');
    this._loadPositions();

    document.addEventListener('viewchange', () => {
      this._slots.filter(slot => slot.el.dataset.mode === 'panel').forEach(slot => this._closePanel(slot));
      this._updateBadges();
    });
    setInterval(() => this._updateBadges(), 5000);
    this._updateBadges();
  },

  _createSlot(container, id, label, defaultCorner) {
    const el = document.createElement('div');
    el.className = `slot-widget slot-${id}`;
    el.dataset.corner = defaultCorner;
    el.dataset.mode = 'slot';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', `${label} compact widget`);
    el.tabIndex = 0;

    // Icon button (for icon state)
    const iconBtn = document.createElement('button');
    iconBtn.className = 'slot-icon-btn';
    iconBtn.setAttribute('aria-label', `Open ${label}`);
    if (id === 'notes') {
      iconBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h2.5M9 6.5h11M4 12h2.5M9 12h11M4 17.5h2.5M9 17.5h11" stroke-linecap="round"/></svg>';
    } else {
      iconBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2" stroke-linecap="round"/></svg>';
    }

    // Slot content (for slot state)
    const content = document.createElement('div');
    content.className = 'slot-content';
    content.setAttribute('role', 'button');
    content.setAttribute('aria-label', `Open ${label} panel`);
    content.tabIndex = 0;
    if (id === 'notes') {
      content.innerHTML = `
        <svg class="slot-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h2.5M9 6.5h11M4 12h2.5M9 12h11M4 17.5h2.5M9 17.5h11" stroke-linecap="round"/></svg>
        <span>${label}</span>
        <span class="slot-badge" id="slot-badge-notes">0</span>`;
    } else {
      content.innerHTML = `
        <svg class="slot-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2" stroke-linecap="round"/></svg>
        <span>${label}</span>
        <span class="slot-badge" id="slot-badge-timer">0:00</span>`;
    }

    // Panel container (for panel state)
    const panel = document.createElement('div');
    panel.className = 'slot-panel';

    el.append(iconBtn, content, panel);
    container.appendChild(el);

    const slot = { el, id, label, defaultCorner };
    this._slots.push(slot);

    this._bindDrag(slot);
    this._bindTaps(slot);
    this._bindKeys(slot);
  },

  // --- Drag (P2: doesn't hijack normal taps) ---
  _bindDrag(slot) {
    const el = slot.el;
    let dragging = false, startX, startY, origLeft, origTop, latestX, latestY, frame = 0, suppressClick = false;
    el.addEventListener('click', (e) => {
      if (!suppressClick) return;
      e.preventDefault();
      e.stopPropagation();
      suppressClick = false;
    }, true);

    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.slot-icon-btn')) return;
      if (e.target.closest('.slot-panel, .slot-panel-close')) return;
      if (el.dataset.mode === 'panel') return;
      dragging = false;
      suppressClick = false;
      startX = e.clientX; startY = e.clientY;
      latestX = startX; latestY = startY;
      const rect = el.getBoundingClientRect();
      origLeft = rect.left; origTop = rect.top;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      if (e.pointerType !== 'mouse' || e.button === 0) e.preventDefault(); // Prevent selection without blocking icon clicks.
    });

    const onMove = (e) => {
      if (startX == null) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      latestX = e.clientX; latestY = e.clientY;
      if (!dragging && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
        dragging = true;
        el.classList.add('is-dragging');
        el.style.position = 'fixed';
        el.style.left = `${origLeft}px`;
        el.style.top = `${origTop}px`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
      }
      if (dragging) {
        if (!frame) frame = requestAnimationFrame(() => {
          frame = 0;
          el.style.left = `${origLeft + latestX - startX}px`;
          el.style.top = `${origTop + latestY - startY}px`;
        });
      }
    };

    const onUp = (e) => {
      if (startX == null) return;
      if (dragging) {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        el.style.left = `${origLeft + dx}px`;
        el.style.top = `${origTop + dy}px`;
        suppressClick = true;
        window.setTimeout(() => { suppressClick = false; }, 500);
        dragging = false;
        el.classList.remove('is-dragging');

        // Check snap to corner
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const SNAP = 90;

        let corner = null;
        if (cx < SNAP && cy < SNAP) corner = 'top-left';
        else if (cx > vw - SNAP && cy < SNAP) corner = 'top-right';
        else if (cx < SNAP && cy > vh - SNAP) corner = 'bottom-left';
        else if (cx > vw - SNAP && cy > vh - SNAP) corner = 'bottom-right';

        if (corner) {
          el.dataset.corner = corner;
          el.dataset.mode = 'icon'; // Snap to corner = become icon
          el.style.position = '';
          el.style.left = ''; el.style.top = '';
          el.style.right = ''; el.style.bottom = '';
        }
        // Otherwise stays where dropped as slot

        this._savePositions();
      }
      startX = null; startY = null;
    };

    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (dragging && startX != null) {
        el.style.left = `${origLeft + latestX - startX}px`;
        el.style.top = `${origTop + latestY - startY}px`;
        this._savePositions();
      }
      dragging = false; startX = null; startY = null;
      el.classList.remove('is-dragging');
    });
  },

  // --- Taps (slot → panel, icon → slot) ---
  _bindTaps(slot) {
    const el = slot.el;
    const iconBtn = el.querySelector('.slot-icon-btn');
    const content = el.querySelector('.slot-content');

    iconBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      el.dataset.mode = 'slot';
      el.style.position = '';
      el.style.left = ''; el.style.top = '';
      el.style.right = ''; el.style.bottom = '';
      this._savePositions();
    });

    content.addEventListener('click', (e) => {
      e.stopPropagation();
      if (el.classList.contains('is-dragging')) return;
      this._openPanel(slot);
    });
  },

  // --- Keyboard (P1 accessibility) ---
  _bindKeys(slot) {
    slot.el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (slot.el.dataset.mode === 'icon') slot.el.dataset.mode = 'slot';
        else if (slot.el.dataset.mode === 'slot') this._openPanel(slot);
      } else if (e.key === 'Escape' && slot.el.dataset.mode === 'panel') {
        e.stopPropagation();
        this._closePanel(slot);
      }
    });
  },

  _openPanel(slot) {
    if (slot.el.dataset.mode === 'panel') return;
    this._slots.filter(other => other !== slot && other.el.dataset.mode === 'panel').forEach(other => this._closePanel(other));
    slot.el.dataset.mode = 'panel';
    const panel = slot.el.querySelector('.slot-panel');
    panel.innerHTML = '';

    // Header
    const header = document.createElement('div');
    header.className = 'slot-panel-header';
    const title = document.createElement('span');
    title.className = 'slot-panel-title';
    title.textContent = slot.label;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'slot-panel-close';
    closeBtn.setAttribute('aria-label', `Close ${slot.label}`);
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this._closePanel(slot);
    });
    header.append(title, closeBtn);
    panel.appendChild(header);

    // Move the live widget, including its existing event handlers and data,
    // into the floating panel so preview/wallpaper retain full functionality.
    const card = document.querySelector(`.standly-card[data-widget="${slot.id === 'notes' ? 'notes' : 'worktimer'}"]`);
    if (card) {
      slot.originalParent = card.parentNode;
      slot.originalNext = card.nextSibling;
      slot.card = card;
      panel.appendChild(card);
      if (slot.id === 'notes') {
        document.querySelector('.standly-card[data-widget="worktimer"]')?.__closeWork?.();
        card.classList.add('tasks-open');
        card.querySelector('.tasks-toggle')?.setAttribute('aria-expanded', 'true');
        const tasks = card.querySelector('.tasks-panel');
        if (tasks) tasks.inert = false;
      } else {
        const notes = document.querySelector('.standly-card[data-widget="notes"]');
        notes?.classList.remove('tasks-open');
        notes?.querySelector('.tasks-toggle')?.setAttribute('aria-expanded', 'false');
        const tasks = notes?.querySelector('.tasks-panel');
        if (tasks) tasks.inert = true;
        card.classList.add('work-open');
        card.querySelector('.work-toggle')?.setAttribute('aria-expanded', 'true');
        const work = card.querySelector('#work-panel');
        if (work) work.inert = false;
      }
    }

    closeBtn.focus(); // P1: move focus into panel
  },

  _closePanel(slot) {
    const card = slot.card;
    if (card) {
      if (slot.id === 'notes') {
        card.classList.remove('tasks-open');
        card.querySelector('.tasks-toggle')?.setAttribute('aria-expanded', 'false');
        const tasks = card.querySelector('.tasks-panel');
        if (tasks) tasks.inert = true;
      } else {
        card.classList.remove('work-open');
        card.querySelector('.work-toggle')?.setAttribute('aria-expanded', 'false');
        const work = card.querySelector('#work-panel');
        if (work) work.inert = true;
      }
      if (slot.originalParent) slot.originalParent.insertBefore(card, slot.originalNext?.parentNode === slot.originalParent ? slot.originalNext : null);
      slot.card = null;
      slot.originalParent = null;
      slot.originalNext = null;
    }
    slot.el.dataset.mode = 'slot';
    slot.el.querySelector('.slot-panel').innerHTML = '';

    slot.el.focus(); // P1: return focus
  },

  _savePositions() {
    const data = {};
    this._slots.forEach(s => {
      data[s.id] = { corner: s.el.dataset.corner, mode: s.el.dataset.mode,
        left: s.el.style.left, top: s.el.style.top };
    });
    Storage.set('standly.slotPos', data);
  },

  _loadPositions() {
    const data = Storage.get('standly.slotPos', null);
    const layoutVersion = Storage.get('standly.slotLayoutVersion', 0);
    if (layoutVersion < 2) {
      // The old shipped defaults put Work at bottom-left and Tasks at
      // bottom-right. Align existing installs with the requested right-side
      // stack once; subsequent user drags remain saved as-is.
      const defaults = { notes: 'top-right', timer: 'bottom-right' };
      this._slots.forEach(s => {
        s.el.dataset.corner = defaults[s.id];
        s.el.style.position = '';
        s.el.style.left = ''; s.el.style.top = '';
        s.el.style.right = ''; s.el.style.bottom = '';
        if (s.el.dataset.mode !== 'icon') s.el.dataset.mode = 'slot';
        if (data?.[s.id]) {
          data[s.id].corner = defaults[s.id];
          data[s.id].left = ''; data[s.id].top = '';
          if (data[s.id].mode !== 'icon') data[s.id].mode = 'slot';
        }
      });
      Storage.set('standly.slotPos', data || {});
      Storage.set('standly.slotLayoutVersion', 2);
      return;
    }
    if (!data) return;
    this._slots.forEach(s => {
      const p = data[s.id];
      if (!p) return;
      if (p.corner) s.el.dataset.corner = p.corner;
      if (p.mode === 'icon') s.el.dataset.mode = 'icon';
      if (p.left && p.mode === 'slot') {
        s.el.style.position = 'fixed';
        s.el.style.left = p.left;
        s.el.style.top = p.top;
        s.el.style.right = 'auto';
        s.el.style.bottom = 'auto';
      }
    });
  },

  _updateBadges() {
    const nb = document.getElementById('slot-badge-notes');
    if (nb) {
      const items = Storage.get('notes.items', []);
      const left = Array.isArray(items) ? items.filter(i => i && !i.done).length : 0;
      nb.textContent = left;
    }
    const tb = document.getElementById('slot-badge-timer');
    if (tb) {
      const st = Storage.get('work.state', null);
      if (st) {
        const ms = st.accumulatedMs + (st.runningSince ? Date.now() - st.runningSince : 0);
        const h = Math.floor(ms / 3600000);
        const m = Math.floor((ms % 3600000) / 60000);
        tb.textContent = `${h}:${String(m).padStart(2, '0')}`;
      }
    }
  }
};
