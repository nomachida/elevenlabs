/**
 * Immersive 60fps Audiovisual Spatial Renderer (YoruNe)
 *
 * Pure Canvas2D + GPU-composited edge/rim lighting tailored for iOS Safari & Android Chrome:
 * - Zero clinical radar rings or static L/R text labels (interactive guide fades in ONLY while dragging)
 * - Pre-rendered offscreen radial glow sprites (zero per-frame ctx.shadowBlur stalls)
 * - DPR capped at <= 2.0 with dynamic CSS-pixel sizing
 * - 3-layer breathing/voice-reactive aura + distance-coupled focus & behind-head cues
 * - Fixed ring-buffer finger drag light trail & pooled concentric whisper ripples (zero GC churn)
 * - GPU-only left/right viewport edge-glow (opacity + scale3d only, zero style.background thrash)
 * - Directional portrait rim-light binding voice azimuth to the circular avatar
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
  const TRAIL_CAPACITY = 20;
  const RIPPLE_CAPACITY = 7;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function hexToRgb(hex) {
    const clean = String(hex || "#9b87f5").replace("#", "");
    const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
    if (Number.isNaN(num)) return { r: 155, g: 135, b: 245 };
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

  /**
   * Maps normalized (x, z) stage coordinates into perceptual audiovisual metrics:
   * - closeness (0..1): 1 = ear-close focus, 0 = spacious bedside halo
   * - behind (0..1): 1 = tucked behind head (z > 0), softens core & boosts portrait rim light
   * - pan (-1..1): left (-1) to right (+1) ear lateralization
   * - angleDeg: clockwise degrees from top for directional avatar rim-light
   */
  function computeDepthMetrics(x, z) {
    const dist = Math.max(0.18, Math.hypot(x, z));
    const closeness = clamp((0.95 - dist) / 0.77, 0, 1);
    const behind = clamp((z - 0.06) / 0.52, 0, 1);
    const pan = clamp(x / dist, -1, 1);
    const angleDeg = (Math.atan2(z, x) * 180) / Math.PI + 90;
    return { dist, closeness, behind, pan, angleDeg };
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
      // Wide, ultra-soft atmospheric nebula layer
      grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.52)`);
      grad.addColorStop(0.32, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.24)`);
      grad.addColorStop(0.68, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.06)`);
      grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    } else if (variant === "cool") {
      // Soft slightly-cooler bloom used when voice moves behind the listener
      const cr = clamp(Math.round(rgb.r * 0.78 + 26), 0, 255);
      const cg = clamp(Math.round(rgb.g * 0.84 + 30), 0, 255);
      const cb = clamp(Math.round(rgb.b * 0.96 + 24), 0, 255);
      grad.addColorStop(0, `rgba(226, 232, 252, 0.58)`);
      grad.addColorStop(0.28, `rgba(${cr}, ${cg}, ${cb}, 0.42)`);
      grad.addColorStop(0.66, `rgba(${cr}, ${cg}, ${cb}, 0.11)`);
      grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
    } else {
      // Warm focused inner pearl-to-accent bloom
      const wr = clamp(Math.round(rgb.r * 0.72 + 72), 0, 255);
      const wg = clamp(Math.round(rgb.g * 0.72 + 64), 0, 255);
      const wb = clamp(Math.round(rgb.b * 0.78 + 56), 0, 255);
      grad.addColorStop(0, "rgba(255, 251, 248, 0.94)");
      grad.addColorStop(0.18, `rgba(${wr}, ${wg}, ${wb}, 0.76)`);
      grad.addColorStop(0.46, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.32)`);
      grad.addColorStop(0.8, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.05)`);
      grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    }

    octx.fillStyle = grad;
    octx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    return off;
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
      this.cachedRgb = hexToRgb("#9b87f5");
      this.nebulaSprite = null;
      this.coreSprite = null;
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
        this.ripples[i] = { active: false, x: 0, y: 0, born: 0, life: 2.6, maxRadius: 80, lineW: 1.5 };
      }
      this.rippleCursor = 0;
      this.lastRippleTs = 0;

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
      slot.life = 2.2 + (1 - closeness) * 0.9;
      // Close whispers emit tighter focused ripples; distant sounds radiate wider airy rings
      slot.maxRadius = 46 + (1 - closeness) * 44 + energy * 42;
      slot.lineW = 1.2 + closeness * 0.9;
      this.rippleCursor = (this.rippleCursor + 1) % RIPPLE_CAPACITY;
    }

    updateEdgeGlows(pan, closeness, behind, energy, dimFactor) {
      const baseStrength = (0.26 + closeness * 0.56) * (0.58 + energy * 1.45) * (1 - behind * 0.18) * dimFactor;
      const leftOp = clamp(Math.max(0, -pan) * baseStrength, 0, 0.82);
      const rightOp = clamp(Math.max(0, pan) * baseStrength, 0, 0.82);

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
      const rimOp = clamp((0.18 + closeness * 0.34 + behind * 0.24 + energy * 0.28) * dimFactor, 0, 0.85);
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
      accentHex = "#9b87f5",
      isPlaying = false,
      isDimmed = false,
      isDragging = false,
      reducedMotion = false,
    }) {
      // Throttle canvas cadence in sleep-dim mode (~24fps) to conserve OLED & battery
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
      const scale = (w * 0.43) / maxR;
      const rgb = this.cachedRgb;

      // Smooth audio energy: brisk attack, silky bedtime release
      const attack = energy > this.smoothEnergy ? 0.32 : 0.1;
      this.smoothEnergy += (energy - this.smoothEnergy) * attack;
      const e = this.smoothEnergy;

      const { closeness, behind, pan, angleDeg } = computeDepthMetrics(x, z);
      const breath = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(timeSec * 1.38);
      const dimFactor = isDimmed ? 0.34 : 1.0;

      // Sound-source position in CSS pixels
      const ox = cx + x * scale;
      const oy = cy + z * scale;

      ctx.clearRect(0, 0, w, h);

      // 1) Interactive-only guide ring (zero visual clutter at rest)
      const guideTarget = isDragging ? 1 : 0;
      this.dragGuideAlpha += (guideTarget - this.dragGuideAlpha) * Math.min(1, stepDt * 9);
      if (this.dragGuideAlpha > 0.01) {
        ctx.save();
        ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(0.18 * this.dragGuideAlpha * dimFactor).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.38, 0, Math.PI * 2);
        ctx.stroke();

        // Subtle inner ear-proximity halo during drag
        ctx.setLineDash([]);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.08 * this.dragGuideAlpha * dimFactor).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 2) Update & draw finger-drag / swift-move luminous light trail
      if (!reducedMotion) {
        const moveDist =
          this.lastTrailX === null ? 999 : Math.hypot(ox - this.lastTrailX, oy - this.lastTrailY);
        if ((isDragging && moveDist > 2.2) || moveDist > 7.5) {
          this.pushTrailPoint(ox, oy, 18 + closeness * 10 + e * 14);
        }

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < TRAIL_CAPACITY; i++) {
          const pt = this.trail[i];
          if (pt.life <= 0) continue;
          pt.life = Math.max(0, pt.life - stepDt * (isDragging ? 1.9 : 2.6));
          if (pt.life <= 0.01) continue;

          const easeLife = pt.life * pt.life;
          const r = pt.size * (0.45 + 0.55 * pt.life);
          if (this.coreSprite) {
            ctx.globalAlpha = easeLife * (isDragging ? 0.36 : 0.22) * dimFactor;
            ctx.drawImage(this.coreSprite, pt.x - r, pt.y - r, r * 2, r * 2);
          }
        }
        ctx.restore();
      }

      // 3) Concentric whisper ripples (audio-reactive & breath-paced)
      if (!reducedMotion) {
        const rippleInterval = isPlaying ? 1.85 : 3.4;
        if ((isPlaying && e > 0.065 && timeSec - this.lastRippleTs > 0.72) || timeSec - this.lastRippleTs > rippleInterval) {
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
          const alpha = (1 - t) * (1 - t) * (0.28 + closeness * 0.12) * (1 - behind * 0.28) * dimFactor;
          ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = rp.lineW * (1 - t * 0.45);
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4) Soft whisper connection glow from sound source toward center portrait
      ctx.save();
      const beamGrad = ctx.createLinearGradient(ox, oy, cx, cy);
      beamGrad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(0.24 * (0.7 + closeness * 0.45) * dimFactor).toFixed(3)})`);
      beamGrad.addColorStop(0.65, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(0.06 * dimFactor).toFixed(3)})`);
      beamGrad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 2 + closeness * 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.restore();

      // 5) 3-Layer Multi-Layer Breathing Aura (Pre-rendered Offscreen Sprites)
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Distance-coupled focus: closer = compact warm core, farther = wider diffuse glow
      const focusSpread = 1 + (1 - closeness) * 0.42 + behind * 0.16;

      // Layer A: Outer slow-breathing nebula
      const nebulaR = (54 * focusSpread + breath * 14 + e * 28);
      if (this.nebulaSprite) {
        ctx.globalAlpha = clamp((0.46 + breath * 0.16 + e * 0.24) * dimFactor, 0, 0.88);
        ctx.drawImage(this.nebulaSprite, ox - nebulaR, oy - nebulaR, nebulaR * 2, nebulaR * 2);
      }

      // Layer B: Mid voice-reactive chromatic bloom (shifts subtly cooler when behind head)
      const midR = (30 * focusSpread + breath * 5 + e * 22);
      const midSprite = behind > 0.35 && this.coolSprite ? this.coolSprite : this.coreSprite;
      if (midSprite) {
        ctx.globalAlpha = clamp((0.52 + closeness * 0.22 + e * 0.32) * (1 - behind * 0.2) * dimFactor, 0, 0.92);
        ctx.drawImage(midSprite, ox - midR, oy - midR, midR * 2, midR * 2);
      }

      // Layer C: Focused warm inner pearl core
      const coreR = (6.5 + (1 - closeness) * 2.2 + breath * 1.4 + e * 4.8) * (isDragging ? 1.15 : 1);
      const coreAlpha = clamp((0.86 - (1 - closeness) * 0.22 - behind * 0.28 + e * 0.14) * dimFactor, 0.12, 0.95);
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(253, 250, 255, ${coreAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(ox, oy, coreR, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // 6) GPU-composited left/right viewport edge glows & directional portrait rim-light
      this.updateEdgeGlows(pan, closeness, behind, e, dimFactor);
      this.updatePortraitRim(angleDeg, closeness, behind, e, dimFactor);
    }
  }

  return {
    SpatialAuraRenderer,
    describeSoftPosition,
    hexToRgb,
    computeDepthMetrics,
  };
});
