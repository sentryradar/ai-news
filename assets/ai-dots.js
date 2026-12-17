(function () {
  const canvas = document.getElementById("hero-ai-dots") || document.getElementById("hero-globe");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");

  const SAMPLE_W = 280;
  const SAMPLE_H = 190;
  const offCanvas = document.createElement("canvas");
  offCanvas.width = SAMPLE_W;
  offCanvas.height = SAMPLE_H;
  const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });

  const POOL_SIZE = 380;
  const PALETTES = {
    "전체": {
      dark: [[96, 165, 250], [56, 189, 248]],
      light: [[37, 99, 235], [2, 132, 199]]
    },
    "OpenAI": {
      dark: [[52, 211, 153], [45, 212, 191]],
      light: [[5, 150, 105], [13, 148, 136]]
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
    "Kimi (Moonshot AI)": {
      dark: [[192, 132, 252], [244, 114, 182]],
      light: [[126, 34, 206], [190, 24, 93]]
    },
    "Meta AI": {
      dark: [[59, 130, 246], [34, 211, 238]],
      light: [[29, 78, 216], [2, 132, 199]]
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

  function renderShapeToOffscreen(labName) {
    const w = SAMPLE_W;
    const h = SAMPLE_H;
    const cx = w * 0.5;
    const cy = h * 0.5;
    offCtx.clearRect(0, 0, w, h);
    offCtx.fillStyle = "#ffffff";
    offCtx.strokeStyle = "#ffffff";
    offCtx.lineCap = "round";
    offCtx.lineJoin = "round";

    if (labName === "OpenAI") {
      // Hexagonal 6-petal swirl knot
      offCtx.lineWidth = 10;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        offCtx.save();
        offCtx.translate(cx, cy);
        offCtx.rotate(a);
        offCtx.beginPath();
        offCtx.ellipse(0, -31, 18, 30, 0.35, 0, Math.PI * 2);
        offCtx.stroke();
        offCtx.restore();
      }
      return;
    }

    if (labName === "Anthropic") {
      // Bold architectural A \ geometric mark
      offCtx.lineWidth = 15;
      offCtx.beginPath();
      offCtx.moveTo(cx - 58, cy + 44);
      offCtx.lineTo(cx - 22, cy - 44);
      offCtx.lineTo(cx + 14, cy + 44);
      offCtx.stroke();

      offCtx.lineWidth = 11;
      offCtx.beginPath();
      offCtx.moveTo(cx - 42, cy + 16);
      offCtx.lineTo(cx - 2, cy + 16);
      offCtx.stroke();

      offCtx.lineWidth = 15;
      offCtx.beginPath();
      offCtx.moveTo(cx + 22, cy - 44);
      offCtx.lineTo(cx + 58, cy + 44);
      offCtx.stroke();
      return;
    }

    if (labName === "Google DeepMind") {
      // Gemini 4-point spark + small companion spark
      drawFourPointStar(offCtx, cx - 8, cy + 2, 58, 12);
      drawFourPointStar(offCtx, cx + 52, cy - 42, 18, 4);
      return;
    }

    if (labName === "Nvidia") {
      // Concentric spiral eye emblem
      offCtx.lineWidth = 11;
      offCtx.beginPath();
      offCtx.arc(cx, cy + 2, 56, Math.PI * 0.9, Math.PI * 2.15);
      offCtx.stroke();

      offCtx.beginPath();
      offCtx.arc(cx + 4, cy + 4, 37, -Math.PI * 0.35, Math.PI * 1.1);
      offCtx.stroke();

      offCtx.beginPath();
      offCtx.arc(cx, cy + 2, 18, Math.PI * 0.75, Math.PI * 2.25);
      offCtx.stroke();

      offCtx.beginPath();
      offCtx.arc(cx + 2, cy + 2, 6, 0, Math.PI * 2);
      offCtx.fill();
      return;
    }

    if (labName === "DeepSeek") {
      // Minimalist whale body + tail fin + wave curve
      offCtx.beginPath();
      offCtx.moveTo(cx - 56, cy + 10);
      offCtx.bezierCurveTo(cx - 56, cy - 40, cx + 22, cy - 48, cx + 44, cy - 6);
      offCtx.bezierCurveTo(cx + 54, cy + 14, cx + 32, cy + 36, cx - 10, cy + 36);
      offCtx.bezierCurveTo(cx - 38, cy + 36, cx - 56, cy + 24, cx - 56, cy + 10);
      offCtx.fill();

      offCtx.beginPath();
      offCtx.moveTo(cx + 34, cy + 6);
      offCtx.quadraticCurveTo(cx + 68, cy - 28, cx + 76, cy - 36);
      offCtx.quadraticCurveTo(cx + 66, cy - 2, cx + 46, cy + 14);
      offCtx.quadraticCurveTo(cx + 68, cy + 20, cx + 76, cy + 34);
      offCtx.quadraticCurveTo(cx + 52, cy + 28, cx + 32, cy + 18);
      offCtx.fill();

      offCtx.clearRect(cx - 34, cy - 12, 10, 10);
      return;
    }

    if (labName === "Kimi (Moonshot AI)") {
      // Crescent moon + star beacon
      offCtx.beginPath();
      offCtx.arc(cx - 8, cy + 4, 52, 0, Math.PI * 2);
      offCtx.fill();
      offCtx.globalCompositeOperation = "destination-out";
      offCtx.beginPath();
      offCtx.arc(cx + 18, cy - 10, 44, 0, Math.PI * 2);
      offCtx.fill();
      offCtx.globalCompositeOperation = "source-over";
      drawFourPointStar(offCtx, cx + 44, cy - 32, 20, 4);
      return;
    }

    if (labName === "Meta AI") {
      // Bold continuous infinity loop
      offCtx.lineWidth = 15;
      offCtx.beginPath();
      for (let t = 0; t <= 120; t++) {
        const th = (t / 120) * Math.PI * 2;
        const denom = 1 + Math.sin(th) * Math.sin(th);
        const x = cx + (72 * Math.cos(th)) / denom;
        const y = cy + (54 * Math.sin(th) * Math.cos(th)) / denom;
        if (t === 0) offCtx.moveTo(x, y);
        else offCtx.lineTo(x, y);
      }
      offCtx.closePath();
      offCtx.stroke();
      return;
    }

    // Default ("전체"): Bold architectural "AI" lettering
    offCtx.font = "900 118px 'Inter', 'Noto Sans KR', system-ui, sans-serif";
    offCtx.textAlign = "center";
    offCtx.textBaseline = "middle";
    offCtx.fillText("AI", cx, cy + 4);
  }

  function sampleTargets(labName) {
    renderShapeToOffscreen(labName);
    const img = offCtx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
    const raw = [];
    const step = 4;
    for (let y = 2; y < SAMPLE_H - 2; y += step) {
      for (let x = 2; x < SAMPLE_W - 2; x += step) {
        const alpha = img[(y * SAMPLE_W + x) * 4 + 3];
        if (alpha > 110) {
          raw.push({
            nx: (x - SAMPLE_W * 0.5) / (SAMPLE_W * 0.5),
            ny: (y - SAMPLE_H * 0.5) / (SAMPLE_H * 0.5)
          });
        }
      }
    }
    if (!raw.length) return [{ nx: 0, ny: 0 }];

    // Deterministic spread across full pool size
    const targets = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const idx = Math.floor((i / POOL_SIZE) * raw.length) % raw.length;
      targets.push(raw[idx]);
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
      seed: i * 0.37,
      size: 1.55 + (i % 4) * 0.32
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
      const tgt = targets[(i * 17) % targets.length];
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
    const isWide = width >= 760;

    const cx = isWide ? width * 0.77 : width * 0.68;
    const cy = height * 0.50;
    const spanX = isWide ? Math.min(200, width * 0.21) : Math.min(130, width * 0.30);
    const spanY = Math.min(120, height * 0.36);

    const pair = PALETTES[currentLab][isDark ? "dark" : "light"];
    const c1 = pair[0];
    const glow = ctx.createRadialGradient(cx, cy, spanX * 0.1, cx, cy, spanX * 1.15);
    glow.addColorStop(0, "rgba(" + c1[0] + "," + c1[1] + "," + c1[2] + "," + (isDark ? "0.14" : "0.09") + ")");
    glow.addColorStop(1, "rgba(" + c1[0] + "," + c1[1] + "," + c1[2] + ",0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, spanX * 1.15, 0, Math.PI * 2);
    ctx.fill();

    const baseAlpha = isWide ? (isDark ? 0.84 : 0.76) : (isDark ? 0.42 : 0.34);

    for (let i = 0; i < POOL_SIZE; i++) {
      const p = particles[i];
      const wobbleX = reducedMotion ? 0 : Math.sin(phase * 1.4 + p.seed) * 1.3;
      const wobbleY = reducedMotion ? 0 : Math.cos(phase * 1.2 + p.seed * 1.3) * 1.3;
      const sx = cx + p.nx * spanX + wobbleX;
      const sy = cy + p.ny * spanY + wobbleY;

      const shimmer = 0.85 + 0.15 * Math.sin(phase * 2 + p.seed);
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
      p.nx += (p.tnx - p.nx) * 0.11;
      p.ny += (p.tny - p.ny) * 0.11;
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
      applyTargets(currentLab, false);
      drawFrame();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }
})();
