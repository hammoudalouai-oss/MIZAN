import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ENGAGEMENT_WEIGHT,
  MUSCLE_META_MAP,
  RECOVERY_COLORS,
  type EngagementLevel,
  type ExerciseV2,
  type MuscleId,
  type MuscleRecoveryItem,
} from '../trainingScience';
import {
  buildProceduralHumanAnatomy,
  indexExternalGlbAnatomy,
  type AnatomyLayerMode,
  type AnatomySceneHandle,
} from './humanAnatomyBuilder';
import {
  applyMovementTemplateFrame,
  buildEquipmentProps,
  evaluateTempoPhase,
} from './movementTemplates';

export type AnatomyViewMode = 'engagement' | 'recovery';

export interface ThreeAnatomy3DProps {
  mode: AnatomyViewMode;
  exercise?: ExerciseV2;
  recoveryMap?: Record<MuscleId, MuscleRecoveryItem>;
  glbUrl?: string;
  heightClassName?: string;
  initialViewSide?: 'front' | 'back';
  onSelectMuscle?: (muscleId: MuscleId) => void;
  renderFallback2D?: (props: {
    mode: AnatomyViewMode;
    selectedMuscle: MuscleId | null;
    onSelectMuscle: (m: MuscleId) => void;
  }) => React.ReactNode;
}

const ENGAGEMENT_COLORS: Record<EngagementLevel, string> = {
  primary: '#14B8A6',
  secondary: '#D49B42',
  stabilizer: '#3B82F6',
};

const ENGAGEMENT_LABEL_AR: Record<EngagementLevel, string> = {
  primary: 'عضلة أساسية (100%)',
  secondary: 'عضلة مساعدة (50%)',
  stabilizer: 'مثبّتة (20%)',
};

function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 124);
  grad.addColorStop(0, 'rgba(3, 5, 8, 0.85)');
  grad.addColorStop(0.45, 'rgba(5, 7, 12, 0.42)');
  grad.addColorStop(1, 'rgba(5, 7, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getRecoveryPbrTint(readiness: number): {
  baseHex: string;
  emissiveHex: string;
  emissiveIntensity: number;
  roughness: number;
} {
  if (readiness >= 85) {
    return {
      baseHex: '#118B7F',
      emissiveHex: '#0F766E',
      emissiveIntensity: 0.06,
      roughness: 0.5,
    };
  }
  if (readiness >= 60) {
    return {
      baseHex: '#C69036',
      emissiveHex: '#A16207',
      emissiveIntensity: 0.08,
      roughness: 0.48,
    };
  }
  if (readiness >= 30) {
    return {
      baseHex: '#D97706',
      emissiveHex: '#B45309',
      emissiveIntensity: 0.14,
      roughness: 0.46,
    };
  }
  return {
    baseHex: '#B43B09',
    emissiveHex: '#9A3412',
    emissiveIntensity: 0.18,
    roughness: 0.44,
  };
}

function detectWebGLSupport(): { ok: boolean; softwareGl: boolean } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { ok: false, softwareGl: false };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGLRenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return { ok: false, softwareGl: false };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const softwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererName
    );
    return { ok: true, softwareGl };
  } catch {
    return { ok: false, softwareGl: false };
  }
}

export const ThreeAnatomy3D: React.FC<ThreeAnatomy3DProps> = ({
  mode,
  exercise,
  recoveryMap,
  glbUrl,
  heightClassName = 'h-[350px] sm:h-[390px]',
  initialViewSide,
  onSelectMuscle,
  renderFallback2D,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [layerMode, setLayerMode] = useState<AnatomyLayerMode>('superficial');
  const [viewSide, setViewSide] = useState<'front' | 'back'>(initialViewSide ?? 'front');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleId | null>(null);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1>(1);
  const [staticPose, setStaticPose] = useState<'start' | 'end'>('end');
  const [use2DFallback, setUse2DFallback] = useState(false);
  const [softwareGlWarning, setSoftwareGlWarning] = useState(false);
  const [glbStatus, setGlbStatus] = useState<'procedural' | 'loading' | 'loaded' | 'error'>(
    'procedural'
  );

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const preferredSide = useMemo<'front' | 'back'>(() => {
    if (initialViewSide) return initialViewSide;
    if (mode === 'engagement' && exercise) {
      const primaryEntry = (
        Object.entries(exercise.muscles) as Array<[MuscleId, EngagementLevel]>
      ).find(([, lvl]) => lvl === 'primary');
      if (primaryEntry) {
        return MUSCLE_META_MAP[primaryEntry[0]]?.cameraSide ?? 'front';
      }
    }
    return 'front';
  }, [exercise, initialViewSide, mode]);

  useEffect(() => {
    setViewSide(preferredSide);
  }, [preferredSide]);

  const stateRef = useRef({
    mode,
    exercise,
    recoveryMap,
    layerMode,
    viewSide,
    playing: playing && !reducedMotion,
    speed,
    staticPose,
    reducedMotion,
    selectedMuscle,
  });

  stateRef.current = {
    mode,
    exercise,
    recoveryMap,
    layerMode,
    viewSide,
    playing: playing && !reducedMotion,
    speed,
    staticPose,
    reducedMotion,
    selectedMuscle,
  };

  const targetAzimuthRef = useRef<number | null>(null);
  useEffect(() => {
    if (!reducedMotion) {
      targetAzimuthRef.current = viewSide === 'back' ? Math.PI : 0;
    }
  }, [viewSide, reducedMotion]);

  const resetCameraTriggerRef = useRef(0);

  useEffect(() => {
    const cap = detectWebGLSupport();
    if (!cap.ok) {
      setUse2DFallback(true);
      return;
    }
    if (cap.softwareGl) {
      setSoftwareGlWarning(true);
    }
  }, []);

  useEffect(() => {
    if (use2DFallback) return;
    const container = mountRef.current;
    if (!container) return;

    const { softwareGl: isSoftwareGl } = detectWebGLSupport();
    let disposed = false;
    let rafId = 0;
    let softTimerId = 0;

    const width = Math.max(280, container.clientWidth || 320);
    const height = Math.max(240, container.clientHeight || 350);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setUse2DFallback(true);
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.26;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 20);
    camera.position.set(0.24, 1.06, viewSide === 'back' ? -2.92 : 2.92);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.94, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.5;
    controls.maxDistance = 4.2;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI * 0.58;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    const handleControlsStart = () => {
      targetAzimuthRef.current = null;
    };
    controls.addEventListener('start', handleControlsStart);

    // Calibrated 3-point + dual grazing rim studio lighting for dark obsidian contrast
    const hemi = new THREE.HemisphereLight('#9DB2CE', '#070A0F', 0.42);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF1E0', 1.18);
    keyLight.position.set(2.4, 3.2, 2.5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 9;
      keyLight.shadow.camera.left = -1.35;
      keyLight.shadow.camera.right = 1.35;
      keyLight.shadow.camera.top = 1.35;
      keyLight.shadow.camera.bottom = -1.35;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.015;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#64748B', 0.34);
    fillLight.position.set(-2.2, 1.4, 1.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#2DD4BF', 0.92);
    rimLight.position.set(-2.5, 2.3, -2.6);
    scene.add(rimLight);

    const warmRim = new THREE.DirectionalLight('#E5B869', 0.42);
    warmRim.position.set(2.3, 1.9, -2.4);
    scene.add(warmRim);

    // Grounded obsidian podium disc + soft radial contact shadow + subtle teal perimeter
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#11161F',
      roughness: 0.88,
      metalness: 0.14,
    });
    const floorDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.025, 42), floorMat);
    floorDisc.position.y = -0.014;
    floorDisc.receiveShadow = !isSoftwareGl;
    scene.add(floorDisc);

    const contactShadowTex = createContactShadowTexture();
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const contactShadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.92),
      contactShadowMat
    );
    contactShadowPlane.rotation.x = -Math.PI / 2;
    contactShadowPlane.position.y = 0.001;
    scene.add(contactShadowPlane);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#2DD4BF',
      transparent: true,
      opacity: 0.22,
    });
    const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.675, 0.695, 52), ringMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.002;
    scene.add(floorRing);

    const equipmentProps = buildEquipmentProps();
    scene.add(equipmentProps.group);

    let anatomy: AnatomySceneHandle = buildProceduralHumanAnatomy();
    scene.add(anatomy.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    if (glbUrl) {
      setGlbStatus('loading');
      const loader = new GLTFLoader();
      loader.load(
        glbUrl,
        (gltf) => {
          if (disposed) return;
          scene.remove(anatomy.root);
          anatomy.dispose();
          anatomy = indexExternalGlbAnatomy(gltf.scene, gltf.animations || []);
          anatomy.setLayerMode(stateRef.current.layerMode);
          scene.add(anatomy.root);
          setGlbStatus('loaded');
        },
        undefined,
        () => {
          if (!disposed) {
            setGlbStatus('error');
          }
        }
      );
    } else {
      setGlbStatus('procedural');
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastTapTime = 0;

    const resetCameraView = () => {
      const side = stateRef.current.viewSide;
      camera.position.set(0.24, 1.06, side === 'back' ? -2.92 : 2.92);
      controls.target.set(0, 0.94, 0);
      controls.update();
    };

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 8) return;

      const now = performance.now();
      if (now - lastTapTime < 280) {
        resetCameraView();
        lastTapTime = 0;
        return;
      }
      lastTapTime = now;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const candidates: THREE.Object3D[] = [];
      anatomy.muscleMeshes.forEach((meshes) => {
        for (const m of meshes) {
          if (m.visible) candidates.push(m);
        }
      });
      const hits = raycaster.intersectObjects(candidates, false);
      if (hits.length > 0) {
        const hitMesh = hits[0].object as THREE.Mesh;
        const mId = hitMesh.userData?.muscleId as MuscleId | undefined;
        if (mId) {
          setSelectedMuscle(mId);
          onSelectMuscle?.(mId);
        }
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
      window.clearTimeout(softTimerId);
      setUse2DFallback(true);
    };

    const handleContextRestored = () => {
      setUse2DFallback(false);
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, entry.contentRect.width);
        const h = Math.max(220, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let prevResetToken = resetCameraTriggerRef.current;

    const colorTmp = new THREE.Color();
    const emissiveTmp = new THREE.Color();
    const blackColor = new THREE.Color('#000000');

    const updateMuscleColors = (concentricPulse: number) => {
      const cur = stateRef.current;
      anatomy.setLayerMode(cur.layerMode);

      anatomy.muscleMeshes.forEach((meshes, mId) => {
        let baseHex = '#1E2532';
        let emissiveHex = '#000000';
        let emissiveIntensity = 0;
        let roughness = 0.64;

        if (cur.mode === 'engagement' && cur.exercise) {
          const level = cur.exercise.muscles[mId];
          if (level) {
            const w = ENGAGEMENT_WEIGHT[level];
            if (level === 'primary') {
              baseHex = '#129A8E';
              emissiveHex = '#0D9488';
              emissiveIntensity = 0.14 + concentricPulse * 0.24;
              roughness = 0.44;
            } else if (level === 'secondary') {
              baseHex = '#C69036';
              emissiveHex = '#B47B24';
              emissiveIntensity = 0.08 + w * 0.08;
              roughness = 0.48;
            } else {
              baseHex = '#2B5B9C';
              emissiveHex = '#2563EB';
              emissiveIntensity = 0.07;
              roughness = 0.52;
            }
          } else {
            baseHex = '#1E2532';
            emissiveIntensity = 0;
            roughness = 0.68;
          }
        } else if (cur.mode === 'recovery' && cur.recoveryMap) {
          const rec = cur.recoveryMap[mId];
          if (rec) {
            const tint = getRecoveryPbrTint(rec.readiness);
            baseHex = tint.baseHex;
            emissiveHex = tint.emissiveHex;
            emissiveIntensity = tint.emissiveIntensity;
            roughness = tint.roughness;
          }
        }

        if (cur.selectedMuscle === mId) {
          emissiveHex = '#5EEAD4';
          emissiveIntensity = Math.max(emissiveIntensity, 0.28);
          roughness = 0.4;
        }

        colorTmp.set(baseHex);
        emissiveTmp.set(emissiveHex);
        for (const mesh of meshes) {
          const mat = mesh.material as THREE.MeshPhysicalMaterial;
          mat.color.copy(colorTmp);
          mat.roughness = roughness;
          if (emissiveIntensity > 0) {
            mat.emissive.copy(emissiveTmp);
            mat.emissiveIntensity = emissiveIntensity;
          } else {
            mat.emissive.copy(blackColor);
            mat.emissiveIntensity = 0;
          }
        }
      });
    };

    const scheduleAfterSoftDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            softTimerId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            softTimerId = window.setTimeout(cb, 80);
          }
        };
        softTimerId = window.setTimeout(poll, 6);
      } else {
        softTimerId = window.setTimeout(cb, 80);
      }
    };

    const renderLoop = () => {
      if (disposed) return;

      const delta = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const cur = stateRef.current;

      if (resetCameraTriggerRef.current !== prevResetToken) {
        prevResetToken = resetCameraTriggerRef.current;
        resetCameraView();
      }

      if (targetAzimuthRef.current !== null && !cur.reducedMotion) {
        const radius = Math.hypot(camera.position.x, camera.position.z);
        const curAz = Math.atan2(camera.position.x, camera.position.z);
        let diff = targetAzimuthRef.current - curAz;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) < 0.025) {
          targetAzimuthRef.current = null;
        } else {
          const factor = 1 - Math.exp(-9 * Math.max(0.016, delta));
          const nextAz = curAz + diff * factor;
          camera.position.x = Math.sin(nextAz) * radius;
          camera.position.z = Math.cos(nextAz) * radius;
        }
      }

      let pulse = 0.4;
      if (cur.mode === 'engagement' && cur.exercise) {
        const matchingClip =
          cur.exercise.clipId && anatomy.clipAnimations.length > 0
            ? anatomy.clipAnimations.find((c) => c.name === cur.exercise!.clipId)
            : undefined;

        if (matchingClip && anatomy.mixer) {
          const action = anatomy.mixer.clipAction(matchingClip);
          action.play();
          anatomy.mixer.update(cur.playing ? delta * cur.speed : 0);
          pulse = 0.6;
        } else {
          const tempoEval = cur.playing
            ? evaluateTempoPhase(elapsed, cur.exercise.params.tempo, cur.speed)
            : {
                phase: cur.staticPose === 'end' ? 0.92 : 0.08,
                concentricPulse: cur.staticPose === 'end' ? 0.65 : 0.2,
              };
          pulse = tempoEval.concentricPulse;
          applyMovementTemplateFrame(
            anatomy.joints,
            equipmentProps,
            cur.exercise.template,
            cur.exercise.equipment,
            cur.exercise.params,
            tempoEval.phase
          );
        }
      } else {
        equipmentProps.barbellGroup.visible = false;
        equipmentProps.dumbbellL.visible = false;
        equipmentProps.dumbbellR.visible = false;
        equipmentProps.cableRig.visible = false;
        equipmentProps.benchGroup.visible = false;
        equipmentProps.pullupBar.visible = false;
        const idleBreath = cur.reducedMotion ? 0.5 : 0.5 + 0.08 * Math.sin(elapsed * 1.4);
        applyMovementTemplateFrame(
          anatomy.joints,
          equipmentProps,
          'shrug',
          'bodyweight',
          { romCm: 4 },
          idleBreath * 0.15
        );
      }

      updateMuscleColors(pulse);
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        scheduleAfterSoftDraw(renderLoop);
      } else {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    renderLoop();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(softTimerId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      anatomy.dispose();
      equipmentProps.dispose();
      floorDisc.geometry.dispose();
      floorMat.dispose();
      contactShadowPlane.geometry.dispose();
      contactShadowMat.dispose();
      contactShadowTex?.dispose();
      floorRing.geometry.dispose();
      ringMat.dispose();
      envTarget.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
    };
  }, [use2DFallback, glbUrl]);

  const selectedMeta = selectedMuscle ? MUSCLE_META_MAP[selectedMuscle] : null;
  const selectedRec = selectedMuscle && recoveryMap ? recoveryMap[selectedMuscle] : null;
  const selectedEng = selectedMuscle && exercise ? exercise.muscles[selectedMuscle] : null;

  return (
    <div className="relative rounded-2xl border border-white/10 bg-[#0B0E14] overflow-hidden select-none">
      {/* Top Mode Banner (unboxed clean metadata + concise single-line actions) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-white/10 bg-[#10151E]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="w-1 h-4 rounded-sm shrink-0"
            style={{
              backgroundColor: mode === 'engagement' ? '#14B8A6' : '#E5B869',
            }}
          />
          <span
            className="text-xs font-bold whitespace-nowrap"
            style={{
              color: mode === 'engagement' ? '#2DD4BF' : '#E5B869',
            }}
          >
            {mode === 'engagement' ? 'وضع التحفيز العضلي' : 'وضع التعافي · 28 عضلة'}
          </span>
          {glbStatus === 'loaded' && (
            <span className="text-[11px] text-emerald-300 font-semibold whitespace-nowrap">
              · نموذج مخصص
            </span>
          )}
          {glbStatus === 'error' && (
            <span className="text-[11px] text-amber-300 font-semibold whitespace-nowrap">
              · تعذر تحميل GLB
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!use2DFallback && (
            <button
              type="button"
              onClick={() => setViewSide((v) => (v === 'front' ? 'back' : 'front'))}
              className="min-h-[40px] px-3 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] font-semibold text-slate-200 border border-white/10 whitespace-nowrap shrink-0 transition-colors"
            >
              {viewSide === 'front' ? 'الواجهة الأمامية' : 'الواجهة الخلفية'}
            </button>
          )}
          {renderFallback2D && (
            <button
              type="button"
              onClick={() => setUse2DFallback((v) => !v)}
              className="min-h-[40px] px-3 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] font-semibold text-teal-300 border border-white/10 whitespace-nowrap shrink-0 transition-colors"
            >
              {use2DFallback ? 'عرض 3D' : 'خريطة 2D'}
            </button>
          )}
        </div>
      </div>

      {softwareGlWarning && !use2DFallback && (
        <div className="px-3 py-1.5 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2 text-[11px] text-amber-200">
          <span>رسوميات برمجية بطيئة على هذا المتصفح</span>
          {renderFallback2D && (
            <button
              type="button"
              onClick={() => setUse2DFallback(true)}
              className="underline font-bold whitespace-nowrap"
            >
              التبديل لـ 2D
            </button>
          )}
        </div>
      )}

      {/* Viewport Stage (dark studio backdrop, ZERO backdrop-blur over WebGL canvas) */}
      {use2DFallback && renderFallback2D ? (
        <div className={`p-3 ${heightClassName} overflow-y-auto`}>
          {renderFallback2D({
            mode,
            selectedMuscle,
            onSelectMuscle: (m) => {
              setSelectedMuscle(m);
              onSelectMuscle?.(m);
            },
          })}
        </div>
      ) : (
        <div
          className={`relative w-full ${heightClassName} bg-[radial-gradient(circle_at_50%_42%,#141B27_0%,#0B0E14_78%)]`}
        >
          <div ref={mountRef} className="w-full h-full touch-none" />

          {/* Reset camera button */}
          <button
            type="button"
            onClick={() => {
              resetCameraTriggerRef.current += 1;
              setViewSide(preferredSide);
            }}
            className="absolute top-2.5 end-2.5 z-10 min-h-[38px] px-3 rounded-lg bg-[#0B0E14]/85 border border-white/15 text-[11px] font-semibold text-slate-200 hover:bg-[#161D2A] whitespace-nowrap shrink-0 transition-colors"
          >
            إعادة الضبط
          </button>

          {/* Layer X-Ray Switcher (Skin -> Superficial -> Deep) */}
          <div className="absolute top-2.5 start-2.5 z-10 flex items-center gap-1 rounded-xl bg-[#0B0E14]/85 border border-white/15 p-1">
            {(
              [
                ['skin', 'جلد'],
                ['superficial', 'سطحي'],
                ['deep', 'عميق'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLayerMode(key)}
                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                  layerMode === key
                    ? 'bg-teal-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Animation Playback Controls in Engagement Mode */}
          {mode === 'engagement' && exercise && (
            <div className="absolute bottom-2.5 start-2.5 end-2.5 z-10 flex items-center justify-between gap-2 rounded-xl bg-[#0B0E14]/85 border border-white/15 px-2.5 py-1.5">
              {reducedMotion ? (
                <div className="flex items-center gap-2 w-full justify-between">
                  <span className="text-[11px] text-slate-300">حركة مقللة (ثابت)</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setStaticPose('start')}
                      className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                        staticPose === 'start'
                          ? 'bg-teal-400 text-slate-950'
                          : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      وضعية البداية
                    </button>
                    <button
                      type="button"
                      onClick={() => setStaticPose('end')}
                      className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                        staticPose === 'end'
                          ? 'bg-teal-400 text-slate-950'
                          : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      ذروة الانقباض
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPlaying((p) => !p)}
                      className="min-h-[38px] min-w-[44px] px-3 rounded-lg bg-teal-400/20 border border-teal-400/40 text-teal-200 text-xs font-bold whitespace-nowrap"
                    >
                      {playing ? 'إيقاف' : 'تشغيل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))}
                      className="min-h-[38px] min-w-[44px] px-2.5 rounded-lg bg-white/10 text-slate-200 text-xs font-bold tabular-nums whitespace-nowrap"
                    >
                      {speed}×
                    </button>
                  </div>
                  <div className="text-[10px] text-slate-300 truncate">
                    إصبع للدوران · إصبعان للتكبير · اضغط على أي عضلة
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mode-Specific BiDi-Safe Legend Footer (never clips on 360px, never flips ≥ / < in RTL) */}
      <div className="px-3 py-2.5 border-t border-white/10 bg-[#0F131C] text-[11px] sm:text-xs">
        {mode === 'engagement' ? (
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap sm:items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-slate-200 whitespace-nowrap tabular-nums">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: ENGAGEMENT_COLORS.primary }}
              />
              <span>أساسية (1.0)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-200 whitespace-nowrap tabular-nums">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: ENGAGEMENT_COLORS.secondary }}
              />
              <span>مساعدة (0.5)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-200 whitespace-nowrap tabular-nums">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: ENGAGEMENT_COLORS.stabilizer }}
              />
              <span>مثبتة (0.2)</span>
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between gap-x-3 gap-y-2">
            <span className="inline-flex items-center gap-1.5 text-slate-200 whitespace-nowrap tabular-nums">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: '#14B8A6' }}
              />
              <span>جاهزة 85% فأعلى</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-200 whitespace-nowrap tabular-nums">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: RECOVERY_COLORS.recovering }}
              />
              <span>تتعافى 60–84%</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-200 whitespace-nowrap tabular-nums">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: RECOVERY_COLORS.fatigued }}
              />
              <span>مرهقة 30–59%</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-200 whitespace-nowrap tabular-nums">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: RECOVERY_COLORS.veryFatigued }}
              />
              <span>مُجهدة أقل من 30%</span>
            </span>
          </div>
        )}
      </div>

      {/* Muscle Inspector Bottom Sheet on Tap */}
      {selectedMeta && (
        <div className="border-t border-teal-400/30 bg-[#131822] px-4 py-3 flex items-start justify-between gap-3">
          <div className="space-y-1 text-start min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-bold text-white">{selectedMeta.nameAr}</h4>
              <span className="text-[11px] text-slate-400">({selectedMeta.nameEn})</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300">
              {selectedEng && (
                <span
                  className="font-bold"
                  style={{
                    color: ENGAGEMENT_COLORS[selectedEng],
                  }}
                >
                  {ENGAGEMENT_LABEL_AR[selectedEng]}
                </span>
              )}
              {selectedRec && (
                <>
                  <span
                    className="font-bold tabular-nums"
                    style={{
                      color: selectedRec.color,
                    }}
                  >
                    الجاهزية {selectedRec.readiness}% · {selectedRec.bandLabelAr}
                  </span>
                  {selectedRec.hoursToReady85 > 0 && (
                    <span className="text-slate-300 tabular-nums">
                      · متبقي {selectedRec.hoursToReady85} ساعة للجاهزية (85%)
                    </span>
                  )}
                  <span className="text-slate-400 tabular-nums">
                    · جولات الأسبوع: {selectedRec.weeklySets} / {selectedMeta.weeklyOptimalSets}
                  </span>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedMuscle(null)}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 whitespace-nowrap shrink-0"
          >
            إغلاق
          </button>
        </div>
      )}
    </div>
  );
};
