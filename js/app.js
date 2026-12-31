/* =========================================================
   Web Mockup Generator: app logic
   ========================================================= */
(function () {
  const {
    THEMES, CATEGORIES, SCENES, LIFESTYLE, getModel, slotFor, renderDevice, renderSingle, renderScene, renderLifestyle, makePlaceholder,
  } = window.WMG;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  /* ---------- state ---------- */
  const state = {
    shots: { mobile: null, tablet: null, laptop: null, desktop: null },
    host: '',
    theme: 'midnight',
    models: { phone: 'island', tablet: 'modern', laptop: 'modern', desktop: 'monitor', browser: 'classic' },
    background: 'transparent',
    customColor: '#c9a96e',
    padding: 4,
    shadow: true,
    statusBar: true,
    glare: false,
    quality: '4k',
  };

  // long side of downloaded images, in pixels
  const QUALITY = { '2k': 2560, '4k': 3840 };
  // on-page previews render smaller than the downloads, which keeps the page fast
  const PREVIEW_SCALE = 0.6;

  const placeholders = {
    mobile: makePlaceholder('mobile'),
    tablet: makePlaceholder('tablet'),
    desktop: makePlaceholder('desktop'),
  };
  placeholders.laptop = placeholders.desktop;

  // the laptop falls back to the desktop screenshot when it has none of its own
  const imageFor = (slot) =>
    state.shots[slot] || (slot === 'laptop' && state.shots.desktop) || placeholders[slot];
  const opts = (scale = PREVIEW_SCALE) => ({
    scale,
    theme: state.theme,
    background: state.background,
    customColor: state.customColor,
    padding: state.padding,
    shadow: state.shadow,
    statusBar: state.statusBar,
    glare: state.glare,
    url: state.host,
  });

  /* ---------- outputs ---------- */
  const OUTPUTS = [
    ...Object.values(SCENES).map((s) => ({ kind: 'scene', id: s.id })),
    ...Object.keys(CATEGORIES).map((cat) => ({ kind: 'device', id: cat })),
    ...LIFESTYLE.map((s) => ({ kind: 'life', id: s.id })),
  ];
  const lifeById = Object.fromEntries(LIFESTYLE.map((s) => [s.id, s]));
  function slug(s) {
    return s.toLowerCase().replace(/\+/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  }
  function nameOf(out) {
    if (out.kind === 'scene') return SCENES[out.id].name;
    if (out.kind === 'life') return lifeById[out.id].name;
    return `${CATEGORIES[out.id].label} · ${getModel(out.id, state.models[out.id]).name}`;
  }
  function fileOf(out) {
    return `${slug(nameOf(out))}.png`;
  }

  function renderCategory(cat, modelId, o) {
    return renderDevice(cat, modelId, imageFor(slotFor(cat, modelId)), o);
  }
  function buildDeviceCanvases(scale = PREVIEW_SCALE) {
    const o = opts(scale);
    const out = {};
    Object.keys(CATEGORIES).forEach((cat) => (out[cat] = renderCategory(cat, state.models[cat], o)));
    return out;
  }
  function sceneScales() {
    const s = {};
    Object.keys(CATEGORIES).forEach((cat) => (s[cat] = getModel(cat, state.models[cat]).sceneScale || 1));
    return s;
  }
  function renderOutput(output, devices, scale = PREVIEW_SCALE) {
    const o = opts(scale);
    if (output.kind === 'life') return renderLifestyle(output.id, { devices, img: imageFor, opts: o, scales: sceneScales() });
    return output.kind === 'scene'
      ? renderScene(output.id, devices, o, sceneScales())
      : renderSingle(devices[output.id], o);
  }

  /* ---------- gallery ---------- */
  const cards = {};
  function buildGallery() {
    OUTPUTS.forEach((out) => {
      const card = document.createElement('article');
      card.className = 'mock-card';
      card.innerHTML = `
        <div class="mock-preview"><canvas></canvas></div>
        <div class="mock-meta">
          <div>
            <h4></h4>
            <span class="mock-size"></span>
          </div>
          <button type="button" class="btn btn-outline btn-sm">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3v12m0 0l-5-5m5 5l5-5M4 19h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <span>PNG</span>
          </button>
        </div>`;
      $('button', card).addEventListener('click', () => downloadOne(out));
      const host = { scene: '#gallery-scenes', device: '#gallery-devices', life: '#gallery-life' }[out.kind];
      if (out.kind === 'life') {
        card.classList.add('is-life');
        if (lifeById[out.id].env) card.dataset.env = '1';
        card.dataset.group = lifeById[out.id].group;
      }
      $(host).appendChild(card);
      cards[out.id] = {
        canvas: $('canvas', card),
        title: $('h4', card),
        size: $('.mock-size', card),
        preview: $('.mock-preview', card),
      };
    });
  }

  /* filter chips for the 3D & lifestyle gallery */
  function buildLifeFilter() {
    const bar = $('#life-filter');
    const labels = { all: 'All', phone: 'Phones', laptop: 'Laptops', tablet: 'Tablets', scene: 'Scenes' };
    const counts = LIFESTYLE.reduce((c, s) => ((c[s.group] = (c[s.group] || 0) + 1), c), { all: LIFESTYLE.length });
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
          $$('#gallery-life .mock-card').forEach((card) => (card.hidden = g !== 'all' && card.dataset.group !== g));
        });
        bar.appendChild(b);
      });
  }

  function paintPreview(target, source, maxW) {
    const scale = Math.min(1, maxW / source.width);
    target.width = Math.round(source.width * scale);
    target.height = Math.round(source.height * scale);
    const ctx = target.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, target.width, target.height);
  }

  /* ---------- export size ---------- */
  const baseSize = {}; // output size at scale 1
  function exportSize(out) {
    const [w, h] = baseSize[out.id];
    const k = QUALITY[state.quality] / Math.max(w, h);
    return [Math.round(w * k), Math.round(h * k)];
  }
  /** renders one output so its long side is exactly 2560 (2K) or 3840 (4K) pixels */
  // device frames shared by every scene in one export; single devices get frames at their exact size
  const sharedScale = () => QUALITY[state.quality] / 2000;
  function renderExport(out, shared) {
    if (!baseSize[out.id]) {
      const c = renderOutput(out, buildDeviceCanvases(1), 1);
      baseSize[out.id] = [c.width, c.height];
    }
    const [bw, bh] = baseSize[out.id];
    const [ew, eh] = exportSize(out);
    // render a touch larger than needed, then resample to the exact size
    const k = (QUALITY[state.quality] / Math.max(bw, bh)) * 1.02;
    const devices =
      out.kind === 'device'
        ? { [out.id]: renderCategory(out.id, state.models[out.id], opts(k)) }
        : shared || buildDeviceCanvases(sharedScale());
    const full = renderOutput(out, devices, k);
    if (full.width === ew && full.height === eh) return full;
    const c = document.createElement('canvas');
    c.width = ew;
    c.height = eh;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(full, 0, 0, ew, eh);
    return c;
  }
  const nextFrame = () => new Promise((r) => setTimeout(r, 0));

  let renderTimer = null;
  function scheduleRender(delay = 60) {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderAll, delay);
  }
  function renderAll() {
    const devices = buildDeviceCanvases(PREVIEW_SCALE);
    const transparent = state.background === 'transparent';
    OUTPUTS.forEach((out) => {
      const full = renderOutput(out, devices);
      const c = cards[out.id];
      paintPreview(c.canvas, full, out.kind === 'device' ? 900 : 1400);
      c.title.textContent = nameOf(out);
      baseSize[out.id] = [full.width / PREVIEW_SCALE, full.height / PREVIEW_SCALE];
      const [ew, eh] = exportSize(out);
      c.size.textContent = `${ew} × ${eh}px · ${state.quality.toUpperCase()}`;
      c.preview.classList.toggle('is-transparent', transparent && !(out.kind === 'life' && lifeById[out.id].env));
      if (out.id === 'all') paintPreview($('#hero-canvas'), full, 1400);
    });
    $('.hero-card').classList.toggle('is-transparent', transparent);
    renderTemplates();
    if (photos) photos.render();
  }

  /* ---------- device template picker ---------- */
  let activeCat = 'phone';
  function buildTemplatePicker() {
    const tabs = $('#tpl-tabs');
    Object.entries(CATEGORIES).forEach(([cat, def]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tpl-tab' + (cat === activeCat ? ' active' : '');
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', cat === activeCat);
      b.innerHTML = `${def.label} <span class="tpl-count">${Object.keys(def.models).length}</span>`;
      b.addEventListener('click', () => {
        activeCat = cat;
        $$('.tpl-tab', tabs).forEach((x) => {
          x.classList.toggle('active', x === b);
          x.setAttribute('aria-selected', x === b);
        });
        buildTemplateCards();
        renderTemplates();
      });
      tabs.appendChild(b);
    });
    buildTemplateCards();
  }
  function buildTemplateCards() {
    const grid = $('#tpl-grid');
    grid.innerHTML = '';
    Object.entries(CATEGORIES[activeCat].models).forEach(([id, m]) => {
      const selected = state.models[activeCat] === id;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'tpl-card' + (selected ? ' selected' : '');
      card.dataset.model = id;
      card.setAttribute('aria-pressed', selected);
      card.innerHTML = `
        <span class="tpl-preview"><canvas></canvas></span>
        <span class="tpl-info">
          <span class="tpl-name">${m.name}</span>
          <span class="tpl-desc">${m.desc}</span>
        </span>
        <span class="tpl-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>`;
      card.addEventListener('click', () => {
        state.models[activeCat] = id;
        $$('.tpl-card', grid).forEach((x) => {
          x.classList.toggle('selected', x === card);
          x.setAttribute('aria-pressed', x === card);
        });
        updateSelectionSummary();
        scheduleRender(0);
      });
      grid.appendChild(card);
    });
    updateSelectionSummary();
  }
  function renderTemplates() {
    const o = { ...opts(), glare: false };
    $$('#tpl-grid .tpl-card').forEach((card) => {
      paintPreview($('canvas', card), renderCategory(activeCat, card.dataset.model, o), 480);
    });
  }
  function updateSelectionSummary() {
    $('#tpl-summary').innerHTML = Object.entries(CATEGORIES)
      .map(([cat, def]) => `<span class="chip"><b>${def.label}</b>${getModel(cat, state.models[cat]).name}</span>`)
      .join('');
  }

  /* ---------- downloads ---------- */
  function canvasToBlob(canvas) {
    return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Export failed'))), 'image/png'));
  }
  function saveBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function prefix() {
    return state.host ? slug(state.host) + '-' : '';
  }
  async function downloadOne(out) {
    try {
      toast(`Rendering ${nameOf(out)} in ${state.quality.toUpperCase()}…`);
      await nextFrame();
      const full = renderExport(out);
      saveBlob(await canvasToBlob(full), prefix() + fileOf(out));
      toast(`${nameOf(out)} downloaded (${full.width} × ${full.height}px)`);
    } catch (e) {
      console.error(e);
      toast('Export failed. Try uploading the screenshot instead.', true);
    }
  }
  async function downloadAll() {
    const btn = $('#download-all');
    if (btn.classList.contains('loading')) return;
    btn.classList.add('loading');
    const q = state.quality.toUpperCase();
    try {
      const zip = window.JSZip ? new window.JSZip() : null;
      const shared = buildDeviceCanvases(sharedScale());
      // PNG encoding runs off the main thread, so keep rendering while earlier images encode
      const pending = [];
      // drawn mockups first, then the photo mockups (their full-size photos load on demand)
      const jobs = [
        ...OUTPUTS.map((out) => ({ file: fileOf(out), render: async () => renderExport(out, shared) })),
        ...(photos ? photos.exportItems() : []),
      ];
      for (let i = 0; i < jobs.length; i++) {
        const item = jobs[i];
        toast(`Rendering ${q} mockups… ${i + 1} of ${jobs.length}`, false, true);
        await nextFrame();
        const job = item.render().then(canvasToBlob);
        if (zip) {
          pending.push(job.then((blob) => zip.file(item.file, blob)));
          if (pending.length >= 3) await pending.shift();
        } else {
          saveBlob(await job, prefix() + item.file);
          await new Promise((r) => setTimeout(r, 350));
        }
      }
      await Promise.all(pending);
      if (zip) {
        toast('Packing ZIP…', false, true);
        const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
        saveBlob(blob, `${prefix()}mockups-${state.quality}.zip`);
        toast(`ZIP with ${jobs.length} ${q} mockups downloaded`);
      } else {
        toast(`All ${q} mockups downloaded`);
      }
    } catch (e) {
      console.error(e);
      toast('Export failed. Please try again.', true);
    } finally {
      btn.classList.remove('loading');
    }
  }

  /* ---------- URL capture ---------- */
  function normalizeUrl(raw) {
    let v = raw.trim();
    if (!v) return null;
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    try {
      const u = new URL(v);
      if (!/\.[a-z]{2,}$/i.test(u.hostname) && u.hostname !== 'localhost') return null;
      return u;
    } catch (e) {
      return null;
    }
  }
  function loadImage(src, crossOrigin, timeout = 0) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      let timer;
      if (crossOrigin) img.crossOrigin = 'anonymous';
      if (timeout) timer = setTimeout(() => reject(new Error('Image load timed out')), timeout);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Image failed to load'));
      };
      img.src = src;
    });
  }
  /** high-DPI capture (free tier: a few captures per visitor per day) */
  function hdCaptureUrl(url, w, h, dpr, mobile) {
    const p = new URLSearchParams({
      url,
      screenshot: 'true',
      meta: 'false',
      embed: 'screenshot.url',
      'viewport.width': w,
      'viewport.height': h,
      'viewport.deviceScaleFactor': dpr,
    });
    if (mobile) {
      p.set('viewport.isMobile', 'true');
      p.set('viewport.hasTouch', 'true');
    }
    return `https://api.microlink.io/?${p}`;
  }
  function captureUrls(url, hidePopups) {
    // "hidePopovers" auto-clicks elements that look like popup buttons. That clears cookie banners,
    // but on some sites it clicks a real button (e.g. "Get a quote") and opens a dialog, so it is opt-in.
    const base = `https://image.thum.io/get/maxAge/24/${hidePopups ? 'hidePopovers/' : ''}noanimate/`;
    return {
      mobile: `${base}iphone12pro/${url}`,
      tablet: `${base}width/768/ipad/${url}`,
      desktop: `${base}width/1512/viewportWidth/1512/crop/945/${url}`,
    };
  }

  const form = $('#url-form');
  const input = $('#url-input');
  const submit = $('#url-submit');
  const errorEl = $('#url-error');

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
    input.closest('.url-field').classList.toggle('has-error', !!msg);
  }

  input.addEventListener('input', () => {
    // strip pasted protocol so the visual prefix stays clean
    if (/^https?:\/\//i.test(input.value)) input.value = input.value.replace(/^https?:\/\//i, '');
    if (!errorEl.hidden) showError('');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submit.classList.contains('loading')) return;
    if (!input.value.trim()) return showError('Please enter a website URL.');
    const u = normalizeUrl(input.value);
    if (!u) return showError('That doesn’t look like a valid address. Include the full domain, like example.com.');
    showError('');
    submit.classList.add('loading');
    submit.disabled = true;
    $('.btn-label', submit).textContent = 'Capturing…';
    $('#url-hint').textContent = 'Capturing phone, tablet and desktop screenshots. This can take up to a minute.';
    try {
      const urls = captureUrls(u.href, $('#hide-popups').checked);
      const hd = {
        mobile: hdCaptureUrl(u.href, 390, 844, 3, true),
        tablet: hdCaptureUrl(u.href, 768, 1024, 2, true),
        desktop: hdCaptureUrl(u.href, 1512, 945, 2, false),
      };
      let fellBack = 0;
      // try the sharp high-DPI capture first, fall back to the standard one
      const grab = (slot) =>
        loadImage(hd[slot], true, 60000).catch(() => {
          fellBack++;
          return loadImage(urls[slot], true, 90000);
        });
      const [mobile, tablet, desktop] = await Promise.all([grab('mobile'), grab('tablet'), grab('desktop')]);
      state.shots = { mobile, tablet, laptop: null, desktop };
      state.host = u.hostname.replace(/^www\./, '');
      $$('.dropzone').forEach((dz) => setDropzoneThumb(dz, null));
      updateSourceLabel();
      renderAll();
      toast(
        fellBack
          ? 'Captured in standard resolution (the daily HD capture limit was reached). Upload your own screenshots for the sharpest result.'
          : 'HD screenshots captured. Your mockups are ready.',
        false
      );
      $('#templates').scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      console.error(err);
      showError('We couldn’t capture that site. Check the address, or upload your own screenshots below.');
    } finally {
      submit.classList.remove('loading');
      submit.disabled = false;
      $('.btn-label', submit).textContent = 'Generate mockups';
      $('#url-hint').innerHTML = 'Include the full domain, like <code>example.com</code>. Capturing can take up to a minute.';
    }
  });

  function updateSourceLabel() {
    const uploads = Object.entries(state.shots).filter(([, v]) => v && v.dataset && v.dataset.uploaded).length;
    const el = $('#source-label');
    if (state.host) {
      el.innerHTML = `Mockups for <strong>${escapeHtml(state.host)}</strong>${uploads ? ` with ${uploads} uploaded screenshot${uploads > 1 ? 's' : ''}` : ''}.`;
    } else if (uploads) {
      el.textContent = `Using ${uploads} uploaded screenshot${uploads > 1 ? 's' : ''}. Empty devices show the sample page.`;
    } else {
      el.textContent = 'Showing a sample page. Enter a URL or upload screenshots to make your own.';
    }
  }
  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------- uploads ---------- */
  function setDropzoneThumb(dz, src) {
    const thumb = $('.dz-thumb', dz);
    thumb.style.backgroundImage = src ? `url("${src}")` : '';
    dz.classList.toggle('has-image', !!src);
  }
  function handleFile(dz, file) {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      toast('Please choose a PNG, JPG or WebP image.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const img = await loadImage(reader.result, false);
        img.dataset.uploaded = '1';
        state.shots[dz.dataset.slot] = img;
        setDropzoneThumb(dz, reader.result);
        updateSourceLabel();
        renderAll();
        toast(`${dz.querySelector('.dz-title').textContent} screenshot added`);
      } catch (e) {
        toast('That image could not be read.', true);
      }
    };
    reader.readAsDataURL(file);
  }
  $$('.dropzone').forEach((dz) => {
    const fileInput = $('input[type=file]', dz);
    fileInput.addEventListener('change', () => {
      handleFile(dz, fileInput.files[0]);
      fileInput.value = '';
    });
    ['dragenter', 'dragover'].forEach((ev) =>
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.add('dragging');
      })
    );
    ['dragleave', 'drop'].forEach((ev) =>
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.remove('dragging');
      })
    );
    dz.addEventListener('drop', (e) => handleFile(dz, e.dataTransfer.files[0]));
    $('.dz-clear', dz).addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      state.shots[dz.dataset.slot] = null;
      setDropzoneThumb(dz, null);
      updateSourceLabel();
      renderAll();
    });
  });

  /* ---------- controls ---------- */
  function buildThemeButtons() {
    const group = $('#theme-group');
    Object.entries(THEMES).forEach(([id, t]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg-btn' + (id === state.theme ? ' active' : '');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', id === state.theme);
      b.innerHTML = `<span class="sw" style="background:${t.swatch}"></span>${t.label}`;
      b.addEventListener('click', () => {
        $$('.seg-btn', group).forEach((x) => {
          x.classList.toggle('active', x === b);
          x.setAttribute('aria-checked', x === b);
        });
        state.theme = id;
        scheduleRender(0);
      });
      group.appendChild(b);
    });
  }
  function selectBg(el) {
    $$('#bg-group .swatch').forEach((x) => x.classList.toggle('active', x === el));
    state.background = el.dataset.bg;
    scheduleRender(0);
  }
  $$('#bg-group button.swatch').forEach((b) => b.addEventListener('click', () => selectBg(b)));
  const customColor = $('#custom-color');
  const customLabel = $('.swatch-custom');
  customLabel.addEventListener('click', () => selectBg(customLabel));
  customColor.addEventListener('input', () => {
    state.customColor = customColor.value;
    $('#custom-swatch').style.background = customColor.value;
    selectBg(customLabel);
  });

  const padding = $('#padding');
  padding.addEventListener('input', () => {
    state.padding = +padding.value;
    $('#padding-value').textContent = `${padding.value}%`;
    scheduleRender(80);
  });
  [['shadow', 'shadow'], ['statusbar', 'statusBar'], ['glare', 'glare']].forEach(([id, key]) => {
    $('#' + id).addEventListener('change', (e) => {
      state[key] = e.target.checked;
      scheduleRender(0);
    });
  });
  $('#download-all').addEventListener('click', downloadAll);
  $$('#quality-group .seg-btn').forEach((b) =>
    b.addEventListener('click', () => {
      $$('#quality-group .seg-btn').forEach((x) => {
        x.classList.toggle('active', x === b);
        x.setAttribute('aria-checked', x === b);
      });
      state.quality = b.dataset.q;
      OUTPUTS.forEach((out) => {
        if (!baseSize[out.id]) return;
        const [ew, eh] = exportSize(out);
        cards[out.id].size.textContent = `${ew} × ${eh}px · ${state.quality.toUpperCase()}`;
      });
      if (photos) photos.updateSizes();
    })
  );

  /* ---------- toast ---------- */
  let toastTimer;
  function toast(msg, isError, sticky) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('error', !!isError);
    t.classList.add('show');
    clearTimeout(toastTimer);
    if (!sticky) toastTimer = setTimeout(() => t.classList.remove('show'), msg.length > 90 ? 6500 : 3200);
  }

  /* ---------- header shadow on scroll ---------- */
  const header = $('.site-header');
  window.addEventListener('scroll', () => header.classList.toggle('scrolled', window.scrollY > 8), { passive: true });

  $('#year').textContent = new Date().getFullYear();

  /* ---------- init ---------- */
  // real photo mockups (js/photos.js)
  const photos =
    window.WMG.createPhotoStudio &&
    window.WMG.createPhotoStudio({
      imageFor,
      quality: () => QUALITY[state.quality],
      qualityLabel: () => state.quality.toUpperCase(),
      toast,
      saveBlob,
      canvasToBlob,
      prefix,
      slug,
    });
  buildThemeButtons();
  buildTemplatePicker();
  buildGallery();
  buildLifeFilter();
  renderAll();
  // re-render once web fonts are ready so canvas text uses Inter
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => scheduleRender(0));
})();
