(function () {
  const canvas = document.getElementById("hero-ai-dots") || document.getElementById("hero-globe");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");

  const SAMPLE_W = 400;
  const SAMPLE_H = 260;
  const offCanvas = document.createElement("canvas");
  offCanvas.width = SAMPLE_W;
  offCanvas.height = SAMPLE_H;
  const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });

  const POOL_SIZE = 3400;

  function seededShuffle(arr) {
    let seed = 421337;
    for (let i = arr.length - 1; i > 0; i--) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const j = seed % (i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }
  const PALETTES = {
    "전체": {
      dark: [[96, 165, 250], [56, 189, 248]],
      light: [[37, 99, 235], [2, 132, 199]]
    },
    "OpenAI": {
      dark: [[248, 250, 252], [203, 213, 225]],
      light: [[15, 23, 42], [51, 65, 85]]
    },
    "Anthropic": {
      dark: [[251, 146, 60], [245, 158, 11]],
      light: [[194, 65, 12], [217, 119, 6]]
    },
    "Google DeepMind": {
      dark: [[96, 165, 250], [167, 139, 250]],
      light: [[37, 99, 235], [14, 165, 233]]
    },
    "Nvidia": {
      dark: [[163, 230, 53], [74, 222, 128]],
      light: [[77, 124, 15], [21, 128, 61]]
    },
    "DeepSeek": {
      dark: [[129, 140, 248], [56, 189, 248]],
      light: [[67, 56, 202], [37, 99, 235]]
    },
    "Kimi": {
      dark: [[192, 132, 252], [244, 114, 182]],
      light: [[126, 34, 206], [190, 24, 93]]
    },
    "Meta AI": {
      dark: [[59, 130, 246], [34, 211, 238]],
      light: [[29, 78, 216], [2, 132, 199]]
    },
    "Perplexity": {
      dark: [[45, 212, 191], [56, 189, 248]],
      light: [[15, 118, 110], [14, 116, 144]]
    },
    "SpaceXSI": {
      dark: [[244, 244, 245], [161, 161, 170]],
      light: [[24, 24, 27], [82, 82, 91]]
    },
    "Microsoft AI": {
      dark: [[56, 189, 248], [96, 165, 250]],
      light: [[2, 132, 199], [37, 99, 235]]
    },
    "Apple": {
      dark: [[226, 232, 240], [148, 163, 184]],
      light: [[51, 65, 85], [100, 116, 139]]
    },
    "Amazon": {
      dark: [[251, 191, 36], [245, 158, 11]],
      light: [[180, 83, 9], [217, 119, 6]]
    },
    "Mistral AI": {
      dark: [[248, 113, 113], [251, 146, 60]],
      light: [[220, 38, 38], [234, 88, 12]]
    },
    "Alibaba": {
      dark: [[251, 146, 60], [253, 186, 116]],
      light: [[194, 65, 12], [234, 88, 12]]
    }
  };

  function drawFourPointStar(c, cx, cy, outerR, innerR) {
    c.beginPath();
    c.moveTo(cx, cy - outerR);
    c.quadraticCurveTo(cx + innerR, cy - innerR, cx + outerR, cy);
    c.quadraticCurveTo(cx + innerR, cy + innerR, cx, cy + outerR);
    c.quadraticCurveTo(cx - innerR, cy + innerR, cx - outerR, cy);
    c.quadraticCurveTo(cx - innerR, cy - innerR, cx, cy - outerR);
    c.closePath();
    c.fill();
  }

  function drawRoundedRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function renderShapeToOffscreen(labName) {
    const w = SAMPLE_W;
    const h = SAMPLE_H;
    const cx = w * 0.5;
    const cy = h * 0.5;
    offCtx.clearRect(0, 0, w, h);
    offCtx.globalCompositeOperation = "source-over";
    offCtx.fillStyle = "#ffffff";
    offCtx.strokeStyle = "#ffffff";
    offCtx.lineCap = "round";
    offCtx.lineJoin = "round";

    if (labName === "OpenAI") {
      // Authentic 6-petal interlocking hexagonal blossom
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        offCtx.save();
        offCtx.translate(cx, cy);
        offCtx.rotate(a);
        offCtx.lineWidth = 11;
        drawRoundedRectPath(offCtx, -22, -78, 44, 62, 22);
        offCtx.stroke();
        offCtx.restore();
      }
      // Crisp central hexagonal void
      offCtx.globalCompositeOperation = "destination-out";
      offCtx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + Math.PI / 6;
        const px = cx + Math.cos(a) * 23;
        const py = cy + Math.sin(a) * 23;
        if (i === 0) offCtx.moveTo(px, py);
        else offCtx.lineTo(px, py);
      }
      offCtx.closePath();
      offCtx.fill();
      offCtx.globalCompositeOperation = "source-over";
      return;
    }

    if (labName === "Anthropic") {
      // Bold slanted geometric "A \" mark
      offCtx.lineWidth = 20;
      offCtx.beginPath();
      offCtx.moveTo(cx - 86, cy + 56);
      offCtx.lineTo(cx - 44, cy - 56);
      offCtx.lineTo(cx - 4, cy + 56);
      offCtx.stroke();

      offCtx.lineWidth = 14;
      offCtx.beginPath();
      offCtx.moveTo(cx - 67, cy + 20);
      offCtx.lineTo(cx - 21, cy + 20);
      offCtx.stroke();

      offCtx.lineWidth = 20;
      offCtx.beginPath();
      offCtx.moveTo(cx + 22, cy - 56);
      offCtx.lineTo(cx + 68, cy + 56);
      offCtx.stroke();
      return;
    }

    if (labName === "Google DeepMind") {
      // Gemini concave 4-point primary spark + secondary corner spark
      drawFourPointStar(offCtx, cx - 12, cy + 4, 86, 16);
      drawFourPointStar(offCtx, cx + 68, cy - 56, 28, 5);
      return;
    }

    if (labName === "Nvidia") {
      // Iconic split almond eye + inward coiling spiral
      offCtx.lineWidth = 13;
      offCtx.beginPath();
      offCtx.moveTo(cx - 82, cy + 2);
      offCtx.quadraticCurveTo(cx - 4, cy - 66, cx + 82, cy + 2);
      offCtx.quadraticCurveTo(cx - 4, cy + 66, cx - 82, cy + 2);
      offCtx.closePath();
      offCtx.stroke();

      offCtx.lineWidth = 11;
      offCtx.beginPath();
      offCtx.arc(cx + 2, cy + 2, 34, Math.PI * 0.85, Math.PI * 2.22);
      offCtx.stroke();

      offCtx.beginPath();
      offCtx.arc(cx + 2, cy + 2, 16, -Math.PI * 0.35, Math.PI * 1.15);
      offCtx.stroke();

      offCtx.beginPath();
      offCtx.arc(cx + 2, cy + 2, 6, 0, Math.PI * 2);
      offCtx.fill();

      // Clean diagonal eye notch cutout on left edge
      offCtx.globalCompositeOperation = "destination-out";
      offCtx.lineWidth = 10;
      offCtx.beginPath();
      offCtx.moveTo(cx - 90, cy - 42);
      offCtx.lineTo(cx - 32, cy - 6);
      offCtx.stroke();
      offCtx.globalCompositeOperation = "source-over";
      return;
    }

    if (labName === "DeepSeek") {
      // Sleek whale facing left with distinct tail flukes & eye cutout
      offCtx.beginPath();
      offCtx.moveTo(cx - 84, cy + 10);
      offCtx.bezierCurveTo(cx - 86, cy - 54, cx + 10, cy - 68, cx + 44, cy - 12);
      offCtx.bezierCurveTo(cx + 58, cy + 10, cx + 42, cy + 50, cx - 18, cy + 50);
      offCtx.bezierCurveTo(cx - 58, cy + 50, cx - 82, cy + 32, cx - 84, cy + 10);
      offCtx.closePath();
      offCtx.fill();

      // Upper dorsal crest + sweeping twin tail flukes
      offCtx.beginPath();
      offCtx.moveTo(cx + 32, cy + 8);
      offCtx.quadraticCurveTo(cx + 76, cy - 34, cx + 92, cy - 50);
      offCtx.quadraticCurveTo(cx + 80, cy - 2, cx + 56, cy + 18);
      offCtx.quadraticCurveTo(cx + 88, cy + 28, cx + 94, cy + 48);
      offCtx.quadraticCurveTo(cx + 60, cy + 42, cx + 30, cy + 24);
      offCtx.closePath();
      offCtx.fill();

      // Eye + ventral curve detail cutout
      offCtx.globalCompositeOperation = "destination-out";
      offCtx.beginPath();
      offCtx.arc(cx - 46, cy - 6, 7, 0, Math.PI * 2);
      offCtx.fill();
      offCtx.lineWidth = 5;
      offCtx.beginPath();
      offCtx.moveTo(cx - 64, cy + 28);
      offCtx.quadraticCurveTo(cx - 18, cy + 44, cx + 22, cy + 28);
      offCtx.stroke();
      offCtx.globalCompositeOperation = "source-over";
      return;
    }

    if (labName === "Kimi") {
      // Bold crescent moon + sharp 4-point star
      offCtx.beginPath();
      offCtx.arc(cx - 14, cy + 6, 70, 0, Math.PI * 2);
      offCtx.fill();

      offCtx.globalCompositeOperation = "destination-out";
      offCtx.beginPath();
      offCtx.arc(cx + 16, cy - 12, 56, 0, Math.PI * 2);
      offCtx.fill();
      offCtx.globalCompositeOperation = "source-over";

      drawFourPointStar(offCtx, cx + 54, cy - 42, 26, 5);
      return;
    }

    if (labName === "Meta AI") {
      // Authentic Meta continuous Mobius infinity loop
      offCtx.lineWidth = 20;
      offCtx.beginPath();
      for (let t = 0; t <= 160; t++) {
        const th = (t / 160) * Math.PI * 2;
        const denom = 1 + Math.sin(th) * Math.sin(th);
        const x = cx + (98 * Math.cos(th)) / denom;
        const baseY = (76 * Math.sin(th) * Math.cos(th)) / denom;
        const tiltScale = baseY > 0 ? 1.15 : 0.92;
        const y = cy + baseY * tiltScale;
        if (t === 0) offCtx.moveTo(x, y);
        else offCtx.lineTo(x, y);
      }
      offCtx.closePath();
      offCtx.stroke();
      return;
    }

    if (labName === "Perplexity") {
      // Official 8-ray geometric prism mark
      offCtx.lineWidth = 10;
      offCtx.strokeRect(cx - 56, cy - 56, 112, 112);
      offCtx.beginPath();
      offCtx.moveTo(cx, cy - 78);
      offCtx.lineTo(cx, cy + 78);
      offCtx.moveTo(cx - 78, cy);
      offCtx.lineTo(cx + 78, cy);
      offCtx.moveTo(cx - 56, cy - 56);
      offCtx.lineTo(cx + 56, cy + 56);
      offCtx.moveTo(cx + 56, cy - 56);
      offCtx.lineTo(cx - 56, cy + 56);
      offCtx.stroke();
      return;
    }

    if (labName === "SpaceXSI" || labName === "xAI") {
      // SpaceX swooping parabolic arc X mark (Photo 1)
      // Upper-left diagonal arm
      offCtx.beginPath();
      offCtx.moveTo(cx - 120, cy - 32);
      offCtx.lineTo(cx - 88, cy - 32);
      offCtx.lineTo(cx - 46, cy + 4);
      offCtx.lineTo(cx - 72, cy + 16);
      offCtx.closePath();
      offCtx.fill();

      // Lower-right diagonal arm
      offCtx.beginPath();
      offCtx.moveTo(cx - 30, cy + 28);
      offCtx.lineTo(cx - 8, cy + 14);
      offCtx.lineTo(cx + 42, cy + 62);
      offCtx.lineTo(cx + 6, cy + 62);
      offCtx.closePath();
      offCtx.fill();

      // Sweeping upward-right parabolic arc
      offCtx.beginPath();
      offCtx.moveTo(cx - 122, cy + 62);
      offCtx.lineTo(cx - 88, cy + 62);
      offCtx.quadraticCurveTo(cx - 10, cy - 16, cx + 150, cy - 66);
      offCtx.quadraticCurveTo(cx - 24, cy - 28, cx - 122, cy + 62);
      offCtx.closePath();
      offCtx.fill();
      return;
    }

    if (labName === "Microsoft AI") {
      const gap = 10;
      const sz = 50;
      offCtx.fillRect(cx - sz - gap * 0.5, cy - sz - gap * 0.5, sz, sz);
      offCtx.fillRect(cx + gap * 0.5, cy - sz - gap * 0.5, sz, sz);
      offCtx.fillRect(cx - sz - gap * 0.5, cy + gap * 0.5, sz, sz);
      offCtx.fillRect(cx + gap * 0.5, cy + gap * 0.5, sz, sz);
      return;
    }

    if (labName === "Apple") {
      // Authentic official Apple bitten-apple SVG Path2D
      const applePath = new Path2D(
        "M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"
      );
      offCtx.save();
      offCtx.translate(cx - 88, cy - 110);
      offCtx.scale(0.45, 0.45);
      offCtx.fill(applePath);
      offCtx.restore();
      return;
    }

    if (labName === "Amazon") {
      offCtx.font = "900 132px 'Inter', system-ui, sans-serif";
      offCtx.textAlign = "center";
      offCtx.textBaseline = "middle";
      offCtx.fillText("a", cx, cy - 18);
      offCtx.lineWidth = 13;
      offCtx.beginPath();
      offCtx.moveTo(cx - 66, cy + 44);
      offCtx.quadraticCurveTo(cx, cy + 78, cx + 66, cy + 36);
      offCtx.stroke();
      offCtx.beginPath();
      offCtx.moveTo(cx + 46, cy + 28);
      offCtx.lineTo(cx + 70, cy + 35);
      offCtx.lineTo(cx + 58, cy + 56);
      offCtx.stroke();
      return;
    }

    if (labName === "Mistral AI") {
      // Official Mistral stepped M pixel mark
      const bw = 24;
      const bh = 22;
      const ox = cx - 72;
      const oy = cy - 55;
      offCtx.fillRect(ox, oy, bw, bh * 5);
      offCtx.fillRect(ox + bw, oy + bh, bw, bh);
      offCtx.fillRect(ox + bw * 2, oy + bh * 2, bw, bh * 2);
      offCtx.fillRect(ox + bw * 3, oy + bh, bw, bh);
      offCtx.fillRect(ox + bw * 4, oy, bw, bh * 5);
      return;
    }

    if (labName === "Alibaba") {
      offCtx.font = "900 138px 'Inter', system-ui, sans-serif";
      offCtx.textAlign = "center";
      offCtx.textBaseline = "middle";
      offCtx.fillText("Q", cx, cy + 4);
      return;
    }

    // Default ("전체"): Crisp geometric "AI" monogram
    offCtx.font = "900 162px 'Inter', 'Noto Sans KR', system-ui, sans-serif";
    offCtx.textAlign = "center";
    offCtx.textBaseline = "middle";
    offCtx.fillText("AI", cx, cy + 6);
  }

  function sampleTargets(labName) {
    renderShapeToOffscreen(labName);
    const img = offCtx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
    const raw = [];
    const step = 2;
    for (let y = 2; y < SAMPLE_H - 2; y += step) {
      for (let x = 2; x < SAMPLE_W - 2; x += step) {
        const alpha = img[(y * SAMPLE_W + x) * 4 + 3];
        if (alpha > 115) {
          raw.push({
            nx: (x - SAMPLE_W * 0.5) / (SAMPLE_W * 0.5),
            ny: (y - SAMPLE_H * 0.5) / (SAMPLE_H * 0.5)
          });
        }
      }
    }
    if (!raw.length) return [{ nx: 0, ny: 0 }];

    seededShuffle(raw);
    const targets = new Array(POOL_SIZE);
    for (let i = 0; i < POOL_SIZE; i++) {
      targets[i] = raw[i % raw.length];
    }
    return targets;
  }

  const shapeCache = {};
  function getTargets(labName) {
    const key = PALETTES[labName] ? labName : "전체";
    if (!shapeCache[key]) {
      shapeCache[key] = sampleTargets(key);
    }
    return shapeCache[key];
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  let currentLab = "전체";
  const particles = [];
  for (let i = 0; i < POOL_SIZE; i++) {
    particles.push({
      nx: (Math.random() - 0.5) * 1.4,
      ny: (Math.random() - 0.5) * 1.2,
      tnx: 0,
      tny: 0,
      r: 96,
      g: 165,
      b: 250,
      tr: 96,
      tg: 165,
      tb: 250,
      seed: i * 0.31,
      size: 1.35 + (i % 3) * 0.16
    });
  }

  function applyTargets(labName, instant) {
    currentLab = PALETTES[labName] ? labName : "전체";
    const targets = getTargets(currentLab);
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const pair = PALETTES[currentLab][isDark ? "dark" : "light"];
    const c1 = pair[0];
    const c2 = pair[1];

    for (let i = 0; i < POOL_SIZE; i++) {
      const p = particles[i];
      const tgt = targets[i % targets.length];
      p.tnx = tgt.nx;
      p.tny = tgt.ny;
      const mix = Math.min(1, Math.max(0, (tgt.nx + 1) * 0.5));
      p.tr = lerp(c1[0], c2[0], mix);
      p.tg = lerp(c1[1], c2[1], mix);
      p.tb = lerp(c1[2], c2[2], mix);
      if (instant) {
        p.nx = p.tnx;
        p.ny = p.tny;
        p.r = p.tr;
        p.g = p.tg;
        p.b = p.tb;
      }
    }
  }

  let width = 0;
  let height = 0;
  let dpr = 1;
  let phase = 0;
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawFrame() {
    ctx.clearRect(0, 0, width, height);
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";

    const stageRect = canvas.getBoundingClientRect();
    const textEl = document.querySelector(".hero-text-col--briefing");
    const textRect = textEl ? textEl.getBoundingClientRect() : null;
    const isStacked = width < 960;
    let spanX, spanY, cx, cy;
    if (isStacked) {
      const gap = 18;
      const textBottom = textRect ? (textRect.bottom - stageRect.top) + gap : height * 0.42;
      const availH = Math.max(140, height - textBottom - gap);
      spanX = Math.min(width * 0.36, availH * 0.66, 134);
      spanY = spanX * (SAMPLE_H / SAMPLE_W);
      cx = width * 0.50;
      cy = textBottom + availH * 0.50;
    } else {
      const textRight = textRect ? (textRect.right - stageRect.left) + 28 : width * 0.58;
      const availW = Math.max(220, width - textRight - 16);
      spanX = Math.min(availW * 0.46, height * 0.62, 178);
      spanY = spanX * (SAMPLE_H / SAMPLE_W);
      cx = Math.max(textRight + spanX, width * 0.76);
      cy = Math.max(spanY + 20, height * 0.53);
    }

    const pair = PALETTES[currentLab][isDark ? "dark" : "light"];
    const c1 = pair[0];
    const maxSafeGlow = Math.max(24, Math.min(cx, width - cx, cy, height - cy) * 0.92);
    const glowR = Math.min(spanX * 1.05, maxSafeGlow);
    const glow = ctx.createRadialGradient(cx, cy, glowR * 0.08, cx, cy, glowR);
    glow.addColorStop(0, "rgba(" + c1[0] + "," + c1[1] + "," + c1[2] + "," + (isDark ? "0.14" : "0.15") + ")");
    glow.addColorStop(0.55, "rgba(" + c1[0] + "," + c1[1] + "," + c1[2] + "," + (isDark ? "0.045" : "0.05") + ")");
    glow.addColorStop(1, "rgba(" + c1[0] + "," + c1[1] + "," + c1[2] + ",0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
    ctx.fill();

    const baseAlpha = isDark ? 0.88 : 0.93;

    for (let i = 0; i < POOL_SIZE; i++) {
      const p = particles[i];
      const wobbleX = reducedMotion ? 0 : Math.sin(phase * 1.4 + p.seed) * 0.38;
      const wobbleY = reducedMotion ? 0 : Math.cos(phase * 1.2 + p.seed * 1.3) * 0.38;
      const sx = cx + p.nx * spanX + wobbleX;
      const sy = cy + p.ny * spanY + wobbleY;

      const shimmer = 0.88 + 0.12 * Math.sin(phase * 2 + p.seed);
      ctx.fillStyle =
        "rgba(" +
        Math.round(p.r) + "," +
        Math.round(p.g) + "," +
        Math.round(p.b) + "," +
        (baseAlpha * shimmer).toFixed(3) +
        ")";
      ctx.beginPath();
      ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function tick() {
    phase += 0.03;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = particles[i];
      p.nx += (p.tnx - p.nx) * 0.13;
      p.ny += (p.tny - p.ny) * 0.13;
      p.r += (p.tr - p.r) * 0.09;
      p.g += (p.tg - p.g) * 0.09;
      p.b += (p.tb - p.b) * 0.09;
    }
    drawFrame();
    window.requestAnimationFrame(tick);
  }

  window.SentryRadarAiDots = {
    focusLab: function (labName) {
      applyTargets(labName || "전체", reducedMotion);
      drawFrame();
    }
  };

  resize();
  applyTargets("전체", true);
  drawFrame();

  if (!reducedMotion) {
    window.requestAnimationFrame(tick);
  }

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(function () {
      resize();
      drawFrame();
    });
    ro.observe(canvas);
  } else {
    window.addEventListener("resize", function () {
      resize();
      drawFrame();
    });
  }

  if (typeof MutationObserver !== "undefined") {
    const mo = new MutationObserver(function () {
      applyTargets(currentLab, true);
      drawFrame();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }
})();
