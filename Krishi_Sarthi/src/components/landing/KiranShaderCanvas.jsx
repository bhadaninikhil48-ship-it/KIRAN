import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uScroll;
  uniform vec2 uMouse;
  varying vec2 vUv;
  varying float vElevation;

  // Hash & 2D smooth value noise
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // Fractal Brownian Motion (4 octaves for organic wind-swept terrain)
  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    float freq = 1.0;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      value += amp * noise(p * freq);
      p = rot * p;
      freq *= 2.03;
      amp *= 0.48;
    }
    return value;
  }

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Gentle wind drift + scroll warp
    vec2 wind = vec2(uTime * 0.08, -uTime * 0.045 + uScroll * 0.55);
    vec2 fieldUv = pos.xy * 0.42 + wind;

    // Macro rolling hills + fine furrow ripples
    float hill = fbm(fieldUv);
    float furrow = sin(pos.x * 2.4 + pos.y * 1.15 + hill * 4.5 + uTime * 0.35) * 0.14;

    // Interactive mouse ripple/parallax
    vec2 mouseWorld = (uMouse - 0.5) * vec2(7.5, 4.5);
    float dist = length(pos.xy - mouseWorld);
    float ripple = sin(dist * 3.8 - uTime * 2.2) * exp(-dist * 0.65) * 0.22;

    float elevation = (hill - 0.45) * 1.35 + furrow + ripple;
    pos.z += elevation;
    vElevation = elevation;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uScroll;
  uniform vec2 uMouse;
  varying vec2 vUv;
  varying float vElevation;

  void main() {
    // Deep forest/obsidian base -> vibrant emerald mid-slope -> golden harvest crest
    vec3 obsidian = vec3(0.012, 0.095, 0.070);   // #031812
    vec3 deepForest = vec3(0.008, 0.173, 0.133); // #022c22
    vec3 emerald = vec3(0.020, 0.588, 0.412);    // #059669
    vec3 brightMint = vec3(0.063, 0.725, 0.506); // #10b981
    vec3 harvestGold = vec3(0.961, 0.620, 0.043);// #f59e0b

    float h = clamp((vElevation + 0.55) / 1.25, 0.0, 1.0);

    vec3 col = mix(obsidian, deepForest, smoothstep(0.0, 0.35, h));
    col = mix(col, emerald * 0.85, smoothstep(0.32, 0.68, h));
    col = mix(col, brightMint * 0.9, smoothstep(0.65, 0.88, h));

    // Topographical contour lines (crisp, glowing editorial agri-map aesthetic)
    float contourFreq = 22.0;
    float contourLine = abs(fract(vElevation * contourFreq * 0.18) - 0.5);
    float contourMask = 1.0 - smoothstep(0.0, 0.065, contourLine);
    vec3 contourColor = mix(brightMint, harvestGold, smoothstep(0.58, 0.92, h));
    col += contourColor * contourMask * (0.28 + 0.25 * h);

    // Subtle golden crest shimmer drifting across the field
    float shimmer = smoothstep(0.76, 1.0, h) * (0.45 + 0.25 * sin(uTime * 0.7 + vUv.x * 6.0));
    col += harvestGold * shimmer * 0.42;

    // Soft spotlight following mouse cursor
    float mouseGlow = exp(-length((vUv - uMouse) * vec2(1.4, 1.0)) * 3.2);
    col += vec3(0.08, 0.42, 0.28) * mouseGlow * 0.32;

    // Edge vignette + bottom fade for seamless transition into light content
    float vignette = smoothstep(0.95, 0.25, length((vUv - 0.5) * vec2(1.35, 1.25)));
    float bottomFade = smoothstep(0.0, 0.28, vUv.y);
    float scrollFade = 1.0 - smoothstep(0.15, 0.95, uScroll);

    col = mix(obsidian, col, vignette * 0.95);
    col *= (0.45 + 0.55 * bottomFade);
    col *= (0.55 + 0.45 * scrollFade);

    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Interactive Three.js custom GLSL shader background evoking wind-swept
 * emerald-and-gold agricultural hills and luminous topographical contours.
 */
export function KiranShaderCanvas({ scrollProgress = 0, scrollProgressRef = null, className = "" }) {
  const containerRef = useRef(null);
  const scrollRef = useRef(scrollProgress);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    scrollRef.current = scrollProgress;
  }, [scrollProgress]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const getSize = () => ({
      width: Math.max(container.clientWidth || window.innerWidth, 1),
      height: Math.max(container.clientHeight || window.innerHeight, 1),
    });

    const { width, height } = getSize();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#031812");

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, -1.6, 4.4);
    camera.lookAt(0, 0.25, 0);

    const uniforms = {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    };

    const geometry = new THREE.PlaneGeometry(14, 9, 140, 96);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -0.68;
    mesh.position.y = -0.15;
    scene.add(mesh);

    const targetMouse = { x: 0.5, y: 0.5 };
    const handlePointerMove = (e) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetMouse.x = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
      targetMouse.y = Math.min(Math.max(1.0 - (e.clientY - rect.top) / rect.height, 0), 1);
    };

    const handleResize = () => {
      const next = getSize();
      camera.aspect = next.width / next.height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(next.width, next.height, false);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("resize", handleResize);

    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(handleResize) : null;
    if (resizeObserver) resizeObserver.observe(container);

    // Render a crisp initial frame immediately
    const renderFrame = (elapsedSeconds) => {
      const targetScroll = scrollProgressRef ? scrollProgressRef.current : scrollRef.current;
      uniforms.uTime.value = elapsedSeconds;
      uniforms.uScroll.value += (targetScroll - uniforms.uScroll.value) * 0.08;
      uniforms.uMouse.value.x += (targetMouse.x - uniforms.uMouse.value.x) * 0.06;
      uniforms.uMouse.value.y += (targetMouse.y - uniforms.uMouse.value.y) * 0.06;

      // Subtle camera breathing & scroll tilt
      mesh.rotation.x = -0.68 - uniforms.uScroll.value * 0.14;
      camera.position.x = (uniforms.uMouse.value.x - 0.5) * 0.45;
      camera.lookAt(0, 0.25 - uniforms.uScroll.value * 0.35, 0);

      renderer.render(scene, camera);
    };

    let rafId = null;
    const clock = new THREE.Clock();

    if (prefersReducedMotion) {
      renderFrame(2.4);
    } else {
      const animate = () => {
        renderFrame(clock.getElapsedTime());
        rafId = requestAnimationFrame(animate);
      };
      rafId = requestAnimationFrame(animate);
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("resize", handleResize);
      if (resizeObserver) resizeObserver.disconnect();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className={`absolute inset-0 z-0 pointer-events-none ${className}`}
        style={{
          background:
            "radial-gradient(ellipse at 25% 20%, rgba(16,185,129,0.28), transparent 55%), radial-gradient(ellipse at 80% 35%, rgba(245,158,11,0.18), transparent 50%), linear-gradient(160deg, #031812 0%, #022c22 52%, #064e3b 100%)",
        }}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`absolute inset-0 z-0 w-full h-full pointer-events-none ${className}`}
    />
  );
}

export default KiranShaderCanvas;
