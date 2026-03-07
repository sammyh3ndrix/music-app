"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export default function WebGLBackground() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // Disable WebGL on mobile — use CSS gradient fallback
    const isMobile = window.innerWidth < 768 || navigator.maxTouchPoints > 1;
    if (isMobile) {
      containerRef.current.style.background = "linear-gradient(135deg, #0a0a1a 0%, #1a0a2e 50%, #0a0a1a 100%)";
      containerRef.current.style.position = "fixed";
      containerRef.current.style.inset = "0";
      containerRef.current.style.zIndex = "-1";
      return;
    }

    const container = containerRef.current;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });

    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);
    renderer.domElement.style.pointerEvents = "auto";
    renderer.domElement.style.cursor = "grab";

    // Blob state
    const blobPos = { x: 0, y: 0 };
    const blobVel = { x: 0, y: 0 };
    const mouse = { x: 0, y: 0, worldX: 0, worldY: 0 };
    let isDragging = false;
    let dragOffset = { x: 0, y: 0 };

    // Water-like blob
    const blobGeo = new THREE.IcosahedronGeometry(2.5, 48);
    const blobMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMouse: { value: new THREE.Vector3(0, 0, 0) },
        uDragging: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        uniform vec3 uMouse;
        uniform float uDragging;
        varying vec3 vNormal;
        varying vec3 vPosition;
        varying float vDisplacement;
        varying float vFresnel;

        vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
        vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
        float snoise(vec3 v){
          const vec2 C = vec2(1.0/6.0, 1.0/3.0);
          const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
          vec3 i = floor(v + dot(v, C.yyy));
          vec3 x0 = v - i + dot(i, C.xxx);
          vec3 g = step(x0.yzx, x0.xyz);
          vec3 l = 1.0 - g;
          vec3 i1 = min(g.xyz, l.zxy);
          vec3 i2 = max(g.xyz, l.zxy);
          vec3 x1 = x0 - i1 + C.xxx;
          vec3 x2 = x0 - i2 + C.yyy;
          vec3 x3 = x0 - D.yyy;
          i = mod(i, 289.0);
          vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
          float n_ = 1.0/7.0;
          vec3 ns = n_ * D.wyz - D.xzx;
          vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
          vec4 x_ = floor(j * ns.z);
          vec4 y_ = floor(j - 7.0 * x_);
          vec4 x = x_ * ns.x + ns.yyyy;
          vec4 y = y_ * ns.x + ns.yyyy;
          vec4 h = 1.0 - abs(x) - abs(y);
          vec4 b0 = vec4(x.xy, y.xy);
          vec4 b1 = vec4(x.zw, y.zw);
          vec4 s0 = floor(b0)*2.0 + 1.0;
          vec4 s1 = floor(b1)*2.0 + 1.0;
          vec4 sh = -step(h, vec4(0.0));
          vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
          vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
          vec3 p0 = vec3(a0.xy, h.x);
          vec3 p1 = vec3(a0.zw, h.y);
          vec3 p2 = vec3(a1.xy, h.z);
          vec3 p3 = vec3(a1.zw, h.w);
          vec4 norm = taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
          p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
          vec4 m = max(0.6 - vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)), 0.0);
          m = m * m;
          return 42.0 * dot(m*m, vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
        }

        void main() {
          vNormal = normal;
          vPosition = position;
          vec3 pos = position;

          // Slow water-like waves
          float wave1 = snoise(pos * 0.35 + uTime * 0.12) * 0.7;
          float wave2 = snoise(pos * 0.7 + uTime * 0.08) * 0.35;
          float wave3 = snoise(pos * 1.5 + uTime * 0.2) * 0.15;

          // Mouse proximity ripple
          vec3 mouseLocal = uMouse - pos;
          float mouseDist = length(mouseLocal);
          float ripple = sin(mouseDist * 4.0 - uTime * 3.0) * exp(-mouseDist * 0.8) * 0.4;
          
          // Drag squish — blob stretches when dragged
          float dragStretch = uDragging * 0.15;
          
          float displacement = wave1 + wave2 + wave3 + ripple + dragStretch;
          vDisplacement = displacement;

          pos += normal * displacement;

          // Fresnel
          vec3 viewDir = normalize(cameraPosition - (modelMatrix * vec4(pos, 1.0)).xyz);
          vFresnel = pow(1.0 - max(dot(normalize(normalMatrix * normal), viewDir), 0.0), 3.0);

          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vPosition;
        varying float vDisplacement;
        varying float vFresnel;
        uniform float uTime;
        uniform float uDragging;

        void main() {
          // Water-like color palette
          vec3 deepPurple = vec3(0.25, 0.05, 0.45);
          vec3 purple = vec3(0.55, 0.20, 0.90);
          vec3 violet = vec3(0.70, 0.35, 1.0);
          vec3 highlight = vec3(0.85, 0.65, 1.0);
          vec3 water = vec3(0.30, 0.20, 0.80);

          float n = vDisplacement * 0.5 + 0.5;
          
          // Layer colors like water depth
          vec3 color = mix(deepPurple, purple, smoothstep(0.0, 0.4, n));
          color = mix(color, violet, smoothstep(0.4, 0.7, n));
          color = mix(color, water, sin(uTime * 0.5 + vPosition.x * 2.0) * 0.15 + 0.15);
          
          // Fresnel glow (edge highlight like water surface)
          color += highlight * vFresnel * 0.8;
          
          // Caustic-like shimmer
          float caustic = sin(vPosition.x * 8.0 + uTime * 2.0) * sin(vPosition.y * 8.0 + uTime * 1.5) * 0.5 + 0.5;
          color += vec3(0.4, 0.2, 0.6) * caustic * 0.08;

          // Drag glow
          color += vec3(0.3, 0.15, 0.5) * uDragging * 0.3;

          // Alpha — very translucent, ghostly
          float alpha = 0.15 + vFresnel * 0.25 + abs(vDisplacement) * 0.05;
          alpha = clamp(alpha, 0.0, 0.45);

          gl_FragColor = vec4(color, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const blob = new THREE.Mesh(blobGeo, blobMat);
    scene.add(blob);

    // Floating particles
    const particleCount = 500;
    const pPos = new Float32Array(particleCount * 3);
    const pSizes = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 30;
      pPos[i * 3 + 1] = (Math.random() - 0.5) * 20;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 15;
      pSizes[i] = Math.random() * 3 + 1;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute("size", new THREE.BufferAttribute(pSizes, 1));
    const pMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        attribute float size;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec3 pos = position;
          pos.x += sin(uTime * 0.15 + position.y * 0.2) * 0.8;
          pos.y += cos(uTime * 0.1 + position.x * 0.2) * 0.8;
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = size * (120.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
          vAlpha = 0.3;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.0, d) * vAlpha;
          gl_FragColor = vec4(0.6, 0.35, 0.9, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.Points(pGeo, pMat));

    camera.position.z = 7;

    // Raycaster for drag
    const raycaster = new THREE.Raycaster();
    const mouseNDC = new THREE.Vector2();

    const getWorldPos = (clientX: number, clientY: number) => {
      const x = (clientX / window.innerWidth) * 2 - 1;
      const y = -(clientY / window.innerHeight) * 2 + 1;
      const vec = new THREE.Vector3(x, y, 0.5).unproject(camera);
      const dir = vec.sub(camera.position).normalize();
      const dist = -camera.position.z / dir.z;
      return camera.position.clone().add(dir.multiplyScalar(dist));
    };

    const onMouseDown = (e: MouseEvent) => {
      mouseNDC.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      raycaster.setFromCamera(mouseNDC, camera);
      const hits = raycaster.intersectObject(blob);
      if (hits.length > 0) {
        isDragging = true;
        renderer.domElement.style.cursor = "grabbing";
        const world = getWorldPos(e.clientX, e.clientY);
        dragOffset.x = blob.position.x - world.x;
        dragOffset.y = blob.position.y - world.y;
        blobVel.x = 0;
        blobVel.y = 0;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
      const world = getWorldPos(e.clientX, e.clientY);
      mouse.worldX = world.x;
      mouse.worldY = world.y;

      if (isDragging) {
        const targetX = world.x + dragOffset.x;
        const targetY = world.y + dragOffset.y;
        blobVel.x = (targetX - blobPos.x) * 0.3;
        blobVel.y = (targetY - blobPos.y) * 0.3;
        blobPos.x = targetX;
        blobPos.y = targetY;
      }
    };

    const onMouseUp = () => {
      if (isDragging) {
        isDragging = false;
        renderer.domElement.style.cursor = "grab";
      }
    };

    renderer.domElement.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);

    // Touch support
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      mouseNDC.set((t.clientX / window.innerWidth) * 2 - 1, -(t.clientY / window.innerHeight) * 2 + 1);
      raycaster.setFromCamera(mouseNDC, camera);
      if (raycaster.intersectObject(blob).length > 0) {
        isDragging = true;
        const world = getWorldPos(t.clientX, t.clientY);
        dragOffset.x = blob.position.x - world.x;
        dragOffset.y = blob.position.y - world.y;
        blobVel.x = 0; blobVel.y = 0;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      mouse.x = (t.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(t.clientY / window.innerHeight) * 2 + 1;
      const world = getWorldPos(t.clientX, t.clientY);
      mouse.worldX = world.x; mouse.worldY = world.y;
      if (isDragging) {
        blobPos.x = world.x + dragOffset.x;
        blobPos.y = world.y + dragOffset.y;
      }
    };
    const onTouchEnd = () => { isDragging = false; };
    renderer.domElement.addEventListener("touchstart", onTouchStart, { passive: true });
    renderer.domElement.addEventListener("touchmove", onTouchMove, { passive: true });
    renderer.domElement.addEventListener("touchend", onTouchEnd);

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", onResize);

    let time = 0;
    const animate = () => {
      requestAnimationFrame(animate);
      time += 0.006;

      // Water-like floating when not dragged
      if (!isDragging) {
        // Gentle drift back toward center
        blobVel.x += (-blobPos.x * 0.003);
        blobVel.y += (-blobPos.y * 0.003);
        // Floating motion
        blobVel.x += Math.sin(time * 1.5) * 0.0008;
        blobVel.y += Math.cos(time * 1.2) * 0.0008;
        // Damping
        blobVel.x *= 0.985;
        blobVel.y *= 0.985;
        blobPos.x += blobVel.x;
        blobPos.y += blobVel.y;
      }

      blob.position.x = blobPos.x;
      blob.position.y = blobPos.y;

      // Mouse position relative to blob for ripple effect
      const relMouse = new THREE.Vector3(
        mouse.worldX - blob.position.x,
        mouse.worldY - blob.position.y,
        0
      );

      blobMat.uniforms.uTime.value = time;
      blobMat.uniforms.uMouse.value.copy(relMouse);
      blobMat.uniforms.uDragging.value += ((isDragging ? 1 : 0) - blobMat.uniforms.uDragging.value) * 0.1;

      // Gentle wobble rotation
      blob.rotation.x = Math.sin(time * 0.8) * 0.1 + blobVel.y * 0.5;
      blob.rotation.y = Math.cos(time * 0.6) * 0.1 + blobVel.x * 0.5;
      blob.rotation.z = Math.sin(time * 0.4) * 0.05;

      pMat.uniforms.uTime.value = time;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      renderer.domElement.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      renderer.domElement.removeEventListener("touchstart", onTouchStart);
      renderer.domElement.removeEventListener("touchmove", onTouchMove);
      renderer.domElement.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("resize", onResize);
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        zIndex: 0,
      }}
    />
  );
}
