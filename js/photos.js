/* =========================================================
   Web Mockup Generator: real photo mockups
   Your screenshots placed onto photos of real devices.
   Each photo lists its screens as 4 corners in photo pixels
   (top-left, top-right, bottom-right, bottom-left). Users can
   drag the corners, or upload a photo of their own.
   ========================================================= */
(function () {
  const WMG = window.WMG;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  const SLOTS = { mobile: 'Phone', tablet: 'Tablet', laptop: 'Laptop', desktop: 'Desktop' };
  // screen shape (width / height) for a photo you upload; bundled photos carry their own
  const SLOT_ASPECT = { mobile: 0.4615, tablet: 0.75, laptop: 1.6, desktop: 16 / 9 };
  const SM = 1400; // width of the bundled preview images
  const PREVIEW_W = 1000;
  const MAX_SIDE = 3840;

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not load ' + src));
      img.src = src;
    });
  }
  const smSrc = (src) => src.replace('assets/photos/', 'assets/photos/sm/');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const widthOf = (img) => img.naturalWidth || img.width;

  /* ---------- rendering ---------- */
  // screenshot cropped to the screen's shape (from the top, like a page seen above the fold)
  const cropCache = new WeakMap();
  function cropTo(img, aspect) {
    let byAspect = cropCache.get(img);
    if (!byAspect) cropCache.set(img, (byAspect = {}));
    const key = aspect.toFixed(4);
    if (byAspect[key]) return byAspect[key];
    const iw = widthOf(img), ih = img.naturalHeight || img.height;
    let sw = iw, sh = iw / aspect;
    if (sh > ih) {
      sh = ih;
      sw = ih * aspect;
    }
    const s = Math.min(1, 4096 / Math.max(sw, sh));
    const c = canvas(sw * s, sh * s);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (iw - sw) / 2, 0, sw, sh, 0, 0, c.width, c.height);
    return (byAspect[key] = c);
  }
  const path = (ctx, q) => {
    ctx.beginPath();
    q.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };

  /**
   * tpl: photo template, photo: its image (preview or full size), overlays: { src: image },
   * shotFor(slot): screenshot, scale: output pixels per photo pixel
   */
  function renderPhoto(tpl, photo, overlays, shotFor, scale) {
    const c = canvas(tpl.w * scale, tpl.h * scale);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, 0, 0, c.width, c.height);
    const k = c.width / tpl.w;
    // overlay images match the photo variant in use, so they scale with it
    const ok = c.width / widthOf(photo);
    tpl.screens.forEach((s) => {
      const q = s.quad.map(([x, y]) => [x * k, y * k]);
      WMG.warp(ctx, cropTo(shotFor(s.slot), s.aspect || SLOT_ASPECT[s.slot]), q);
      if (tpl.reflect) {
        // keep the room's reflection that was on the dark glass
        ctx.save();
        path(ctx, q);
        ctx.clip();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.55;
        ctx.drawImage(photo, 0, 0, c.width, c.height);
        ctx.restore();
      }
      const ov = s.overlay && overlays[s.overlay.src];
      if (ov) ctx.drawImage(ov, s.overlay.x * k, s.overlay.y * k, ov.width * ok, ov.height * ok);
    });
    return c;
  }

  /* ---------- studio ---------- */
  WMG.createPhotoStudio = function (api) {
    const templates = (window.WMG_PHOTOS || []).map((t) => ({ ...clone(t), original: clone(t.screens) }));
    const gallery = $('#gallery-photos');
    const cards = {};
    let customCount = 0;

    // preview images load up front (small); full-size images only when downloading
    function loadPreview(t) {
      if (!t.previewReady) {
        const overlaySrcs = t.screens.filter((s) => s.overlay).map((s) => s.overlay.src);
        t.previewReady = Promise.all([loadImage(smSrc(t.src)), ...overlaySrcs.map((s) => loadImage(smSrc(s)))]).then(
          ([photo, ...ovs]) => {
            t.preview = { photo, overlays: Object.fromEntries(overlaySrcs.map((s, i) => [s, ovs[i]])) };
            return t.preview;
          }
        );
      }
      return t.previewReady;
    }
    function loadFull(t) {
      if (!t.fullReady) {
        const overlaySrcs = t.screens.filter((s) => s.overlay).map((s) => s.overlay.src);
        t.fullReady = Promise.all([loadImage(t.src), ...overlaySrcs.map(loadImage)]).then(([photo, ...ovs]) => ({
          photo,
          overlays: Object.fromEntries(overlaySrcs.map((s, i) => [s, ovs[i]])),
        }));
        t.fullReady.catch(() => (t.fullReady = null));
      }
      return t.fullReady;
    }

    function exportScale(t) {
      return api.quality() / Math.max(t.w, t.h);
    }
    function sizeLabel(t) {
      const k = exportScale(t);
      return `${Math.round(t.w * k)} × ${Math.round(t.h * k)}px · ${api.qualityLabel()}`;
    }
    async function renderFull(t) {
      const { photo, overlays } = await loadFull(t);
      const full = renderPhoto(t, photo, overlays, api.imageFor, exportScale(t));
      return full;
    }

    /* cards */
    function addCard(t, before) {
      const card = document.createElement('article');
      card.className = 'mock-card photo-card';
      card.dataset.group = t.group;
      card.innerHTML = `
        <div class="mock-preview"><canvas></canvas><span class="photo-loading">Loading photo…</span></div>
        <div class="mock-meta">
          <div>
            <h4></h4>
            <span class="mock-size"></span>
          </div>
          <div class="photo-actions">
            ${t.custom ? '<button type="button" class="icon-btn photo-remove" aria-label="Remove this photo" title="Remove this photo">×</button>' : ''}
            <button type="button" class="btn btn-ghost btn-sm photo-adjust" title="Drag the screen corners">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
              <span>Adjust</span>
            </button>
            <button type="button" class="btn btn-outline btn-sm photo-png">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3v12m0 0l-5-5m5 5l5-5M4 19h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
              <span>PNG</span>
            </button>
          </div>
        </div>`;
      $('h4', card).textContent = t.name;
      $('.photo-png', card).addEventListener('click', () => downloadOne(t));
      $('.photo-adjust', card).addEventListener('click', () => openEditor(t));
      const rm = $('.photo-remove', card);
      if (rm)
        rm.addEventListener('click', () => {
          templates.splice(templates.indexOf(t), 1);
          card.remove();
          delete cards[t.id];
        });
      gallery.insertBefore(card, before || $('.photo-upload', gallery));
      cards[t.id] = { card, canvas: $('canvas', card), size: $('.mock-size', card) };
      return card;
    }

    function renderCard(t) {
      const c = cards[t.id];
      if (!c) return;
      c.size.textContent = sizeLabel(t);
      loadPreview(t)
        .then(({ photo, overlays }) => {
          const out = renderPhoto(t, photo, overlays, api.imageFor, PREVIEW_W / t.w);
          c.canvas.width = out.width;
          c.canvas.height = out.height;
          c.canvas.getContext('2d').drawImage(out, 0, 0);
          c.card.classList.add('ready');
        })
        .catch((e) => console.warn(e));
    }
    function render() {
      templates.forEach(renderCard);
    }
    function updateSizes() {
      templates.forEach((t) => cards[t.id] && (cards[t.id].size.textContent = sizeLabel(t)));
    }

    async function downloadOne(t) {
      try {
        api.toast(`Rendering ${t.name} in ${api.qualityLabel()}…`, false, true);
        const full = await renderFull(t);
        api.saveBlob(await api.canvasToBlob(full), api.prefix() + fileOf(t));
        api.toast(`${t.name} downloaded (${full.width} × ${full.height}px)`);
      } catch (e) {
        console.error(e);
        api.toast('That photo could not be rendered. Please try again.', true);
      }
    }
    function fileOf(t) {
      return `photo-${api.slug(t.name)}.png`;
    }
    // for the ZIP: [{ file, render() -> Promise<canvas> }]
    function exportItems() {
      const used = {};
      return templates.map((t) => {
        let file = fileOf(t);
        used[file] = (used[file] || 0) + 1;
        if (used[file] > 1) file = file.replace(/\.png$/, `-${used[file]}.png`);
        return { file, render: () => renderFull(t) };
      });
    }

    /* filter chips */
    function buildFilter() {
      const bar = $('#photo-filter');
      const labels = { all: 'All', laptop: 'Laptops', desktop: 'Desktops', tablet: 'Tablets', phone: 'Phones' };
      const counts = templates.reduce((c, t) => ((c[t.group] = (c[t.group] || 0) + 1), c), { all: templates.length });
      Object.keys(labels)
        .filter((g) => counts[g])
        .forEach((g) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'tpl-tab' + (g === 'all' ? ' active' : '');
          b.setAttribute('aria-pressed', g === 'all');
          b.innerHTML = `${labels[g]} <span class="tpl-count">${counts[g]}</span>`;
          b.addEventListener('click', () => {
            $$('button', bar).forEach((x) => {
              x.classList.toggle('active', x === b);
              x.setAttribute('aria-pressed', x === b);
            });
            $$('.photo-card', gallery).forEach(
              (card) => (card.hidden = g !== 'all' && card.dataset.group !== g && card.dataset.group !== 'custom')
            );
          });
          bar.appendChild(b);
        });
    }

    /* ---------- upload your own photo ---------- */
    function fitCanvas(img, max) {
      const s = Math.min(1, max / Math.max(widthOf(img), img.naturalHeight || img.height));
      const c = canvas(widthOf(img) * s, (img.naturalHeight || img.height) * s);
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return c;
    }
    function defaultQuad(w, h, slot, cx = 0.5, cy = 0.5, size = 0.5) {
      const a = SLOT_ASPECT[slot];
      let qw = w * size, qh = qw / a;
      if (qh > h * size) {
        qh = h * size;
        qw = qh * a;
      }
      const x = w * cx - qw / 2, y = h * cy - qh / 2;
      return [[x, y], [x + qw, y], [x + qw, y + qh], [x, y + qh]].map(([px, py]) => [Math.round(px), Math.round(py)]);
    }
    function handleUpload(file) {
      if (!file) return;
      if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
        api.toast('Please choose a PNG, JPG or WebP photo.', true);
        return;
      }
      const url = URL.createObjectURL(file);
      loadImage(url)
        .then((img) => {
          const full = fitCanvas(img, MAX_SIDE);
          URL.revokeObjectURL(url);
          customCount++;
          const slot = 'laptop';
          const t = {
            id: 'custom-' + customCount,
            name: customCount > 1 ? `Your photo ${customCount}` : 'Your photo',
            group: 'custom',
            custom: true,
            w: full.width,
            h: full.height,
            reflect: false,
            screens: [{ slot, quad: defaultQuad(full.width, full.height, slot), overlay: null }],
          };
          t.original = clone(t.screens);
          const preview = { photo: fitCanvas(full, SM), overlays: {} };
          t.preview = preview;
          t.previewReady = Promise.resolve(preview);
          t.fullReady = Promise.resolve({ photo: full, overlays: {} });
          templates.push(t);
          addCard(t);
          renderCard(t);
          openEditor(t);
          api.toast('Photo added. Drag the 4 corners onto the screen.');
        })
        .catch(() => api.toast('That photo could not be read.', true));
    }
    function buildUploadCard() {
      const card = document.createElement('label');
      card.className = 'photo-upload';
      card.innerHTML = `
        <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Upload a photo of a device" />
        <span class="dz-icon"><svg viewBox="0 0 24 24"><path d="M4 7h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/></svg></span>
        <span class="dz-title">Use your own photo</span>
        <span class="dz-sub">Upload any photo with a laptop, phone, tablet or monitor, then drag 4 corners onto its screen.</span>`;
      const input = $('input', card);
      input.addEventListener('change', () => {
        handleUpload(input.files[0]);
        input.value = '';
      });
      ['dragenter', 'dragover'].forEach((ev) =>
        card.addEventListener(ev, (e) => {
          e.preventDefault();
          card.classList.add('dragging');
        })
      );
      ['dragleave', 'drop'].forEach((ev) =>
        card.addEventListener(ev, (e) => {
          e.preventDefault();
          card.classList.remove('dragging');
        })
      );
      card.addEventListener('drop', (e) => handleUpload(e.dataTransfer.files[0]));
      gallery.appendChild(card);
    }

    /* ---------- corner editor ---------- */
    const ed = { t: null, screen: 0, corner: null, raf: 0 };
    const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];
    const modal = document.createElement('div');
    modal.className = 'pe-backdrop';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="pe-dialog" role="dialog" aria-modal="true" aria-labelledby="pe-title">
        <div class="pe-head">
          <div>
            <h3 id="pe-title">Adjust the screen</h3>
            <p class="pe-hint">Drag the 4 corners onto the edges of the screen. Select a corner and use the arrow keys to nudge it (hold Shift for bigger steps).</p>
          </div>
          <button type="button" class="pe-close" aria-label="Close">×</button>
        </div>
        <div class="pe-stage">
          <div class="pe-wrap">
            <canvas class="pe-canvas"></canvas>
            <svg class="pe-lines" preserveAspectRatio="none" aria-hidden="true"></svg>
            <div class="pe-handles"></div>
          </div>
          <canvas class="pe-loupe" width="150" height="150" aria-hidden="true"></canvas>
        </div>
        <div class="pe-bar">
          <div class="pe-field">
            <span class="pe-label">Screen</span>
            <div class="pe-screens"></div>
          </div>
          <div class="pe-field">
            <span class="pe-label">Shows</span>
            <div class="seg pe-slot" role="radiogroup" aria-label="Which screenshot this screen shows">
              ${Object.entries(SLOTS).map(([k, v]) => `<button type="button" class="seg-btn" role="radio" data-slot="${k}">${v}</button>`).join('')}
            </div>
          </div>
          <div class="pe-actions">
            <button type="button" class="btn btn-ghost btn-sm pe-reset">Reset corners</button>
            <button type="button" class="btn btn-outline btn-sm pe-download">Download PNG</button>
            <button type="button" class="btn btn-primary btn-sm pe-done">Done</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const wrap = $('.pe-wrap', modal);
    const edCanvas = $('.pe-canvas', modal);
    const lines = $('.pe-lines', modal);
    const handles = $('.pe-handles', modal);
    const loupe = $('.pe-loupe', modal);
    let lastFocus = null;

    function openEditor(t) {
      ed.t = t;
      ed.screen = 0;
      lastFocus = document.activeElement;
      modal.hidden = false;
      document.body.classList.add('pe-open');
      wrap.style.setProperty('--ar', `${t.w} / ${t.h}`);
      wrap.style.setProperty('--arn', t.w / t.h);
      lines.setAttribute('viewBox', `0 0 ${t.w} ${t.h}`);
      $('#pe-title', modal).textContent = `Adjust the screen · ${t.name}`;
      loadPreview(t).then(() => {
        buildEditorControls();
        draw();
        const first = $('.pe-handle', handles);
        if (first) first.focus({ preventScroll: true });
      });
    }
    function closeEditor() {
      if (modal.hidden) return;
      modal.hidden = true;
      document.body.classList.remove('pe-open');
      loupe.classList.remove('show');
      renderCard(ed.t);
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    }
    function buildEditorControls() {
      const t = ed.t;
      const box = $('.pe-screens', modal);
      box.innerHTML = '';
      t.screens.forEach((s, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tpl-tab' + (i === ed.screen ? ' active' : '');
        b.textContent = t.screens.length > 1 ? `${i + 1} · ${SLOTS[s.slot]}` : SLOTS[s.slot];
        b.addEventListener('click', () => {
          ed.screen = i;
          buildEditorControls();
          draw();
        });
        box.appendChild(b);
      });
      if (t.custom && t.screens.length < 3) {
        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'tpl-tab pe-add';
        add.textContent = '+ Add screen';
        add.addEventListener('click', () => {
          const n = t.screens.length;
          t.screens.push({ slot: 'mobile', quad: defaultQuad(t.w, t.h, 'mobile', 0.25 + 0.25 * n, 0.5, 0.3), overlay: null });
          ed.screen = n;
          buildEditorControls();
          draw();
        });
        box.appendChild(add);
      }
      if (t.custom && t.screens.length > 1) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'tpl-tab pe-add';
        del.textContent = 'Remove screen';
        del.addEventListener('click', () => {
          t.screens.splice(ed.screen, 1);
          ed.screen = 0;
          buildEditorControls();
          draw();
        });
        box.appendChild(del);
      }
      const s = t.screens[ed.screen];
      $$('.pe-slot .seg-btn', modal).forEach((b) => {
        b.classList.toggle('active', b.dataset.slot === s.slot);
        b.setAttribute('aria-checked', b.dataset.slot === s.slot);
      });
      handles.innerHTML = '';
      s.quad.forEach((p, i) => {
        const h = document.createElement('button');
        h.type = 'button';
        h.className = 'pe-handle';
        h.dataset.i = i;
        h.setAttribute('aria-label', `${CORNERS[i]} corner`);
        handles.appendChild(h);
      });
      positionHandles();
    }

    function draw() {
      cancelAnimationFrame(ed.raf);
      ed.raf = requestAnimationFrame(() => {
        const t = ed.t;
        const { photo, overlays } = t.preview;
        const out = renderPhoto(t, photo, overlays, api.imageFor, Math.min(SM, wrap.clientWidth * (window.devicePixelRatio || 1)) / t.w);
        edCanvas.width = out.width;
        edCanvas.height = out.height;
        edCanvas.getContext('2d').drawImage(out, 0, 0);
        positionHandles();
      });
    }
    function positionHandles() {
      const t = ed.t;
      $$('.pe-handle', handles).forEach((h) => {
        const [x, y] = t.screens[ed.screen].quad[+h.dataset.i];
        h.style.left = `${(x / t.w) * 100}%`;
        h.style.top = `${(y / t.h) * 100}%`;
      });
      lines.innerHTML = t.screens
        .map(
          (s, i) =>
            `<polygon points="${s.quad.map((p) => p.join(',')).join(' ')}" class="${i === ed.screen ? 'on' : ''}" vector-effect="non-scaling-stroke"/>`
        )
        .join('');
    }

    function photoPoint(e) {
      const r = wrap.getBoundingClientRect();
      const t = ed.t;
      const x = ((e.clientX - r.left) / r.width) * t.w;
      const y = ((e.clientY - r.top) / r.height) * t.h;
      // corners may sit a little outside the photo (a screen cut off by the frame)
      return [Math.round(Math.max(-0.15 * t.w, Math.min(1.15 * t.w, x))), Math.round(Math.max(-0.15 * t.h, Math.min(1.15 * t.h, y)))];
    }
    function drawLoupe(p, e) {
      const t = ed.t;
      const src = t.preview.photo;
      const k = widthOf(src) / t.w;
      const ctx = loupe.getContext('2d');
      const z = 4; // magnification in preview pixels
      const L = loupe.width;
      ctx.fillStyle = '#e9efed';
      ctx.fillRect(0, 0, L, L);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(src, p[0] * k - L / (2 * z), p[1] * k - L / (2 * z), L / z, L / z, 0, 0, L, L);
      ctx.strokeStyle = 'rgba(15,92,77,0.95)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(L / 2, 0);
      ctx.lineTo(L / 2, L);
      ctx.moveTo(0, L / 2);
      ctx.lineTo(L, L / 2);
      ctx.stroke();
      // keep the loupe away from the finger / cursor
      const r = wrap.getBoundingClientRect();
      const left = e && e.clientX - r.left < r.width / 2;
      loupe.classList.toggle('right', left);
      loupe.classList.add('show');
    }

    handles.addEventListener('pointerdown', (e) => {
      const h = e.target.closest('.pe-handle');
      if (!h) return;
      e.preventDefault();
      ed.corner = +h.dataset.i;
      h.setPointerCapture(e.pointerId);
      h.focus({ preventScroll: true });
      h.classList.add('dragging');
    });
    handles.addEventListener('pointermove', (e) => {
      if (ed.corner === null) return;
      const p = photoPoint(e);
      ed.t.screens[ed.screen].quad[ed.corner] = p;
      positionHandles();
      drawLoupe(p, e);
      draw();
    });
    const endDrag = (e) => {
      if (ed.corner === null) return;
      ed.corner = null;
      loupe.classList.remove('show');
      $$('.pe-handle', handles).forEach((h) => h.classList.remove('dragging'));
    };
    handles.addEventListener('pointerup', endDrag);
    handles.addEventListener('pointercancel', endDrag);
    handles.addEventListener('keydown', (e) => {
      const h = e.target.closest('.pe-handle');
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!h || !d) return;
      e.preventDefault();
      const step = (e.shiftKey ? 10 : 1) * Math.max(1, Math.round(ed.t.w / wrap.clientWidth));
      const q = ed.t.screens[ed.screen].quad;
      const i = +h.dataset.i;
      q[i] = [q[i][0] + d[0] * step, q[i][1] + d[1] * step];
      positionHandles();
      drawLoupe(q[i]);
      clearTimeout(ed.loupeTimer);
      ed.loupeTimer = setTimeout(() => loupe.classList.remove('show'), 900);
      draw();
    });
    $$('.pe-slot .seg-btn', modal).forEach((b) =>
      b.addEventListener('click', () => {
        const s = ed.t.screens[ed.screen];
        s.slot = b.dataset.slot;
        if (ed.t.custom) s.aspect = null; // follow the device type
        buildEditorControls();
        draw();
      })
    );
    $('.pe-reset', modal).addEventListener('click', () => {
      ed.t.screens = clone(ed.t.original);
      ed.screen = 0;
      buildEditorControls();
      draw();
    });
    $('.pe-download', modal).addEventListener('click', () => downloadOne(ed.t));
    $('.pe-done', modal).addEventListener('click', closeEditor);
    $('.pe-close', modal).addEventListener('click', closeEditor);
    modal.addEventListener('pointerdown', (e) => e.target === modal && closeEditor());
    document.addEventListener('keydown', (e) => {
      if (modal.hidden) return;
      if (e.key === 'Escape') closeEditor();
      if (e.key === 'Tab') {
        // keep focus inside the dialog
        const f = $$('button, input', modal).filter((x) => x.offsetParent !== null);
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && i === f.length - 1) {
          e.preventDefault();
          f[0].focus();
        }
      }
    });
    window.addEventListener('resize', () => !modal.hidden && draw());

    /* credits */
    function buildCredits() {
      const el = $('#photo-credits');
      if (!el) return;
      el.innerHTML =
        'Photos: public domain (CC0) from Unsplash via Wikimedia Commons, with brand logos removed. ' +
        templates
          .filter((t) => t.credit)
          .map((t) => `<a href="${t.credit.url}" target="_blank" rel="noopener">${t.name}</a>`)
          .join(' · ');
    }

    // init
    buildUploadCard();
    templates.forEach((t) => addCard(t));
    buildFilter();
    buildCredits();

    return { render, updateSizes, exportItems, count: () => templates.length };
  };
})();
