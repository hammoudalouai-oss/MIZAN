import React, { useEffect, useRef, useState } from 'react';
import {
  buildAnatomicalHumanGlb,
  type ExerciseMotionType,
  type MuscleGroupId,
} from './humanAnatomyGlb';
import { AzmBodyMapSvg } from '../AzmBodyMapSvg';
import { Exercise3DAnimation } from '../Exercise3DAnimation';

interface FilamentModule {
  isReady?: boolean;
  init: (assets: string[], onready: () => void) => void;
  Engine: {
    create: (canvas: HTMLCanvasElement) => any;
  };
  EntityManager: {
    get: () => { create: () => any };
  };
  IndirectLight: {
    Builder: () => any;
  };
  LightManager: {
    Builder: (type: any) => any;
  };
  LightManager$Type: {
    SUN: any;
    DIRECTIONAL: any;
  };
  Camera$Fov: {
    VERTICAL: any;
    HORIZONTAL: any;
  };
}

declare global {
  interface Window {
    Filament?: FilamentModule;
  }
}

let filamentReadyPromise: Promise<FilamentModule> | null = null;

function supportsWebGL2(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2');
    return Boolean(gl);
  } catch {
    return false;
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && window.Filament) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

function ensureFilamentLoaded(): Promise<FilamentModule> {
  if (filamentReadyPromise) return filamentReadyPromise;

  filamentReadyPromise = (async () => {
    if (!window.Filament) {
      try {
        await loadScript('/filament/filament.js');
      } catch {
        await loadScript('./filament/filament.js');
      }
    }
    const f = window.Filament;
    if (!f) {
      throw new Error('Filament module not found');
    }
    if (f.isReady) return f;
    await new Promise<void>((resolve) => {
      f.init([], () => resolve());
    });
    return f;
  })().catch((err) => {
    filamentReadyPromise = null;
    throw err;
  });

  return filamentReadyPromise;
}

// 3-band Spherical Harmonics Studio IBL (soft cool top + warm rim + obsidian ground)
const STUDIO_IBL_SH = new Float32Array([
  0.38, 0.42, 0.48,
  0.14, 0.16, 0.19,
  -0.06, -0.05, -0.03,
  0.08, 0.08, 0.09,
  0.04, 0.05, 0.06,
  -0.02, -0.02, -0.01,
  0.03, 0.04, 0.04,
  0.01, 0.01, 0.01,
  0.02, 0.02, 0.02,
]);

export interface FilamentAnatomy3DProps {
  mode: 'exercise' | 'recovery';
  motionType?: ExerciseMotionType;
  primaryMuscles?: MuscleGroupId[];
  secondaryMuscles?: MuscleGroupId[];
  recoveryPercents?: Partial<Record<MuscleGroupId, number>>;
  selectedMuscle?: MuscleGroupId | null;
  onSelectMuscle?: (m: MuscleGroupId) => void;
  showBarbell?: boolean;
  heightClass?: string;
  force2D?: boolean;
}

const MUSCLE_AR: Record<MuscleGroupId, string> = {
  chest: 'الصدر',
  back: 'الظهر',
  shoulders: 'الأكتاف',
  arms: 'الذراعين',
  legs: 'الأرجل',
  core: 'الجذع',
};

export const FilamentAnatomy3D: React.FC<FilamentAnatomy3DProps> = ({
  mode,
  motionType = 'push_horizontal',
  primaryMuscles = [],
  secondaryMuscles = [],
  recoveryPercents,
  selectedMuscle,
  onSelectMuscle,
  showBarbell = false,
  heightClass = 'h-64',
  force2D = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const [viewMode, setViewMode] = useState<'3d' | '2d'>(() =>
    force2D || !supportsWebGL2() ? '2d' : '3d'
  );
  const [svgView, setSvgView] = useState<'front' | 'back'>(() =>
    selectedMuscle === 'back' ? 'back' : 'front'
  );
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>(() =>
    force2D || !supportsWebGL2() ? 'fallback' : 'loading'
  );
  const [contextEpoch, setContextEpoch] = useState(0);
  const [speed, setSpeed] = useState<1 | 0.5>(1);
  const [paused, setPaused] = useState<boolean>(prefersReducedMotion);

  const playbackRef = useRef({ speed: 1, paused: prefersReducedMotion });
  playbackRef.current.speed = speed;
  playbackRef.current.paused = paused;

  const orbitRef = useRef({
    yaw: mode === 'exercise' ? 0.52 : 0.15,
    pitch: 0.14,
    targetYaw: mode === 'exercise' ? 0.52 : 0.15,
    targetPitch: 0.14,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    if (force2D) {
      setViewMode('2d');
      setStatus('fallback');
    }
  }, [force2D]);

  // Smoothly turn to face the selected muscle in recovery mode
  useEffect(() => {
    if (mode !== 'recovery') return;
    if (selectedMuscle === 'back') {
      orbitRef.current.targetYaw = Math.PI;
      setSvgView('back');
    } else if (selectedMuscle === 'chest' || selectedMuscle === 'core') {
      orbitRef.current.targetYaw = 0.12;
      setSvgView('front');
    }
  }, [mode, selectedMuscle]);

  const glbKey = JSON.stringify({
    mode,
    motionType,
    primaryMuscles,
    secondaryMuscles,
    recoveryPercents,
    selectedMuscle,
    showBarbell,
    viewMode,
    contextEpoch,
  });

  useEffect(() => {
    if (viewMode === '2d') {
      setStatus('fallback');
      return;
    }

    if (!supportsWebGL2()) {
      setViewMode('2d');
      setStatus('fallback');
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let engine: any = null;
    let swapChain: any = null;
    let renderer: any = null;
    let scene: any = null;
    let view: any = null;
    let asset: any = null;
    let camera: any = null;
    let resizeObserver: ResizeObserver | null = null;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      setViewMode('2d');
      setStatus('fallback');
    };

    const onContextRestored = () => {
      setContextEpoch((v) => v + 1);
    };

    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    ensureFilamentLoaded()
      .then((Filament) => {
        if (cancelled || !canvasRef.current) return;

        const updateCanvasSize = () => {
          const el = canvasRef.current;
          if (!el) return { w: 300, h: 240 };
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const w = Math.max(240, Math.round(el.clientWidth * dpr));
          const h = Math.max(200, Math.round(el.clientHeight * dpr));
          if (el.width !== w || el.height !== h) {
            el.width = w;
            el.height = h;
          }
          if (view && camera) {
            view.setViewport([0, 0, w, h]);
            const aspect = w / h;
            const fov = aspect < 1 ? Filament.Camera$Fov.HORIZONTAL : Filament.Camera$Fov.VERTICAL;
            camera.setProjectionFov(34, aspect, 0.1, 20.0, fov);
          }
          return { w, h };
        };

        const initial = updateCanvasSize();

        engine = Filament.Engine.create(canvas);
        scene = engine.createScene();
        renderer = engine.createRenderer();
        swapChain = engine.createSwapChain();
        view = engine.createView();

        const cameraEntity = Filament.EntityManager.get().create();
        camera = engine.createCamera(cameraEntity);
        view.setCamera(camera);
        view.setScene(scene);
        view.setViewport([0, 0, initial.w, initial.h]);

        renderer.setClearOptions({
          clearColor: [0.025, 0.038, 0.058, 1.0],
          clear: true,
        });

        try {
          const ibl = Filament.IndirectLight.Builder()
            .irradianceSh(3, STUDIO_IBL_SH)
            .intensity(32000.0)
            .build(engine);
          scene.setIndirectLight(ibl);
        } catch {
          // fallback cleanly
        }

        const sun = Filament.EntityManager.get().create();
        scene.addEntity(sun);
        Filament.LightManager.Builder(Filament.LightManager$Type.SUN)
          .color([1.0, 0.98, 0.95])
          .intensity(95000.0)
          .direction([0.35, -0.65, -0.65])
          .castShadows(false)
          .build(engine, sun);

        const rim = Filament.EntityManager.get().create();
        scene.addEntity(rim);
        Filament.LightManager.Builder(Filament.LightManager$Type.DIRECTIONAL)
          .color([0.35, 0.88, 0.82])
          .intensity(50000.0)
          .direction([-0.5, 0.2, 0.8])
          .build(engine, rim);

        const glbBytes = buildAnatomicalHumanGlb({
          mode,
          motionType,
          primaryMuscles,
          secondaryMuscles,
          recoveryPercents,
          selectedMuscle,
          showBarbell,
        });

        const loader = engine.createAssetLoader();
        asset = loader.createAsset(glbBytes);
        // Add entities ONLY once when loadResources completes
        asset.loadResources(
          () => {
            if (!cancelled && scene && asset) {
              scene.addEntities(asset.getEntities());
              setStatus('ready');
            }
          },
          null,
          null,
          30
        );

        const animator = asset.getInstance().getAnimator();
        let animCursor = 0;
        let lastFrameMs = performance.now();

        const aspect = initial.w / initial.h;
        const fov = aspect < 1 ? Filament.Camera$Fov.HORIZONTAL : Filament.Camera$Fov.VERTICAL;
        camera.setProjectionFov(34, aspect, 0.1, 20.0, fov);

        if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
          resizeObserver = new ResizeObserver(() => {
            updateCanvasSize();
          });
          resizeObserver.observe(containerRef.current);
        }

        const renderLoop = (nowMs: number) => {
          if (cancelled) return;
          const dt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
          lastFrameMs = nowMs;

          if (!playbackRef.current.paused) {
            animCursor = (animCursor + dt * playbackRef.current.speed) % 2.0;
          }

          if (animator && animator.getAnimationCount() > 0) {
            animator.applyAnimation(0, animCursor);
            animator.updateBoneMatrices();
          }

          try {
            while (true) {
              const ent = asset.popRenderable();
              if (!ent || ent.getId() === 0) {
                ent?.delete?.();
                break;
              }
              scene.addEntity(ent);
              ent.delete();
            }
          } catch {
            // ignore
          }

          const orb = orbitRef.current;
          orb.yaw += (orb.targetYaw - orb.yaw) * 0.14;
          orb.pitch += (orb.targetPitch - orb.pitch) * 0.14;

          const dist = 2.3;
          const eyeX = dist * Math.sin(orb.yaw) * Math.cos(orb.pitch);
          const eyeY = 0.12 + dist * Math.sin(orb.pitch);
          const eyeZ = dist * Math.cos(orb.yaw) * Math.cos(orb.pitch);
          camera.lookAt([eyeX, eyeY, eyeZ], [0, 0.06, 0], [0, 1, 0]);

          if (renderer.beginFrame(swapChain)) {
            renderer.renderView(view);
            renderer.endFrame();
          }
          engine.execute();
          rafId = window.requestAnimationFrame(renderLoop);
        };

        rafId = window.requestAnimationFrame(renderLoop);
      })
      .catch(() => {
        if (!cancelled) {
          setViewMode('2d');
          setStatus('fallback');
        }
      });

    return () => {
      cancelled = true;
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      resizeObserver?.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      try {
        if (engine && asset) {
          scene?.removeEntities(asset.getEntities());
        }
        if (engine && swapChain) engine.destroySwapChain(swapChain);
        if (engine && renderer) engine.destroyRenderer(renderer);
        if (engine && view) engine.destroyView(view);
        if (engine && scene) engine.destroyScene(scene);
        if (engine && (window.Filament as any)?.Engine?.destroy) {
          (window.Filament as any).Engine.destroy(engine);
        }
      } catch {
        // ignore
      }
    };
  }, [glbKey]);

  const setViewAngle = (yaw: number) => {
    orbitRef.current.targetYaw = yaw;
    orbitRef.current.targetPitch = 0.12;
  };

  return (
    <div className="space-y-2.5">
      <div
        ref={containerRef}
        className={`relative w-full ${heightClass} rounded-2xl overflow-hidden bg-[#06090D] border border-white/[0.08]`}
      >
        {viewMode === '3d' ? (
          <>
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                orbitRef.current.dragging = true;
                orbitRef.current.lastX = e.clientX;
                orbitRef.current.lastY = e.clientY;
                (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!orbitRef.current.dragging) return;
                const dx = e.clientX - orbitRef.current.lastX;
                const dy = e.clientY - orbitRef.current.lastY;
                orbitRef.current.lastX = e.clientX;
                orbitRef.current.lastY = e.clientY;
                orbitRef.current.targetYaw -= dx * 0.012;
                orbitRef.current.targetPitch = Math.max(
                  -0.45,
                  Math.min(0.65, orbitRef.current.targetPitch + dy * 0.008)
                );
              }}
              onPointerUp={() => {
                orbitRef.current.dragging = false;
              }}
              onPointerCancel={() => {
                orbitRef.current.dragging = false;
              }}
              className="w-full h-full touch-none block cursor-grab active:cursor-grabbing"
            />

            {/* Orbit Presets */}
            <div className="absolute top-2.5 start-2.5 flex items-center gap-1 bg-[#0B0F14]/80 backdrop-blur-md rounded-xl p-1 border border-white/[0.08]">
              {[
                { label: 'أمام', yaw: 0 },
                { label: '3/4', yaw: 0.55 },
                { label: 'خلف', yaw: Math.PI },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setViewAngle(preset.yaw)}
                  className="min-h-[28px] px-2 py-0.5 rounded-lg text-[10px] font-medium text-[#CBD5E1] hover:text-[#2DD4BF]"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="absolute top-2.5 end-2.5 flex items-center gap-1 bg-[#0B0F14]/80 backdrop-blur-md rounded-xl p-1 border border-white/[0.08]">
              {mode === 'exercise' && (
                <>
                  <button
                    type="button"
                    onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))}
                    className="min-h-[28px] px-2 py-0.5 rounded-lg text-[10px] font-semibold text-[#E5B869] tabular-nums"
                  >
                    {speed}x
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaused((p) => !p)}
                    className="min-h-[28px] px-2 py-0.5 rounded-lg text-[10px] font-medium text-[#2DD4BF]"
                  >
                    {paused ? 'تشغيل' : 'إيقاف'}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className="min-h-[28px] px-2 py-0.5 rounded-lg text-[10px] font-semibold text-[#CBD5E1] hover:text-[#E5B869]"
              >
                2D
              </button>
            </div>

            <span className="absolute bottom-2 end-2.5 text-[10px] text-[#64748B] pointer-events-none">
              اسحب للتدوير 360° · Google Filament
            </span>

            {status === 'loading' && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#06090D]/80 text-xs text-[#2DD4BF]">
                جاري تشغيل العرض التفاعلي...
              </div>
            )}
          </>
        ) : (
          /* Lyfta-style Resilient 2D Stage Fallback / Manual 2D View */
          <div className="relative w-full h-full flex items-center justify-center p-3">
            <div className="absolute top-2.5 start-2.5 flex items-center gap-1 bg-[#0B0F14]/85 rounded-xl p-1 border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setSvgView('front')}
                className={`min-h-[28px] px-2.5 rounded-lg text-[10px] font-semibold ${
                  svgView === 'front' ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]' : 'text-[#94A3B8]'
                }`}
              >
                أمام
              </button>
              <button
                type="button"
                onClick={() => setSvgView('back')}
                className={`min-h-[28px] px-2.5 rounded-lg text-[10px] font-semibold ${
                  svgView === 'back' ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]' : 'text-[#94A3B8]'
                }`}
              >
                خلف
              </button>
            </div>

            {supportsWebGL2() && !force2D && (
              <button
                type="button"
                onClick={() => {
                  setStatus('loading');
                  setViewMode('3d');
                }}
                className="absolute top-2.5 end-2.5 min-h-[30px] px-2.5 rounded-xl bg-[#0B0F14]/85 border border-white/[0.1] text-[10px] font-semibold text-[#2DD4BF]"
              >
                3D
              </button>
            )}

            {mode === 'recovery' ? (
              <div className="w-full h-full flex items-center justify-center gap-4">
                <div className="h-full flex items-center">
                  <AzmBodyMapSvg
                    view={svgView}
                    selectedMuscle={selectedMuscle ?? 'all'}
                    onSelectMuscle={onSelectMuscle}
                    recoveryPercents={recoveryPercents}
                  />
                </div>
                <div className="hidden xs:flex sm:flex flex-col gap-1.5 text-[10px] text-[#CBD5E1]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#2DD4BF]" /> جاهزة (85%+)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#E5B869]" /> تستشفي (45-84%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#F59E0B]" /> مُجهَدة (&lt;45%)
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-4">
                <Exercise3DAnimation motionType={motionType} size="lg" />
                <div className="max-h-44 overflow-hidden">
                  <AzmBodyMapSvg
                    view={svgView}
                    selectedMuscle={primaryMuscles[0] ?? 'all'}
                    primaryMuscles={primaryMuscles}
                    secondaryMuscles={secondaryMuscles}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Essential vs Secondary Muscle Legend */}
      {mode === 'exercise' && (primaryMuscles.length > 0 || secondaryMuscles.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] px-1">
          {primaryMuscles.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 px-2 py-1 text-[#2DD4BF]">
              <span className="h-2 w-2 rounded-full bg-[#2DD4BF]" />
              أساسي: {primaryMuscles.map((m) => MUSCLE_AR[m]).join(' · ')}
            </span>
          )}
          {secondaryMuscles.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E5B869]/12 border border-[#E5B869]/35 px-2 py-1 text-[#E5B869]">
              <span className="h-2 w-2 rounded-full bg-[#E5B869]" />
              مساعد: {secondaryMuscles.map((m) => MUSCLE_AR[m]).join(' · ')}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
