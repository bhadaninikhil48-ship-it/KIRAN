import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { playWaterDrop } from "../../utils/soundEngine";

gsap.registerPlugin(ScrollTrigger);

const WATER_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Perspective-foreshortened crystal-clear transparent water basin (natural aqua/cyan + white speculars)
const WATER_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform vec2 uResolution;
  uniform float uAnchorX;
  varying vec2 vUv;

  float caustic(vec2 p, float t) {
    float c1 = sin(p.x * 12.0 + t * 1.15 + cos(p.y * 15.0 - t * 0.9));
    float c2 = cos(p.x * 17.0 - t * 0.85 + sin(p.y * 20.0 + t * 1.25));
    return pow(clamp((c1 * c2) * 0.5 + 0.5, 0.0, 1.0), 2.1);
  }

  void main() {
    float show = smoothstep(0.12, 0.25, uProgress);
    if (show <= 0.001) {
      gl_FragColor = vec4(0.0);
      return;
    }

    float aspect = max(uResolution.x / max(uResolution.y, 1.0), 0.6);
    float basinY = 0.28;
    vec2 rel = vec2((vUv.x - uAnchorX) * aspect, (vUv.y - basinY) * 4.4);
    float dist = length(rel);

    float basinMask = smoothstep(0.90, 0.10, dist);
    if (basinMask <= 0.001) {
      gl_FragColor = vec4(0.0);
      return;
    }

    // Staggered concentric impact ripple rings synced to seed landing (0.26..0.56)
    float impact = clamp((uProgress - 0.26) / 0.30, 0.0, 1.0);
    float wave = 0.0;
    float spec = 0.0;
    float trough = 0.0;
    if (impact > 0.0) {
      for (int i = 0; i < 3; i++) {
        float delay = float(i) * 0.15;
        float rp = max(impact - delay, 0.0);
        if (rp > 0.0) {
          float radius = rp * 1.08;
          float d = dist - radius;
          float ring = cos(d * 36.0) * exp(-abs(d) * 6.8);
          float weight = 1.0 - rp * 0.45;
          wave += ring * weight * 0.65;
          trough += max(-ring, 0.0) * weight * 0.55;
          spec += exp(-abs(d) * 32.0) * (1.0 - rp * 0.52) * 0.65;
        }
      }
    }

    // Serene ambient ripples breathing after impact
    float ambient = sin(dist * 24.0 - uTime * 1.45) * exp(-dist * 2.2) * 0.28;
    float c = caustic(rel * 1.9, uTime);

    // Pure natural transparent water palette (NO heavy green/gold paint tint)
    vec3 waterDepth = vec3(0.008, 0.518, 0.780); // #0284c7 subtle trough contrast on light bg
    vec3 softCyan   = vec3(0.729, 0.902, 0.992); // #bae6fd glassy body
    vec3 clearAqua  = vec3(0.878, 0.949, 0.996); // #e0f2fe surface highlight
    vec3 specWhite  = vec3(1.000, 1.000, 1.000); // crisp specular glint

    vec3 col = mix(softCyan, clearAqua, 0.45 + 0.35 * c);
    // Subtle dark-blue wave troughs so ripples read unmistakably over alabaster white
    col = mix(col, waterDepth, clamp(trough * 0.65 + max(-ambient, 0.0) * 0.45, 0.0, 0.58));
    col = mix(col, specWhite, clamp(spec * 0.92 + c * 0.22, 0.0, 0.82));

    float rim = exp(-abs(dist - 0.58) * 28.0) * 0.34;
    float innerRim = exp(-abs(dist - 0.55) * 42.0) * 0.18;

    float alpha = basinMask * show * (
      0.24 +
      0.20 * c +
      clamp(abs(wave), 0.0, 1.0) * 0.44 +
      max(ambient, 0.0) * 0.26 +
      spec * 0.38
    );
    alpha += (rim + innerRim) * show;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.68));
  }
`;

// Sample a point on a cubic Bezier curve
function cubicPt(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  return {
    x: mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x,
    y: mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y,
  };
}

// Draw an organic TAPERED curved branch using polygon normals (feels painted, never like a stick!)
function drawTaperedCurve(ctx, p0, p1, p2, p3, wStart, wEnd, frac, fillStyle) {
  if (frac <= 0.01) return null;
  const steps = 20;
  const f = Math.min(Math.max(frac, 0), 1);
  const left = [];
  const right = [];
  let tip = p0;

  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * f;
    const pt = cubicPt(p0, p1, p2, p3, u);
    const next = cubicPt(p0, p1, p2, p3, Math.min(u + 0.02, 1));
    let dx = next.x - pt.x;
    let dy = next.y - pt.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const nx = -dy;
    const ny = dx;
    const halfW = (wStart + (wEnd - wStart) * u) * 0.5;
    left.push({ x: pt.x + nx * halfW, y: pt.y + ny * halfW });
    right.push({ x: pt.x - nx * halfW, y: pt.y - ny * halfW });
    tip = pt;
  }

  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();

  return tip;
}

// Paint a delicate layered botanical leaf cluster
function drawBotanicalFoliage(ctx, x, y, radius, alpha, tone, swayAngle) {
  if (radius < 2 || alpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(swayAngle);
  ctx.globalAlpha = alpha;

  // Soft watercolor aura behind the cluster
  const aura = ctx.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius * 1.45);
  if (tone === "gold") {
    aura.addColorStop(0, "rgba(252, 211, 77, 0.58)");
    aura.addColorStop(0.55, "rgba(110, 231, 183, 0.25)");
    aura.addColorStop(1, "rgba(110, 231, 183, 0)");
  } else if (tone === "sage") {
    aura.addColorStop(0, "rgba(16, 185, 129, 0.45)");
    aura.addColorStop(0.55, "rgba(52, 211, 153, 0.22)");
    aura.addColorStop(1, "rgba(52, 211, 153, 0)");
  } else {
    aura.addColorStop(0, "rgba(5, 150, 105, 0.48)");
    aura.addColorStop(0.6, "rgba(110, 231, 183, 0.20)");
    aura.addColorStop(1, "rgba(110, 231, 183, 0)");
  }
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Crisp overlapping botanical leaves
  const leafCount = 5;
  for (let i = 0; i < leafCount; i++) {
    const a = (i / leafCount) * Math.PI * 2 + (tone === "gold" ? 0.4 : 0);
    const lLen = radius * (0.68 + (i % 2) * 0.26);
    const lWid = lLen * 0.42;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle =
      tone === "gold"
        ? i % 2 === 0
          ? "rgba(245, 158, 11, 0.55)"
          : "rgba(16, 185, 129, 0.50)"
        : i % 2 === 0
          ? "rgba(5, 150, 105, 0.48)"
          : "rgba(52, 211, 153, 0.46)";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(lLen * 0.5, -lWid, lLen, 0);
    ctx.quadraticCurveTo(lLen * 0.5, lWid, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Editorial, scroll-driven Seed -> Perspective GLSL Water Ripple -> Tapered Botanical Tree.
 * Framed gracefully along the right-edge negative space on desktop (and softly centered on mobile)
 * so the entire narrative reads clearly without muddying card typography.
 */
export function GrowthJourneyCanvas({ triggerId = "growth-journey-wrapper" }) {
  const glContainerRef = useRef(null);
  const canvas2dRef = useRef(null);
  const progressRef = useRef(0);

  useEffect(() => {
    const glContainer = glContainerRef.current;
    const c2d = canvas2dRef.current;
    if (!glContainer || !c2d) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    const ctx2d = c2d.getContext("2d");
    if (!ctx2d) return;

    let renderer = null;
    let scene = null;
    let camera = null;
    let planeGeo = null;
    let planeMat = null;

    const getAnchorX = (w) => (w >= 1024 ? 0.86 : 0.5);

    const uniforms = {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      uAnchorX: { value: getAnchorX(window.innerWidth) },
    };

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      glContainer.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      planeGeo = new THREE.PlaneGeometry(2, 2);
      planeMat = new THREE.ShaderMaterial({
        vertexShader: WATER_VERTEX,
        fragmentShader: WATER_FRAGMENT,
        uniforms,
        transparent: true,
        depthWrite: false,
      });
      scene.add(new THREE.Mesh(planeGeo, planeMat));
    } catch {
      renderer = null;
    }

    let vw = window.innerWidth;
    let vh = window.innerHeight;

    const resize = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c2d.width = Math.round(vw * dpr);
      c2d.height = Math.round(vh * dpr);
      c2d.style.width = `${vw}px`;
      c2d.style.height = `${vh}px`;
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);

      uniforms.uResolution.value.set(vw, vh);
      uniforms.uAnchorX.value = getAnchorX(vw);
      if (renderer) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(vw, vh, false);
      }
    };
    resize();
    window.addEventListener("resize", resize);

    const triggerEl = document.getElementById(triggerId);
    let smoothProgress = 0;
    const st = triggerEl
      ? ScrollTrigger.create({
          trigger: triggerEl,
          start: "top 95%",
          end: "bottom 92%",
          scrub: 0.75,
          onUpdate: (self) => {
            progressRef.current = self.progress;
          },
        })
      : null;

    // Seeded floating pollen / golden dew motes for subtle atmospheric depth
    const motes = Array.from({ length: 18 }, (_, i) => ({
      offsetX: Math.sin(i * 2.39) * 0.24,
      offsetY: -0.05 - ((i * 0.037) % 0.62),
      speed: 0.4 + (i % 4) * 0.14,
      size: 1.8 + (i % 3) * 1.1,
      phase: i * 0.85,
      gold: i % 2 === 0,
    }));

    const clock = new THREE.Clock();
    let rafId = null;
    let prevProgress = 0;

    const render2D = (p, t) => {
      ctx2d.clearRect(0, 0, vw, vh);
      if (p <= 0.004) return;

      const anchorFrac = getAnchorX(vw);
      const ax = vw * anchorFrac;
      const waterY = vh * (1 - 0.28); // matches GLSL basinY = 0.28
      const unit = Math.min(vw, vh) * (vw >= 1024 ? 0.85 : 0.75);
      const sway = Math.sin(t * 0.85) * 7 * Math.max(0, (p - 0.45) / 0.55);
      const desktopBoost = vw >= 1024 ? 1.0 : 0.65;

      // Ambient drifting golden/emerald pollen motes across Phases 2 & 3
      if (p > 0.25) {
        const mAlpha = Math.min((p - 0.25) / 0.25, 1) * 0.45 * desktopBoost;
        motes.forEach((m) => {
          const mx = ax + m.offsetX * unit + Math.sin(t * m.speed + m.phase) * 14;
          const my = waterY + m.offsetY * unit - ((t * 14 * m.speed + m.phase * 20) % 90);
          ctx2d.save();
          ctx2d.globalAlpha = mAlpha * (0.45 + 0.4 * Math.sin(t * 1.6 + m.phase));
          ctx2d.fillStyle = m.gold ? "#f59e0b" : "#10b981";
          ctx2d.beginPath();
          ctx2d.arc(mx, my, m.size, 0, Math.PI * 2);
          ctx2d.fill();
          ctx2d.restore();
        });
      }

      // === PHASE 1 (0%..30%): High-Presence Luminous Seed Drop ===
      if (p < 0.36) {
        const dropFrac = Math.min(Math.max(p / 0.29, 0), 1);
        const eased = dropFrac < 0.5
          ? 2 * dropFrac * dropFrac
          : 1 - Math.pow(-2 * dropFrac + 2, 2) / 2;
        const startY = vh * 0.08;
        const sy = startY + (waterY - startY) * eased;
        const sx = ax + Math.sin(dropFrac * Math.PI * 2.5) * 22;
        const scale = 1.0 + eased * 0.28;
        const fade = p > 0.29 ? Math.max(0, 1 - (p - 0.29) / 0.07) : 1;

        // Crisp, intentional vertical light filament trail
        const trailLen = 135 + eased * 70;
        const tg = ctx2d.createLinearGradient(sx, Math.max(0, sy - trailLen), sx, sy);
        tg.addColorStop(0, "rgba(16, 185, 129, 0)");
        tg.addColorStop(0.55, `rgba(16, 185, 129, ${(0.48 * fade * desktopBoost).toFixed(3)})`);
        tg.addColorStop(1, `rgba(245, 158, 11, ${(0.80 * fade * desktopBoost).toFixed(3)})`);
        ctx2d.strokeStyle = tg;
        ctx2d.lineWidth = 3.2;
        ctx2d.lineCap = "round";
        ctx2d.beginPath();
        ctx2d.moveTo(sx, Math.max(0, sy - trailLen));
        ctx2d.lineTo(sx, sy);
        ctx2d.stroke();

        // High-contrast glowing botanical seed pod
        ctx2d.save();
        ctx2d.translate(sx, sy);
        ctx2d.rotate(Math.sin(dropFrac * Math.PI * 2.5) * 0.16);
        ctx2d.scale(scale, scale);
        ctx2d.globalAlpha = Math.min(0.96, fade * (vw >= 1024 ? 1.0 : 0.85));

        const sg = ctx2d.createRadialGradient(0, 0, 1, 0, 0, 32);
        sg.addColorStop(0, "rgba(253, 224, 71, 0.96)");
        sg.addColorStop(0.38, "rgba(16, 185, 129, 0.56)");
        sg.addColorStop(1, "rgba(16, 185, 129, 0)");
        ctx2d.fillStyle = sg;
        ctx2d.beginPath();
        ctx2d.arc(0, 0, 32, 0, Math.PI * 2);
        ctx2d.fill();

        const seedFill = ctx2d.createLinearGradient(0, -14, 0, 14);
        seedFill.addColorStop(0, "#fef08a");
        seedFill.addColorStop(0.5, "#f59e0b");
        seedFill.addColorStop(1, "#047857");
        ctx2d.fillStyle = seedFill;
        ctx2d.beginPath();
        ctx2d.moveTo(0, -14);
        ctx2d.bezierCurveTo(10.5, -2, 9.5, 11, 0, 14);
        ctx2d.bezierCurveTo(-9.5, 11, -10.5, -2, 0, -14);
        ctx2d.fill();

        // Crisp inner specular highlight
        ctx2d.fillStyle = "rgba(255,255,255,0.88)";
        ctx2d.beginPath();
        ctx2d.ellipse(-2.8, -4, 2.2, 5, -0.25, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }

      // === PHASE 2 (26%..54%): Natural Glassy Clear / White-Aqua Splash Droplets ===
      if (p >= 0.25 && p <= 0.56) {
        const sp = Math.min(Math.max((p - 0.25) / 0.29, 0), 1);
        const alpha = Math.sin(sp * Math.PI) * 0.85 * (vw >= 1024 ? 1.0 : 0.78);
        ctx2d.save();
        ctx2d.globalAlpha = alpha;
        for (let i = 0; i < 12; i++) {
          const angle = -Math.PI + (i / 11) * Math.PI;
          const dist = 14 + sp * 102 * (0.58 + (i % 3) * 0.24);
          const dx = ax + Math.cos(angle) * dist * 1.18;
          const dy = waterY + Math.sin(angle) * dist * 0.74 + sp * sp * 36;
          const r = 2.6 + (1 - sp) * 2.6;
          // Crisp glassy droplet with cool cyan rim + white glint
          ctx2d.fillStyle = i % 2 === 0 ? "#e0f2fe" : "#bae6fd";
          ctx2d.strokeStyle = "rgba(2, 132, 199, 0.55)";
          ctx2d.lineWidth = 0.8;
          ctx2d.beginPath();
          ctx2d.arc(dx, dy, r, 0, Math.PI * 2);
          ctx2d.fill();
          ctx2d.stroke();

          ctx2d.fillStyle = "rgba(255, 255, 255, 0.9)";
          ctx2d.beginPath();
          ctx2d.arc(dx - r * 0.3, dy - r * 0.3, r * 0.35, 0, Math.PI * 2);
          ctx2d.fill();
        }
        ctx2d.restore();
      }

      // === PHASE 3 (40%..100%): Graceful Tapered Roots + Trunk + Boughs + Layered Foliage ===
      if (p >= 0.38) {
        const treeProg = Math.min(Math.max((p - 0.38) / 0.60, 0), 1);
        ctx2d.save();
        ctx2d.globalAlpha = desktopBoost;

        // Roots anchored gently beneath water surface
        const rootProg = Math.min(Math.max(treeProg / 0.42, 0), 1);
        const rootFill = "rgba(4, 120, 87, 0.38)";
        const roots = [
          [{ x: ax, y: waterY }, { x: ax - 0.03 * unit, y: waterY + 0.06 * unit }, { x: ax - 0.11 * unit, y: waterY + 0.11 * unit }, { x: ax - 0.16 * unit, y: waterY + 0.16 * unit }, 9],
          [{ x: ax, y: waterY }, { x: ax + 0.04 * unit, y: waterY + 0.06 * unit }, { x: ax + 0.12 * unit, y: waterY + 0.12 * unit }, { x: ax + 0.17 * unit, y: waterY + 0.16 * unit }, 8],
          [{ x: ax, y: waterY }, { x: ax - 0.01 * unit, y: waterY + 0.08 * unit }, { x: ax - 0.05 * unit, y: waterY + 0.15 * unit }, { x: ax - 0.06 * unit, y: waterY + 0.21 * unit }, 6],
          [{ x: ax, y: waterY }, { x: ax + 0.02 * unit, y: waterY + 0.08 * unit }, { x: ax + 0.05 * unit, y: waterY + 0.16 * unit }, { x: ax + 0.07 * unit, y: waterY + 0.22 * unit }, 6],
        ];
        roots.forEach(([p0, p1, p2, p3, w]) => {
          drawTaperedCurve(ctx2d, p0, p1, p2, p3, w, 1.2, rootProg, rootFill);
        });

        // Graceful sinuous tapered trunk
        const trunkProg = Math.min(Math.max(treeProg / 0.65, 0), 1);
        const trunkGrad = ctx2d.createLinearGradient(ax, waterY, ax + sway, waterY - 0.56 * unit);
        trunkGrad.addColorStop(0, "rgba(2, 44, 34, 0.56)");
        trunkGrad.addColorStop(0.5, "rgba(5, 150, 105, 0.48)");
        trunkGrad.addColorStop(1, "rgba(16, 185, 129, 0.42)");

        const tP0 = { x: ax, y: waterY + 6 };
        const tP1 = { x: ax - 0.05 * unit + sway * 0.2, y: waterY - 0.18 * unit };
        const tP2 = { x: ax + 0.045 * unit + sway * 0.6, y: waterY - 0.36 * unit };
        const tP3 = { x: ax + sway, y: waterY - 0.56 * unit };
        const trunkTip = drawTaperedCurve(ctx2d, tP0, tP1, tP2, tP3, 22, 4.5, trunkProg, trunkGrad);

        // Primary curved boughs & layered watercolor foliage clusters
        const branches = [
          // Lower left bough
          { s: 0.48, e: 0.78, w0: 11, w1: 2.2, p0: cubicPt(tP0, tP1, tP2, tP3, 0.38), p1: { x: ax - 0.08 * unit + sway * 0.4, y: waterY - 0.27 * unit }, p2: { x: ax - 0.17 * unit + sway * 0.6, y: waterY - 0.32 * unit }, p3: { x: ax - 0.24 * unit + sway * 0.9, y: waterY - 0.37 * unit }, tone: "sage", r: 46 },
          // Lower right bough
          { s: 0.50, e: 0.80, w0: 10, w1: 2.2, p0: cubicPt(tP0, tP1, tP2, tP3, 0.42), p1: { x: ax + 0.07 * unit + sway * 0.4, y: waterY - 0.29 * unit }, p2: { x: ax + 0.16 * unit + sway * 0.65, y: waterY - 0.34 * unit }, p3: { x: ax + 0.22 * unit + sway * 0.9, y: waterY - 0.40 * unit }, tone: "gold", r: 42 },
          // Mid left bough
          { s: 0.58, e: 0.88, w0: 8.5, w1: 1.8, p0: cubicPt(tP0, tP1, tP2, tP3, 0.62), p1: { x: ax - 0.06 * unit + sway * 0.55, y: waterY - 0.40 * unit }, p2: { x: ax - 0.14 * unit + sway * 0.75, y: waterY - 0.46 * unit }, p3: { x: ax - 0.20 * unit + sway, y: waterY - 0.51 * unit }, tone: "deep", r: 40 },
          // Mid right bough
          { s: 0.60, e: 0.90, w0: 8, w1: 1.8, p0: cubicPt(tP0, tP1, tP2, tP3, 0.66), p1: { x: ax + 0.07 * unit + sway * 0.55, y: waterY - 0.42 * unit }, p2: { x: ax + 0.13 * unit + sway * 0.8, y: waterY - 0.48 * unit }, p3: { x: ax + 0.18 * unit + sway, y: waterY - 0.54 * unit }, tone: "sage", r: 38 },
          // Crown left twig
          { s: 0.68, e: 0.96, w0: 5.5, w1: 1.4, p0: cubicPt(tP0, tP1, tP2, tP3, 0.84), p1: { x: ax - 0.04 * unit + sway * 0.75, y: waterY - 0.53 * unit }, p2: { x: ax - 0.09 * unit + sway * 0.9, y: waterY - 0.58 * unit }, p3: { x: ax - 0.12 * unit + sway, y: waterY - 0.62 * unit }, tone: "gold", r: 34 },
          // Crown right twig
          { s: 0.70, e: 0.98, w0: 5.5, w1: 1.4, p0: cubicPt(tP0, tP1, tP2, tP3, 0.86), p1: { x: ax + 0.05 * unit + sway * 0.75, y: waterY - 0.54 * unit }, p2: { x: ax + 0.09 * unit + sway * 0.9, y: waterY - 0.59 * unit }, p3: { x: ax + 0.12 * unit + sway, y: waterY - 0.63 * unit }, tone: "deep", r: 32 },
        ];

        branches.forEach((b, idx) => {
          const bp = Math.min(Math.max((p - b.s) / (b.e - b.s), 0), 1);
          if (bp <= 0.01) return;
          const bTip = drawTaperedCurve(
            ctx2d,
            b.p0,
            b.p1,
            b.p2,
            b.p3,
            b.w0,
            b.w1,
            bp,
            b.tone === "gold" ? "rgba(5, 150, 105, 0.44)" : "rgba(4, 120, 87, 0.44)"
          );
          if (bTip && bp > 0.35) {
            const fp = Math.min((bp - 0.35) / 0.55, 1);
            const easedFp = 1 - Math.pow(1 - fp, 2);
            const breeze = Math.sin(t * 1.15 + idx * 1.2) * 0.09;
            drawBotanicalFoliage(ctx2d, bTip.x, bTip.y, b.r * easedFp, 0.82 * easedFp, b.tone, breeze);
          }
        });

        // Lush golden-emerald apex crown
        if (trunkTip && trunkProg > 0.72) {
          const cp = Math.min((trunkProg - 0.72) / 0.28, 1);
          drawBotanicalFoliage(ctx2d, trunkTip.x, trunkTip.y - 6, 46 * cp, 0.88 * cp, "gold", Math.sin(t * 0.9) * 0.06);
        }

        ctx2d.restore();
      }
    };

    const animate = () => {
      const target = progressRef.current;
      smoothProgress += (target - smoothProgress) * 0.18;
      const elapsed = clock.getElapsedTime();

      if (smoothProgress > 0.004 || target > 0.004) {
        if (prevProgress < 0.28 && smoothProgress >= 0.28) {
          playWaterDrop();
        }
        prevProgress = smoothProgress;
        uniforms.uTime.value = elapsed;
        uniforms.uProgress.value = smoothProgress;
        if (renderer && scene && camera) {
          renderer.render(scene, camera);
        }
        render2D(smoothProgress, elapsed);
      } else {
        ctx2d.clearRect(0, 0, vw, vh);
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (st) st.kill();
      window.removeEventListener("resize", resize);
      if (planeGeo) planeGeo.dispose();
      if (planeMat) planeMat.dispose();
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode === glContainer) {
          glContainer.removeChild(renderer.domElement);
        }
      }
    };
  }, [triggerId]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0 overflow-hidden"
    >
      {/* Layer 1: Perspective GLSL Water Basin with Caustics & Impact Ripples */}
      <div ref={glContainerRef} className="absolute inset-0 w-full h-full" />
      {/* Layer 2: Organic Seed Drop, Splash Mist, Pollen Motes & Tapered Botanical Tree */}
      <canvas ref={canvas2dRef} className="absolute inset-0 w-full h-full block" />
    </div>
  );
}

export default GrowthJourneyCanvas;
