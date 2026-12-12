"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type Props = { fdiCode: string; surfaceCode: string };
function disposeDentalModel(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    geometries.add(node.geometry);
    const list = Array.isArray(node.material) ? node.material : [node.material];
    list.forEach((material) => {
      materials.add(material);
      Object.values(material).forEach((value) => {
        if (value instanceof THREE.Texture) textures.add(value);
      });
    });
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => texture.dispose());
}


function structureForFdi(code: string) {
  if (!/^[1-4][1-8]$/.test(code)) return null;
  const quadrant = Number(code[0]);
  const position = Number(code[1]);
  // This licensed educational dataset contains permanent teeth 1–7 only.
  if (position === 8) return null;
  const arch = quadrant <= 2 ? "upper" : "lower";
  const side = quadrant === 1 || quadrant === 4 ? "right" : "left";
  const kind = ["central-incisor","lateral-incisor","canine","first-premolar","second-premolar","first-molar","second-molar"][position - 1];
  return `${arch}-${side}-${kind}`;
}

export default function Tooth3DViewer({ fdiCode, surfaceCode }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading"|"ready"|"error"|"unsupported">("loading");
  const structureId = structureForFdi(fdiCode);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    if (!structureId) { setStatus("unsupported"); return; }
    // A different supported FDI tooth starts a fresh model load; do not leave
    // the previous tooth's "ready" state visible while the new mesh is loading.
    setStatus("loading");
    let disposed = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let controls: OrbitControls | null = null;
    let scene: THREE.Scene | null = null;
    let frame = 0;
    let observer: ResizeObserver | null = null;
    let model: THREE.Group | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(element.clientWidth || 640, element.clientHeight || 320);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor("#f3f6f8");
      element.replaceChildren(renderer.domElement);
      scene = new THREE.Scene();
      scene.background = new THREE.Color("#f3f6f8");
      const camera = new THREE.PerspectiveCamera(34, (element.clientWidth || 640) / (element.clientHeight || 320), 0.01, 100);
      scene.add(new THREE.HemisphereLight("#fff9ef", "#9ba7b2", 2.1));
      const key = new THREE.DirectionalLight("#fff4df", 2.5); key.position.set(-4, 7, 8); scene.add(key);
      const fill = new THREE.DirectionalLight("#dbe9ff", 1.4); fill.position.set(5, 2, -5); scene.add(fill);
      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 0.8;
      controls.maxDistance = 14;
      controls.target.set(0, 0, 0);
      new GLTFLoader().load("/models/teeth.glb", (gltf) => {
        if (disposed || !scene) { disposeDentalModel(gltf.scene); return; }
        model = gltf.scene;
        let found = false;
        model.traverse((node) => {
          if (!(node instanceof THREE.Mesh)) return;
          const id = String(node.userData.structureId || node.name || "");
          const selected = id === structureId;
          if (selected) found = true;
          const sourceMaterials = Array.isArray(node.material) ? node.material : [node.material];
          const cloned = sourceMaterials.map((source) => {
            const material = source.clone() as THREE.MeshStandardMaterial;
            if (selected) {
              material.color.set("#f3a33b");
              material.emissive = new THREE.Color("#b85d12");
              material.emissiveIntensity = 0.42;
              material.roughness = 0.48;
            } else {
              material.transparent = true;
              material.opacity = 0.24;
              material.depthWrite = false;
            }
            return material;
          });
          node.material = Array.isArray(node.material) ? cloned : cloned[0];
          // The cloned materials share texture maps with the GLTF source
          // materials. Dispose only the replaced source materials here; keep
          // shared textures alive until the model itself is torn down.
          sourceMaterials.forEach((source) => source.dispose());
        });
        if (!found) { disposeDentalModel(model); model = null; setStatus("error"); return; }
        scene.add(model);
        const bounds = new THREE.Box3().setFromObject(model);
        const center = bounds.getCenter(new THREE.Vector3());
        const size = bounds.getSize(new THREE.Vector3());
        const distance = Math.max(size.length() * 1.55, 2.2);
        controls!.target.copy(center);
        camera.position.set(center.x, center.y + size.y * 0.12, center.z + distance);
        camera.near = Math.max(0.01, distance / 100);
        camera.far = distance * 20;
        camera.updateProjectionMatrix();
        controls!.update();
        setStatus("ready");
      }, undefined, () => { if (!disposed) setStatus("error"); });
      const render = () => { if (disposed) return; frame = requestAnimationFrame(render); controls?.update(); renderer?.render(scene!, camera); };
      render();
      observer = new ResizeObserver(() => {
        if (!renderer || !element.clientWidth || !element.clientHeight) return;
        camera.aspect = element.clientWidth / element.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(element.clientWidth, element.clientHeight);
      });
      observer.observe(element);
    } catch {
      setStatus("error");
    }
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      controls?.dispose();
      if (model) disposeDentalModel(model);
      renderer?.dispose();
      element.replaceChildren();
    };
  }, [structureId]);

  return <div className="tooth-3d-wrap">
    <div className="tooth-3d-canvas" ref={host} aria-label={`Rotatable 3D dental anatomy. Tooth ${fdiCode} highlighted.`} />
    {status === "loading" && <div className="tooth-3d-overlay" role="status">Loading 3D dental anatomy…</div>}
    {status === "error" && <div className="tooth-3d-overlay" role="alert">The 3D model could not be loaded. The clinical chart and patient X-ray remain available.</div>}
    {status === "unsupported" && <div className="tooth-3d-overlay" role="status">This educational model does not include primary teeth or third molars. Use the 2D FDI chart for this tooth.</div>}
    <div className="tooth-3d-caption"><b>FDI {fdiCode}</b> · {surfaceCode === "WHOLE" ? "Whole tooth" : `Surface ${surfaceCode}`} · Drag to rotate, scroll or pinch to zoom. The 3D model highlights the tooth; the surface designation comes from the 2D chart.</div>
  </div>;
}
