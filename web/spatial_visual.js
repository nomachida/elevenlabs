/**
 * Dreamcore Celestial 60fps Audiovisual Spatial Renderer (YoruNe)
 *
 * Pure Canvas2D + GPU-composited edge/rim lighting tailored for iOS Safari & Android Chrome:
 * - Zero clinical radar rings or static L/R text labels (interactive guide fades in ONLY while dragging)
 * - Pre-rendered offscreen radial glow sprites (lavender-nebula, warm dream-rose core, cool behind-head mist)
 * - Pooled floating dreamcore starlight motes & 4-point star sparkles (zero GC churn)
 * - 3-layer breathing/voice-reactive aura + 4-point crystalline specular glint on the sound orb
 * - Fixed ring-buffer finger drag light trail & pooled concentric whisper ripples
 * - GPU-only left/right viewport edge-glow + directional portrait rim-light
 * - Sleep-dim ~24fps cadence throttling & prefers-reduced-motion support
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.YoruNeSpatialVisual = api;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const SPRITE_SIZE = 192;
  const TRAIL_CAPACITY = 22;
  const RIPPLE_CAPACITY = 7;
  const MOTE_CAPACITY = 16;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function hexToRgb(hex) {
    const clean = String(hex || "#b48cff").replace("#", "");
    const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
    if (Number.isNaN(num)) return { r: 180, g: 140, b: 255 };
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255,
    };
  }

  function describeSoftPosition(x, z) {
    const dist = Math.hypot(x, z);
    const closeness = dist < 0.32 ? "すぐそば" : dist < 0.56 ? "ちかく" : "ゆったり";
    if (Math.abs(x) < 0.08) {
      return z > 0.14 ? `うしろ・${closeness}` : `正面・${closeness}`;
    }
    const ear = x < 0 ? "左耳" : "右耳";
    if (z > 0.14) return `${ear}のうしろ`;
    return `${ear}の${closeness}`;
  }

  function computeDepthMetrics(x, z) {
    const dist = Math.max(0.18, Math.hypot(x, z));
    const closeness = clamp((0.95 - dist) / 0.77, 0, 1);
    const behind = clamp((z - 0.06) / 0.52, 0, 1);
    const pan = clamp(x / dist, -1, 1);
    const angleDeg = (Math.atan2(z, x) * 180) / Math.PI + 90;
    return { dist, closeness, behind, pan, angleDeg };
  }

  /**
   * Compute organic binaural position at `timeSec` for ALL spatial modes:
   * - `drift`: full figure-8 ear-to-ear sweep
   * - `left` / `right` / `behind` / `center` / `per-turn` / `custom`:
   *   adds subtle, non-repeating breathing/head-leaning micro-sway scaled by `swayAmount`
   *   while keeping the voice safely anchored to the intended ear or behind-head region.
   * Pure function shared by both 60fps UI renderLoop and iOS sleep-safe AudioParam scheduling.
   */
  function computeOrganicPosition({
    mode = "left",
    baseX = -0.28,
    baseZ = -0.02,
    timeSec = 0,
    swayAmount = 0.75,
    isDragging = false,
    seedOffset = 0,
  } = {}) {
    if (isDragging) {
      return { x: baseX, z: baseZ };
    }
    const t = (Number.isFinite(timeSec) ? timeSec : 0) + (Number.isFinite(seedOffset) ? seedOffset : 0);

    if (mode === "zero-drift") {
      // Quasi-random ultra-close ear-to-ear wandering with organic linger at each ear (~1-3cm feel)
      // Uses 3 incommensurate frequencies + soft tanh dwell so it never sounds like a mechanical sine loop
      const rawSide =
        Math.sin(t * 0.23) * 0.62 +
        Math.sin(t * 0.41 + 1.73) * 0.34 +
        Math.sin(t * 0.67 + 3.11) * 0.16;
      const side = Math.tanh(rawSide * 1.55); // lingers gently near -1 (left ear) and +1 (right ear)
      // Subtle 5-second breathing pulse in/out of ear canal
      const breathPulse = Math.sin(t * 1.15 + 0.5) * 0.022 + Math.sin(t * 0.53) * 0.015;
      // Keep ultra-close radius (~0.17 - 0.25) when lingering at an ear, gently curving behind when crossing
      const crossing = 1 - Math.abs(side);
      const earRadius = clamp(0.185 + breathPulse + crossing * 0.045, 0.16, 0.27);
      const x = side * earRadius;
      const z =
        -0.01 +
        crossing * 0.14 +
        Math.sin(t * 0.31 + 0.9) * 0.045 +
        Math.cos(t * 0.79) * 0.02;
      return { x: clamp(x, -0.32, 0.32), z: clamp(z, -0.14, 0.28) };
    }

    if (mode === "drift") {
      const phase = t * 0.42;
      const x = Math.sin(phase) * 0.42 + Math.sin(t * 0.17) * 0.03;
      const z = -0.06 + Math.cos(phase * 2) * 0.10 + Math.sin(t * 0.23) * 0.025;
      return { x: clamp(x, -0.95, 0.95), z: clamp(z, -0.95, 0.95) };
    }

    const sway = clamp(Number.isFinite(swayAmount) ? swayAmount : 0.75, 0, 1.5);
    if (sway <= 0.001) {
      return { x: baseX, z: baseZ };
    }

    let dx = 0;
    let dz = 0;
    if (mode === "left" || mode === "right") {
      dx = (Math.sin(t * 0.52) * 0.055 + Math.sin(t * 0.83 + 1.1) * 0.025) * sway;
      dz = (Math.sin(t * 0.37 + 0.6) * 0.070 + Math.cos(t * 0.61) * 0.030) * sway;
    } else if (mode === "behind") {
      dx = (Math.sin(t * 0.44) * 0.14 + Math.sin(t * 0.71 + 0.8) * 0.04) * sway;
      dz = (Math.sin(t * 0.33 + 0.5) * 0.060 + Math.cos(t * 0.57) * 0.020) * sway;
    } else {
      dx = (Math.sin(t * 0.48) * 0.075 + Math.sin(t * 0.79 + 0.9) * 0.030) * sway;
      dz = (Math.sin(t * 0.35 + 0.4) * 0.065 + Math.cos(t * 0.59) * 0.025) * sway;
    }

    let x = baseX + dx;
    let z = baseZ + dz;

    // Keep anchored ear modes safely on their intended ear/region
    if (mode === "left") x = Math.min(-0.14, x);
    else if (mode === "right") x = Math.max(0.14, x);
    else if (mode === "behind") z = Math.max(0.16, z);

    const r = Math.hypot(x, z);
    if (r < 0.16) {
      const s = 0.16 / Math.max(r, 0.001);
      x *= s;
      z *= s;
    } else if (r > 1.05) {
      const s = 1.05 / r;
      x *= s;
      z *= s;
    }

    return { x, z };
  }

  function createRadialSprite(rgb, variant) {
    if (typeof document === "undefined") return null;
    const off = document.createElement("canvas");
    off.width = SPRITE_SIZE;
    off.height = SPRITE_SIZE;
    const octx = off.getContext("2d");
    if (!octx) return null;

    const half = SPRITE_SIZE / 2;
    const grad = octx.createRadialGradient(half, half, 0, half, half, half);

    if (variant === "nebula") {
      // Wide dreamcore twilight nebula with a whisper of rose-amethyst
      const nr = clamp(Math.round(rgb.r * 0.92 + 24), 0, 255);
      const ng = clamp(Math.round(rgb.g * 0.76 + 18), 0, 255);
      const nb = clamp(Math.round(rgb.b * 0.96 + 14), 0, 255);
      grad.addColorStop(0, `rgba(${nr}, ${ng}, ${nb}, 0.56)`);
      grad.addColorStop(0.32, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.25)`);
      grad.addColorStop(0.68, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.065)`);
      grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    } else if (variant === "cool") {
      // Moonlit indigo-pearl bloom when voice moves behind head
      const cr = clamp(Math.round(rgb.r * 0.72 + 42), 0, 255);
      const cg = clamp(Math.round(rgb.g * 0.82 + 44), 0, 255);
      const cb = clamp(Math.round(rgb.b * 0.98 + 22), 0, 255);
      grad.addColorStop(0, "rgba(238, 240, 255, 0.64)");
      grad.addColorStop(0.28, `rgba(${cr}, ${cg}, ${cb}, 0.44)`);
      grad.addColorStop(0.66, `rgba(${cr}, ${cg}, ${cb}, 0.12)`);
      grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
    } else if (variant === "rose") {
      // Soft dream-rose pearl mist blended when voice is intimate/ear-close
      grad.addColorStop(0, "rgba(255, 246, 252, 0.94)");
      grad.addColorStop(0.2, "rgba(244, 186, 224, 0.68)");
      grad.addColorStop(0.5, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.28)`);
      grad.addColorStop(0.82, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.05)`);
      grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    } else {
      // Luminous crystal pearl-to-amethyst bloom
      const wr = clamp(Math.round(rgb.r * 0.76 + 68), 0, 255);
      const wg = clamp(Math.round(rgb.g * 0.72 + 64), 0, 255);
      const wb = clamp(Math.round(rgb.b * 0.82 + 54), 0, 255);
      grad.addColorStop(0, "rgba(255, 252, 255, 0.96)");
      grad.addColorStop(0.18, `rgba(${wr}, ${wg}, ${wb}, 0.78)`);
      grad.addColorStop(0.46, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.34)`);
      grad.addColorStop(0.8, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.055)`);
      grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    }

    octx.fillStyle = grad;
    octx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    return off;
  }

  function drawFourPointStar(ctx, x, y, r, alpha, colorRgb) {
    if (alpha <= 0.01 || r <= 0.5) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = `rgba(${colorRgb.r}, ${colorRgb.g}, ${colorRgb.b}, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    const inner = r * 0.24;
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, -inner, inner, -inner);
    ctx.quadraticCurveTo(inner, 0, r, 0);
    ctx.quadraticCurveTo(inner, 0, inner, inner);
    ctx.quadraticCurveTo(0, inner, 0, r);
    ctx.quadraticCurveTo(0, inner, -inner, inner);
    ctx.quadraticCurveTo(-inner, 0, -r, 0);
    ctx.quadraticCurveTo(-inner, 0, -inner, -inner);
    ctx.quadraticCurveTo(0, -inner, 0, -r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  class SpatialAuraRenderer {
    constructor(canvas, edgeGlowL, edgeGlowR, avatarRimLight = null) {
      this.canvas = canvas;
      this.ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
      this.edgeGlowL = edgeGlowL || null;
      this.edgeGlowR = edgeGlowR || null;
      this.avatarRimLight = avatarRimLight || null;

      this.cssWidth = 340;
      this.cssHeight = 340;
      this.dpr = 1;

      this.cachedAccentHex = null;
      this.cachedRgb = hexToRgb("#b48cff");
      this.nebulaSprite = null;
      this.coreSprite = null;
      this.roseSprite = null;
      this.coolSprite = null;

      // Pre-allocated ring buffer for drag/orbit light trail (zero GC)
      this.trail = new Array(TRAIL_CAPACITY);
      for (let i = 0; i < TRAIL_CAPACITY; i++) {
        this.trail[i] = { x: 0, y: 0, life: 0, size: 10 };
      }
      this.trailHead = 0;
      this.lastTrailX = null;
      this.lastTrailY = null;

      // Pre-allocated whisper ripple pool (zero GC)
      this.ripples = new Array(RIPPLE_CAPACITY);
      for (let i = 0; i < RIPPLE_CAPACITY; i++) {
        this.ripples[i] = { active: false, x: 0, y: 0, born: 0, life: 2.6, maxRadius: 80, lineW: 1.4 };
      }
      this.rippleCursor = 0;
      this.lastRippleTs = 0;

      // Pre-allocated Dreamcore celestial starlight motes orbiting gently in background
      this.motes = new Array(MOTE_CAPACITY);
      for (let i = 0; i < MOTE_CAPACITY; i++) {
        const angle = (i / MOTE_CAPACITY) * Math.PI * 2 + (i % 3) * 0.4;
        const radiusRatio = 0.24 + ((i * 37) % 100) / 420;
        this.motes[i] = {
          angle,
          speed: (0.045 + (i % 5) * 0.016) * (i % 2 === 0 ? 1 : -1),
          radiusRatio,
          phase: i * 1.17,
          size: i % 4 === 0 ? 5.2 : 2.0 + (i % 3) * 0.7,
          isStar: i % 4 === 0,
          isRose: i % 3 === 1,
        };
      }

      // Smoothed visual state
      this.smoothEnergy = 0;
      this.dragGuideAlpha = 0;
      this.lastRenderSec = -1;
      this.lastLeftOp = -1;
      this.lastRightOp = -1;
      this.lastRimOp = -1;

      this.syncCanvasSize();
    }

    syncCanvasSize() {
      if (!this.canvas || !this.ctx) return;
      const rectW = this.canvas.clientWidth || 340;
      const rectH = this.canvas.clientHeight || rectW;
      const dpr = Math.min((typeof window !== "undefined" && window.devicePixelRatio) || 1, 2);
      const targetW = Math.max(1, Math.round(rectW * dpr));
      const targetH = Math.max(1, Math.round(rectH * dpr));

      this.cssWidth = rectW;
      this.cssHeight = rectH;
      this.dpr = dpr;

      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    ensureSprites(accentHex) {
      if (this.cachedAccentHex === accentHex && this.nebulaSprite) return;
      this.cachedAccentHex = accentHex;
      this.cachedRgb = hexToRgb(accentHex);
      this.nebulaSprite = createRadialSprite(this.cachedRgb, "nebula");
      this.coreSprite = createRadialSprite(this.cachedRgb, "core");
      this.roseSprite = createRadialSprite(this.cachedRgb, "rose");
      this.coolSprite = createRadialSprite(this.cachedRgb, "cool");
    }

    pushTrailPoint(x, y, size) {
      const slot = this.trail[this.trailHead];
      slot.x = x;
      slot.y = y;
      slot.life = 1;
      slot.size = size;
      this.trailHead = (this.trailHead + 1) % TRAIL_CAPACITY;
      this.lastTrailX = x;
      this.lastTrailY = y;
    }

    spawnRipple(x, y, timeSec, closeness, energy) {
      const slot = this.ripples[this.rippleCursor];
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.born = timeSec;
      slot.life = 2.3 + (1 - closeness) * 0.9;
      slot.maxRadius = 46 + (1 - closeness) * 44 + energy * 44;
      slot.lineW = 1.15 + closeness * 0.85;
      this.rippleCursor = (this.rippleCursor + 1) % RIPPLE_CAPACITY;
    }

    updateEdgeGlows(pan, closeness, behind, energy, dimFactor) {
      const baseStrength = (0.28 + closeness * 0.56) * (0.58 + energy * 1.45) * (1 - behind * 0.18) * dimFactor;
      const leftOp = clamp(Math.max(0, -pan) * baseStrength, 0, 0.84);
      const rightOp = clamp(Math.max(0, pan) * baseStrength, 0, 0.84);

      if (this.edgeGlowL && Math.abs(leftOp - this.lastLeftOp) > 0.004) {
        this.lastLeftOp = leftOp;
        const sy = 0.86 + leftOp * 0.28;
        this.edgeGlowL.style.opacity = leftOp.toFixed(3);
        this.edgeGlowL.style.transform = `scale3d(1, ${sy.toFixed(3)}, 1)`;
      }
      if (this.edgeGlowR && Math.abs(rightOp - this.lastRightOp) > 0.004) {
        this.lastRightOp = rightOp;
        const sy = 0.86 + rightOp * 0.28;
        this.edgeGlowR.style.opacity = rightOp.toFixed(3);
        this.edgeGlowR.style.transform = `scale3d(1, ${sy.toFixed(3)}, 1)`;
      }
    }

    updatePortraitRim(angleDeg, closeness, behind, energy, dimFactor) {
      if (!this.avatarRimLight) return;
      const rimOp = clamp((0.24 + closeness * 0.34 + behind * 0.22 + energy * 0.28) * dimFactor, 0, 0.9);
      this.avatarRimLight.style.setProperty("--rim-angle", `${Math.round(angleDeg)}deg`);
      if (Math.abs(rimOp - this.lastRimOp) > 0.005) {
        this.lastRimOp = rimOp;
        this.avatarRimLight.style.opacity = rimOp.toFixed(3);
      }
    }

    render({
      x,
      z,
      energy = 0,
      timeSec = 0,
      dt = 0.016,
      accentHex = "#b48cff",
      isPlaying = false,
      isDimmed = false,
      isDragging = false,
      reducedMotion = false,
    }) {
      if (isDimmed && this.lastRenderSec >= 0 && timeSec - this.lastRenderSec < 0.041) {
        return;
      }
      const stepDt = this.lastRenderSec >= 0 ? clamp(timeSec - this.lastRenderSec, 0.004, 0.1) : clamp(dt, 0.004, 0.1);
      this.lastRenderSec = timeSec;

      if (!this.ctx) return;

      this.ensureSprites(accentHex);

      const ctx = this.ctx;
      const w = this.cssWidth;
      const h = this.cssHeight;
      const cx = w / 2;
      const cy = h / 2;
      const maxR = 1.05;
      const scale = (w * 0.41) / maxR;
      const rgb = this.cachedRgb;
      const roseRgb = { r: 244, g: 196, b: 228 };
      const pearlRgb = { r: 252, g: 246, b: 255 };

      const attack = energy > this.smoothEnergy ? 0.32 : 0.1;
      this.smoothEnergy += (energy - this.smoothEnergy) * attack;
      const e = this.smoothEnergy;

      const { closeness, behind, pan, angleDeg } = computeDepthMetrics(x, z);
      const breath = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(timeSec * 1.32);
      const dimFactor = isDimmed ? 0.32 : 1.0;

      // Keep the luminous voice satellite orbiting cleanly OUTSIDE the portrait halo
      // so it never overlaps the center moon glyph or custom partner portrait
      const rawOx = x * scale;
      const rawOy = z * scale;
      const rawDistPx = Math.hypot(rawOx, rawOy);
      const minOrbitPx = w * 0.255;
      const maxOrbitPx = w * 0.39;
      let ox = cx + rawOx;
      let oy = cy + rawOy;
      if (rawDistPx < minOrbitPx) {
        const angle = rawDistPx > 0.001 ? Math.atan2(rawOy, rawOx) : Math.PI;
        ox = cx + Math.cos(angle) * minOrbitPx;
        oy = cy + Math.sin(angle) * minOrbitPx;
      } else if (rawDistPx > maxOrbitPx) {
        const angle = Math.atan2(rawOy, rawOx);
        ox = cx + Math.cos(angle) * maxOrbitPx;
        oy = cy + Math.sin(angle) * maxOrbitPx;
      }

      ctx.clearRect(0, 0, w, h);

      // 0) Ethereal Dreamcore starlight motes & 4-point sparkles drifting softly
      if (!reducedMotion && w >= 160) {
        ctx.save();
        for (let i = 0; i < MOTE_CAPACITY; i++) {
          const m = this.motes[i];
          const a = m.angle + timeSec * m.speed;
          const r = w * m.radiusRatio + Math.sin(timeSec * 0.7 + m.phase) * 5;
          const mx = cx + Math.cos(a) * r;
          const my = cy + Math.sin(a) * r;
          const twinkle = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(timeSec * 1.9 + m.phase));
          const alpha = twinkle * (m.isStar ? 0.58 : 0.36) * dimFactor;
          const col = m.isRose ? roseRgb : pearlRgb;
          if (m.isStar) {
            drawFourPointStar(ctx, mx, my, m.size * (0.8 + 0.35 * twinkle), alpha, col);
          } else {
            ctx.fillStyle = `rgba(${col.r}, ${col.g}, ${col.b}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(mx, my, m.size * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // 1) Interactive-only celestial guide ring (appears ONLY while dragging)
      const guideTarget = isDragging ? 1 : 0;
      this.dragGuideAlpha += (guideTarget - this.dragGuideAlpha) * Math.min(1, stepDt * 9);
      if (this.dragGuideAlpha > 0.01) {
        ctx.save();
        ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(0.24 * this.dragGuideAlpha * dimFactor).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 7]);
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.39, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.strokeStyle = `rgba(248, 224, 245, ${(0.14 * this.dragGuideAlpha * dimFactor).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.255, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 2) Luminous drag / orbit comet trail
      if (!reducedMotion) {
        const moveDist = this.lastTrailX === null ? 999 : Math.hypot(ox - this.lastTrailX, oy - this.lastTrailY);
        if ((isDragging && moveDist > 2.2) || moveDist > 7.0) {
          this.pushTrailPoint(ox, oy, 18 + closeness * 10 + e * 14);
        }

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < TRAIL_CAPACITY; i++) {
          const pt = this.trail[i];
          if (pt.life <= 0) continue;
          pt.life = Math.max(0, pt.life - stepDt * (isDragging ? 1.8 : 2.5));
          if (pt.life <= 0.01) continue;

          const easeLife = pt.life * pt.life;
          const r = pt.size * (0.45 + 0.55 * pt.life);
          if (this.coreSprite) {
            ctx.globalAlpha = easeLife * (isDragging ? 0.42 : 0.24) * dimFactor;
            ctx.drawImage(this.coreSprite, pt.x - r, pt.y - r, r * 2, r * 2);
          }
        }
        ctx.restore();
      }

      // 3) Concentric whisper halo ripples
      if (!reducedMotion) {
        const rippleInterval = isPlaying ? 1.8 : 3.3;
        if ((isPlaying && e > 0.06 && timeSec - this.lastRippleTs > 0.72) || timeSec - this.lastRippleTs > rippleInterval) {
          this.spawnRipple(ox, oy, timeSec, closeness, e);
          this.lastRippleTs = timeSec;
        }

        ctx.save();
        for (let i = 0; i < RIPPLE_CAPACITY; i++) {
          const rp = this.ripples[i];
          if (!rp.active) continue;
          const age = timeSec - rp.born;
          if (age > rp.life) {
            rp.active = false;
            continue;
          }
          const t = age / rp.life;
          const eased = 1 - (1 - t) * (1 - t);
          const radius = 10 + eased * rp.maxRadius;
          const alpha = (1 - t) * (1 - t) * (0.34 + closeness * 0.14) * (1 - behind * 0.25) * dimFactor;
          ctx.strokeStyle =
            closeness > 0.55
              ? `rgba(244, 196, 232, ${alpha.toFixed(3)})`
              : `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = rp.lineW * (1 - t * 0.45);
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4) Soft luminous silk filament connecting sound orb to center avatar
      ctx.save();
      const beamGrad = ctx.createLinearGradient(ox, oy, cx, cy);
      beamGrad.addColorStop(0, `rgba(246, 226, 255, ${(0.32 * (0.7 + closeness * 0.45) * dimFactor).toFixed(3)})`);
      beamGrad.addColorStop(0.42, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(0.18 * dimFactor).toFixed(3)})`);
      beamGrad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 1.8 + closeness * 3.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.restore();

      // 5) 3-Layer Dreamcore Celestial Breathing Aura
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      const focusSpread = 1 + (1 - closeness) * 0.42 + behind * 0.16;

      // Layer A: Wide atmospheric lavender-violet nebula
      const nebulaR = 58 * focusSpread + breath * 14 + e * 30;
      if (this.nebulaSprite) {
        ctx.globalAlpha = clamp((0.5 + breath * 0.16 + e * 0.24) * dimFactor, 0, 0.9);
        ctx.drawImage(this.nebulaSprite, ox - nebulaR, oy - nebulaR, nebulaR * 2, nebulaR * 2);
      }

      // Layer B: Mid voice-reactive dream-rose (when intimate) / amethyst / cool-behind bloom
      const midR = 32 * focusSpread + breath * 5 + e * 22;
      const midSprite =
        behind > 0.35 && this.coolSprite
          ? this.coolSprite
          : closeness > 0.62 && this.roseSprite
          ? this.roseSprite
          : this.coreSprite;
      if (midSprite) {
        ctx.globalAlpha = clamp((0.56 + closeness * 0.22 + e * 0.32) * (1 - behind * 0.18) * dimFactor, 0, 0.94);
        ctx.drawImage(midSprite, ox - midR, oy - midR, midR * 2, midR * 2);
      }

      // Layer C: Luminous pearl-crystal core + delicate 4-point star glint
      const coreR = (6.6 + (1 - closeness) * 2.0 + breath * 1.4 + e * 4.8) * (isDragging ? 1.16 : 1);
      const coreAlpha = clamp((0.9 - (1 - closeness) * 0.2 - behind * 0.26 + e * 0.14) * dimFactor, 0.14, 0.96);
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(255, 250, 255, ${coreAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(ox, oy, coreR, 0, Math.PI * 2);
      ctx.fill();

      drawFourPointStar(ctx, ox, oy, coreR * (1.85 + e * 1.1), coreAlpha * 0.78, pearlRgb);
      ctx.restore();

      // 6) GPU-composited viewport edge glows & directional portrait rim-light
      this.updateEdgeGlows(pan, closeness, behind, e, dimFactor);
      this.updatePortraitRim(angleDeg, closeness, behind, e, dimFactor);
    }
  }

  return {
    SpatialAuraRenderer,
    describeSoftPosition,
    hexToRgb,
    computeDepthMetrics,
    computeOrganicPosition,
  };
});
