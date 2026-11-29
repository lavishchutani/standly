// View system: Home (0), Clock Preview (1), Personal Wallpaper (2).
// Three smooth connected views navigable by horizontal swipe, keyboard, and
// visible nav dots. Follows UI UX Pro Max SKILL.md priorities:
// P1 Accessibility: aria-labels, keyboard nav, 4.5:1 contrast
// P2 Touch: 44px targets, no hover-only
// P5 Responsive: mobile-first, no horizontal scroll
// P7 Animation: prefers-reduced-motion, GPU-friendly transforms

const ViewSystem = {
  VIEWS: ['home', 'preview', 'wallpaper'],
  _idx: 0,
  _container: null,
  _dots: null,
  _autoTimer: null,
  _dimTimer: null,
  _autoEnabled: true,
  _swipeX0: null,
  _swipeY0: null,
  _swipeSource: null,

  init() {
    this._container = document.getElementById('view-container');
    this._dots = document.getElementById('view-dots');
    if (!this._container || !this._dots) return;

    // Every app launch starts on Home; the view choice is session-only.
    this._idx = 0;

    this._buildDots();
    this._apply(false);
    this._bindSwipe();
    this._bindKeyboard();
    this._initAutoPreview();
    WallpaperManager.init();
  },

  goto(i, anim = true) {
    if (i < 0 || i >= this.VIEWS.length || i === this._idx) return;
    const prev = this._idx;
    this._idx = i;
    this._apply(anim);
    this._resetAuto();
    document.dispatchEvent(new CustomEvent('viewchange', { detail: { view: this.VIEWS[i], index: i, prev } }));
  },

  current() { return this._idx; },
  name() { return this.VIEWS[this._idx]; },

  _apply(anim) {
    this._container.style.transform = `translateX(${-this._idx * (100 / 3)}%)`;
    const app = document.getElementById('app');
    this.VIEWS.forEach(v => app.classList.remove(`on-${v}`));
    app.classList.add(`on-${this.VIEWS[this._idx]}`);

    this._dots.querySelectorAll('button').forEach((b, j) => {
      b.setAttribute('aria-pressed', String(j === this._idx));
      b.setAttribute('aria-current', j === this._idx ? 'step' : 'false');
    });

    // Update preview content
    PreviewRenderer.sync();

    // Show/hide slot widgets layer
    const layer = document.getElementById('slot-widgets-layer');
    if (layer) {
      const show = this._idx > 0 && (this._idx !== 2 || app.classList.contains('has-wallpaper'));
      layer.classList.toggle('slots-active', show);
    }
  },

  _buildDots() {
    this._dots.innerHTML = '';
    this.VIEWS.forEach((name, i) => {
      const btn = document.createElement('button');
      const label = name === 'preview' ? 'Clock' : name === 'wallpaper' ? 'Wallpaper' : 'Home';
      btn.setAttribute('aria-label', `${label} view`);
      btn.title = `${label} view · Alt + arrow keys`;
      btn.textContent = label;
      btn.dataset.view = i;
      btn.addEventListener('click', () => this.goto(i));
      this._dots.appendChild(btn);
    });
  },

  // --- Swipe navigation (P2 touch) ---
  _bindSwipe() {
    document.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, textarea, dialog[open], .slot-widget, .slot-panel, .tasks-panel:not([inert]), .work-panel:not([inert])')) return;
      this._swipeX0 = e.clientX;
      this._swipeY0 = e.clientY;
      this._swipeSource = e.target;
    }, { passive: true });

    document.addEventListener('pointerup', (e) => {
      if (this._swipeX0 === null) return;
      const dx = e.clientX - this._swipeX0;
      const dy = e.clientY - this._swipeY0;
      this._swipeX0 = null;
      this._swipeY0 = null;

      // Must be a clear horizontal gesture
      if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;

      // On home view, inside the clock widget → let clock-face swipe handle it
      if (this._idx === 0 && this._swipeSource?.closest('.widget-clock')) return;

      if (dx < 0 && this._idx < this.VIEWS.length - 1) this.goto(this._idx + 1);
      else if (dx > 0 && this._idx > 0) this.goto(this._idx - 1);
    }, { passive: true });

    document.addEventListener('pointercancel', () => {
      this._swipeX0 = null; this._swipeY0 = null;
    }, { passive: true });
  },

  // --- Keyboard navigation (P1 accessibility) ---
  _bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (document.querySelector('.clock-sheet[open], dialog[open]')) return;
      if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      const inControl = !!e.target.closest('button, a, [role="button"]');
      const modified = e.altKey || e.ctrlKey || e.metaKey;
      if (inControl && !modified) return;

      if (e.key === 'ArrowRight') {
        if (this._idx < this.VIEWS.length - 1) { this.goto(this._idx + 1); e.preventDefault(); }
      } else if (e.key === 'ArrowLeft') {
        if (this._idx > 0) { this.goto(this._idx - 1); e.preventDefault(); }
      }
    });
  },

  // --- Auto Preview (idle → preview with optional dim) ---
  _initAutoPreview() {
    // New installs settle into the large clock automatically; users can turn
    // this off in clock settings. Existing saved preference always wins.
    this._autoEnabled = Storage.get('standly.autoPreview', true);
    const toggle = document.getElementById('auto-preview-toggle');
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(this._autoEnabled));
      toggle.addEventListener('click', () => this.setAutoPreview(toggle.getAttribute('aria-pressed') !== 'true'));
    }
    ['pointerdown', 'pointermove', 'keydown', 'wheel'].forEach(evt => {
      document.addEventListener(evt, () => this._resetAuto(), { passive: true });
    });
    if (this._autoEnabled) this._resetAuto();
  },

  _startAutoIdle() {
    if (!this._autoEnabled) return;
    clearTimeout(this._autoTimer);
    clearTimeout(this._dimTimer);
    this._autoTimer = setTimeout(() => {
      if (this._idx === 0 && this._autoEnabled) {
        this.goto(1);
      }
    }, 8000);
  },

  _resetAuto() {
    document.getElementById('app').classList.remove('preview-dimmed');
    clearTimeout(this._autoTimer);
    clearTimeout(this._dimTimer);
    if (!this._autoEnabled) return;
    if (this._idx === 0) this._startAutoIdle();
    else if (this._idx === 1) {
      this._dimTimer = setTimeout(() => document.getElementById('app').classList.add('preview-dimmed'), 8000);
    }
  },

  setAutoPreview(on) {
    this._autoEnabled = on;
    Storage.set('standly.autoPreview', on);
    document.getElementById('auto-preview-toggle')?.setAttribute('aria-pressed', String(on));
    if (on) this._resetAuto();
    else {
      clearTimeout(this._autoTimer);
      clearTimeout(this._dimTimer);
      document.getElementById('app').classList.remove('preview-dimmed');
    }
  }
};

// =================================================================
// PREVIEW RENDERER — mirrors the active clock face into the preview pane
// =================================================================
const PreviewRenderer = {
  sync() {
    if (ViewSystem.current() !== 1) return;
    const preview = document.getElementById('preview-view');
    if (!preview) return;

    const clockEl = document.querySelector('.widget-clock');
    if (!clockEl) return;

    const face = clockEl.dataset.style || 'blue';
    preview.dataset.face = face;
    preview.dataset.color = clockEl.dataset.color || 'blue';
    preview.style.setProperty('--swatch', getComputedStyle(clockEl).getPropertyValue('--face-color').trim() || '#83b1f5');
    // Apply font/weight/size from clock
    const f = clockEl.dataset.font;
    const w = clockEl.dataset.weight;
    const s = clockEl.dataset.size;
    if (f) preview.dataset.font = f;
    if (w) preview.dataset.weight = w;
    if (s) preview.dataset.size = s;
    const analogWrap = preview.querySelector('.preview-analog-wrap');
    const sourceAnalog = clockEl.querySelector('.analog-face');
    if (analogWrap && sourceAnalog && !analogWrap.firstElementChild) {
      analogWrap.appendChild(sourceAnalog.cloneNode(true));
    }

    this.render();
  },

  render() {
    const preview = document.getElementById('preview-view');
    if (!preview || ViewSystem.current() !== 1) return;

    const source = document.querySelector('.widget-clock');
    if (source) {
      preview.dataset.face = source.dataset.style || 'blue';
      preview.dataset.color = source.dataset.color || 'blue';
      preview.style.setProperty('--swatch', getComputedStyle(source).getPropertyValue('--face-color').trim() || '#83b1f5');
      ['font', 'weight', 'size'].forEach(key => {
        if (source.dataset[key]) preview.dataset[key] = source.dataset[key];
      });
      const wrap = preview.querySelector('.preview-analog-wrap');
      if (wrap && !wrap.firstElementChild) {
        const analog = source.querySelector('.analog-face');
        if (analog) wrap.appendChild(analog.cloneNode(true));
      }
    }

    const timeEl = preview.querySelector('.preview-clock-time');
    const dateEl = preview.querySelector('.preview-clock-date');
    const dayEl = preview.querySelector('.preview-clock-weekday');
    if (!timeEl) return;

    const now = new Date();
    const fmt = { ...CLOCK_DEFAULT_FORMAT, ...(Storage.get('clockFormat', null) || {}) };

    // Paint time using ClockFormat
    if (typeof ClockFormat !== 'undefined') {
      ClockFormat.paint(timeEl, now, fmt);
      dateEl.textContent = ClockFormat.date(now, fmt);
      dayEl.textContent = fmt.date !== 'off' ? ClockFormat.weekday(now) : '';

      // Apply font styling
      ClockFormat.style(timeEl, fmt);
    }

    // Also update analog SVG if analog face
    const face = preview.dataset.face;
    if (face === 'analog') {
      const svg = preview.querySelector('.preview-analog-wrap .analog-face');
      if (svg) {
        const minute = now.getMinutes() + now.getSeconds() / 60;
        const hour = (now.getHours() % 12) + minute / 60;
        const hh = svg.querySelector('.hour-hand');
        const mh = svg.querySelector('.minute-hand');
        const sh = svg.querySelector('.second-hand');
        if (hh) hh.setAttribute('transform', `rotate(${hour * 30} 200 200)`);
        if (mh) mh.setAttribute('transform', `rotate(${minute * 6} 200 200)`);
        if (sh) sh.setAttribute('transform', `rotate(${now.getSeconds() * 6} 200 200)`);
      }
    }
  }
};

// Update preview clock every second
setInterval(() => PreviewRenderer.render(), 1000);

// =================================================================
// WALLPAPER MANAGER — IndexedDB-persisted user wallpaper
// =================================================================
const WallpaperManager = {
  _db: null,
  _objectUrl: null,

  init() {
    const picker = document.getElementById('wp-picker');
    const remove = document.getElementById('wp-remove');
    const fileInput = document.getElementById('wp-file-input');

    if (picker) picker.addEventListener('click', () => fileInput?.click());
    document.getElementById('wp-picker-empty')?.addEventListener('click', () => fileInput?.click());
    if (fileInput) fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      if (file) await this.save(file);
      fileInput.value = '';
    });
    if (remove) remove.addEventListener('click', () => this.remove());

    this.load();
    setInterval(() => this._renderClock(), 1000);
    this._renderClock();
  },

  async save(file) {
    if (!file.type.startsWith('image/')) return;
    try {
      const db = await this._open();
      const tx = db.transaction('wp', 'readwrite');
      tx.objectStore('wp').put({ id: 'current', blob: file, type: file.type });
      tx.oncomplete = () => this._applyImage(file);
      tx.onerror = () => console.warn('Wallpaper save failed', tx.error);
    } catch (e) { console.warn('Wallpaper save failed', e); }
  },

  async load() {
    try {
      const db = await this._open();
      const tx = db.transaction('wp', 'readonly');
      const req = tx.objectStore('wp').get('current');
      req.onsuccess = () => {
        const saved = req.result;
        if (saved?.blob) this._applyImage(saved.blob);
        else if (saved?.data) this._applyImage(saved.data); // Older saved wallpapers.
      };
    } catch (e) { /* no saved wallpaper */ }
  },

  async remove() {
    try {
      const db = await this._open();
      db.transaction('wp', 'readwrite').objectStore('wp').delete('current');
    } catch (e) { /* ignore */ }
    document.getElementById('wp-bg-image').style.backgroundImage = '';
    if (this._objectUrl) URL.revokeObjectURL(this._objectUrl);
    this._objectUrl = null;
    document.getElementById('app').classList.remove('has-wallpaper');
    // Update slot visibility
    const layer = document.getElementById('slot-widgets-layer');
    if (layer && ViewSystem.current() === 2) layer.classList.remove('slots-active');
  },

  _applyImage(image) {
    if (this._objectUrl) URL.revokeObjectURL(this._objectUrl);
    this._objectUrl = image instanceof Blob ? URL.createObjectURL(image) : image;
    document.getElementById('wp-bg-image').style.backgroundImage = `url("${this._objectUrl}")`;
    document.getElementById('app').classList.add('has-wallpaper');
    if (ViewSystem.current() === 2) {
      const layer = document.getElementById('slot-widgets-layer');
      if (layer) layer.classList.add('slots-active');
    }
  },

  _renderClock() {
    const wpTime = document.getElementById('wp-time');
    const wpDate = document.getElementById('wp-date');
    if (!wpTime) return;

    const now = new Date();
    const fmt = { ...CLOCK_DEFAULT_FORMAT, ...(Storage.get('clockFormat', null) || {}) };
    if (typeof ClockFormat !== 'undefined') {
      ClockFormat.paint(wpTime, now, fmt);
      wpDate.textContent = ClockFormat.date(now, fmt);
      document.getElementById('wp-day').textContent = ClockFormat.weekday(now);
      ClockFormat.style(wpTime, fmt);
    }
  },

  _open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('standly-wallpaper', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('wp')) req.result.createObjectStore('wp', { keyPath: 'id' }); };
      req.onsuccess = () => { this._db = req.result; resolve(this._db); };
      req.onerror = () => reject(req.error);
    });
  }
};
