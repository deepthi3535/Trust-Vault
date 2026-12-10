import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

interface VaultWebGLProps {
  className?: string;
}

/**
 * Lightweight lazy-loaded Three.js 3D cryptographic vault crystal + orbital security nodes.
 * Falls back cleanly to null if WebGL is unavailable or reduced motion is preferred.
 */
export default function VaultWebGL({ className }: VaultWebGLProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || !supportsWebGL() || !containerRef.current) {
      setFallback(true);
      return;
    }

    const container = containerRef.current;
    const width = container.clientWidth || 340;
    const height = container.clientHeight || 300;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      setFallback(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.25, 5.4);

    // Ambient + violet/blue/cyan rim lighting
    const ambient = new THREE.AmbientLight(0xffffff, 1.1);
    scene.add(ambient);

    const violetLight = new THREE.PointLight(0x7138e8, 18, 20);
    violetLight.position.set(-3, 2.5, 3);
    scene.add(violetLight);

    const cyanLight = new THREE.PointLight(0x53d8f5, 16, 20);
    cyanLight.position.set(3, -1.5, 3.5);
    scene.add(cyanLight);

    const blueLight = new THREE.DirectionalLight(0x328bff, 1.8);
    blueLight.position.set(0, 4, 2);
    scene.add(blueLight);

    const group = new THREE.Group();
    scene.add(group);

    // Central faceted vault core
    const coreGeo = new THREE.OctahedronGeometry(1.05, 0);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x7138e8,
      emissive: 0x3b1894,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.35,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.92,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    group.add(coreMesh);

    // Wireframe security shield cage
    const cageGeo = new THREE.IcosahedronGeometry(1.42, 0);
    const cageMat = new THREE.MeshBasicMaterial({
      color: 0x53d8f5,
      wireframe: true,
      transparent: true,
      opacity: 0.34,
    });
    const cageMesh = new THREE.Mesh(cageGeo, cageMat);
    group.add(cageMesh);

    // Two tilted orbital protection rings
    const ringGeo = new THREE.TorusGeometry(1.88, 0.025, 12, 72);
    const ringMat1 = new THREE.MeshBasicMaterial({ color: 0x328bff, transparent: true, opacity: 0.55 });
    const ring1 = new THREE.Mesh(ringGeo, ringMat1);
    ring1.rotation.x = Math.PI / 2.6;
    ring1.rotation.y = 0.35;
    group.add(ring1);

    const ringMat2 = new THREE.MeshBasicMaterial({ color: 0x925cff, transparent: true, opacity: 0.45 });
    const ring2 = new THREE.Mesh(ringGeo, ringMat2);
    ring2.rotation.x = -Math.PI / 3.1;
    ring2.rotation.y = -0.4;
    group.add(ring2);

    // 4 orbiting security node spheres
    const nodeGeo = new THREE.SphereGeometry(0.09, 14, 14);
    const nodeColors = [0x53d8f5, 0x925cff, 0x328bff, 0x16a36a];
    const nodes: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: nodeColors[i] });
      const node = new THREE.Mesh(nodeGeo, mat);
      group.add(node);
      nodes.push(node);
    }

    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      coreMesh.rotation.y = t * 0.42;
      coreMesh.rotation.x = Math.sin(t * 0.6) * 0.14;
      coreMesh.position.y = Math.sin(t * 1.4) * 0.08;

      cageMesh.rotation.y = -t * 0.22;
      cageMesh.rotation.z = t * 0.12;

      ring1.rotation.z = t * 0.35;
      ring2.rotation.z = -t * 0.28;

      nodes.forEach((n, idx) => {
        const angle = t * 0.7 + (idx * Math.PI) / 2;
        const radius = 1.88;
        n.position.set(
          Math.cos(angle) * radius,
          Math.sin(angle * 1.3) * 0.55,
          Math.sin(angle) * radius
        );
      });

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || width;
      const h = container.clientHeight || height;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      coreGeo.dispose();
      coreMat.dispose();
      cageGeo.dispose();
      cageMat.dispose();
      ringGeo.dispose();
      ringMat1.dispose();
      ringMat2.dispose();
      nodeGeo.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallback) return null;
  return <div ref={containerRef} className={className} aria-hidden="true" />;
}
