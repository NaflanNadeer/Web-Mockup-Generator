/* =========================================================
   Web Mockup Generator: device templates, scenes & renderer
   All frames are drawn procedurally on <canvas>.
   ========================================================= */
(function () {
  const WMG = (window.WMG = window.WMG || {});

  /* ---------- drawing helpers ---------- */
  function rr(ctx, x, y, w, h, r) {
    const [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    ctx.arcTo(x + w, y, x + w, y + tr, tr);
    ctx.lineTo(x + w, y + h - br);
    ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
    ctx.lineTo(x + bl, y + h);
    ctx.arcTo(x, y + h, x, y + h - bl, bl);
    ctx.lineTo(x, y + tl);
    ctx.arcTo(x, y, x + tl, y, tl);
    ctx.closePath();
  }
  function grad(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  }
  function fillRR(ctx, x, y, w, h, r, fill) {
    rr(ctx, x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function circle(ctx, x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function poly(ctx, pts, fill) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function hairline(ctx, x, y, w, h, r) {
    rr(ctx, x, y, w, h, r);
    ctx.strokeStyle = 'rgba(0,0,0,0.09)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  /** metal edge, body and front glass of a slab device (phone or tablet) */
  function slab(ctx, t, x, y, w, h, r, front) {
    fillRR(ctx, x, y, w, h, r, grad(ctx, x, 0, x + w, 0, t.edge));
    fillRR(ctx, x + 8, y + 8, w - 16, h - 16, r - 8, t.body);
    const f = front == null ? 16 : front;
    fillRR(ctx, x + f, y + f, w - f * 2, h - f * 2, Math.max(r - f, 4), t.bezel);
    if (t.lightFront) hairline(ctx, x + f, y + f, w - f * 2, h - f * 2, Math.max(r - f, 4));
  }
  function lens(ctx, x, y, r) {
    circle(ctx, x, y, r, '#14171d');
    circle(ctx, x, y, r * 0.48, '#26304a');
    circle(ctx, x - r * 0.2, y - r * 0.2, r * 0.16, 'rgba(255,255,255,0.35)');
  }
  function homeButton(ctx, t, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = t.ring;
    ctx.lineWidth = r * 0.1;
    ctx.stroke();
  }

  /* ---------- frame finishes ---------- */
  const THEMES = {
    midnight: {
      label: 'Midnight',
      swatch: 'linear-gradient(135deg,#55575e,#1a1b1f)',
      edge: ['#55575e', '#2a2b30', '#1c1d21', '#2a2b30', '#55575e'],
      body: '#1a1b1f',
      bezel: '#0a0a0b',
      lightFront: false,
      button: '#2e3035',
      deck: ['#4a4c52', '#2b2d31'],
      under: ['#26272b', '#141517'],
      notch: '#1c1d21',
      stand: ['#2a2b30', '#4a4c52', '#2a2b30'],
      ring: '#3a3c42',
      cover: '#2c3340',
      chrome: '#202124',
      chrome2: '#2d2e31',
      chromeBorder: '#34363a',
      pill: '#303236',
      pillText: '#c9ccd1',
    },
    silver: {
      label: 'Silver',
      swatch: 'linear-gradient(135deg,#f5f6f8,#b9bdc4)',
      edge: ['#f5f6f8', '#cfd2d8', '#b9bdc4', '#cfd2d8', '#f5f6f8'],
      body: '#e3e5e9',
      bezel: '#fbfbfc',
      lightFront: true,
      button: '#c4c7cd',
      deck: ['#eef0f2', '#c9ccd2'],
      under: ['#bfc2c8', '#9a9ea6'],
      notch: '#c4c7cd',
      stand: ['#c3c6cc', '#eef0f2', '#c3c6cc'],
      ring: '#d2d5da',
      cover: '#cfc9bf',
      chrome: '#f1f2f4',
      chrome2: '#e3e5e8',
      chromeBorder: '#d6d9de',
      pill: '#ffffff',
      pillText: '#4a4f57',
    },
    champagne: {
      label: 'Champagne',
      swatch: 'linear-gradient(135deg,#f6ead6,#c4a77c)',
      edge: ['#f6ead6', '#dcc6a2', '#c4a77c', '#dcc6a2', '#f6ead6'],
      body: '#e4d3b6',
      bezel: '#0b0a09',
      lightFront: false,
      button: '#cdb48c',
      deck: ['#f1e5cf', '#cfb68f'],
      under: ['#c6ad86', '#a38a64'],
      notch: '#cdb48c',
      stand: ['#cdb48c', '#f3e7d2', '#cdb48c'],
      ring: '#2a2622',
      cover: '#b9a387',
      chrome: '#f7f2ea',
      chrome2: '#ece3d4',
      chromeBorder: '#ddd2c0',
      pill: '#ffffff',
      pillText: '#5a4e3c',
    },
    forest: {
      label: 'Emerald',
      swatch: 'linear-gradient(135deg,#4c907e,#0f3b32)',
      edge: ['#4c907e', '#21584b', '#123a31', '#21584b', '#4c907e'],
      body: '#15433a',
      bezel: '#0a0b0b',
      lightFront: false,
      button: '#1f5246',
      deck: ['#3f8170', '#1a4a3f'],
      under: ['#1a473c', '#0c2a23'],
      notch: '#16463b',
      stand: ['#1d5044', '#4a8d7b', '#1d5044'],
      ring: '#2a6656',
      cover: '#1f5a4c',
      chrome: '#0f3b32',
      chrome2: '#174a3f',
      chromeBorder: '#1e5548',
      pill: '#1d5145',
      pillText: '#d4ebe4',
    },
  };

  /* ---------- device templates ----------
     Each model: w, h, screen {x,y,w,h,r}, optional statusBar {h, layout, color},
     body(ctx, t, opts), overlay(ctx, t, opts), sceneScale (relative size in scenes),
     slot (which screenshot it uses, defaults to its category's slot). */
  const CATEGORIES = {
    phone: {
      label: 'Phone',
      slot: 'mobile',
      models: {
        island: {
          name: 'Island',
          desc: 'Rounded edges, pill-shaped camera',
          w: 920, h: 1840,
          screen: { x: 58, y: 48, w: 804, h: 1744, r: 104 },
          statusBar: { h: 118, layout: 'split' },
          body(ctx, t) {
            ctx.fillStyle = t.button;
            [[0, 330, 96], [0, 480, 170], [0, 680, 170], [904, 540, 260]].forEach(([x, y, h]) => {
              rr(ctx, x, y, 16, h, 6); ctx.fill();
            });
            fillRR(ctx, 10, 0, 900, 1840, 150, grad(ctx, 10, 0, 910, 0, t.edge));
            fillRR(ctx, 18, 8, 884, 1824, 142, t.body);
            fillRR(ctx, 26, 16, 868, 1808, 134, t.bezel);
            if (t.lightFront) hairline(ctx, 26, 16, 868, 1808, 134);
          },
          overlay(ctx) {
            fillRR(ctx, 340, 74, 240, 70, 35, '#000');
            lens(ctx, 540, 109, 14);
          },
        },
        notch: {
          name: 'Notch',
          desc: 'Wide top notch, slim bezels',
          w: 920, h: 1840,
          screen: { x: 60, y: 52, w: 800, h: 1736, r: 96 },
          statusBar: { h: 112, layout: 'split' },
          sceneScale: 1,
          body(ctx, t) {
            ctx.fillStyle = t.button;
            [[0, 360, 90], [0, 500, 150], [0, 680, 150], [904, 560, 240]].forEach(([x, y, h]) => {
              rr(ctx, x, y, 16, h, 6); ctx.fill();
            });
            slab(ctx, t, 10, 0, 900, 1840, 140, 20);
          },
          overlay(ctx) {
            const nw = 320, x0 = 460 - nw / 2, y0 = 52;
            ctx.beginPath();
            ctx.moveTo(x0 - 24, y0);
            ctx.arcTo(x0, y0, x0, y0 + 24, 24);
            ctx.lineTo(x0, y0 + 46);
            ctx.arcTo(x0, y0 + 82, x0 + 38, y0 + 82, 38);
            ctx.lineTo(x0 + nw - 38, y0 + 82);
            ctx.arcTo(x0 + nw, y0 + 82, x0 + nw, y0 + 46, 38);
            ctx.lineTo(x0 + nw, y0 + 24);
            ctx.arcTo(x0 + nw, y0, x0 + nw + 24, y0, 24);
            ctx.closePath();
            ctx.fillStyle = '#000';
            ctx.fill();
            fillRR(ctx, 410, 72, 90, 12, 6, '#1a1c22');
            lens(ctx, 540, 78, 12);
          },
        },
        punch: {
          name: 'Punch-hole',
          desc: 'Tall 20:9 screen, flat edges',
          w: 900, h: 1920,
          screen: { x: 32, y: 32, w: 820, h: 1856, r: 70 },
          statusBar: { h: 100, layout: 'android' },
          sceneScale: 0.98,
          body(ctx, t) {
            ctx.fillStyle = t.button;
            rr(ctx, 880, 420, 20, 220, 6); ctx.fill();
            rr(ctx, 880, 700, 20, 140, 6); ctx.fill();
            fillRR(ctx, 0, 0, 884, 1920, 96, grad(ctx, 0, 0, 884, 0, [t.edge[1], t.edge[0], t.edge[1]]));
            fillRR(ctx, 10, 10, 864, 1900, 88, t.bezel);
            if (t.lightFront) hairline(ctx, 10, 10, 864, 1900, 88);
          },
          overlay(ctx) {
            lens(ctx, 442, 82, 22);
          },
        },
        classic: {
          name: 'Classic',
          desc: 'Home button, 16:9 screen',
          w: 880, h: 1800,
          screen: { x: 60, y: 230, w: 760, h: 1340, r: 0 },
          statusBar: { h: 52, layout: 'classic' },
          sceneScale: 0.98,
          body(ctx, t) {
            slab(ctx, t, 0, 0, 880, 1800, 130, 8);
          },
          overlay(ctx, t) {
            fillRR(ctx, 380, 118, 120, 16, 8, t.lightFront ? '#b9bcc2' : '#22242a');
            lens(ctx, 330, 126, 13);
            homeButton(ctx, t, 440, 1688, 72);
          },
        },
      },
    },

    tablet: {
      label: 'Tablet',
      slot: 'tablet',
      models: {
        modern: {
          name: 'Modern',
          desc: 'Even, slim bezels',
          w: 1440, h: 1900,
          screen: { x: 72, y: 72, w: 1296, h: 1756, r: 40 },
          body(ctx, t) {
            slab(ctx, t, 0, 0, 1440, 1900, 104, 14);
          },
          overlay(ctx) {
            lens(ctx, 720, 43, 11);
          },
        },
        classic: {
          name: 'Classic',
          desc: 'Home button, 4:3 screen',
          w: 1500, h: 2020,
          screen: { x: 120, y: 170, w: 1260, h: 1680, r: 0 },
          sceneScale: 1.04,
          body(ctx, t) {
            slab(ctx, t, 0, 0, 1500, 2020, 110, 10);
          },
          overlay(ctx, t) {
            lens(ctx, 750, 88, 12);
            homeButton(ctx, t, 750, 1936, 50);
          },
        },
        slim: {
          name: 'Slim',
          desc: 'Taller 16:10 shape, flat edges',
          w: 1360, h: 1940,
          screen: { x: 50, y: 50, w: 1260, h: 1840, r: 34 },
          sceneScale: 0.95,
          body(ctx, t) {
            fillRR(ctx, 0, 0, 1360, 1940, 70, grad(ctx, 0, 0, 1360, 0, [t.edge[1], t.edge[0], t.edge[1]]));
            fillRR(ctx, 10, 10, 1340, 1920, 62, t.bezel);
            if (t.lightFront) hairline(ctx, 10, 10, 1340, 1920, 62);
          },
          overlay(ctx) {
            lens(ctx, 680, 30, 9);
          },
        },
        landscape: {
          name: 'Landscape',
          desc: 'Held sideways (uses the desktop screenshot)',
          slot: 'desktop',
          w: 2000, h: 1460,
          screen: { x: 72, y: 72, w: 1856, h: 1316, r: 38 },
          sceneScale: 1.36,
          body(ctx, t) {
            slab(ctx, t, 0, 0, 2000, 1460, 104, 14);
          },
          overlay(ctx) {
            lens(ctx, 1000, 43, 11);
          },
        },
      },
    },

    laptop: {
      label: 'Laptop',
      slot: 'laptop',
      models: {
        modern: {
          name: 'Modern',
          desc: 'Thin bezels, slim deck',
          w: 2200, h: 1250,
          screen: { x: 254, y: 58, w: 1692, h: 1058, r: 0 },
          body(ctx, t) {
            fillRR(ctx, 200, 0, 1800, 1172, [54, 54, 0, 0], grad(ctx, 200, 0, 2000, 0, t.edge));
            fillRR(ctx, 208, 8, 1784, 1164, [48, 48, 0, 0], '#0a0a0b');
            ctx.fillStyle = grad(ctx, 0, 1158, 0, 1172, ['#1a1a1c', '#3a3b3f']);
            ctx.fillRect(208, 1158, 1784, 14);
            fillRR(ctx, 0, 1170, 2200, 46, [8, 8, 0, 0], grad(ctx, 0, 1170, 0, 1216, t.deck));
            fillRR(ctx, 24, 1214, 2152, 34, [0, 0, 80, 80], grad(ctx, 0, 1214, 0, 1248, t.under));
            fillRR(ctx, 940, 1170, 320, 18, [0, 0, 18, 18], t.notch);
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.fillRect(8, 1171, 2184, 2);
          },
          overlay(ctx) {
            circle(ctx, 1100, 33, 8, '#1d2029');
          },
        },
        notch: {
          name: 'Edge-to-edge',
          desc: 'Camera notch and menu bar',
          w: 2200, h: 1250,
          screen: { x: 230, y: 30, w: 1740, h: 1110, r: [22, 22, 0, 0] },
          statusBar: { h: 44, layout: 'bar', color: '#000000' },
          body(ctx, t) {
            fillRR(ctx, 200, 0, 1800, 1172, [44, 44, 0, 0], grad(ctx, 200, 0, 2000, 0, t.edge));
            fillRR(ctx, 206, 6, 1788, 1166, [40, 40, 0, 0], '#0a0a0b');
            ctx.fillStyle = grad(ctx, 0, 1158, 0, 1172, ['#1a1a1c', '#3a3b3f']);
            ctx.fillRect(206, 1158, 1788, 14);
            fillRR(ctx, 0, 1170, 2200, 44, [8, 8, 0, 0], grad(ctx, 0, 1170, 0, 1214, t.deck));
            fillRR(ctx, 30, 1212, 2140, 30, [0, 0, 70, 70], grad(ctx, 0, 1212, 0, 1242, t.under));
            fillRR(ctx, 950, 1170, 300, 16, [0, 0, 16, 16], t.notch);
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.fillRect(8, 1171, 2184, 2);
          },
          overlay(ctx) {
            fillRR(ctx, 1100 - 105, 29, 210, 44, [0, 0, 16, 16], '#000');
            circle(ctx, 1100, 50, 7, '#1d2232');
          },
        },
        classic: {
          name: 'Classic',
          desc: 'Thick bezel, wedge-shaped base',
          w: 2300, h: 1320,
          screen: { x: 340, y: 90, w: 1620, h: 1012, r: 0 },
          sceneScale: 1.05,
          body(ctx, t) {
            fillRR(ctx, 250, 0, 1800, 1206, [30, 30, 0, 0], grad(ctx, 250, 0, 2050, 0, t.edge));
            fillRR(ctx, 262, 12, 1776, 1194, [22, 22, 0, 0], '#111214');
            poly(ctx, [[250, 1200], [2050, 1200], [2300, 1284], [0, 1284]], grad(ctx, 0, 1200, 0, 1284, t.deck));
            fillRR(ctx, 0, 1282, 2300, 32, [0, 0, 22, 22], grad(ctx, 0, 1282, 0, 1314, t.under));
            ctx.fillStyle = 'rgba(0,0,0,0.12)';
            poly(ctx, [[930, 1228], [1370, 1228], [1400, 1270], [900, 1270]], 'rgba(0,0,0,0.10)');
            fillRR(ctx, 120, 1310, 120, 10, 5, '#111');
            fillRR(ctx, 2060, 1310, 120, 10, 5, '#111');
          },
          overlay(ctx) {
            circle(ctx, 1150, 50, 9, '#24272f');
          },
        },
        unibody: {
          name: 'Unibody',
          desc: 'Metal rim, glossy black bezel, deep base',
          w: 2260, h: 1320,
          screen: { x: 275, y: 75, w: 1710, h: 1069, r: 0 },
          sceneScale: 1.03,
          body(ctx, t) {
            // lid: thin metal rim around a black glass panel
            fillRR(ctx, 205, 0, 1850, 1212, [80, 80, 0, 0], grad(ctx, 205, 0, 2055, 0, t.edge));
            fillRR(ctx, 214, 9, 1832, 1203, [72, 72, 0, 0], '#060607');
            ctx.fillStyle = grad(ctx, 0, 1192, 0, 1210, ['#141416', '#2c2d31']);
            ctx.fillRect(214, 1192, 1832, 18);
            // deck
            fillRR(ctx, 0, 1206, 2260, 58, [12, 12, 0, 0], grad(ctx, 0, 1206, 0, 1264, [t.deck[0], t.deck[0], t.deck[1]]));
            ctx.fillStyle = 'rgba(255,255,255,0.55)';
            ctx.fillRect(10, 1207, 2240, 3);
            // thumb notch
            fillRR(ctx, 970, 1206, 320, 30, [0, 0, 28, 28], grad(ctx, 0, 1206, 0, 1236, [t.notch, t.deck[1]]));
            // curved underside
            fillRR(ctx, 70, 1262, 2120, 52, [0, 0, 120, 120], grad(ctx, 0, 1262, 0, 1314, t.under));
          },
          overlay(ctx) {
            circle(ctx, 1130, 40, 10, '#1b1e26');
            circle(ctx, 1130, 40, 4, '#2c3446');
          },
        },
        twoInOne: {
          name: '2-in-1',
          desc: 'Tablet with kickstand and keyboard cover',
          w: 2000, h: 1330,
          screen: { x: 160, y: 60, w: 1680, h: 1100, r: 8 },
          sceneScale: 0.92,
          body(ctx, t) {
            poly(ctx, [[260, 1220], [1740, 1220], [1700, 1250], [300, 1250]], 'rgba(0,0,0,0.25)');
            fillRR(ctx, 100, 0, 1800, 1220, 40, grad(ctx, 100, 0, 1900, 0, t.edge));
            fillRR(ctx, 108, 8, 1784, 1204, 34, t.bezel);
            if (t.lightFront) hairline(ctx, 108, 8, 1784, 1204, 34);
            fillRR(ctx, 40, 1240, 1920, 64, [10, 10, 30, 30], t.cover);
            ctx.fillStyle = 'rgba(255,255,255,0.12)';
            ctx.fillRect(48, 1241, 1904, 3);
            fillRR(ctx, 60, 1300, 1880, 18, [0, 0, 18, 18], 'rgba(0,0,0,0.22)');
          },
          overlay(ctx) {
            lens(ctx, 1000, 34, 9);
          },
        },
      },
    },

    desktop: {
      label: 'Desktop',
      slot: 'desktop',
      models: {
        monitor: {
          name: 'Monitor',
          desc: 'Display on a tapered stand',
          w: 1900, h: 1600,
          screen: { x: 52, y: 52, w: 1796, h: 1010, r: 0 },
          body(ctx, t) {
            poly(ctx, [[865, 1120], [1035, 1120], [1085, 1540], [815, 1540]], grad(ctx, 815, 0, 1085, 0, t.stand));
            ctx.fillStyle = 'rgba(0,0,0,0.18)';
            ctx.fillRect(862, 1120, 176, 26);
            fillRR(ctx, 600, 1528, 700, 62, [16, 16, 30, 30], grad(ctx, 0, 1528, 0, 1590, t.deck));
            fillRR(ctx, 0, 0, 1900, 1130, 30, grad(ctx, 0, 0, 1900, 0, t.edge));
            fillRR(ctx, 10, 10, 1880, 1110, 24, '#0a0a0b');
            fillRR(ctx, 10, 1072, 1880, 48, [0, 0, 24, 24], t.body);
          },
        },
        allInOne: {
          name: 'All-in-One',
          desc: 'Big chin, slim angled foot',
          w: 1900, h: 1660,
          screen: { x: 50, y: 50, w: 1800, h: 1013, r: 0 },
          body(ctx, t) {
            poly(ctx, [[790, 1250], [1110, 1250], [1170, 1622], [730, 1622]], grad(ctx, 730, 0, 1170, 0, t.stand));
            fillRR(ctx, 680, 1612, 540, 26, 13, grad(ctx, 0, 1612, 0, 1638, t.under));
            fillRR(ctx, 0, 0, 1900, 1260, 34, grad(ctx, 0, 0, 1900, 0, t.edge));
            fillRR(ctx, 8, 8, 1884, 1244, 28, t.body);
            fillRR(ctx, 12, 12, 1876, 1098, [24, 24, 0, 0], t.bezel);
            if (t.lightFront) hairline(ctx, 12, 12, 1876, 1098, [24, 24, 0, 0]);
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(12, 1110, 1876, 2);
          },
          overlay(ctx) {
            circle(ctx, 950, 31, 7, '#1d2029');
          },
        },
        classicAio: {
          name: 'Classic AIO',
          desc: 'Edge-to-edge glass, tall metal chin',
          w: 1700, h: 1345,
          screen: { x: 58, y: 60, w: 1584, h: 891, r: 0 },
          body(ctx, t) {
            // tapered stand that flares into a thin foot
            ctx.beginPath();
            ctx.moveTo(640, 1150);
            ctx.lineTo(1060, 1150);
            ctx.lineTo(1080, 1290);
            ctx.quadraticCurveTo(1088, 1318, 1150, 1322);
            ctx.lineTo(550, 1322);
            ctx.quadraticCurveTo(612, 1318, 620, 1290);
            ctx.closePath();
            ctx.fillStyle = grad(ctx, 550, 0, 1150, 0, t.stand);
            ctx.fill();
            ctx.fillStyle = 'rgba(0,0,0,0.16)';
            ctx.fillRect(640, 1150, 420, 22);
            fillRR(ctx, 540, 1318, 620, 16, 8, grad(ctx, 0, 1318, 0, 1334, t.under));
            // aluminium body: chin shows below the glass
            fillRR(ctx, 0, 0, 1700, 1162, 46, grad(ctx, 0, 0, 1700, 0, t.edge));
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(40, 1008, 1620, 3);
            // black glass front
            fillRR(ctx, 0, 0, 1700, 1006, [46, 46, 0, 0], '#070708');
            rr(ctx, 1, 1, 1698, 1005, [46, 46, 0, 0]);
            ctx.strokeStyle = 'rgba(255,255,255,0.10)';
            ctx.lineWidth = 2;
            ctx.stroke();
          },
          overlay(ctx) {
            circle(ctx, 850, 30, 8, '#1b1e26');
            circle(ctx, 850, 30, 3, '#2c3446');
          },
        },
        ultrawide: {
          name: 'Ultrawide',
          desc: '21:9 panel with a wide stand',
          w: 2400, h: 1440,
          screen: { x: 30, y: 30, w: 2340, h: 1002, r: 0 },
          sceneScale: 1.22,
          body(ctx, t) {
            fillRR(ctx, 1140, 900, 120, 460, 18, grad(ctx, 1140, 0, 1260, 0, t.stand));
            poly(ctx, [[1150, 1340], [1250, 1340], [1600, 1412], [800, 1412]], grad(ctx, 0, 1340, 0, 1412, t.deck));
            fillRR(ctx, 790, 1404, 820, 24, [0, 0, 12, 12], grad(ctx, 0, 1404, 0, 1428, t.under));
            fillRR(ctx, 0, 0, 2400, 1060, 24, grad(ctx, 0, 0, 2400, 0, t.edge));
            fillRR(ctx, 8, 8, 2384, 1044, 18, '#0a0a0b');
            fillRR(ctx, 8, 1036, 2384, 16, [0, 0, 18, 18], t.body);
          },
        },
        studio: {
          name: 'Studio',
          desc: 'Thin bezels, height-adjustable arm',
          w: 1900, h: 1560,
          screen: { x: 34, y: 34, w: 1832, h: 1052, r: 0 },
          body(ctx, t) {
            fillRR(ctx, 860, 500, 180, 1000, 22, grad(ctx, 860, 0, 1040, 0, t.stand));
            ctx.fillStyle = 'rgba(0,0,0,0.18)';
            ctx.fillRect(860, 1120, 180, 22);
            fillRR(ctx, 620, 1484, 660, 56, [10, 10, 26, 26], grad(ctx, 0, 1484, 0, 1540, t.deck));
            fillRR(ctx, 0, 0, 1900, 1120, 20, grad(ctx, 0, 0, 1900, 0, t.edge));
            fillRR(ctx, 6, 6, 1888, 1108, 16, '#0a0a0b');
          },
        },
      },
    },

    browser: {
      label: 'Browser',
      slot: 'desktop',
      models: {
        classic: {
          name: 'Classic',
          desc: 'Window controls and a centered address bar',
          w: 1800, h: 1205,
          screen: { x: 0, y: 80, w: 1800, h: 1125, r: [0, 0, 22, 22] },
          body(ctx, t, opts) {
            fillRR(ctx, 0, 0, 1800, 1205, 22, t.chrome);
            trafficLights(ctx, 44, 40, 12, 40);
            addressBar(ctx, t, opts, 450, 18, 900, 44, 22);
          },
          overlay: windowBorder(1800, 1205, 22),
        },
        tabbed: {
          name: 'Tabbed',
          desc: 'Tab strip and a full toolbar',
          w: 1800, h: 1250,
          screen: { x: 0, y: 126, w: 1800, h: 1124, r: [0, 0, 22, 22] },
          body(ctx, t, opts) {
            fillRR(ctx, 0, 0, 1800, 1250, 22, t.chrome2);
            trafficLights(ctx, 40, 32, 11, 36);
            // active tab
            fillRR(ctx, 150, 10, 380, 50, [14, 14, 0, 0], t.chrome);
            circle(ctx, 182, 35, 10, '#0f5c4d');
            ctx.font = '500 20px Inter, system-ui, sans-serif';
            ctx.fillStyle = t.pillText;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(clip((opts && opts.url) || 'Your website', 26), 204, 36);
            ctx.globalAlpha = 0.55;
            ctx.fillText('New tab', 580, 36);
            ctx.fillText('+', 720, 34);
            ctx.globalAlpha = 1;
            // toolbar
            ctx.fillStyle = t.chrome;
            ctx.fillRect(0, 60, 1800, 66);
            ctx.strokeStyle = t.pillText;
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            [[40, -1], [90, 1]].forEach(([x, d]) => {
              ctx.beginPath();
              ctx.moveTo(x + 8 * d, 82);
              ctx.lineTo(x - 2 * d, 93);
              ctx.lineTo(x + 8 * d, 104);
              ctx.stroke();
            });
            ctx.beginPath();
            ctx.arc(146, 93, 11, -Math.PI * 0.2, Math.PI * 1.5);
            ctx.stroke();
            addressBar(ctx, t, opts, 190, 72, 1480, 42, 21, 'left');
            [1720, 1760].forEach((x) => circle(ctx, x, 93, 4, t.pillText));
          },
          overlay: windowBorder(1800, 1250, 22),
        },
        minimal: {
          name: 'Minimal',
          desc: 'Just the window controls',
          w: 1800, h: 1169,
          screen: { x: 0, y: 44, w: 1800, h: 1125, r: [0, 0, 18, 18] },
          body(ctx, t) {
            fillRR(ctx, 0, 0, 1800, 1169, 18, t.chrome);
            trafficLights(ctx, 30, 22, 8, 26);
          },
          overlay: windowBorder(1800, 1169, 18),
        },
        win: {
          name: 'Square',
          desc: 'Square corners, controls on the right',
          w: 1800, h: 1215,
          screen: { x: 0, y: 90, w: 1800, h: 1125, r: 0 },
          body(ctx, t, opts) {
            ctx.fillStyle = t.chrome;
            ctx.fillRect(0, 0, 1800, 1215);
            ctx.fillStyle = t.chrome2;
            ctx.fillRect(0, 0, 1800, 40);
            ctx.strokeStyle = t.pillText;
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(1620, 20); ctx.lineTo(1640, 20); ctx.stroke();
            ctx.strokeRect(1690, 11, 18, 18);
            ctx.beginPath();
            ctx.moveTo(1756, 11); ctx.lineTo(1774, 29);
            ctx.moveTo(1774, 11); ctx.lineTo(1756, 29);
            ctx.stroke();
            ctx.font = '500 18px Inter, system-ui, sans-serif';
            ctx.fillStyle = t.pillText;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(clip((opts && opts.url) || 'Your website', 40), 24, 21);
            addressBar(ctx, t, opts, 24, 48, 1752, 34, 6, 'left');
          },
          overlay(ctx, t) {
            ctx.strokeStyle = t.chromeBorder;
            ctx.lineWidth = 2;
            ctx.strokeRect(1, 1, 1798, 1213);
          },
        },
      },
    },
  };

  function clip(s, n) {
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }
  function trafficLights(ctx, x, y, r, gap) {
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => circle(ctx, x + i * gap, y, r, c));
  }
  function addressBar(ctx, t, opts, x, y, w, h, r, align) {
    fillRR(ctx, x, y, w, h, r, t.pill);
    if (t.lightFront || t === THEMES.champagne) {
      rr(ctx, x, y, w, h, r);
      ctx.strokeStyle = t.chromeBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const label = (opts && opts.url) || 'yourwebsite.com';
    const fs = Math.round(h * 0.5);
    ctx.font = `500 ${fs}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = t.pillText;
    ctx.textBaseline = 'middle';
    const cy = y + h / 2;
    let lx;
    if (align === 'left') {
      lx = x + h * 0.6;
      ctx.textAlign = 'left';
      ctx.fillText(label, lx + fs * 0.9, cy + 1);
    } else {
      ctx.textAlign = 'center';
      const tw = ctx.measureText(label).width;
      ctx.fillText(label, x + w / 2 + fs * 0.5, cy + 1);
      lx = x + w / 2 - tw / 2 - fs * 0.25;
    }
    // lock icon
    const s = fs / 22;
    ctx.strokeStyle = t.pillText;
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.arc(lx, cy - 4 * s, 6 * s, Math.PI, 0);
    ctx.stroke();
    fillRR(ctx, lx - 9 * s, cy - 3 * s, 18 * s, 14 * s, 3 * s, t.pillText);
  }
  function windowBorder(w, h, r) {
    return function (ctx, t) {
      rr(ctx, 1, 1, w - 2, h - 2, r);
      ctx.strokeStyle = t.chromeBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
    };
  }

  /* ---------- scenes (multi-device compositions) ----------
     item: [category, centerX (fraction of W), width (fraction of W), bottom (fraction of H)]
     Sizes are scaled by each chosen model's sceneScale, then the whole group is fit into the canvas. */
  const SCENES = {
    all: {
      id: 'all',
      name: 'All Devices',
      W: 2400, H: 880,
      items: [
        ['desktop', 0.395, 0.4, 0.975],
        ['laptop', 0.695, 0.42, 1],
        ['tablet', 0.165, 0.15, 0.985],
        ['phone', 0.2575, 0.075, 1],
      ],
    },
    three: {
      id: 'three',
      name: '3 Devices',
      W: 2400, H: 880,
      items: [
        ['desktop', 0.55, 0.44, 0.975],
        ['tablet', 0.3, 0.16, 0.985],
        ['phone', 0.3975, 0.075, 1],
      ],
    },
    laptopPhone: {
      id: 'laptopPhone',
      name: 'Laptop + Phone',
      W: 2400, H: 880,
      items: [
        ['laptop', 0.48, 0.52, 0.985],
        ['phone', 0.71, 0.1, 1],
      ],
    },
    tabletPhone: {
      id: 'tabletPhone',
      name: 'Tablet + Phone',
      W: 2400, H: 880,
      items: [
        ['tablet', 0.47, 0.24, 0.985],
        ['phone', 0.595, 0.11, 1],
      ],
    },
  };

  /* ---------- screen content helpers ---------- */
  function sampleTopColor(img) {
    if (!img) return '#ffffff';
    try {
      const c = document.createElement('canvas');
      c.width = 24;
      c.height = 1;
      const x = c.getContext('2d');
      const iw = img.naturalWidth || img.width;
      x.drawImage(img, 0, 0, iw, 2, 0, 0, 24, 1);
      const d = x.getImageData(0, 0, 24, 1).data;
      const buckets = {};
      for (let i = 0; i < 24; i++) {
        const px = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
        const key = px.map((v) => v >> 4).join(',');
        (buckets[key] = buckets[key] || []).push(px);
      }
      const top = Object.values(buckets).sort((a, b) => b.length - a.length)[0];
      const avg = [0, 1, 2].map((k) => Math.round(top.reduce((s, p) => s + p[k], 0) / top.length));
      return `rgb(${avg.join(',')})`;
    } catch (e) {
      return '#ffffff';
    }
  }
  function isLight(color) {
    const m = color.match(/\d+/g);
    if (color[0] === '#') {
      const n = parseInt(color.slice(1), 16);
      return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150;
    }
    if (!m) return true;
    const [r, g, b] = m.map(Number);
    return 0.299 * r + 0.587 * g + 0.114 * b > 150;
  }
  /** signal + wifi + battery, right-aligned at rightX; u = scale unit */
  function statusIcons(ctx, rightX, cy, u, fg, withSignal = true) {
    let x = rightX - (withSignal ? 175 : 117) * u;
    if (withSignal) {
      for (let i = 0; i < 4; i++) {
        const bh = (10 + i * 6) * u;
        fillRR(ctx, x + i * 11 * u, cy + 14 * u - bh, 7 * u, bh, 2 * u, fg);
      }
      x += 58 * u;
    }
    const wx = x + 22 * u, wy = cy + 12 * u;
    ctx.lineWidth = 5 * u;
    ctx.lineCap = 'round';
    [22, 14].forEach((r) => {
      ctx.beginPath();
      ctx.arc(wx, wy, r * u, -Math.PI * 0.75, -Math.PI * 0.25);
      ctx.stroke();
    });
    circle(ctx, wx, wy - 2 * u, 4 * u, fg);
    const btx = x + 58 * u, bty = cy - 12 * u;
    rr(ctx, btx, bty, 52 * u, 26 * u, 8 * u);
    ctx.lineWidth = 3 * u;
    ctx.globalAlpha = 0.45;
    ctx.stroke();
    ctx.globalAlpha = 1;
    fillRR(ctx, btx + 4 * u, bty + 4 * u, 40 * u, 18 * u, 5 * u, fg);
    fillRR(ctx, btx + 55 * u, bty + 8 * u, 4 * u, 10 * u, 2 * u, fg);
  }
  function drawStatusBar(ctx, s, sb, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(s.x, s.y, s.w, sb.h);
    if (sb.layout === 'bar') return;
    const fg = isLight(bg) ? '#0b0b0c' : '#ffffff';
    ctx.fillStyle = fg;
    ctx.strokeStyle = fg;
    ctx.textBaseline = 'middle';
    if (sb.layout === 'split') {
      const u = sb.h / 118;
      const cy = s.y + sb.h * 0.54;
      ctx.font = `600 ${40 * u}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('9:41', s.x + s.w * 0.19, cy + 2 * u);
      statusIcons(ctx, s.x + s.w * 0.92, cy, u * 0.85, fg);
    } else if (sb.layout === 'android') {
      const u = sb.h / 100;
      const cy = s.y + sb.h * 0.52;
      ctx.font = `500 ${36 * u}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText('12:30', s.x + 52 * u, cy + 2 * u);
      statusIcons(ctx, s.x + s.w - 44 * u, cy, u * 0.9, fg);
    } else {
      const u = sb.h / 80;
      const cy = s.y + sb.h * 0.5;
      ctx.font = `600 ${38 * u}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('9:41 AM', s.x + s.w / 2, cy + 2 * u);
      for (let i = 0; i < 4; i++) {
        const bh = (10 + i * 6) * u;
        fillRR(ctx, s.x + 24 * u + i * 11 * u, cy + 14 * u - bh, 7 * u, bh, 2 * u, fg);
      }
      statusIcons(ctx, s.x + s.w - 20 * u, cy, u, fg, false);
    }
  }
  function drawCover(ctx, img, x, y, w, h) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    let scale = w / iw;
    if (ih * scale < h) scale = h / ih;
    const dw = iw * scale, dh = ih * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x + (w - dw) / 2, y, dw, dh);
  }

  /* ---------- device renderer ---------- */
  function getModel(category, modelId) {
    const cat = CATEGORIES[category];
    return cat.models[modelId] || Object.values(cat.models)[0];
  }
  function slotFor(category, modelId) {
    return getModel(category, modelId).slot || CATEGORIES[category].slot;
  }
  function renderDevice(category, modelId, img, opts) {
    const d = getModel(category, modelId);
    const t = THEMES[opts.theme] || THEMES.midnight;
    const k = opts.scale || 1;
    const c = document.createElement('canvas');
    c.width = Math.round(d.w * k);
    c.height = Math.round(d.h * k);
    const ctx = c.getContext('2d');
    ctx.scale(k, k);
    d.body(ctx, t, opts);

    const s = d.screen;
    ctx.save();
    rr(ctx, s.x, s.y, s.w, s.h, s.r || 0);
    ctx.clip();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(s.x, s.y, s.w, s.h);
    let top = s.y, avail = s.h;
    const sb = d.statusBar;
    if (sb && (sb.layout === 'bar' || opts.statusBar)) {
      drawStatusBar(ctx, s, sb, sb.color || sampleTopColor(img));
      top += sb.h;
      avail -= sb.h;
    }
    if (img) drawCover(ctx, img, s.x, top, s.w, avail);
    if (opts.glare) {
      ctx.fillStyle = grad(ctx, s.x, s.y, s.x + s.w, s.y + s.h, [
        'rgba(255,255,255,0.12)',
        'rgba(255,255,255,0.0)',
        'rgba(255,255,255,0.0)',
      ]);
      ctx.fillRect(s.x, s.y, s.w, s.h);
    }
    ctx.restore();
    if (d.overlay) d.overlay(ctx, t, opts);
    return c;
  }

  /* ---------- backgrounds ---------- */
  function paintBackground(ctx, w, h, opts) {
    const bg = opts.background;
    if (bg === 'transparent') return;
    let fill;
    switch (bg) {
      case 'white': fill = '#ffffff'; break;
      case 'mist': fill = '#eef5f2'; break;
      case 'emerald': fill = '#0f5c4d'; break;
      case 'charcoal': fill = '#16181b'; break;
      case 'gradient': fill = grad(ctx, 0, 0, w, h, ['#0b4a3e', '#13705d', '#2a9d84']); break;
      case 'dawn': fill = grad(ctx, 0, 0, w, h, ['#f6f1e7', '#e7f1ec', '#d5e9e1']); break;
      case 'custom': fill = opts.customColor || '#ffffff'; break;
      default: fill = '#ffffff';
    }
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
  }

  function withShadow(ctx, opts, size, fn) {
    ctx.save();
    if (opts.shadow) {
      ctx.shadowColor = 'rgba(8, 24, 20, 0.30)';
      // shadow sizes are in device pixels, so convert from the current scale
      const px = ctx.getTransform().a;
      ctx.shadowBlur = size * 0.05 * px;
      ctx.shadowOffsetY = size * 0.022 * px;
    }
    fn();
    ctx.restore();
  }

  /* ---------- outputs ---------- */
  function renderSingle(deviceCanvas, opts) {
    const pad = Math.round((opts.padding / 100) * Math.max(deviceCanvas.width, deviceCanvas.height));
    const c = document.createElement('canvas');
    c.width = deviceCanvas.width + pad * 2;
    c.height = deviceCanvas.height + pad * 2;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    paintBackground(ctx, c.width, c.height, opts);
    withShadow(ctx, opts, Math.max(deviceCanvas.width, deviceCanvas.height) * 0.6, () =>
      ctx.drawImage(deviceCanvas, pad, pad)
    );
    return c;
  }

  /**
   * deviceCanvases: { phone, tablet, laptop, desktop } canvases of the chosen models
   * scales: { phone: sceneScale, ... }
   */
  function renderScene(sceneId, deviceCanvases, opts, scales = {}) {
    const sc = SCENES[sceneId];
    const pad = Math.round((opts.padding / 100) * sc.W);
    // 1. lay items out in scene units
    const boxes = sc.items.map(([cat, cx, fw, fb]) => {
      const dc = deviceCanvases[cat];
      const w = fw * sc.W * (scales[cat] || 1);
      const h = (w * dc.height) / dc.width;
      return { dc, x: cx * sc.W - w / 2, y: fb * sc.H - h, w, h };
    });
    // 2. fit the group into the canvas (shrink if needed, center horizontally, keep bottom)
    const minX = Math.min(...boxes.map((b) => b.x));
    const maxX = Math.max(...boxes.map((b) => b.x + b.w));
    const minY = Math.min(...boxes.map((b) => b.y));
    const maxY = Math.max(...boxes.map((b) => b.y + b.h));
    const k = Math.min(1, (sc.W * 0.98) / (maxX - minX), (sc.H * 0.99) / (maxY - minY));
    const offX = (sc.W - (maxX - minX) * k) / 2 - minX * k;
    const offY = sc.H - maxY * k;

    const res = opts.scale || 1;
    const c = document.createElement('canvas');
    c.width = Math.round((sc.W + pad * 2) * res);
    c.height = Math.round((sc.H + pad * 2) * res);
    const ctx = c.getContext('2d');
    ctx.scale(res, res);
    ctx.imageSmoothingQuality = 'high';
    paintBackground(ctx, sc.W + pad * 2, sc.H + pad * 2, opts);
    boxes.forEach((b) => {
      const x = pad + offX + b.x * k, y = pad + offY + b.y * k, w = b.w * k, h = b.h * k;
      withShadow(ctx, opts, w, () => ctx.drawImage(b.dc, x, y, w, h));
    });
    return c;
  }

  /* ---------- placeholder screenshots ---------- */
  function makePlaceholder(kind) {
    const dims = { mobile: [390, 844], tablet: [768, 1024], desktop: [1512, 945] }[kind];
    const [W, H] = dims;
    const c = document.createElement('canvas');
    c.width = W * 3;
    c.height = H * 3;
    const ctx = c.getContext('2d');
    ctx.scale(3, 3);
    const brand = '#0f5c4d', soft = '#e5efeb', line = '#d9e4e0', ink = '#1a2a26';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    const narrow = W < 600;
    const m = narrow ? 20 : W * 0.08;
    ctx.fillStyle = line;
    ctx.fillRect(0, 64, W, 1);
    fillRR(ctx, m, 22, 20, 20, 6, brand);
    fillRR(ctx, m + 30, 27, 80, 10, 5, ink);
    if (narrow) {
      [0, 8, 16].forEach((o) => fillRR(ctx, W - m - 22, 24 + o, 22, 3, 2, ink));
    } else {
      [0, 1, 2, 3].forEach((i) => fillRR(ctx, W / 2 - 160 + i * 90, 28, 60, 8, 4, '#9aaba6'));
      fillRR(ctx, W - m - 110, 18, 110, 30, 15, brand);
    }
    const heroH = narrow ? 360 : H * 0.52;
    ctx.fillStyle = grad(ctx, 0, 65, W, 65 + heroH, ['#f3f8f6', '#e2eee9']);
    ctx.fillRect(0, 65, W, heroH);
    const cx = W / 2;
    const tw = narrow ? W - m * 2 : Math.min(720, W * 0.6);
    const th = narrow ? 22 : W > 1000 ? 44 : 32;
    let y = 65 + (narrow ? 60 : heroH * 0.2);
    fillRR(ctx, cx - 60, y, 120, 20, 10, '#cfe2db');
    y += 40;
    fillRR(ctx, cx - tw / 2, y, tw, th, th / 2, ink);
    y += th + 14;
    fillRR(ctx, cx - tw * 0.36, y, tw * 0.72, th, th / 2, brand);
    y += th + 26;
    [1, 0.8].forEach((f) => {
      fillRR(ctx, cx - (tw * 0.8 * f) / 2, y, tw * 0.8 * f, 9, 5, '#9aaba6');
      y += 20;
    });
    y += 14;
    const bw = narrow ? 140 : 170;
    if (narrow) {
      fillRR(ctx, cx - bw / 2, y, bw, 42, 21, brand);
    } else {
      fillRR(ctx, cx - bw - 8, y, bw, 46, 23, brand);
      rr(ctx, cx + 8, y, bw, 46, 23);
      ctx.strokeStyle = brand;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    let cy = 65 + heroH + 40;
    const cols = narrow ? 1 : W > 1000 ? 3 : 2;
    const gap = 24;
    const cw = (W - m * 2 - gap * (cols - 1)) / cols;
    const ch = narrow ? 170 : 220;
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < cols; i++) {
        const x = m + i * (cw + gap);
        fillRR(ctx, x, cy, cw, ch, 16, '#ffffff');
        rr(ctx, x, cy, cw, ch, 16);
        ctx.strokeStyle = line;
        ctx.lineWidth = 1;
        ctx.stroke();
        fillRR(ctx, x + 16, cy + 16, cw - 32, ch * 0.45, 10, soft);
        fillRR(ctx, x + 16, cy + 16 + ch * 0.45 + 18, cw * 0.55, 10, 5, ink);
        fillRR(ctx, x + 16, cy + 16 + ch * 0.45 + 40, cw * 0.75, 8, 4, '#b4c2be');
      }
      cy += ch + gap;
    }
    return c;
  }

  Object.assign(WMG, {
    THEMES,
    CATEGORIES,
    SCENES,
    getModel,
    slotFor,
    renderDevice,
    renderSingle,
    renderScene,
    makePlaceholder,
  });
})();
