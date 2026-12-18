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
    "Moonshot AI": {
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

  const LOGO_MASK_SIZE = 96;
  const LOGO_MASKS = {"OpenAI":"516,11,82,17,77,21,74,23,71,27,68,11,7,11,2,10,54,9,13,23,50,8,17,23,47,7,20,24,45,6,19,27,43,6,18,12,7,12,40,6,18,10,14,9,39,6,16,10,17,9,38,5,15,10,21,7,37,6,13,11,23,7,36,5,13,10,26,7,35,5,11,10,29,6,32,8,9,11,31,6,29,9,9,10,15,4,14,6,28,10,8,9,15,7,14,5,26,12,8,7,16,10,12,6,24,13,8,6,15,14,10,6,23,14,8,5,14,18,9,5,22,8,2,5,8,5,12,21,8,5,21,8,3,5,8,5,11,10,3,11,6,5,21,7,4,5,8,5,9,10,7,11,4,6,19,7,5,5,8,5,7,11,10,10,3,6,18,7,6,5,8,5,6,10,14,10,1,5,19,6,7,5,8,5,4,12,15,15,18,6,8,5,8,5,2,16,15,13,18,6,8,5,8,25,15,11,18,5,9,5,8,14,2,10,16,9,17,6,9,5,8,12,6,10,15,9,16,6,9,5,8,10,9,11,15,8,15,6,9,5,8,9,12,10,15,8,14,5,10,5,8,7,16,10,15,6,14,5,10,5,8,5,20,10,14,6,13,5,10,5,8,5,20,12,12,6,13,5,10,5,8,5,20,13,12,6,12,5,10,5,8,5,20,15,11,5,12,6,9,5,8,5,20,5,1,11,9,6,11,6,9,7,6,5,20,5,3,10,9,5,11,6,9,8,5,5,20,5,5,8,9,5,12,5,9,10,3,5,20,5,7,6,9,6,11,6,9,11,1,5,20,5,8,5,9,6,12,5,11,15,20,5,8,5,9,6,12,6,12,13,20,5,8,5,10,5,13,6,13,11,20,5,8,5,10,5,13,7,13,10,19,6,8,5,10,5,14,7,14,10,16,7,8,5,9,6,14,8,15,10,12,9,8,5,9,6,15,8,15,11,8,11,8,5,9,6,16,9,15,11,4,13,8,5,9,5,18,10,15,10,1,15,8,5,8,6,18,11,16,24,8,5,8,6,18,13,15,16,2,5,8,5,7,6,18,16,15,12,4,5,8,5,7,6,18,6,1,11,13,10,6,5,8,5,6,6,19,6,3,10,10,10,8,5,8,5,5,7,19,6,5,10,6,11,9,5,8,5,4,7,20,6,6,11,2,11,11,5,8,5,3,7,22,5,8,20,13,5,8,5,1,9,22,5,10,16,15,5,8,14,23,5,12,13,15,6,8,13,24,6,12,10,15,8,8,11,26,6,14,6,15,10,8,10,28,6,15,2,16,10,9,8,30,6,31,10,10,7,33,6,28,11,11,5,35,7,26,10,13,5,36,7,23,10,14,6,37,7,20,10,16,5,39,8,16,11,16,6,39,10,12,11,18,5,41,13,5,12,19,6,43,27,19,6,45,24,19,7,48,23,17,8,50,23,13,9,54,9,3,12,5,12,68,27,71,23,74,20,79,15,84,9,613","Anthropic":"507,6,90,7,21,1,66,9,18,5,63,10,17,6,63,10,17,7,62,11,15,8,62,11,15,8,62,12,14,8,63,11,14,8,63,12,13,8,64,11,13,7,14,6,45,12,12,7,13,7,46,11,12,7,12,9,45,11,11,8,11,11,45,11,10,8,10,12,46,10,10,7,10,12,30,5,12,11,9,7,9,13,29,7,12,10,9,7,8,14,29,9,10,11,8,7,8,13,30,10,10,10,8,7,7,13,31,11,10,10,7,6,7,14,31,13,8,10,7,6,6,14,32,14,8,10,6,6,5,14,34,14,7,11,4,7,5,13,36,14,7,10,4,7,4,13,38,15,5,11,3,7,3,14,40,14,5,10,3,6,3,14,42,15,3,11,2,6,2,14,45,14,3,10,2,6,2,13,47,14,3,9,2,6,1,14,49,14,1,10,1,20,51,24,1,19,54,41,56,40,58,37,16,7,37,36,11,14,37,33,7,19,38,32,2,24,40,55,42,53,13,12,20,48,15,27,7,43,19,72,25,66,31,61,40,52,70,30,67,47,47,51,43,54,41,28,2,26,38,31,5,23,35,34,8,19,33,12,1,24,12,14,31,13,2,25,15,8,32,12,3,27,18,2,32,13,3,7,1,21,49,13,4,7,2,22,47,12,5,8,2,5,1,17,44,13,6,7,3,5,2,8,1,9,41,12,7,7,4,5,2,9,1,9,38,13,7,8,3,6,3,8,3,8,36,12,8,8,4,6,3,9,3,8,35,11,9,7,5,6,4,9,3,8,34,9,10,7,6,5,5,9,4,8,33,8,10,8,6,5,6,9,4,8,33,5,11,8,6,6,7,9,4,8,48,7,7,6,7,9,6,7,46,7,8,6,8,9,6,7,44,8,8,6,9,9,6,7,42,8,9,6,9,9,8,5,41,8,9,7,10,9,8,4,41,7,10,7,11,9,9,1,41,7,11,7,11,9,50,8,11,7,12,9,48,8,12,6,14,8,48,7,12,7,15,7,48,6,13,7,15,7,48,5,14,7,16,5,51,1,16,7,18,1,70,7,88,8,89,7,89,7,90,5,92,3,528","Google DeepMind":"527,2,93,4,92,4,91,6,90,6,90,6,89,8,88,8,88,8,87,10,86,10,85,12,84,12,83,14,82,14,81,16,80,16,79,18,77,20,76,20,75,22,73,24,71,26,70,26,69,28,67,30,65,32,63,34,61,36,59,38,56,42,53,44,51,46,48,50,45,52,42,56,38,60,34,64,30,68,25,74,19,80,14,84,11,86,10,86,11,84,14,80,19,74,25,68,30,64,34,60,38,56,42,52,45,50,48,46,51,44,53,42,56,38,59,36,61,34,63,32,65,30,67,28,69,26,70,26,71,24,73,22,75,20,76,20,77,18,79,16,80,16,81,14,82,14,83,12,84,12,85,10,86,10,87,8,88,8,88,8,89,6,90,6,90,6,91,4,92,4,93,2,527","Nvidia":"1861,54,42,54,42,54,42,54,42,54,42,54,42,54,42,54,37,5,9,45,34,8,13,41,31,11,16,38,28,14,18,36,26,13,3,8,12,34,24,11,7,11,11,32,22,10,10,14,9,31,21,9,12,15,10,29,19,9,14,17,9,28,18,9,12,3,7,11,9,27,16,9,11,6,10,10,9,25,15,9,9,9,12,9,9,24,14,9,8,11,13,9,9,23,12,10,8,13,14,8,9,22,11,10,7,9,5,4,12,8,9,21,10,10,7,8,7,5,12,8,8,21,10,9,7,8,8,6,10,9,8,21,11,8,6,8,9,7,8,9,8,22,11,9,6,7,9,8,6,9,8,23,12,8,6,7,9,9,4,9,8,24,12,9,6,6,9,9,3,9,8,25,13,8,6,7,8,20,8,26,13,9,6,7,7,19,8,27,14,8,6,7,7,18,8,10,4,14,15,8,6,7,6,17,8,10,6,13,15,9,6,7,5,15,8,11,9,11,16,8,6,8,4,14,8,11,12,9,17,8,6,8,3,12,8,11,15,8,17,9,6,9,1,10,9,11,17,7,18,9,7,9,1,5,10,12,16,9,19,9,7,7,15,12,17,10,20,9,8,5,13,13,16,12,21,9,9,3,10,14,16,14,22,9,11,22,16,16,23,10,9,20,16,18,25,10,7,17,17,20,26,11,5,14,17,23,28,24,18,26,29,13,25,29,32,10,21,33,34,8,17,37,38,4,12,42,42,54,42,54,42,54,42,54,42,54,42,54,42,54,1925","DeepSeek":"1600,2,93,3,72,9,12,4,68,11,13,4,52,26,13,6,48,28,14,7,20,2,23,30,14,9,17,3,21,32,14,11,14,4,20,33,14,12,11,6,19,35,13,12,4,13,17,39,11,13,2,14,17,40,11,27,17,42,10,27,16,44,9,27,15,47,8,25,16,48,7,25,15,50,7,23,15,52,7,21,16,53,7,19,17,54,7,16,18,56,7,14,19,57,6,10,23,58,5,8,24,6,10,45,2,9,24,6,14,52,24,6,16,24,3,23,24,6,18,21,6,21,24,6,20,19,7,20,24,6,21,22,4,19,24,6,23,20,5,18,24,7,23,15,2,3,5,16,25,7,24,18,6,16,25,7,25,17,7,15,25,7,26,16,8,14,25,8,26,16,7,13,26,8,27,16,6,13,27,7,28,17,2,15,27,8,28,32,28,8,28,32,28,9,28,30,30,8,29,29,30,9,28,28,32,8,29,27,32,9,29,25,34,9,28,24,35,10,28,22,37,10,13,4,11,21,37,11,12,5,11,19,39,11,11,7,9,18,41,11,10,8,9,16,43,11,10,9,8,15,43,13,8,10,8,15,43,13,7,11,8,16,42,15,3,14,7,18,40,33,7,17,41,34,4,17,42,54,43,37,5,8,48,34,64,30,68,26,73,21,78,14,1682","Moonshot AI":"844,7,88,9,86,11,84,13,82,14,82,15,81,15,81,15,81,15,81,15,81,14,82,14,82,13,83,12,17,12,32,16,7,10,19,12,31,18,35,12,30,18,36,12,29,18,37,12,28,18,38,12,27,18,39,12,26,18,40,12,25,18,41,12,24,18,42,12,23,18,43,12,22,18,44,12,21,18,45,12,20,18,46,12,19,18,47,12,18,18,48,12,17,18,49,12,16,18,50,12,15,18,51,12,14,18,52,12,13,18,53,12,12,18,54,12,11,18,55,12,10,18,56,12,9,18,57,12,8,18,58,12,7,18,59,12,6,18,60,12,5,18,61,12,4,18,62,12,3,18,63,12,2,18,64,32,64,33,63,34,62,36,60,37,59,38,58,40,56,41,55,42,54,44,52,22,1,22,51,21,4,22,49,19,7,22,48,18,9,22,47,17,12,22,45,17,13,22,44,16,15,22,43,15,18,22,41,14,20,23,39,13,22,25,36,12,25,25,34,12,26,25,33,12,28,23,33,12,29,22,33,12,30,21,33,12,32,19,33,12,33,18,33,12,34,17,33,12,36,15,33,12,37,14,33,12,39,12,33,12,41,10,33,12,43,8,33,12,46,5,892","Meta AI":"1849,10,28,8,48,14,23,14,43,18,19,18,39,22,16,20,37,24,14,22,35,26,12,24,33,28,10,26,31,30,8,12,2,14,29,32,6,10,8,12,27,16,2,16,4,10,11,11,26,13,8,14,2,9,14,11,24,12,12,22,16,10,23,12,14,20,18,10,22,11,16,19,19,10,20,11,18,17,21,9,20,11,19,15,22,10,18,11,21,13,24,9,18,10,23,12,24,9,17,11,23,12,25,9,16,10,25,12,24,9,16,10,25,12,25,9,14,10,26,13,24,9,14,10,25,15,23,9,14,10,24,16,24,8,13,10,25,17,23,9,12,10,24,18,23,9,12,10,23,20,22,9,12,10,23,21,22,8,12,9,23,9,2,11,22,8,11,10,22,10,3,11,21,9,10,10,22,9,4,11,21,9,10,10,21,9,6,11,20,9,10,10,20,10,6,12,19,9,10,10,20,9,8,11,20,8,10,9,20,10,9,11,19,8,10,9,20,9,10,12,18,8,10,9,19,10,11,11,18,8,10,9,18,10,12,12,17,8,10,9,18,10,13,11,17,8,10,10,16,10,15,11,16,8,10,10,15,10,16,12,14,9,10,10,14,11,17,11,14,9,10,10,14,10,18,12,13,9,10,11,12,11,19,12,12,9,11,10,11,11,21,12,10,9,12,11,9,11,22,13,9,9,12,12,7,12,23,13,6,11,13,13,2,14,25,14,2,12,14,28,27,27,15,26,28,27,15,25,30,25,17,23,32,23,19,21,34,22,20,19,36,20,22,17,38,17,26,13,42,14,29,9,47,9,1935","Perplexity":"600,1,21,4,21,1,48,2,20,4,20,2,48,3,19,4,19,3,48,4,18,4,18,4,48,5,17,4,17,5,48,6,16,4,16,6,48,7,15,4,15,7,48,8,14,4,14,8,48,3,1,5,13,4,13,5,1,3,48,3,2,5,12,4,12,5,2,3,48,3,3,5,11,4,11,5,3,3,48,3,4,5,10,4,10,5,4,3,48,3,5,5,9,4,9,5,5,3,48,3,6,5,8,4,8,5,6,3,48,3,7,5,7,4,7,5,7,3,48,3,8,5,6,4,6,5,8,3,48,3,9,5,5,4,5,5,9,3,48,3,10,5,4,4,4,5,10,3,48,3,11,5,3,4,3,5,11,3,48,3,12,5,2,4,2,5,12,3,48,3,13,10,1,5,13,3,48,3,14,14,14,3,48,3,15,12,15,3,48,3,16,10,15,5,37,68,28,68,28,68,28,68,28,4,25,10,25,4,28,4,24,12,24,4,28,4,23,14,23,4,28,4,22,5,1,4,1,5,22,4,28,4,21,5,2,4,2,5,21,4,28,4,20,5,3,4,3,5,20,4,28,4,19,5,4,4,4,5,19,4,28,4,18,5,5,4,5,5,18,4,28,4,17,5,6,4,6,5,17,4,28,4,16,5,7,4,7,5,16,4,28,4,15,5,8,4,8,5,15,4,28,4,14,5,9,4,9,5,14,4,28,4,13,5,10,4,10,5,13,4,28,4,12,5,11,4,11,5,12,4,28,4,11,5,12,4,12,5,11,4,28,4,10,5,13,4,13,5,10,4,28,4,9,5,14,4,14,5,9,4,28,4,8,5,15,4,15,5,8,4,28,4,7,5,16,4,16,5,7,4,28,4,6,5,17,4,17,5,6,4,28,4,6,4,18,4,18,4,6,4,28,4,6,3,19,4,19,3,6,4,28,4,6,3,19,4,19,3,6,4,28,4,6,3,19,4,19,3,6,4,28,4,6,3,19,4,19,3,6,4,28,4,6,3,19,4,19,3,6,4,28,4,6,3,19,4,19,3,6,4,28,4,6,3,19,4,19,3,6,4,28,13,19,4,19,13,28,13,19,4,19,13,28,13,18,6,18,13,28,13,17,8,17,13,38,3,16,10,16,3,48,3,15,12,15,3,48,3,14,14,14,3,48,3,13,5,1,4,1,5,13,3,48,3,12,5,2,4,2,5,12,3,48,3,11,5,3,4,3,5,11,3,48,3,10,5,4,4,4,5,10,3,48,3,9,5,5,4,5,5,9,3,48,3,8,5,6,4,6,5,8,3,48,3,7,5,7,4,7,5,7,3,48,3,6,5,8,4,8,5,6,3,48,3,5,5,9,4,9,5,5,3,48,3,4,5,10,4,10,5,4,3,48,3,3,5,11,4,11,5,3,3,48,3,2,5,12,4,12,5,2,3,48,3,1,5,13,4,13,5,1,3,48,8,14,4,14,8,48,7,15,4,15,7,48,6,16,4,16,6,48,5,17,4,17,5,48,4,18,4,18,4,48,3,19,4,19,3,48,2,20,4,20,2,48,1,21,4,21,1,600","Amazon":"522,14,78,22,72,26,68,30,64,33,62,36,59,38,57,39,56,41,54,43,52,44,52,45,50,20,5,21,50,18,10,18,50,16,13,17,49,16,14,17,49,16,15,17,48,15,16,17,48,15,16,17,49,14,16,17,55,7,18,16,80,16,80,16,80,16,79,17,72,24,65,31,61,35,58,38,56,40,55,41,53,43,52,44,51,45,50,23,7,16,49,20,11,16,49,18,13,16,48,18,14,16,48,17,15,16,47,17,16,16,47,17,15,17,47,16,16,17,46,17,16,17,46,17,16,17,46,17,16,17,46,17,16,17,46,17,15,18,46,17,15,18,46,17,14,20,45,18,13,20,45,18,12,22,44,19,10,24,43,20,7,26,44,53,43,54,42,54,43,52,44,33,1,17,46,31,3,15,48,29,5,13,50,27,6,11,53,25,8,9,55,22,11,7,58,18,14,5,62,12,19,2,12,9,14,3,67,14,12,4,64,16,13,5,62,4,6,6,14,6,71,5,15,6,71,4,16,7,69,4,17,8,59,3,4,4,19,9,55,5,4,4,21,10,49,7,5,4,22,11,44,9,6,3,24,13,38,11,6,4,26,14,32,13,7,3,28,17,23,17,7,3,31,23,8,22,9,2,34,50,10,1,36,47,52,42,56,37,62,31,68,25,75,17,520","Mistral AI":"1649,13,36,13,34,13,36,13,34,13,36,13,34,13,36,13,34,13,36,13,34,13,36,13,34,13,36,13,34,13,36,13,34,13,36,13,34,13,36,13,34,13,36,13,34,13,36,13,34,25,12,25,34,25,12,25,34,25,12,25,34,25,12,25,34,25,12,25,34,25,12,25,34,25,12,25,34,25,12,25,34,25,12,25,34,25,12,25,34,25,12,25,34,25,12,25,34,62,34,62,34,62,34,62,34,62,34,62,34,62,34,62,34,62,34,62,34,62,34,62,34,62,34,13,12,12,12,13,34,13,12,12,12,13,34,13,12,12,12,13,34,13,12,12,12,13,34,13,12,12,12,13,34,13,12,12,12,13,34,13,12,12,12,13,34,13,12,12,12,13,34,13,12,12,12,13,34,13,12,12,12,13,34,13,12,12,12,13,34,13,12,12,12,13,22,37,12,37,10,37,12,37,10,37,12,37,10,37,12,37,10,37,12,37,10,37,12,37,10,37,12,37,10,37,12,37,10,37,12,37,10,37,12,37,10,37,12,37,10,37,12,37,1733","Alibaba":"515,14,81,16,80,17,78,3,1,14,77,3,3,14,76,3,3,14,75,3,5,14,74,2,6,15,72,3,7,14,72,2,8,15,70,3,9,37,46,3,11,37,45,2,12,38,43,3,11,39,43,2,12,40,41,3,11,42,40,3,10,43,39,5,9,44,37,6,8,45,37,7,7,46,24,19,6,47,23,21,5,48,21,4,10,8,50,3,21,4,11,8,49,3,20,5,12,8,48,2,21,6,11,8,47,3,20,8,11,8,45,3,20,9,11,8,45,3,20,10,11,8,43,3,20,11,12,7,43,2,21,12,11,8,41,3,20,13,12,8,40,2,21,14,11,50,21,15,11,49,22,14,11,50,21,15,11,49,22,14,12,49,22,14,11,50,21,14,12,49,22,14,11,28,19,3,21,15,11,26,21,2,22,14,11,26,21,3,21,15,11,24,23,3,21,14,12,22,12,1,11,3,22,14,11,22,11,3,11,3,21,15,11,20,11,4,12,2,22,14,11,20,11,5,11,3,21,15,11,18,11,6,12,2,22,14,12,16,12,7,11,3,21,15,11,16,11,9,11,3,21,14,12,14,12,9,11,3,22,14,11,14,11,11,11,3,21,15,11,12,11,13,10,3,21,15,11,12,11,26,20,17,11,10,11,26,21,17,12,8,12,26,20,19,11,8,11,26,21,20,10,7,12,26,20,21,9,8,11,26,20,23,7,8,11,26,21,23,7,8,11,26,20,25,5,8,11,26,21,25,5,7,12,26,21,13,16,8,11,26,22,13,16,7,11,26,24,11,16,8,11,14,37,10,15,8,11,15,37,9,16,7,12,14,39,8,15,8,11,15,39,7,16,7,12,14,41,5,16,8,11,14,43,4,16,7,11,15,43,4,14,9,11,14,45,26,10,15,45,26,10,14,70,3,8,14,72,2,8,14,72,3,6,14,74,3,4,15,75,2,4,14,76,3,2,15,77,2,2,14,78,17,80,16,80,15,611"};

  function sampleTargets(labName) {
    if (LOGO_MASKS[labName]) {
      const counts = LOGO_MASKS[labName].split(",");
      const raw = [];
      let bit = 0;
      let idx = 0;
      for (let c = 0; c < counts.length; c++) {
        const n = parseInt(counts[c], 10) || 0;
        if (bit === 1) {
          for (let k = 0; k < n; k++) {
            const p = idx + k;
            const gx = p % LOGO_MASK_SIZE;
            const gy = Math.floor(p / LOGO_MASK_SIZE);
            raw.push({
              nx: ((gx - LOGO_MASK_SIZE * 0.5) / (LOGO_MASK_SIZE * 0.5)) * 0.78,
              ny: ((gy - LOGO_MASK_SIZE * 0.5) / (LOGO_MASK_SIZE * 0.5)) * 0.78
            });
          }
        }
        idx += n;
        bit = 1 - bit;
      }
      if (!raw.length) return [{ nx: 0, ny: 0 }];
      seededShuffle(raw);
      const targets = new Array(POOL_SIZE);
      for (let i = 0; i < POOL_SIZE; i++) {
        targets[i] = raw[i % raw.length];
      }
      return targets;
    }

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
    const norm = labName === "Kimi" ? "Moonshot AI" : labName;
    const key = PALETTES[norm] ? norm : "전체";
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
    const norm = labName === "Kimi" ? "Moonshot AI" : labName;
    currentLab = PALETTES[norm] ? norm : "전체";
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
