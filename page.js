// Survey contours drawn on canvas (Furrow's material), and the quote form's checks and send.
(() => {
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  // Smooth value noise, seeded so the map is the same on every visit.
  const noise = (seed) => {
    const r = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
    const f = (t) => t * t * (3 - 2 * t);
    const v = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = f(x - xi), yf = f(y - yi);
      const a = r(xi, yi), b = r(xi + 1, yi), c = r(xi, yi + 1), d = r(xi + 1, yi + 1);
      return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
    };
    return (x, y) => v(x, y) * 0.6 + v(x * 2.1 + 5, y * 2.1 + 9) * 0.3 + v(x * 4.3 + 1, y * 4.3 + 3) * 0.1;
  };

  // Marching squares: one line segment per cell crossing each level.
  const contours = (ctx, w, h, field, step, levels) => {
    const cols = Math.ceil(w / step) + 1, rows = Math.ceil(h / step) + 1, g = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) g[j * cols + i] = field(i * step, j * step);
    levels.forEach((lv, k) => {
      ctx.lineWidth = k % 5 === 0 ? 1.4 : 0.7;
      ctx.beginPath();
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
        const a = g[j * cols + i], b = g[j * cols + i + 1], c = g[(j + 1) * cols + i + 1], d = g[(j + 1) * cols + i];
        const x = i * step, y = j * step, pts = [];
        const edge = (p, q, x1, y1, x2, y2) => { if ((p < lv) !== (q < lv)) { const t = (lv - p) / (q - p); pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]); } };
        edge(a, b, x, y, x + step, y); edge(b, c, x + step, y, x + step, y + step);
        edge(c, d, x + step, y + step, x, y + step); edge(d, a, x, y + step, x, y);
        for (let p = 0; p + 1 < pts.length; p += 2) { ctx.moveTo(pts[p][0], pts[p][1]); ctx.lineTo(pts[p + 1][0], pts[p + 1][1]); }
      }
      ctx.stroke();
    });
  };

  // Rough places, not to scale: the six counties run north-east to south-west.
  const COUNTIES = [['Ashland', 0.74, 0.16], ['Richland', 0.55, 0.3], ['Knox', 0.7, 0.6], ['Morrow', 0.42, 0.52], ['Delaware', 0.27, 0.72], ['Franklin', 0.17, 0.88]];

  const draw = (cv) => {
    const box = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (!box.width || !box.height) return;
    cv.width = Math.round(box.width * dpr); cv.height = Math.round(box.height * dpr);
    const ctx = cv.getContext('2d'), w = box.width, h = box.height;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const n = noise(cv.dataset.map === 'counties' ? 7 : 3), scale = 1 / 260;
    ctx.strokeStyle = css('--color-contour');
    contours(ctx, w, h, (x, y) => n(x * scale, y * scale), 4, Array.from({ length: 24 }, (_, i) => 0.18 + i * 0.028));
    if (cv.dataset.map !== 'counties') return;

    // A river through the low ground, the service area edged in tangerine, a pin and name per county.
    ctx.strokeStyle = css('--color-water'); ctx.lineWidth = 2.5; ctx.beginPath();
    ctx.moveTo(w * 0.95, h * 0.42); ctx.bezierCurveTo(w * 0.7, h * 0.46, w * 0.55, h * 0.75, w * 0.32, h * 0.98); ctx.stroke();
    const pts = COUNTIES.map(([, x, y]) => [x * w, y * h]);
    ctx.strokeStyle = css('--color-accent'); ctx.lineWidth = 3; ctx.setLineDash([]); ctx.beginPath();
    [[0.66, 0.04], [0.92, 0.12], [0.86, 0.66], [0.46, 0.7], [0.26, 0.98], [0.04, 0.9], [0.14, 0.62], [0.36, 0.34]]
      .forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
    ctx.closePath(); ctx.stroke();
    ctx.font = `500 ${w < 420 ? 13 : 15}px ${css('--font-body')}`; ctx.textBaseline = 'middle';
    COUNTIES.forEach(([name], i) => {
      const [x, y] = pts[i];
      ctx.fillStyle = css('--color-ink'); ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      const tw = ctx.measureText(name).width;
      ctx.fillStyle = css('--color-sheet'); ctx.fillRect(x + 10, y - 11, tw + 12, 22);
      ctx.fillStyle = css('--color-ink'); ctx.fillText(name, x + 16, y + 1);
    });
  };

  const maps = document.querySelectorAll('canvas[data-map]');
  const redraw = () => maps.forEach(draw);
  redraw();
  if (document.fonts) document.fonts.ready.then(redraw);
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(redraw, 150); });

  // The form: check the four required fields, then send through FormSubmit without leaving the page.
  const form = document.getElementById('quote');
  if (!form) return;
  const help = document.getElementById('quote-help'), btn = form.querySelector('button[type="submit"]');
  const say = (msg, bad) => { help.textContent = msg; help.classList.toggle('is-error', !!bad); };
  const MSG = { name: 'Add your name.', phone: 'Add a phone number we can call or text.', town: 'Add your town or ZIP.', job: 'Pick the kind of job.' };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    let first = null;
    form.querySelectorAll('[required]').forEach((f) => {
      const ok = f.value.trim() !== '' && (f.name !== 'phone' || f.value.replace(/\D/g, '').length >= 10);
      f.setAttribute('aria-invalid', ok ? 'false' : 'true');
      if (!ok && !first) first = f;
    });
    if (first) { first.setAttribute('aria-describedby', help.id); say(MSG[first.name] || 'Fill in the marked box.', true); first.focus(); return; }
    btn.disabled = true; btn.setAttribute('aria-busy', 'true'); say('Sending...');
    try {
      const r = await fetch(form.action.replace('formsubmit.co/', 'formsubmit.co/ajax/'), { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || String(j.success) === 'false') throw new Error(j.message || r.status);
      form.reset(); say('Sent. We will call or text you back.');
      btn.textContent = 'Sent';
    } catch {
      say('That did not go through. Call or text (419) 405-5617 instead.', true);
      btn.disabled = false;
    } finally { btn.removeAttribute('aria-busy'); }
  });
  form.addEventListener('input', (e) => { if (e.target.getAttribute('aria-invalid') === 'true' && e.target.value.trim()) e.target.setAttribute('aria-invalid', 'false'); });
})();
