import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AIRCRAFT_PARTS, CAMERA_PRESETS } from '../data/aircraftParts';
import { buildAkinciEducationalModel } from '../three/akinciModel';
import { AircraftPartId, CameraPresetId, LabMode } from '../types/curriculum';

interface AkinciLabCanvasProps {
  selectedPart: AircraftPartId | null;
  onSelectPart: (partId: AircraftPartId | null) => void;
  mode: LabMode;
  cameraPreset: CameraPresetId;
  cameraTrigger?: number;
  isPlaying: boolean;
  explodeAmount: number;
  angleOfAttackDeg: number;
  throttlePct: number;
  compact?: boolean;
}

const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.28)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const AkinciLabCanvas: React.FC<AkinciLabCanvasProps> = ({
  selectedPart,
  onSelectPart,
  mode,
  cameraPreset,
  cameraTrigger = 0,
  isPlaying,
  explodeAmount,
  angleOfAttackDeg,
  throttlePct,
  compact = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Store reactive props in refs so React state updates never recreate the WebGL context
  const stateRef = useRef({
    selectedPart,
    hoveredPart: null as AircraftPartId | null,
    mode,
    isPlaying,
    explodeAmount,
    angleOfAttackDeg,
    throttlePct,
    onSelectPart,
  });

  stateRef.current.selectedPart = selectedPart;
  stateRef.current.mode = mode;
  stateRef.current.isPlaying = isPlaying;
  stateRef.current.explodeAmount = explodeAmount;
  stateRef.current.angleOfAttackDeg = angleOfAttackDeg;
  stateRef.current.throttlePct = throttlePct;
  stateRef.current.onSelectPart = onSelectPart;

  const cameraGoalRef = useRef<{
    active: boolean;
    position: [number, number, number];
    target: [number, number, number];
  }>({
    active: false,
    position: CAMERA_PRESETS.perspective.position,
    target: CAMERA_PRESETS.perspective.target,
  });

  // Update camera glide target when preset changes
  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraPreset] ?? CAMERA_PRESETS.perspective;
    cameraGoalRef.current = {
      active: true,
      position: preset.position,
      target: preset.target,
    };
  }, [cameraPreset, cameraTrigger]);

  // Gently focus on selected part when clicked from list or 3D
  useEffect(() => {
    if (!selectedPart) return;
    const part = AIRCRAFT_PARTS[selectedPart];
    if (!part) return;
    cameraGoalRef.current = {
      active: true,
      position: part.focusPosition,
      target: part.focusTarget,
    };
  }, [selectedPart]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 240);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.maxWidth = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const bgHex = 0x0b121e;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.022);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(...CAMERA_PRESETS.perspective.position);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 3.2;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.target.set(...CAMERA_PRESETS.perspective.target);
    controls.update();

    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
    });

    // Balanced 3-point studio lighting + warm/cool contrast
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.85);
    keyLight.position.set(7, 11, 8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 30;
      keyLight.shadow.camera.left = -7;
      keyLight.shadow.camera.right = 7;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.72);
    rimLight.position.set(-7, 4, -8);
    scene.add(rimLight);

    // Aerospace lab floor & radial grid
    const floorGeo = new THREE.CircleGeometry(28, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0f1826,
      roughness: 0.86,
      metalness: 0.15,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.92;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const grid = new THREE.GridHelper(22, 22, 0x1e3a5f, 0x162234);
    grid.position.y = -0.9;
    scene.add(grid);

    // Contact shadow plane directly under aircraft
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(11.5, 8.5);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = -0.89;
    scene.add(contactShadow);

    const model = buildAkinciEducationalModel(renderer, isSoftwareGl);
    scene.add(model.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for click & hover selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheck = 0;

    const updatePointerCoords = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // Ignore orbit drags
      updatePointerCoords(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(model.clickableMeshes, false);
      if (hits.length > 0) {
        const partId = hits[0].object.userData.partId as AircraftPartId | undefined;
        if (partId) {
          stateRef.current.onSelectPart(partId);
        }
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 55) return;
      lastHoverCheck = now;
      updatePointerCoords(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(model.clickableMeshes, false);
      if (hits.length > 0) {
        const partId = hits[0].object.userData.partId as AircraftPartId | undefined;
        stateRef.current.hoveredPart = partId ?? null;
        canvas.style.cursor = partId ? 'pointer' : 'grab';
      } else {
        stateRef.current.hoveredPart = null;
        canvas.style.cursor = 'grab';
      }
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointermove', handlePointerMove);

    // Resize handling
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Animation loop (paced properly on Software WebGL)
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Smooth damped camera preset transitions
      const goal = cameraGoalRef.current;
      if (goal.active) {
        _desiredPos.set(...goal.position);
        _desiredTarget.set(...goal.target);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredPos.x, 6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredPos.y, 6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredPos.z, 6, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, 6, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, 6, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, 6, delta);

        if (
          camera.position.distanceTo(_desiredPos) < 0.04 &&
          controls.target.distanceTo(_desiredTarget) < 0.04
        ) {
          goal.active = false;
        }
      }

      controls.update();

      model.updateAnimation({
        elapsed,
        delta,
        isPlaying: stateRef.current.isPlaying,
        explodeAmount: stateRef.current.explodeAmount,
        selectedPart: stateRef.current.selectedPart,
        hoveredPart: stateRef.current.hoveredPart,
        mode: stateRef.current.mode,
        angleOfAttackDeg: stateRef.current.angleOfAttackDeg,
        throttlePct: stateRef.current.throttlePct,
      });

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      model.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  return (
    <div
      className={`relative w-full max-w-full overflow-hidden rounded-xl border border-slate-800 bg-[#0B121E] ${
        compact ? 'h-[320px] md:h-[380px]' : 'h-[420px] md:h-[580px] lg:h-[620px]'
      }`}
    >
      <div ref={mountRef} className="h-full w-full max-w-full overflow-hidden touch-none" />

      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B121E] p-6 text-center">
          <p className="font-display text-lg font-bold text-slate-100">
            تعذر تشغيل العرض ثلاثي الأبعاد على هذا الجهاز حالياً
          </p>
          <p className="mt-2 max-w-md text-sm text-slate-400">
            يمكنك متابعة استعراض المكونات والشرح العلمي والرسوم التوضيحية التفاعلية عبر القائمة الجانبية.
          </p>
        </div>
      )}

      {/* Subtle corner interaction hint (solid surface, no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-slate-700/80 bg-[#0F172A]/95 px-3 py-1.5 text-xs text-slate-300">
        اسحب للتدوير · كبّر بإصبعين أو العجلة · انقر على أي جزء للاكتشاف
      </div>
    </div>
  );
};
