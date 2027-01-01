import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const RADIUS = 1.65;

// Exact Indian agricultural trade hub coordinates (lat, lng)
const INDIA_HUBS = [
  { name: "Bilaspur", lat: 22.08, lng: 82.14 },
  { name: "Indore", lat: 22.72, lng: 75.86 },
  { name: "Nashik", lat: 19.99, lng: 73.78 },
  { name: "Ludhiana", lat: 30.9, lng: 75.85 },
  { name: "Jaipur", lat: 26.91, lng: 75.78 },
  { name: "Guntur", lat: 16.3, lng: 80.44 },
  { name: "Pune", lat: 18.52, lng: 73.85 },
  { name: "Gaya", lat: 24.79, lng: 85.0 },
];

const ARC_PAIRS = [
  [0, 1], // Bilaspur - Indore
  [1, 2], // Indore - Nashik
  [2, 6], // Nashik - Pune
  [6, 5], // Pune - Guntur
  [3, 4], // Ludhiana - Jaipur
  [4, 1], // Jaipur - Indore
  [0, 7], // Bilaspur - Gaya
  [7, 5], // Gaya - Guntur
  [3, 0], // Ludhiana - Bilaspur
];

/**
 * Exact Three.js SphereGeometry equirectangular UV projection (u=0.5 at lng=0°).
 */
function latLngToVec3(lat, lng, radius = RADIUS) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const y = radius * Math.cos(phi);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return new THREE.Vector3(x, y, z);
}

const ATMO_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Soft natural blue/emerald atmospheric rim halo
const ATMO_FRAGMENT = /* glsl */ `
  varying vec3 vNormal;
  void main() {
    float intensity = pow(max(0.0, 0.68 - dot(vNormal, vec3(0.0, 0.0, 1.0))), 3.0);
    vec3 skyBlue = vec3(0.32, 0.68, 0.96);
    vec3 emeraldTint = vec3(0.063, 0.725, 0.506);
    vec3 halo = mix(skyBlue, emeraldTint, 0.35);
    gl_FragColor = vec4(halo, clamp(intensity, 0.0, 1.0) * 0.65);
  }
`;

/**
 * Interactive satellite 3D Earth globe loaded from /textures/earth.png with exact
 * India trade hub alignment, glowing golden Bezier arcs, particle trails, free
 * click-and-drag inertia rotation, and off-screen IntersectionObserver pausing.
 */
export function KiranGlobe({ className = "" }) {
  const containerRef = useRef(null);
  const [fallback, setFallback] = useState(false);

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
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setFallback(true);
      return;
    }

    const getSize = () => ({
      width: Math.max(container.clientWidth || 360, 200),
      height: Math.max(container.clientHeight || 360, 200),
    });

    const { width, height } = getSize();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.cursor = "grab";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 50);
    camera.position.set(0, 0.05, 5.25);

    // Clean balanced natural satellite illumination
    const ambientLight = new THREE.AmbientLight("#ffffff", 0.55);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight("#ffffff", 1.6);
    directionalLight.position.set(2.5, 3.0, 5.0);
    scene.add(directionalLight);

    const globeGroup = new THREE.Group();
    // Center India (20.59° N, 78.96° E) directly facing the camera (+Z) on load
    const indiaDir = latLngToVec3(20.59, 78.96, 1);
    const baseRotY = -Math.atan2(indiaDir.x, indiaDir.z);
    const baseRotX = (20.59 * Math.PI) / 180;
    globeGroup.rotation.set(baseRotX, baseRotY, 0);
    scene.add(globeGroup);

    const disposables = [];

    // 1. Satellite Earth sphere
    const earthGeo = new THREE.SphereGeometry(RADIUS, 64, 64);
    const earthMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#ffffff"),
      roughness: 0.6,
      metalness: 0.1,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeGroup.add(earthMesh);
    disposables.push(earthGeo, earthMat);

    // Subtle wireframe placeholder hidden once satellite texture finishes loading
    const wireGeo = new THREE.SphereGeometry(RADIUS * 1.002, 24, 16);
    const wireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#10b981"),
      wireframe: true,
      transparent: true,
      opacity: 0.18,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    globeGroup.add(wireMesh);
    disposables.push(wireGeo, wireMat);

    let isDisposed = false;
    let earthTexture = null;
    const loader = new THREE.TextureLoader();
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    loader.load(
      "/textures/earth.jpg",
      (texture) => {
        if (isDisposed) {
          texture.dispose();
          return;
        }
        earthTexture = texture;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = maxAnisotropy;
        earthMat.map = texture;
        earthMat.needsUpdate = true;
        wireMesh.visible = false;
        renderer.render(scene, camera);
      },
      undefined,
      () => {
        // Keep wireframe placeholder visible if texture fails to load
        if (!isDisposed) {
          wireMat.opacity = 0.28;
        }
      }
    );

    // 2. Soft natural atmospheric rim halo (AdditiveBlending, subtle blue/emerald tint)
    const atmoGeo = new THREE.SphereGeometry(RADIUS * 1.14, 48, 48);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMO_VERTEX,
      fragmentShader: ATMO_FRAGMENT,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    scene.add(new THREE.Mesh(atmoGeo, atmoMat));
    disposables.push(atmoGeo, atmoMat);

    // 3. India trade hubs: pulsing amber-gold rings + subtle vertical micro-beacons
    const nodeGeo = new THREE.SphereGeometry(0.032, 16, 16);
    const nodeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#fef08a") });
    const ringGeo = new THREE.RingGeometry(0.048, 0.068, 28);
    const beaconGeo = new THREE.CylinderGeometry(0.006, 0.012, 0.18, 8);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#fbbf24"),
      transparent: true,
      opacity: 0.78,
    });
    disposables.push(nodeGeo, nodeMat, ringGeo, beaconGeo, beaconMat);

    const hubVecs = INDIA_HUBS.map((hub) => latLngToVec3(hub.lat, hub.lng, RADIUS * 1.006));
    const pulseRings = [];

    hubVecs.forEach((pos, idx) => {
      const normal = pos.clone().normalize();

      const dot = new THREE.Mesh(nodeGeo, nodeMat);
      dot.position.copy(pos);
      globeGroup.add(dot);

      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.copy(pos.clone().add(normal.clone().multiplyScalar(0.09)));
      beacon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
      globeGroup.add(beacon);

      [0, 0.85].forEach((phaseShift, rIdx) => {
        const ringMat = new THREE.MeshBasicMaterial({
          color: rIdx === 0 ? new THREE.Color("#f59e0b") : new THREE.Color("#fbbf24"),
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        });
        disposables.push(ringMat);
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.copy(pos.clone().add(normal.clone().multiplyScalar(0.006)));
        ring.lookAt(pos.clone().multiplyScalar(2));
        globeGroup.add(ring);
        pulseRings.push({ mesh: ring, mat: ringMat, phase: idx * 0.55 + phaseShift });
      });
    });

    // 4. Floating glowing golden Bezier arcs with moving particle trails
    const trailHeadGeo = new THREE.SphereGeometry(0.026, 12, 12);
    const trailTailGeo = new THREE.SphereGeometry(0.017, 10, 10);
    const trailHeadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#fef08a") });
    const trailTailMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#f59e0b"),
      transparent: true,
      opacity: 0.72,
    });
    disposables.push(trailHeadGeo, trailTailGeo, trailHeadMat, trailTailMat);

    const travelers = [];
    ARC_PAIRS.forEach(([aIdx, bIdx], idx) => {
      const start = hubVecs[aIdx];
      const end = hubVecs[bIdx];
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const dist = start.distanceTo(end);
      mid.normalize().multiplyScalar(RADIUS + dist * 0.45 + 0.14);

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const points = curve.getPoints(42);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(points);
      const arcMat = new THREE.LineBasicMaterial({
        color: new THREE.Color("#fbbf24"),
        transparent: true,
        opacity: 0.75,
      });
      disposables.push(arcGeo, arcMat);
      globeGroup.add(new THREE.Line(arcGeo, arcMat));

      const head = new THREE.Mesh(trailHeadGeo, trailHeadMat);
      const tail1 = new THREE.Mesh(trailTailGeo, trailTailMat);
      const tail2 = new THREE.Mesh(trailTailGeo, trailTailMat);
      globeGroup.add(head, tail1, tail2);

      travelers.push({
        curve,
        head,
        tail1,
        tail2,
        speed: 0.28 + (idx % 3) * 0.06,
        offset: idx * 0.17,
      });
    });

    // 5. Smooth free click-and-drag inertia rotation (never hijacks scroll)
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let velX = 0;
    let velY = 0;
    const dampingFactor = 0.05;
    const autoSpinY = 0.0028;

    const onPointerDown = (e) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.style.cursor = "grabbing";
    };

    const onPointerMove = (e) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      velY = dx * 0.0065;
      velX = dy * 0.0055;
      globeGroup.rotation.y += velY;
      globeGroup.rotation.x = Math.max(-0.9, Math.min(1.05, globeGroup.rotation.x + velX));
    };

    const onPointerUp = () => {
      isDragging = false;
      renderer.domElement.style.cursor = "grab";
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp);

    const onResize = () => {
      const next = getSize();
      camera.aspect = next.width / next.height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(next.width, next.height, false);
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    if (ro) ro.observe(container);
    window.addEventListener("resize", onResize);

    // Pause animation loop when scrolled off-screen (0% GPU usage)
    let isVisible = true;
    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              isVisible = Boolean(entries[0]?.isIntersecting);
            },
            { threshold: 0.05 }
          )
        : null;
    if (io) io.observe(container);

    const clock = new THREE.Clock();
    let rafId = null;

    const renderFrame = (t) => {
      if (!isDragging) {
        velY *= 1 - dampingFactor;
        velX *= 1 - dampingFactor;
        if (Math.abs(velY) < 0.0002) {
          globeGroup.rotation.y += autoSpinY;
        } else {
          globeGroup.rotation.y += velY;
        }
        globeGroup.rotation.x = Math.max(
          -0.9,
          Math.min(1.05, globeGroup.rotation.x + velX)
        );
      }

      pulseRings.forEach(({ mesh, mat, phase }) => {
        const s = 1 + ((t * 0.95 + phase) % 1.9);
        mesh.scale.set(s, s, 1);
        mat.opacity = Math.max(0, 0.8 * (1 - (s - 1) / 1.9));
      });

      travelers.forEach(({ curve, head, tail1, tail2, speed, offset }) => {
        const u = (t * speed + offset) % 1;
        head.position.copy(curve.getPointAt(u));
        tail1.position.copy(curve.getPointAt((u - 0.045 + 1) % 1));
        tail2.position.copy(curve.getPointAt((u - 0.09 + 1) % 1));
      });

      renderer.render(scene, camera);
    };

    if (prefersReducedMotion) {
      renderFrame(0.6);
    } else {
      const animate = () => {
        if (isVisible) {
          renderFrame(clock.getElapsedTime());
        }
        rafId = requestAnimationFrame(animate);
      };
      rafId = requestAnimationFrame(animate);
    }

    return () => {
      isDisposed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", onResize);
      if (earthTexture) earthTexture.dispose();
      disposables.forEach((d) => {
        if (d && typeof d.dispose === "function") d.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallback) {
    return (
      <div
        aria-hidden="true"
        className={`relative aspect-square w-full max-w-[380px] mx-auto rounded-full border border-emerald-500/30 bg-[radial-gradient(circle_at_35%_35%,rgba(56,189,248,0.28),rgba(16,185,129,0.2)_45%,rgba(3,24,18,0.95)_75%)] shadow-[0_0_60px_rgba(16,185,129,0.2)] ${className}`}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      aria-label="Interactive satellite 3D Earth globe focused on India — drag to spin"
      className={`relative aspect-square w-full max-w-[340px] sm:max-w-[400px] mx-auto select-none touch-pan-y [mask-image:radial-gradient(circle,black_64%,transparent_98%)] ${className}`}
    />
  );
}

export default KiranGlobe;
