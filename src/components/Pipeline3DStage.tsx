import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export interface TrajectoryNode3D {
  id: string;
  label: string;
  valueText: string;
  heightScore: number;
  annotation: string;
  accentHex: number;
}

const DEFAULT_NODES: TrajectoryNode3D[] = [
  {
    id: 'w1',
    label: 'W1',
    valueText: 'Baseline Intake',
    heightScore: 0.34,
    annotation: 'Initial weekly lead & consultation baseline across Dubai & Abu Dhabi desks.',
    accentHex: 0x263f68,
  },
  {
    id: 'w2',
    label: 'W2',
    valueText: 'Steady Pipeline',
    heightScore: 0.48,
    annotation: 'Follow-ups and document checklist collection across active prospects.',
    accentHex: 0x263f68,
  },
  {
    id: 'w3',
    label: 'W3',
    valueText: 'Conversion Push',
    heightScore: 0.62,
    annotation: 'Retainer proposals sent and authority case lodgements ramping.',
    accentHex: 0x263f68,
  },
  {
    id: 'w4',
    label: 'W4 (Current)',
    valueText: 'AED 16,000 Collected',
    heightScore: 0.94,
    annotation: 'Active Peak Caseload: TGA-CS-2001 (UAE Golden Visa) • TGA-CS-2002 (Canada PR) • TGA-CS-2003 (Australia Student).',
    accentHex: 0xd5ad65,
  },
  {
    id: 'proj',
    label: 'Projection',
    valueText: 'Target Trajectory',
    heightScore: 0.78,
    annotation: 'Projected next-period retainer inflow across Dubai HQ & Abu Dhabi desks.',
    accentHex: 0x14294b,
  },
];

export function Pipeline3DStage({ nodes = DEFAULT_NODES }: { nodes?: TrajectoryNode3D[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>(nodes[3]?.id || nodes[0]?.id || 'w4');

  const hoveredRef = useRef<string | null>(null);
  const selectedRef = useRef<string>(selectedId);
  hoveredRef.current = hoveredId;
  selectedRef.current = selectedId;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 250;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8fafe);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 4.1, 8.4);
    camera.lookAt(0, 1.1, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = 'pan-y';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff7e6, 1.35);
    keyLight.position.set(5, 9, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);

    const baseGeo = new THREE.BoxGeometry(9.4, 0.24, 3.2);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0xeef2f8,
      roughness: 0.65,
      metalness: 0.1,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set(0, -0.14, 0);
    baseMesh.receiveShadow = true;
    scene.add(baseMesh);

    const pillarMeshes: THREE.Mesh[] = [];
    const spacing = 1.72;
    const startX = -((nodes.length - 1) * spacing) / 2;

    nodes.forEach((node, idx) => {
      const h = Math.max(0.6, node.heightScore * 2.7);
      const geo = new THREE.CylinderGeometry(0.44, 0.5, h, 32);
      const mat = new THREE.MeshStandardMaterial({
        color: node.accentHex,
        roughness: 0.3,
        metalness: 0.45,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(startX + idx * spacing, h / 2, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { nodeId: node.id, baseHeight: h };
      scene.add(mesh);
      pillarMeshes.push(mesh);
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragRotateY = 0;
    let isDragging = false;
    let downX = 0;
    let prevX = 0;

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickNode = (): string | null => {
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pillarMeshes, false);
      return hits.length > 0 ? (hits[0].object.userData.nodeId as string) : null;
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
      if (isDragging) {
        dragRotateY += (e.clientX - prevX) * 0.008;
        prevX = e.clientX;
        return;
      }
      const hitId = pickNode();
      setHoveredId(hitId);
      renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      downX = e.clientX;
      prevX = e.clientX;
      renderer.domElement.style.cursor = 'grabbing';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      const wasDrag = Math.abs(e.clientX - downX) > 4;
      isDragging = false;
      renderer.domElement.style.cursor = 'grab';
      if (!wasDrag) {
        updatePointer(e.clientX, e.clientY);
        const hitId = pickNode();
        if (hitId) setSelectedId(hitId);
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 250;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      scene.rotation.y = THREE.MathUtils.lerp(scene.rotation.y, dragRotateY, 0.1);

      pillarMeshes.forEach((mesh) => {
        const id = mesh.userData.nodeId as string;
        const isHighlighted = id === hoveredRef.current || id === selectedRef.current;
        const targetScaleY = isHighlighted ? 1.1 : 1.0;
        mesh.scale.y = THREE.MathUtils.lerp(mesh.scale.y, targetScaleY, 0.14);
        mesh.position.y = (mesh.userData.baseHeight * mesh.scale.y) / 2;
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerdown', onPointerDown);
      renderer.dispose();
    };
  }, [nodes]);

  const activeNode = nodes.find((n) => n.id === (hoveredId ?? selectedId)) ?? nodes[0];

  return (
    <div className="tga-stage-3d-shell">
      <div className="tga-stage-3d-canvas" ref={containerRef} />

      <div className="tga-stage-3d-callout">
        <div className="tga-stage-3d-meta">
          <span className="tga-stage-3d-tag">{activeNode.label}</span>
          <strong>{activeNode.valueText}</strong>
        </div>
        <p>{activeNode.annotation}</p>
        <div className="tga-stage-3d-chips">
          {nodes.map((node) => (
            <button
              key={node.id}
              type="button"
              className={`tga-stage-chip ${node.id === activeNode.id ? 'is-selected' : ''}`}
              onClick={() => setSelectedId(node.id)}
            >
              {node.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
