(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const paper = $('#paper'), pctx = paper.getContext('2d');
  const flake = $('#flake'), fctx = flake.getContext('2d');
  const WEDGE = Math.PI / 6; // 30度：12枚に重ねて折った紙
  const BGS = ['#1d4e89', '#0b1d3a', '#c1121f', '#2e7d5b', '#6b3fa0', '#87c5ff'];

  // 切り取りは「くさび座標」で保存：頂点が原点、真上が y=-1、半径1
  let cuts = [];
  let tool = 'cut';
  let bg = BGS[0];

  // ---------------- くさび1枚を描く ----------------
  const wedgeCanvas = document.createElement('canvas');
  function renderWedge(size) {
    // size×size のキャンバス中央を頂点にして、半径 size/2 のくさびを描く
    if (wedgeCanvas.width !== size) wedgeCanvas.width = wedgeCanvas.height = size;
    const g = wedgeCanvas.getContext('2d');
    const R = size / 2;
    g.clearRect(0, 0, size, size);
    g.save();
    g.translate(R, R);
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, R * 0.98, -Math.PI / 2, -Math.PI / 2 + WEDGE);
    g.closePath();
    g.fillStyle = '#ffffff';
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (const c of cuts) {
      g.beginPath();
      if (c.type === 'poly') {
        c.pts.forEach(([x, y], i) => (i ? g.lineTo(x * R, y * R) : g.moveTo(x * R, y * R)));
        g.closePath();
      } else {
        g.arc(c.x * R, c.y * R, c.r * R, 0, Math.PI * 2);
      }
      g.fill();
    }
    g.restore();
    return wedgeCanvas;
  }

  // 12枚に広げる（6回転 × 左右反転）
  function drawFlake(g, cx, cy, R, rot = 0, shadow = true) {
    const w = renderWedge(Math.round(R * 2));
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    if (shadow) { g.shadowColor = 'rgba(0,30,80,.35)'; g.shadowBlur = R * 0.04; }
    for (let k = 0; k < 6; k++) {
      for (const m of [1, -1]) {
        g.save();
        g.rotate((k * Math.PI) / 3);
        g.scale(m, 1);
        g.drawImage(w, -R, -R);
        g.restore();
      }
    }
    g.restore();
  }

  // ---------------- 折った紙の表示 ----------------
  let PS = 0; // 紙キャンバスの表示サイズ
  const view = () => {
    // くさびを左右対称に見せるため -15度回して、下の中央に頂点を置く
    const R = PS * 0.9;
    return { ax: PS / 2, ay: PS * 0.95, R, rot: -WEDGE / 2 };
  };
  function toWedge(px, py) {
    const { ax, ay, R, rot } = view();
    const dx = (px - ax) / R, dy = (py - ay) / R;
    const c = Math.cos(-rot), s = Math.sin(-rot);
    return [dx * c - dy * s, dx * s + dy * c];
  }
  function drawPaper() {
    const { ax, ay, R, rot } = view();
    pctx.clearRect(0, 0, PS, PS);
    // 折り目の影
    pctx.save();
    pctx.translate(ax, ay);
    pctx.rotate(rot);
    pctx.beginPath();
    pctx.moveTo(0, 0);
    pctx.arc(0, 0, R * 0.98, -Math.PI / 2, -Math.PI / 2 + WEDGE);
    pctx.closePath();
    pctx.fillStyle = 'rgba(0,0,0,.18)';
    pctx.fill();
    pctx.restore();
    // 切った紙
    const w = renderWedge(Math.round(R * 2));
    pctx.save();
    pctx.translate(ax, ay);
    pctx.rotate(rot);
    pctx.shadowColor = 'rgba(0,20,60,.4)';
    pctx.shadowBlur = 8;
    pctx.drawImage(w, -R, -R);
    pctx.shadowBlur = 0;
    // 折り目の線（ここを切ると、ひらいたときに穴がつながる）
    pctx.setLineDash([6, 6]);
    pctx.strokeStyle = 'rgba(90,140,200,.7)';
    pctx.lineWidth = 1.5;
    pctx.beginPath();
    pctx.moveTo(0, 0);
    pctx.lineTo(0, -R * 0.98);
    pctx.moveTo(0, 0);
    pctx.lineTo(Math.sin(WEDGE) * R * 0.98, -Math.cos(WEDGE) * R * 0.98);
    pctx.stroke();
    pctx.setLineDash([]);
    pctx.restore();
    // なぞり中の線
    if (stroke.length > 1) {
      pctx.strokeStyle = '#ff5a6a';
      pctx.lineWidth = 2.5;
      pctx.setLineDash([5, 4]);
      pctx.beginPath();
      stroke.forEach(([x, y], i) => (i ? pctx.lineTo(x, y) : pctx.moveTo(x, y)));
      pctx.stroke();
      pctx.setLineDash([]);
    }
  }

  // ---------------- できあがりプレビュー ----------------
  let FS = 0, spin = 0;
  function drawPreview() {
    fctx.clearRect(0, 0, FS, FS);
    drawFlake(fctx, FS / 2, FS / 2, FS * 0.46, spin);
  }

  // ---------------- 入力 ----------------
  let stroke = [];
  let drawing = false;
  const pos = (e) => { const r = paper.getBoundingClientRect(); return [(e.clientX - r.left) * (PS / r.width), (e.clientY - r.top) * (PS / r.height)]; };
  paper.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio();
    const p = pos(e);
    if (tool === 'punch') {
      const [x, y] = toWedge(...p);
      cuts.push({ type: 'circle', x, y, r: 0.045 });
      snip();
      redraw();
      return;
    }
    drawing = true;
    stroke = [p];
    try { paper.setPointerCapture(e.pointerId); } catch { /* なくても動く */ }
  });
  paper.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = pos(e);
    const last = stroke[stroke.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 3) {
      stroke.push(p);
      if (stroke.length % 6 === 0) snip(0.03);
      drawPaper();
    }
  });
  const end = () => {
    if (!drawing) return;
    drawing = false;
    if (stroke.length >= 4) {
      cuts.push({ type: 'poly', pts: stroke.map((p) => toWedge(...p)) });
      snip();
    }
    stroke = [];
    redraw();
  };
  paper.addEventListener('pointerup', end);
  paper.addEventListener('pointercancel', end);

  document.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => {
    tool = b.dataset.tool;
    document.querySelectorAll('[data-tool]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    $('#tip').textContent = tool === 'cut'
      ? '✂️ はさみ：紙の上をぐるっとなぞって囲むと、その部分が切りとられます'
      : '⚪ 穴あけ：タップしたところに丸い穴があきます。折り目の上だと、ひらいたときにつながるよ';
  }));
  $('#btnUndo').addEventListener('click', () => { cuts.pop(); redraw(); });
  $('#btnClear').addEventListener('click', () => { cuts = []; redraw(); toast('あたらしい紙にしました'); });
  $('#btnRandom').addEventListener('click', () => { audio(); randomCuts(); redraw(); snip(); });

  // おまかせ：ふちや折り目に三角や丸の切りこみを入れる
  function randomCuts() {
    cuts = [];
    const rnd = (a, b) => a + Math.random() * (b - a);
    const polar = (r, a) => [Math.sin(a) * r, -Math.cos(a) * r];
    const n = 3 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const r = rnd(0.2, 0.9);
      const kind = Math.random();
      if (kind < 0.35) {
        // 左の折り目からの三角
        const h = rnd(0.04, 0.09);
        cuts.push({ type: 'poly', pts: [polar(r - h, -0.05), polar(r + h, -0.05), polar(r, rnd(0.12, 0.3))] });
      } else if (kind < 0.7) {
        // 右の折り目からの三角
        const h = rnd(0.04, 0.09);
        cuts.push({ type: 'poly', pts: [polar(r - h, WEDGE + 0.05), polar(r + h, WEDGE + 0.05), polar(r, WEDGE - rnd(0.12, 0.3))] });
      } else {
        const [x, y] = polar(r, rnd(0, WEDGE));
        cuts.push({ type: 'circle', x, y, r: rnd(0.025, 0.06) });
      }
    }
    // 外のふちのギザギザ
    const tip = rnd(0.72, 0.85);
    cuts.push({ type: 'poly', pts: [polar(tip, WEDGE * 0.5), polar(1.05, WEDGE * 0.15), polar(1.05, WEDGE * 0.85)] });
  }

  function redraw() { drawPaper(); drawPreview(); }

  // ---------------- 完成 ----------------
  const finalC = $('#final'), gctx = finalC.getContext('2d');
  function renderFinal() {
    const S = 900;
    finalC.width = finalC.height = S;
    gctx.fillStyle = bg;
    gctx.fillRect(0, 0, S, S);
    // 背景の小さな雪
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    gctx.fillStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 80; i++) { gctx.beginPath(); gctx.arc(r() * S, r() * S, 1 + r() * 3, 0, Math.PI * 2); gctx.fill(); }
    drawFlake(gctx, S / 2, S / 2 - 20, S * 0.4, 0);
    gctx.fillStyle = 'rgba(255,255,255,.8)';
    gctx.font = 'bold 30px "Hiragino Maru Gothic ProN", sans-serif';
    gctx.textAlign = 'center';
    gctx.fillText('❄️ 雪の結晶メーカー', S / 2, S - 30);
  }
  const colorsEl = $('#colors');
  BGS.forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.style.background = c;
    b.setAttribute('aria-label', `背景色 ${c}`);
    b.addEventListener('click', () => { bg = c; syncColors(); renderFinal(); });
    colorsEl.appendChild(b);
  });
  function syncColors() { colorsEl.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(BGS[i] === bg))); }
  syncColors();

  $('#btnOpen').addEventListener('click', () => {
    audio();
    if (!cuts.length) { toast('まずは紙を切ってみよう（🎲 おまかせ でもOK）'); return; }
    renderFinal();
    $('#done').hidden = false;
    sparkle();
  });
  $('#btnBack').addEventListener('click', () => { $('#done').hidden = true; });
  $('#btnNew').addEventListener('click', () => { $('#done').hidden = true; cuts = []; redraw(); });
  $('#btnSave').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = finalC.toDataURL('image/png');
    a.download = `snowflake-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  });
  $('#btnShare').addEventListener('click', async () => {
    const text = `雪の結晶をつくったよ❄️\n${location.origin}`;
    try {
      const blob = await new Promise((res) => finalC.toBlob(res, 'image/png'));
      const file = new File([blob], 'snowflake.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      toast('シェア用の文章をコピーしました');
    } catch { /* キャンセル */ }
  });

  // ---------------- 音・小物 ----------------
  let actx = null;
  function audio() {
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) actx = new AC(); }
    if (actx && actx.state === 'suspended') actx.resume();
  }

  // スマホでは「指を離したとき」がはじめての操作として扱われるので、そこで音を使えるようにする（iOS Safari / Android Chrome）
  {
    const evs = ['pointerup', 'touchend', 'click', 'keydown'];
    const unlockAudio = () => {
      audio();
      if (!actx) return;
      try {
        // 古い iOS は無音を一度鳴らすと音が出せるようになる
        const s = actx.createBufferSource();
        s.buffer = actx.createBuffer(1, 1, 22050);
        s.connect(actx.destination);
        s.start(0);
      } catch { /* 鳴らせなくても続ける */ }
      if (actx.state === 'running') evs.forEach((t) => removeEventListener(t, unlockAudio, true));
    };
    evs.forEach((t) => addEventListener(t, unlockAudio, { capture: true, passive: true }));
  }
  // はさみの「チョキ」：短いノイズ
  function snip(vol = 0.08) {
    if (!actx) return;
    const t0 = actx.currentTime, len = 0.06;
    const buf = actx.createBuffer(1, actx.sampleRate * len, actx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
    s.buffer = buf;
    f.type = 'highpass';
    f.frequency.value = 2500;
    g.gain.value = vol;
    s.connect(f).connect(g).connect(actx.destination);
    s.start(t0);
  }
  function sparkle() {
    if (!actx) return;
    [1318.5, 1568, 2093, 2637].forEach((fq, i) => {
      const t0 = actx.currentTime + i * 0.08, o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = fq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
      o.connect(g).connect(actx.destination);
      o.start(t0);
      o.stop(t0 + 0.65);
    });
  }
  let toastT = 0;
  function toast(m) {
    const t = $('#toast');
    t.textContent = m;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }

  // ---------------- サイズとループ ----------------
  function resize() {
    const d = Math.min(devicePixelRatio || 1, 2);
    const pr = paper.getBoundingClientRect(), fr = flake.getBoundingClientRect();
    PS = Math.round(pr.width);
    FS = Math.round(fr.width);
    paper.width = PS * d; paper.height = PS * d;
    pctx.setTransform(d, 0, 0, d, 0, 0);
    flake.width = FS * d; flake.height = FS * d;
    fctx.setTransform(d, 0, 0, d, 0, 0);
    redraw();
  }
  function loop() {
    spin += 0.003;
    drawPreview();
    requestAnimationFrame(loop);
  }
  addEventListener('resize', resize);
  resize();
  randomCuts();
  redraw();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) loop();

  // 確認用
  window.snowflake = { get cuts() { return cuts; }, toWedge };
})();
