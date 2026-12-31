/* =========================================================
   Web Mockup Generator: lifestyle & 3D scenes
   Angled (perspective) devices and staged environments.
   Everything is drawn procedurally; screenshots are mapped
   onto device surfaces with a perspective warp.
   ========================================================= */
(function () {
  const WMG = window.WMG;
  const { THEMES } = WMG;
  const RAD = Math.PI / 180;
  // output resolution multiplier for the scene being rendered (set by renderLifestyle)
  let RES = 1;
  // device pixels per user unit for the current transform (shadow sizes ignore the transform)
  const pxOf = (ctx) => ctx.getTransform().a;

  /* ---------- small utils ---------- */
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  function rr(ctx, x, y, w, h, r) {
    const [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.arcTo(x + w, y, x + w, y + h, tr);
    ctx.arcTo(x + w, y + h, x, y + h, br);
    ctx.arcTo(x, y + h, x, y, bl);
    ctx.arcTo(x, y, x + w, y, tl);
    ctx.closePath();
  }
  function lin(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((c, i) => g.addColorStop(Array.isArray(c) ? c[0] : i / (stops.length - 1), Array.isArray(c) ? c[1] : c));
    return g;
  }
  function path(ctx, pts) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  function fillPoly(ctx, pts, fill) {
    path(ctx, pts);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function drawCover(ctx, img, x, y, w, h) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    let s = w / iw;
    if (ih * s < h) s = h / ih;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x + (w - iw * s) / 2, y, iw * s, ih * s);
  }
  /** a copy of src's shape filled with `fill` (used for device edges / thickness) */
  function silhouette(src, fill, shade = 0) {
    const c = canvas(src.width, src.height);
    const x = c.getContext('2d');
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = typeof fill === 'function' ? fill(x, c.width, c.height) : fill;
    x.fillRect(0, 0, c.width, c.height);
    if (shade) {
      x.fillStyle = `rgba(0,0,0,${shade})`;
      x.fillRect(0, 0, c.width, c.height);
    }
    return c;
  }
  function downscale(src, s) {
    if (s >= 0.9) return src;
    // halve in steps for a smoother result, then finish at the exact size
    let cur = src;
    let cw = src.width, ch = src.height;
    const tw = Math.max(2, Math.round(src.width * s)), th = Math.max(2, Math.round(src.height * s));
    while (cw / 2 > tw) {
      cw = Math.round(cw / 2);
      ch = Math.round(ch / 2);
      const c = canvas(cw, ch);
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(cur, 0, 0, cw, ch);
      cur = c;
    }
    const c = canvas(tw, th);
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, tw, th);
    return c;
  }

  /* ---------- perspective warp ---------- */
  // homography taking the unit square (0,0)(1,0)(1,1)(0,1) to quad q[0..3]
  function sq2quad(q) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
    let g = 0, h = 0;
    if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) {
      const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
      const den = dx1 * dy2 - dx2 * dy1;
      g = (sx * dy2 - dx2 * sy) / den;
      h = (dx1 * sy - sx * dy1) / den;
    }
    return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
  }
  function inv3(m) {
    const [a, b, c, d, e, f, g, h, i] = m;
    const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
    const det = a * A + b * B + c * C;
    return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map(
      (v) => v / det
    );
  }

  let GL;
  // most layers (front + edge layers) the single-pass shader composites
  const STACK_MAX = 41;
  function getGL() {
    if (GL !== undefined) return GL;
    GL = null;
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
      if (!gl) return GL;
      const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (!hp || hp.precision < 16) return GL;
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
      gl.attachShader(
        prog,
        sh(
          gl.FRAGMENT_SHADER,
          `precision highp float;
          uniform sampler2D tex; uniform vec3 r0; uniform vec3 r1; uniform vec3 r2; uniform float hgt;
          vec4 samp(vec2 px){
            vec3 p = vec3(px, 1.0);
            float w = dot(r2, p);
            vec2 uv = vec2(dot(r0, p), dot(r1, p)) / w;
            if (w <= 0.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
            return texture2D(tex, uv);
          }
          void main(){
            vec2 px = vec2(gl_FragCoord.x, hgt - gl_FragCoord.y);
            gl_FragColor = 0.25 * (samp(px + vec2(-0.25, -0.25)) + samp(px + vec2(0.25, -0.25)) +
                                   samp(px + vec2(-0.25, 0.25)) + samp(px + vec2(0.25, 0.25)));
          }`
        )
      );
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link failed');
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const lp = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(lp);
      gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.uniform1i(gl.getUniformLocation(prog, 'tex'), 0);
      GL = {
        c,
        gl,
        prog,
        max: Math.min(
          gl.getParameter(gl.MAX_TEXTURE_SIZE),
          gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
          gl.getParameter(gl.MAX_VIEWPORT_DIMS)[0],
          gl.getParameter(gl.MAX_VIEWPORT_DIMS)[1],
          8192
        ),
        u: ['r0', 'r1', 'r2', 'hgt'].reduce((o, k) => ((o[k] = gl.getUniformLocation(prog, k)), o), {}),
        last: null,
      };
      // second program: a device's front plus all of its edge layers in one pass
      try {
        if (gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) < STACK_MAX * 3 + 8) throw new Error('few uniforms');
        const p2 = gl.createProgram();
        gl.attachShader(p2, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
        gl.attachShader(
          p2,
          sh(
            gl.FRAGMENT_SHADER,
            `precision highp float;
            #define MAXL ${STACK_MAX}
            uniform sampler2D front; uniform sampler2D side;
            uniform vec3 H[${STACK_MAX * 3}]; uniform int n; uniform float hgt;
            vec4 comp(vec2 px){
              vec4 acc = vec4(0.0);
              vec3 p = vec3(px, 1.0);
              for (int i = 0; i < MAXL; i++) {
                if (i >= n) break;
                float w = dot(H[i * 3 + 2], p);
                vec2 uv = vec2(dot(H[i * 3], p), dot(H[i * 3 + 1], p)) / w;
                if (w > 0.0 && uv.x >= 0.0 && uv.y >= 0.0 && uv.x <= 1.0 && uv.y <= 1.0) {
                  vec4 s = i == 0 ? texture2D(front, uv) : texture2D(side, uv);
                  acc += (1.0 - acc.a) * s;
                  if (acc.a > 0.996) break;
                }
              }
              return acc;
            }
            void main(){
              vec2 px = vec2(gl_FragCoord.x, hgt - gl_FragCoord.y);
              gl_FragColor = 0.25 * (comp(px + vec2(-0.25, -0.25)) + comp(px + vec2(0.25, -0.25)) +
                                     comp(px + vec2(-0.25, 0.25)) + comp(px + vec2(0.25, 0.25)));
            }`
          )
        );
        gl.bindAttribLocation(p2, lp, 'p');
        gl.linkProgram(p2);
        if (!gl.getProgramParameter(p2, gl.LINK_STATUS)) throw new Error('stack link failed');
        gl.useProgram(p2);
        gl.uniform1i(gl.getUniformLocation(p2, 'front'), 1);
        gl.uniform1i(gl.getUniformLocation(p2, 'side'), 2);
        const mk = (unit) => {
          gl.activeTexture(gl.TEXTURE0 + unit);
          const t = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        };
        mk(1);
        mk(2);
        gl.activeTexture(gl.TEXTURE0);
        GL.p2 = p2;
        GL.u2 = ['H', 'n', 'hgt'].reduce((o, k) => ((o[k] = gl.getUniformLocation(p2, k)), o), {});
        GL.lastF = GL.lastS = null;
      } catch (e) {
        console.warn('Single-pass edges unavailable', e);
      }
    } catch (e) {
      console.warn('WebGL warp unavailable, using 2D fallback', e);
      GL = null;
    }
    return GL;
  }

  function warpGL(G, ctx, src, q) {
    const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
    const x0 = Math.floor(Math.min(...xs)), y0 = Math.floor(Math.min(...ys));
    const w = Math.ceil(Math.max(...xs)) - x0 + 1, h = Math.ceil(Math.max(...ys)) - y0 + 1;
    if (w < 2 || h < 2 || w > G.max || h > G.max) return false;
    const { gl, c, u } = G;
    c.width = w;
    c.height = h;
    gl.viewport(0, 0, w, h);
    gl.useProgram(G.prog);
    gl.activeTexture(gl.TEXTURE0);
    if (G.last !== src) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      G.last = src;
    }
    const H = inv3(sq2quad(q.map(([x, y]) => [x - x0, y - y0])));
    gl.uniform3f(u.r0, H[0], H[1], H[2]);
    gl.uniform3f(u.r1, H[3], H[4], H[5]);
    gl.uniform3f(u.r2, H[6], H[7], H[8]);
    gl.uniform1f(u.hgt, h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ctx.drawImage(c, x0, y0);
    return true;
  }

  /** front texture on quads[0], edge texture on quads[1..] (front to back), composited in one GPU pass */
  function stackGL(G, ctx, front, side, quads) {
    const xs = quads.flat().map((p) => p[0]), ys = quads.flat().map((p) => p[1]);
    const x0 = Math.floor(Math.min(...xs)), y0 = Math.floor(Math.min(...ys));
    const w = Math.ceil(Math.max(...xs)) - x0 + 1, h = Math.ceil(Math.max(...ys)) - y0 + 1;
    if (w < 2 || h < 2 || w > G.max || h > G.max || quads.length > STACK_MAX) return false;
    if ([front, side].some((t) => t.width > G.max || t.height > G.max)) return false;
    const { gl, c, u2 } = G;
    c.width = w;
    c.height = h;
    gl.viewport(0, 0, w, h);
    gl.useProgram(G.p2);
    if (G.lastF !== front) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, front);
      G.lastF = front;
    }
    if (G.lastS !== side) {
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, side);
      G.lastS = side;
    }
    gl.activeTexture(gl.TEXTURE0);
    const arr = new Float32Array(STACK_MAX * 9);
    quads.forEach((q, i) => arr.set(inv3(sq2quad(q.map(([x, y]) => [x - x0, y - y0]))), i * 9));
    gl.uniform3fv(u2.H, arr);
    gl.uniform1i(u2.n, quads.length);
    gl.uniform1f(u2.hgt, h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ctx.drawImage(c, x0, y0);
    return true;
  }

  function tri(ctx, img, s, d) {
    const [[x0, y0], [x1, y1], [x2, y2]] = s;
    const [[u0, v0], [u1, v1], [u2, v2]] = d;
    const dx1 = x1 - x0, dy1 = y1 - y0, dx2 = x2 - x0, dy2 = y2 - y0;
    const den = dx1 * dy2 - dx2 * dy1;
    if (!den) return;
    const a = ((u1 - u0) * dy2 - (u2 - u0) * dy1) / den;
    const c = ((u2 - u0) * dx1 - (u1 - u0) * dx2) / den;
    const b = ((v1 - v0) * dy2 - (v2 - v0) * dy1) / den;
    const dd = ((v2 - v0) * dx1 - (v1 - v0) * dx2) / den;
    const cx = (u0 + u1 + u2) / 3, cy = (v0 + v1 + v2) / 3;
    ctx.save();
    path(
      ctx,
      d.map(([x, y]) => {
        const l = Math.hypot(x - cx, y - cy) || 1;
        return [x + ((x - cx) / l) * 0.7, y + ((y - cy) / l) * 0.7];
      })
    );
    ctx.clip();
    ctx.transform(a, b, c, dd, u0 - a * x0 - c * y0, v0 - b * x0 - dd * y0);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }
  function warp2D(ctx, src, q, n = 14) {
    const H = sq2quad(q);
    const map = (uu, vv) => {
      const w = H[6] * uu + H[7] * vv + 1;
      return [(H[0] * uu + H[1] * vv + H[2]) / w, (H[3] * uu + H[4] * vv + H[5]) / w];
    };
    const sw = src.width, sh = src.height;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const u0 = i / n, u1 = (i + 1) / n, v0 = j / n, v1 = (j + 1) / n;
        const s00 = [u0 * sw, v0 * sh], s10 = [u1 * sw, v0 * sh], s11 = [u1 * sw, v1 * sh], s01 = [u0 * sw, v1 * sh];
        const d00 = map(u0, v0), d10 = map(u1, v0), d11 = map(u1, v1), d01 = map(u0, v1);
        tri(ctx, src, [s00, s10, s11], [d00, d10, d11]);
        tri(ctx, src, [s00, s11, s01], [d00, d11, d01]);
      }
    }
  }
  /** how much smaller than its source a quad is (for pre-downscaling textures) */
  function quadScale(src, q) {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const qw = Math.max(d(q[0], q[1]), d(q[3], q[2]));
    const qh = Math.max(d(q[0], q[3]), d(q[1], q[2]));
    return Math.min(1, (qw * 1.4) / src.width, (qh * 1.4) / src.height);
  }
  /** draw src (canvas/image) so its corners land on quad q = [TL, TR, BR, BL] */
  function warp(ctx, src, q, prescaled) {
    let tex = prescaled || downscale(src, quadScale(src, q));
    let G = getGL();
    // if the browser dropped the WebGL context, keep going with the 2D fallback
    if (G && G.gl.isContextLost()) G = GL = null;
    if (G) {
      if (tex.width > G.max || tex.height > G.max) tex = downscale(tex, G.max / Math.max(tex.width, tex.height));
      try {
        if (warpGL(G, ctx, tex, q)) return;
      } catch (e) {
        console.warn(e);
      }
    }
    warp2D(ctx, tex, q);
  }

  /* ---------- 3D camera ---------- */
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  function camera({ yaw = 0, pitch = 0, roll = 0, dist = 5000 }) {
    const [cy, sy] = [Math.cos(yaw * RAD), Math.sin(yaw * RAD)];
    const [cp, sp] = [Math.cos(pitch * RAD), Math.sin(pitch * RAD)];
    const [cr, sr] = [Math.cos(roll * RAD), Math.sin(roll * RAD)];
    return ([x, y, z]) => {
      const x1 = x * cr - y * sr, y1 = x * sr + y * cr;
      const x2 = x1 * cy + z * sy, z2 = -x1 * sy + z * cy;
      const y3 = y1 * cp - z2 * sp, z3 = y1 * sp + z2 * cp;
      const k = dist / (dist + z3);
      return [x2 * k, y3 * k];
    };
  }
  /**
   * Builds a canvas just big enough for an object.
   * pts: 3D points that bound the object; draw(ctx, P) draws with P mapping 3D -> canvas px.
   */
  function stage(proj, pts, pad, draw) {
    const pp = pts.map(proj);
    const minX = Math.min(...pp.map((p) => p[0])) - pad, minY = Math.min(...pp.map((p) => p[1])) - pad;
    const maxX = Math.max(...pp.map((p) => p[0])) + pad, maxY = Math.max(...pp.map((p) => p[1])) + pad;
    const c = canvas(maxX - minX, maxY - minY);
    const P = (p) => {
      const [x, y] = proj(p);
      return [x - minX, y - minY];
    };
    draw(c.getContext('2d'), P);
    return c;
  }
  /** plane quad: TL = o, TR = o+U, BR = o+U+V, BL = o+V */
  const quad = (P, o, U, V) => [P(o), P(add(o, U)), P(add(add(o, U), V)), P(add(o, V))];
  /** a flat device with thickness: side layers stacked behind, then the front texture */
  function slab(ctx, P, front, side, o, U, V, N, depth) {
    const q0 = quad(P, o, U, V);
    const qb = quad(P, add(o, mul(N, depth)), U, V);
    const sep = Math.max(...q0.map((p, i) => Math.hypot(p[0] - qb[i][0], p[1] - qb[i][1])));
    const layers = Math.max(2, Math.min(STACK_MAX - 1, Math.ceil(sep / 1.6)));
    const sideTex = downscale(side, quadScale(side, q0));
    const layerQuads = [];
    for (let i = 1; i <= layers; i++) layerQuads.push(quad(P, add(o, mul(N, (depth * i) / layers)), U, V));
    // fast path: the front and every edge layer in a single GPU pass
    let G = getGL();
    if (G && G.gl.isContextLost()) G = GL = null;
    if (G && G.p2) {
      try {
        if (stackGL(G, ctx, downscale(front, quadScale(front, q0)), sideTex, [q0, ...layerQuads])) return q0;
      } catch (e) {
        console.warn(e);
      }
    }
    for (let i = layers - 1; i >= 0; i--) warp(ctx, side, layerQuads[i], sideTex);
    warp(ctx, front, q0);
    return q0;
  }
  /** soft shadow of a polygon (drawn via an offset so only the blur is visible) */
  function softShadow(ctx, pts, blur, alpha) {
    const off = 20000, px = pxOf(ctx);
    ctx.save();
    ctx.shadowColor = `rgba(10,14,12,${alpha})`;
    ctx.shadowBlur = blur * px;
    ctx.shadowOffsetX = off;
    fillPoly(ctx, pts.map(([x, y]) => [x - off / px, y]), '#000');
    ctx.restore();
  }
  function edgeFill(t) {
    return (x, w) => lin(x, 0, 0, w, 0, t.edge);
  }

  /* ---------- 3D devices ---------- */
  /** phone or tablet (any flat device canvas) seen at an angle */
  function slabDevice(dev, t, { yaw = 0, pitch = 0, roll = 0, dist, depth = 0.08, lean = 0, ground = false, shadow = true }) {
    const w = dev.width, h = dev.height;
    const proj = camera({ yaw, pitch, roll, dist: dist || Math.max(w, h) * 3.2 });
    const d = w * depth;
    const cb = Math.cos(lean * RAD), sb = Math.sin(lean * RAD);
    // standing on its bottom edge (y = 0), leaning back by `lean` degrees
    const o = [-w / 2, -h * cb, h * sb];
    const U = [w, 0, 0], V = [0, h * cb, -h * sb], N = [0, sb, cb];
    const pts = [o, add(o, U), add(o, V), add(add(o, U), V), add(o, mul(N, d)), add(add(add(o, U), V), mul(N, d))];
    pts.push(add(add(o, V), mul(N, d)), add(add(o, U), mul(N, d)));
    return stage(proj, pts, Math.max(w, h) * (ground ? 0.12 : 0.02), (ctx, P) => {
      if (ground && shadow && lean >= 75) {
        const bk = [o, add(o, U), add(add(o, U), V), add(o, V)].map((p) => P(add(p, mul(N, d))));
        softShadow(ctx, bk.map(([x, y]) => [x + w * 0.03, y + w * 0.05]), w * 0.09, 0.3);
        softShadow(ctx, bk, w * 0.015, 0.4);
      } else if (ground && shadow) {
        const b = add(o, V);
        softShadow(ctx, [P(b), P(add(b, U)), P(add(add(b, U), [0, 0, h * 0.28])), P(add(b, [0, 0, h * 0.28]))], w * 0.08, 0.28);
        softShadow(ctx, [P(add(b, [0, 0, -d])), P(add(add(b, U), [0, 0, -d])), P(add(add(b, U), [0, 0, d * 2])), P(add(b, [0, 0, d * 2]))], w * 0.02, 0.45);
      }
      slab(ctx, P, dev, silhouette(dev, edgeFill(t), 0.22), o, U, V, N, d);
    });
  }

  function lidTexture(img, t, o) {
    const W = 1600, H = 1040;
    const c = canvas(W * RES, H * RES);
    const x = c.getContext('2d');
    x.scale(RES, RES);
    rr(x, 0, 0, W, H, 44);
    x.fillStyle = lin(x, 0, 0, W, 0, t.edge);
    x.fill();
    rr(x, 6, 6, W - 12, H - 12, 38);
    x.fillStyle = '#0a0a0b';
    x.fill();
    const s = { x: 50, y: 44, w: 1500, h: 938 };
    x.save();
    x.beginPath();
    x.rect(s.x, s.y, s.w, s.h);
    x.clip();
    x.fillStyle = '#fff';
    x.fillRect(s.x, s.y, s.w, s.h);
    if (img) drawCover(x, img, s.x, s.y, s.w, s.h);
    if (o.glare) {
      x.fillStyle = lin(x, s.x, s.y, s.x + s.w, s.y + s.h, ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0)']);
      x.fillRect(s.x, s.y, s.w, s.h);
    }
    x.restore();
    x.beginPath();
    x.arc(W / 2, 23, 7, 0, Math.PI * 2);
    x.fillStyle = '#1d2230';
    x.fill();
    return c;
  }
  function deckTexture(t) {
    const W = 1600, D = 1100;
    const c = canvas(W * RES, D * RES);
    const x = c.getContext('2d');
    x.scale(RES, RES);
    rr(x, 0, 0, W, D, [16, 16, 56, 56]);
    x.fillStyle = lin(x, 0, 0, 0, D, t.deck);
    x.fill();
    x.fillStyle = lin(x, 0, 0, 0, 40, ['rgba(0,0,0,0.22)', 'rgba(0,0,0,0)']);
    x.fillRect(0, 0, W, 40);
    // speaker grilles
    x.fillStyle = 'rgba(0,0,0,0.22)';
    for (let gy = 110; gy < 600; gy += 18) {
      for (let gx = 0; gx < 5; gx++) {
        x.beginPath();
        x.arc(48 + gx * 16, gy, 3.4, 0, 7);
        x.arc(W - 48 - gx * 16, gy, 3.4, 0, 7);
        x.fill();
      }
    }
    // keyboard
    const kx = 150, ky = 80, kw = 1300, kh = 530;
    rr(x, kx, ky, kw, kh, 16);
    x.fillStyle = 'rgba(0,0,0,0.28)';
    x.fill();
    const rows = [
      [46, Array(14).fill(1)],
      [80, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5]],
      [80, [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
      [80, [1.8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.8]],
      [80, [2.3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.3]],
      [80, [1, 1, 1, 1.25, 5.1, 1.25, 1, 3]],
    ];
    let y = ky + 14;
    const gap = 10, avail = kw - 28;
    rows.forEach(([h, keys]) => {
      const sum = keys.reduce((a, b) => a + b, 0);
      const unit = (avail - gap * (keys.length - 1)) / sum;
      let xx = kx + 14;
      keys.forEach((k) => {
        const w = unit * k;
        rr(x, xx, y, w, h, 7);
        x.fillStyle = '#16171a';
        x.fill();
        rr(x, xx + 2, y + 2, w - 4, h * 0.45, 5);
        x.fillStyle = 'rgba(255,255,255,0.045)';
        x.fill();
        xx += w + gap;
      });
      y += h + gap;
    });
    // trackpad
    rr(x, 540, 655, 520, 365, 26);
    x.fillStyle = lin(x, 0, 655, 0, 1020, ['rgba(255,255,255,0.10)', 'rgba(0,0,0,0.05)']);
    x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.16)';
    x.lineWidth = 3;
    x.stroke();
    return c;
  }
  /** laptop seen at an angle; float > 0 lifts it above its shadow */
  function laptop3D(img, t, o, { yaw = 30, pitch = 16, dist = 5200, lean = 14, float = 0, shadow = true, light = 0 }) {
    const W = 1600, D = 1100, th = 40, L = 1040, lt = 16;
    const cam = camera({ yaw, pitch, dist });
    const R = RES;
    const proj = (p) => {
      const q = cam(p);
      return [q[0] * R, q[1] * R];
    };
    const up = [0, -Math.cos(lean * RAD), Math.sin(lean * RAD)];
    const lidN = [0, Math.sin(lean * RAD), Math.cos(lean * RAD)];
    const hinge = [-W / 2, -2, D / 2 - 18];
    const lo = add(hinge, mul(up, L));
    const dO = [-W / 2, 0, D / 2], dU = [W, 0, 0], dV = [0, 0, -D];
    const foot = (gy) => [[-W / 2, gy, D / 2], [W / 2, gy, D / 2], [W / 2, gy, -D / 2], [-W / 2, gy, -D / 2]];
    const pts = [lo, add(lo, dU), ...foot(th), ...foot(th + float)];
    return stage(proj, pts, W * 0.1 * R, (ctx, P) => {
      if (shadow) {
        const f = foot(th + float).map(P);
        const sx = light * W * 0.06 * R;
        softShadow(ctx, f.map(([x, y]) => [x + sx, y]), (float ? W * 0.07 : W * 0.035) * R, float ? 0.22 : 0.32);
        if (!float) softShadow(ctx, foot(th).map(P), W * 0.008 * R, 0.5);
      }
      const lid = lidTexture(img, t, o);
      slab(ctx, P, lid, silhouette(lid, edgeFill(t), 0.25), lo, dU, mul(up, -L), lidN, lt);
      const deck = deckTexture(t);
      slab(ctx, P, deck, silhouette(deck, (x, w, h) => lin(x, 0, 0, w, 0, [t.under[0], t.under[1], t.under[0]]), 0.05), dO, dU, dV, [0, 1, 0], th);
    });
  }
  /** landscape tablet in a folio case with a folding stand */
  function folio3D(dev, t, { yaw = -24, pitch = 9, lean = 22, shadow = true }) {
    const w = dev.width, h = dev.height, pad = w * 0.022, td = w * 0.022, cd = w * 0.014;
    const proj = camera({ yaw, pitch, dist: w * 3 });
    const cb = Math.cos(lean * RAD), sb = Math.sin(lean * RAD);
    const N = [0, sb, cb];
    const V1 = [0, cb, -sb];
    const CW = w + pad * 2, CH = h + pad * 2;
    const co = [-CW / 2, -CH * cb, CH * sb];
    const to = add(add(co, [pad, 0, 0]), add(mul(V1, pad), mul(N, -td)));
    const caseTex = canvas(CW, CH);
    const cx = caseTex.getContext('2d');
    rr(cx, 0, 0, CW, CH, pad * 3.2);
    cx.fillStyle = lin(cx, 0, 0, CW, CH, [shadeColor(t.cover, 18), t.cover]);
    cx.fill();
    // fold: flap hinges on the case back at 55% height and rests on the table behind
    const back = (f) => add(add(co, mul(V1, CH * (1 - f))), mul(N, cd));
    const A = back(0.6), Aw = add(A, [CW, 0, 0]);
    const zB = A[2] + CH * 0.55;
    const B = [A[0], 0, zB], Bw = [A[0] + CW, 0, zB];
    const pts = [co, add(co, [CW, 0, 0]), add(co, mul(V1, CH)), add(add(co, [CW, 0, 0]), mul(V1, CH)), B, Bw, add(to, mul(N, -2))];
    return stage(proj, pts, w * 0.08, (ctx, P) => {
      if (shadow) {
        softShadow(ctx, [P(add(co, mul(V1, CH))), P(add(add(co, [CW, 0, 0]), mul(V1, CH))), P(Bw), P(B)], w * 0.05, 0.25);
      }
      const flapCol = shadeColor(t.cover, -12);
      fillPoly(ctx, [P(A), P(Aw), P(Bw), P(B)], lin(ctx, ...P(A), ...P(B), [flapCol, shadeColor(t.cover, -26)]));
      // fold lines of the flap
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = Math.max(1.5, w * 0.002);
      [0.36, 0.68].forEach((k) => {
        const a = [A[0], A[1] * (1 - k), A[2] + (zB - A[2]) * k];
        ctx.beginPath();
        ctx.moveTo(...P(a));
        ctx.lineTo(...P(add(a, [CW, 0, 0])));
        ctx.stroke();
      });
      slab(ctx, P, caseTex, silhouette(caseTex, shadeColor(t.cover, -20)), co, [CW, 0, 0], mul(V1, CH), N, cd);
      slab(ctx, P, dev, silhouette(dev, edgeFill(t), 0.2), to, [w, 0, 0], mul(V1, h), N, td);
    });
  }
  function shadeColor(hex, pct) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.max(0, Math.min(255, Math.round(v + (pct / 100) * (pct > 0 ? 255 - v : v))));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }

  /* ---------- props ---------- */
  function leaf(ctx, { x, y, a, L, hue, light, sat }) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    const W = L * 0.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(L * 0.22, -W * 1.15, L * 0.82, -W * 0.85, L, 0);
    ctx.bezierCurveTo(L * 0.82, W * 0.85, L * 0.22, W * 1.15, 0, 0);
    ctx.fillStyle = lin(ctx, 0, -W, 0, W, [`hsl(${hue},${sat}%,${light + 14}%)`, `hsl(${hue},${sat + 6}%,${light - 6}%)`]);
    ctx.fill();
    ctx.strokeStyle = `hsla(${hue},40%,${light + 30}%,0.45)`;
    ctx.lineWidth = L * 0.025;
    ctx.beginPath();
    ctx.moveTo(L * 0.06, 0);
    ctx.quadraticCurveTo(L * 0.5, -L * 0.03, L * 0.86, 0);
    ctx.stroke();
    ctx.restore();
  }
  /** a leafy plant growing up from (bx, by) */
  function plant(ctx, bx, by, size, seed, { spread = 110, stems = 9 } = {}) {
    const rnd = mulberry32(seed);
    const leaves = [];
    ctx.lineCap = 'round';
    for (let s = 0; s < stems; s++) {
      const ang = (-90 + (rnd() - 0.5) * spread) * RAD;
      const len = size * (0.55 + rnd() * 0.45);
      const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
      const bend = (rnd() - 0.5) * len * 0.4;
      const cx = (bx + ex) / 2 + bend, cy = (by + ey) / 2;
      ctx.strokeStyle = '#557636';
      ctx.lineWidth = size * 0.008;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.stroke();
      const n = 4 + Math.floor(rnd() * 4);
      for (let k = 0; k < n; k++) {
        const tt = 0.28 + (0.72 * (k + 1)) / n;
        const px = (1 - tt) ** 2 * bx + 2 * (1 - tt) * tt * cx + tt * tt * ex;
        const py = (1 - tt) ** 2 * by + 2 * (1 - tt) * tt * cy + tt * tt * ey;
        const ta = Math.atan2(2 * (1 - tt) * (cy - by) + 2 * tt * (ey - cy), 2 * (1 - tt) * (cx - bx) + 2 * tt * (ex - cx));
        const last = k === n - 1;
        leaves.push({
          x: px,
          y: py,
          a: last ? ta : ta + (k % 2 ? 1 : -1) * (0.55 + rnd() * 0.6),
          L: size * (0.075 + rnd() * 0.05) * (last ? 1.1 : 1),
          hue: 86 + rnd() * 24,
          light: 30 + rnd() * 18,
          sat: 42 + rnd() * 14,
        });
      }
    }
    leaves.forEach((l) => leaf(ctx, l));
  }
  /** an articulated desk lamp; (x, y) is the top of the shade, s its height scale */
  function lamp(ctx, x, y, s) {
    const metal = (x0, x1) => lin(ctx, x0, 0, x1, 0, ['#5c5f64', '#b9bcc1', '#f1f2f4', '#a3a6ab', '#5a5d62']);
    // arm
    ctx.lineCap = 'round';
    const j1 = [x + s * 0.32, y - s * 0.34], j2 = [x + s * 0.95, y - s * 0.12];
    [[[x, y - s * 0.06], j1], [j1, j2], [j2, [x + s * 1.6, y - s * 0.5]]].forEach(([a, b]) => {
      ctx.strokeStyle = '#8d9096';
      ctx.lineWidth = s * 0.045;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = s * 0.012;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1] - s * 0.01);
      ctx.lineTo(b[0], b[1] - s * 0.01);
      ctx.stroke();
    });
    [j1, j2].forEach(([jx, jy]) => {
      ctx.beginPath();
      ctx.arc(jx, jy, s * 0.04, 0, 7);
      ctx.fillStyle = metal(jx - s * 0.04, jx + s * 0.04);
      ctx.fill();
    });
    // neck
    rr(ctx, x - s * 0.05, y - s * 0.09, s * 0.1, s * 0.1, s * 0.02);
    ctx.fillStyle = metal(x - s * 0.05, x + s * 0.05);
    ctx.fill();
    // shade
    const tw = s * 0.12, bw = s * 0.34, sh = s * 0.44, ry = s * 0.05;
    ctx.beginPath();
    ctx.moveTo(x - tw, y);
    ctx.lineTo(x - bw, y + sh);
    ctx.ellipse(x, y + sh, bw, ry, 0, Math.PI, 0, true);
    ctx.lineTo(x + tw, y);
    ctx.ellipse(x, y, tw, ry * 0.35, 0, 0, Math.PI, true);
    ctx.closePath();
    ctx.fillStyle = metal(x - bw, x + bw);
    ctx.fill();
    // vents
    for (let i = -3; i <= 3; i++) {
      const k = i / 3.6;
      const vx = x + k * tw * 1.5;
      rr(ctx, vx - s * 0.008, y + sh * 0.12, s * 0.016, sh * 0.28, s * 0.008);
      ctx.fillStyle = `rgba(30,32,36,${0.75 - Math.abs(k) * 0.35})`;
      ctx.fill();
    }
    // opening
    ctx.beginPath();
    ctx.ellipse(x, y + sh, bw, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#c3c5c9';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y + sh + ry * 0.1, bw * 0.93, ry * 0.75, 0, 0, Math.PI * 2);
    ctx.fillStyle = lin(ctx, 0, y + sh - ry, 0, y + sh + ry, ['#3b3d41', '#f7f3e6']);
    ctx.fill();
  }
  function pencilCup(ctx, x, by, s) {
    const w = s * 0.46, h = s * 0.62, top = by - h;
    // pencils
    [[-0.32, -0.5], [0.08, -0.78], [0.28, -0.6]].forEach(([dx, dy], i) => {
      const x0 = x + dx * w * 0.6, y0 = by - h * 0.15;
      const x1 = x0 + dx * s * 0.25 + (i - 1) * s * 0.06, y1 = by + dy * s * 1.05;
      ctx.strokeStyle = i === 1 ? '#2b2c30' : '#1a1b1e';
      ctx.lineWidth = s * 0.05;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    });
    // glass
    rr(ctx, x - w / 2, top, w, h, [6, 6, s * 0.08, s * 0.08]);
    ctx.fillStyle = 'rgba(235,240,244,0.45)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,150,160,0.55)';
    ctx.lineWidth = s * 0.012;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(x - w * 0.34, top + h * 0.08, s * 0.03, h * 0.8);
    ctx.fillStyle = 'rgba(160,170,180,0.35)';
    ctx.fillRect(x - w / 2 + 3, by - h * 0.16, w - 6, h * 0.14);
    ctx.beginPath();
    ctx.ellipse(x, top, w / 2, s * 0.03, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(140,150,160,0.6)';
    ctx.stroke();
  }
  /** a closed tablet / notebook lying flat on a desk */
  function flatSlate(ctx, cx, cy, w, t) {
    const h = w * 0.11, k = w * 0.08;
    const pts = [[cx - w / 2 + k, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2 - k, cy + h / 2], [cx - w / 2, cy + h / 2]];
    softShadow(ctx, pts.map(([x, y]) => [x, y + h * 0.25]), w * 0.04, 0.3);
    fillPoly(ctx, pts.map(([x, y]) => [x, y + h * 0.14]), t.edge[2]);
    fillPoly(ctx, pts, lin(ctx, cx - w / 2, 0, cx + w / 2, 0, ['#17181b', '#2b2d31', '#141518']));
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    path(ctx, pts);
    ctx.stroke();
  }
  function groundShadow(ctx, cx, cy, rx, ry, alpha) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(12,16,14,${alpha})`);
    g.addColorStop(0.55, `rgba(12,16,14,${alpha * 0.45})`);
    g.addColorStop(1, 'rgba(12,16,14,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  /** flat (front-facing) device standing on a surface */
  function placeFlat(ctx, dc, cx, bottom, width, alpha = 0.26) {
    const h = (width * dc.height) / dc.width;
    groundShadow(ctx, cx, bottom - width * 0.004, width * 0.56, width * 0.035, alpha);
    ctx.drawImage(dc, cx - width / 2, bottom - h, width, h);
    return { x: cx - width / 2, y: bottom - h, w: width, h };
  }
  function reflect(ctx, dc, cx, bottom, width, alpha = 0.16) {
    const h = (width * dc.height) / dc.width;
    const rh = Math.min(h, width * 0.35);
    const px = pxOf(ctx);
    const c = canvas(width * px, rh * px);
    const x = c.getContext('2d');
    x.scale(px, px);
    x.translate(0, h);
    x.scale(1, -1);
    x.drawImage(dc, 0, 0, width, h);
    x.setTransform(px, 0, 0, px, 0, 0);
    x.globalCompositeOperation = 'destination-in';
    x.fillStyle = lin(x, 0, 0, 0, rh, [`rgba(0,0,0,${alpha})`, 'rgba(0,0,0,0)']);
    x.fillRect(0, 0, width, rh);
    ctx.drawImage(c, cx - width / 2, bottom + 2, width, rh);
  }
  /** draws c scaled into a box (centered); returns the rect */
  function fitInto(ctx, c, bx, by, bw, bh, opts, drop) {
    const k = Math.min(bw / c.width, bh / c.height);
    const w = c.width * k, h = c.height * k;
    const x = bx + (bw - w) / 2, y = by + (bh - h) / 2;
    ctx.save();
    if (drop && opts.shadow) {
      ctx.shadowColor = 'rgba(8,24,20,0.28)';
      ctx.shadowBlur = (Math.max(w, h) * 0.045) * pxOf(ctx);
      ctx.shadowOffsetY = (Math.max(w, h) * 0.025) * pxOf(ctx);
    }
    ctx.drawImage(c, x, y, w, h);
    ctx.restore();
    return { x, y, w, h };
  }
  /** place by bottom-center and width */
  function placeAt(ctx, c, cx, bottom, width) {
    const h = (width * c.height) / c.width;
    ctx.drawImage(c, cx - width / 2, bottom - h, width, h);
  }
  function pageCard(ctx, img, x, y, w, h, opts) {
    ctx.save();
    if (opts.shadow) {
      ctx.shadowColor = 'rgba(8,24,20,0.18)';
      ctx.shadowBlur = (w * 0.08) * pxOf(ctx);
      ctx.shadowOffsetY = (w * 0.03) * pxOf(ctx);
    }
    rr(ctx, x, y, w, h, w * 0.02);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, x, y, w, h, w * 0.02);
    ctx.clip();
    drawCover(ctx, img, x, y, w, h);
    ctx.restore();
  }

  /* ---------- backdrops ---------- */
  function studioBackdrop(ctx, W, H, hy) {
    ctx.fillStyle = lin(ctx, 0, 0, 0, hy, ['#c4c4c2', '#d2d2d0']);
    ctx.fillRect(0, 0, W, hy);
    ctx.fillStyle = lin(ctx, 0, hy, 0, H, ['#dcdcda', '#d0d0ce']);
    ctx.fillRect(0, hy, W, H - hy);
    const g = ctx.createRadialGradient(W * 0.5, hy * 0.6, 0, W * 0.5, hy * 0.6, W * 0.6);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = lin(ctx, 0, hy - 6, 0, hy + 10, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.05)', 'rgba(255,255,255,0.25)', 'rgba(255,255,255,0)']);
    ctx.fillRect(0, hy - 6, W, 16);
  }
  function deskBackdrop(ctx, W, H, dy) {
    ctx.fillStyle = lin(ctx, 0, 0, 0, dy, ['#f1f1ef', '#e6e6e4']);
    ctx.fillRect(0, 0, W, dy);
    const g = ctx.createRadialGradient(W * 0.78, H * 0.45, 0, W * 0.78, H * 0.45, W * 0.45);
    g.addColorStop(0, 'rgba(255,253,246,0.55)');
    g.addColorStop(1, 'rgba(255,253,246,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, dy);
    ctx.fillStyle = lin(ctx, 0, dy, 0, H, ['#fbfbfa', '#f0f0ee']);
    ctx.fillRect(0, dy, W, H - dy);
    ctx.fillStyle = 'rgba(0,0,0,0.07)';
    ctx.fillRect(0, dy, W, 3);
  }
  function lineupBackdrop(ctx, W, H, fy) {
    ctx.fillStyle = lin(ctx, 0, 0, 0, fy, ['#ffffff', '#f3f4f5']);
    ctx.fillRect(0, 0, W, fy);
    ctx.fillStyle = lin(ctx, 0, fy, 0, H, ['#e4e5e6', '#d9dadb']);
    ctx.fillRect(0, fy, W, H - fy);
    ctx.fillStyle = lin(ctx, 0, fy - 40, 0, fy + 4, ['rgba(255,255,255,0)', 'rgba(220,222,224,0.6)']);
    ctx.fillRect(0, fy - 40, W, 44);
  }

  /* ---------- scenes ---------- */
  const sz = (S, cat, w) => w * (S.scales[cat] || 1);
  const LIFESTYLE = [
    {
      id: 'studioWall',
      group: 'scene',
      name: 'Studio Wall',
      desc: 'Devices against a wall with plants',
      W: 2400, H: 1300, env: true,
      draw(ctx, S, W, H) {
        const hy = H * 0.7;
        studioBackdrop(ctx, W, H, hy);
        plant(ctx, W * 0.2, H * 0.66, H * 0.52, 7, { spread: 125, stems: 13 });
        plant(ctx, W * 0.5, H * 0.36, H * 0.26, 21, { spread: 110, stems: 9 });
        plant(ctx, W * 0.82, H * 0.66, H * 0.56, 13, { spread: 115, stems: 13 });
        placeFlat(ctx, S.devices.tablet, W * 0.355, hy + H * 0.008, sz(S, 'tablet', W * 0.215));
        placeFlat(ctx, S.devices.laptop, W * 0.595, H * 0.745, sz(S, 'laptop', W * 0.47));
        placeFlat(ctx, S.devices.phone, W * 0.25, H * 0.755, sz(S, 'phone', W * 0.084));
      },
    },
    {
      id: 'deskSetup',
      group: 'scene',
      name: 'Desk Setup',
      desc: 'Workspace with a lamp and pencil cup',
      W: 2400, H: 1360, env: true,
      draw(ctx, S, W, H, t) {
        const dy = H * 0.8;
        deskBackdrop(ctx, W, H, dy);
        lamp(ctx, W * 0.79, H * 0.2, H * 0.46);
        pencilCup(ctx, W * 0.905, H * 0.865, H * 0.24);
        placeFlat(ctx, S.devices.desktop, W * 0.33, H * 0.845, sz(S, 'desktop', W * 0.46), 0.2);
        flatSlate(ctx, W * 0.13, H * 0.905, W * 0.15, t);
        placeFlat(ctx, S.devices.laptop, W * 0.51, H * 0.935, sz(S, 'laptop', W * 0.36));
        placeFlat(ctx, S.devices.phone, W * 0.755, H * 0.92, sz(S, 'phone', W * 0.072));
      },
    },
    {
      id: 'lineup',
      group: 'scene',
      name: 'Reflective Lineup',
      desc: 'Four devices on a glossy floor',
      W: 2400, H: 1250, env: true,
      draw(ctx, S, W, H) {
        const fy = H * 0.74;
        lineupBackdrop(ctx, W, H, fy);
        const items = [
          ['laptop', W * 0.21, W * 0.3],
          ['tablet', W * 0.735, W * 0.135],
          ['desktop', W * 0.48, W * 0.33],
          ['phone', W * 0.855, W * 0.064],
        ];
        items.forEach(([cat, cx, w]) => reflect(ctx, S.devices[cat], cx, fy, sz(S, cat, w)));
        items.forEach(([cat, cx, w]) => placeFlat(ctx, S.devices[cat], cx, fy, sz(S, cat, w), 0.3));
      },
    },
    {
      id: 'angledTrio',
      group: 'scene',
      name: 'Angled Trio',
      desc: 'Desktop, angled laptop and phone',
      W: 2000, H: 1500,
      draw(ctx, S, W, H, t, o) {
        const drop = (fn) => {
          ctx.save();
          if (o.shadow) {
            ctx.shadowColor = 'rgba(8,24,20,0.25)';
            ctx.shadowBlur = (W * 0.03) * pxOf(ctx);
            ctx.shadowOffsetY = (W * 0.015) * pxOf(ctx);
          }
          fn();
          ctx.restore();
        };
        drop(() => placeAt(ctx, S.devices.desktop, W * 0.57, H * 0.76, sz(S, 'desktop', W * 0.6)));
        const lap = laptop3D(S.img('laptop'), t, o, { yaw: 26, pitch: 15, shadow: o.shadow });
        placeAt(ctx, lap, W * 0.3, H * 0.93, W * 0.56);
        drop(() => placeAt(ctx, S.devices.phone, W * 0.865, H * 0.9, sz(S, 'phone', W * 0.14)));
      },
    },
    {
      id: 'pageShowcase',
      group: 'scene',
      name: 'Page Showcase',
      desc: 'Full pages beside a desktop',
      W: 2400, H: 1350,
      draw(ctx, S, W, H, t, o) {
        const m = S.img('mobile'), tb = S.img('tablet');
        const mw = W * 0.19, mh = (mw * (m.naturalHeight || m.height)) / (m.naturalWidth || m.width);
        const tw = W * 0.25, th = (tw * (tb.naturalHeight || tb.height)) / (tb.naturalWidth || tb.width);
        const k = Math.min(1, (H * 0.88) / mh, (H * 0.88) / th);
        pageCard(ctx, m, W * 0.06, H * 0.94 - mh * k, mw * k, mh * k, o);
        pageCard(ctx, tb, W * 0.29, H * 0.06, tw * k, th * k, o);
        ctx.save();
        if (o.shadow) {
          ctx.shadowColor = 'rgba(8,24,20,0.25)';
          ctx.shadowBlur = (W * 0.03) * pxOf(ctx);
          ctx.shadowOffsetY = (W * 0.015) * pxOf(ctx);
        }
        placeAt(ctx, S.devices.desktop, W * 0.76, H * 0.9, sz(S, 'desktop', W * 0.4));
        ctx.restore();
      },
    },
    {
      id: 'laptopFloat',
      group: 'laptop',
      name: 'Floating Laptop',
      desc: 'Laptop hovering at an angle',
      W: 2000, H: 1500,
      draw(ctx, S, W, H, t, o) {
        const c = laptop3D(S.img('laptop'), t, o, { yaw: 32, pitch: 17, float: 260, shadow: o.shadow });
        fitInto(ctx, c, W * 0.06, H * 0.06, W * 0.88, H * 0.88, o);
      },
    },
    {
      id: 'laptopAngle',
      group: 'laptop',
      name: 'Laptop Three-Quarter',
      desc: 'Laptop on a surface, side lit',
      W: 2200, H: 1450,
      draw(ctx, S, W, H, t, o) {
        const c = laptop3D(S.img('laptop'), t, o, { yaw: -33, pitch: 21, lean: 10, shadow: o.shadow, light: 1 });
        fitInto(ctx, c, W * 0.05, H * 0.05, W * 0.9, H * 0.9, o);
      },
    },
    {
      id: 'phoneTilt',
      group: 'phone',
      name: 'Tilted Phone',
      desc: 'Phone turned in perspective',
      W: 1500, H: 1700,
      draw(ctx, S, W, H, t, o) {
        const c = slabDevice(S.devices.phone, t, { yaw: -30, pitch: 4, roll: 10, depth: 0.085 });
        fitInto(ctx, c, W * 0.12, H * 0.07, W * 0.76, H * 0.86, o, true);
      },
    },
    {
      id: 'tabletLean',
      group: 'tablet',
      name: 'Leaning Tablet',
      desc: 'Tablet leaning back at an angle',
      W: 1600, H: 1500,
      draw(ctx, S, W, H, t, o) {
        const c = slabDevice(S.devices.tablet, t, { yaw: 28, pitch: 12, lean: 14, depth: 0.04, ground: true, shadow: o.shadow });
        fitInto(ctx, c, W * 0.08, H * 0.06, W * 0.84, H * 0.88, o);
      },
    },
    {
      id: 'tabletFolio',
      group: 'tablet',
      name: 'Tablet Folio Stand',
      desc: 'Landscape tablet in a folding case',
      W: 2100, H: 1500,
      draw(ctx, S, W, H, t, o) {
        const dev = WMG.renderDevice('tablet', 'landscape', S.img('desktop'), o);
        const c = folio3D(dev, t, { yaw: -26, pitch: 10, lean: 22, shadow: o.shadow });
        fitInto(ctx, c, W * 0.06, H * 0.06, W * 0.88, H * 0.88, o);
      },
    },
    /* ----- phone angle variations ----- */
    {
      id: 'phoneTurnRight',
      group: 'phone',
      name: 'Phone Turned Right',
      W: 1500, H: 1700,
      draw(ctx, S, W, H, t, o) {
        const c = slabDevice(S.devices.phone, t, { yaw: 32, pitch: 6, roll: -9, depth: 0.085 });
        fitInto(ctx, c, W * 0.12, H * 0.07, W * 0.76, H * 0.86, o, true);
      },
    },
    {
      id: 'phoneStanding',
      group: 'phone',
      name: 'Standing Phone',
      W: 1500, H: 1700,
      draw(ctx, S, W, H, t, o) {
        const c = slabDevice(S.devices.phone, t, { yaw: -20, pitch: 10, lean: 9, depth: 0.085, ground: true, shadow: o.shadow });
        fitInto(ctx, c, W * 0.1, H * 0.05, W * 0.8, H * 0.9, o);
      },
    },
    {
      id: 'phoneFlat',
      group: 'phone',
      name: 'Phone Lying Flat',
      W: 1800, H: 1500,
      draw(ctx, S, W, H, t, o) {
        const c = slabDevice(S.devices.phone, t, { yaw: 28, pitch: 52, lean: 90, depth: 0.085, ground: true, shadow: o.shadow });
        fitInto(ctx, c, W * 0.06, H * 0.06, W * 0.88, H * 0.88, o);
      },
    },
    {
      id: 'phoneFloat',
      group: 'phone',
      name: 'Floating Phone',
      W: 1500, H: 1800,
      draw(ctx, S, W, H, t, o) {
        const c = slabDevice(S.devices.phone, t, { yaw: -22, pitch: 16, roll: 16, depth: 0.085 });
        const r = fitInto(ctx, c, W * 0.14, H * 0.04, W * 0.72, H * 0.78, o);
        if (o.shadow) groundShadow(ctx, r.x + r.w / 2, H * 0.92, r.w * 0.42, r.w * 0.06, 0.28);
      },
    },
    {
      id: 'phoneDuo',
      group: 'phone',
      name: 'Phone Duo',
      W: 2000, H: 1700,
      draw(ctx, S, W, H, t, o) {
        const a = slabDevice(S.devices.phone, t, { yaw: 30, pitch: 6, roll: -7, depth: 0.085 });
        const b = slabDevice(S.devices.phone, t, { yaw: -30, pitch: 6, roll: 7, depth: 0.085 });
        fitInto(ctx, a, W * 0.08, H * 0.1, W * 0.48, H * 0.82, o, true);
        fitInto(ctx, b, W * 0.44, H * 0.06, W * 0.48, H * 0.82, o, true);
      },
    },
    {
      id: 'phoneCascade',
      group: 'phone',
      name: 'Phone Cascade',
      W: 2200, H: 1600,
      draw(ctx, S, W, H, t, o) {
        const c = slabDevice(S.devices.phone, t, { yaw: -26, pitch: 8, roll: 4, depth: 0.085 });
        [0, 1, 2].forEach((i) => fitInto(ctx, c, W * (0.05 + i * 0.27), H * (0.16 - i * 0.06), W * 0.36, H * 0.78, o, true));
      },
    },
    /* ----- laptop angle variations ----- */
    {
      id: 'laptopFront',
      group: 'laptop',
      name: 'Laptop Front View',
      W: 2000, H: 1450,
      draw(ctx, S, W, H, t, o) {
        const c = laptop3D(S.img('laptop'), t, o, { yaw: 0, pitch: 22, lean: 12, shadow: o.shadow });
        fitInto(ctx, c, W * 0.06, H * 0.06, W * 0.88, H * 0.88, o);
      },
    },
    {
      id: 'laptopSide',
      group: 'laptop',
      name: 'Laptop Side Angle',
      W: 2000, H: 1450,
      draw(ctx, S, W, H, t, o) {
        const c = laptop3D(S.img('laptop'), t, o, { yaw: 56, pitch: 14, lean: 14, shadow: o.shadow });
        fitInto(ctx, c, W * 0.06, H * 0.06, W * 0.88, H * 0.88, o);
      },
    },
    {
      id: 'laptopHigh',
      group: 'laptop',
      name: 'Laptop High Angle',
      W: 2000, H: 1550,
      draw(ctx, S, W, H, t, o) {
        const c = laptop3D(S.img('laptop'), t, o, { yaw: -18, pitch: 42, lean: 20, shadow: o.shadow, light: 1 });
        fitInto(ctx, c, W * 0.06, H * 0.05, W * 0.88, H * 0.9, o);
      },
    },
    {
      id: 'laptopLow',
      group: 'laptop',
      name: 'Laptop Low Angle',
      W: 2000, H: 1350,
      draw(ctx, S, W, H, t, o) {
        const c = laptop3D(S.img('laptop'), t, o, { yaw: 24, pitch: 6, lean: 8, dist: 4200, shadow: o.shadow });
        fitInto(ctx, c, W * 0.06, H * 0.06, W * 0.88, H * 0.88, o);
      },
    },
    {
      id: 'laptopLaidBack',
      group: 'laptop',
      name: 'Laptop Laid Back',
      W: 2000, H: 1450,
      draw(ctx, S, W, H, t, o) {
        const c = laptop3D(S.img('laptop'), t, o, { yaw: -24, pitch: 26, lean: 34, shadow: o.shadow, light: 1 });
        fitInto(ctx, c, W * 0.06, H * 0.06, W * 0.88, H * 0.88, o);
      },
    },
    {
      id: 'laptopPhone3d',
      group: 'laptop',
      name: 'Laptop & Phone Angled',
      W: 2300, H: 1450,
      draw(ctx, S, W, H, t, o) {
        const lap = laptop3D(S.img('laptop'), t, o, { yaw: 28, pitch: 15, shadow: o.shadow });
        const ph = slabDevice(S.devices.phone, t, { yaw: 28, pitch: 12, lean: 10, depth: 0.085, ground: true, shadow: o.shadow });
        placeAt(ctx, lap, W * 0.38, H * 0.97, W * 0.78);
        placeAt(ctx, ph, W * 0.82, H * 0.97, W * 0.19);
      },
    },
  ];
  const BY_ID = Object.fromEntries(LIFESTYLE.map((s) => [s.id, s]));

  /* ---------- background (shared with the flat renderer's look) ---------- */
  function paintBackground(ctx, w, h, o) {
    const bg = o.background;
    if (bg === 'transparent') return;
    const fills = {
      white: '#ffffff',
      mist: '#eef5f2',
      emerald: '#0f5c4d',
      charcoal: '#16181b',
      custom: o.customColor || '#ffffff',
    };
    let fill = fills[bg] || '#ffffff';
    if (bg === 'gradient') fill = lin(ctx, 0, 0, w, h, ['#0b4a3e', '#13705d', '#2a9d84']);
    if (bg === 'dawn') fill = lin(ctx, 0, 0, w, h, ['#f6f1e7', '#e7f1ec', '#d5e9e1']);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
  }

  /**
   * S: { devices: {phone, tablet, laptop, desktop} flat canvases, img(slot) -> image, opts, scales }
   * Environment scenes paint their own backdrop; the others use the chosen background and padding.
   */
  function renderLifestyle(id, S) {
    const sc = BY_ID[id];
    const o = S.opts;
    const t = THEMES[o.theme] || THEMES.midnight;
    const pad = sc.env ? 0 : Math.round((o.padding / 100) * sc.W);
    const k = o.scale || 1;
    RES = k;
    const c = canvas((sc.W + pad * 2) * k, (sc.H + pad * 2) * k);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.scale(k, k);
    if (!sc.env) paintBackground(ctx, sc.W + pad * 2, sc.H + pad * 2, o);
    ctx.translate(pad, pad);
    try {
      sc.draw(ctx, S, sc.W, sc.H, t, o);
    } finally {
      RES = 1;
    }
    return c;
  }

  Object.assign(WMG, { LIFESTYLE, renderLifestyle, warp });
})();
