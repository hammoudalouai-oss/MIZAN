import React, { useEffect, useId, useRef, useState } from 'react';
import { clampClarity, getClarityVisualProfile } from '../engine/clarityEngine';
import { hapticsService } from '../services/hapticsService';

interface ClarityMirrorProps {
  clarity: number;
  size?: number;
  interactive?: boolean;
  showCenterValue?: boolean;
  onPulse?: () => void;
  className?: string;
}

interface RippleWave {
  radius: number;
  maxRadius: number;
  alpha: number;
  gold: boolean;
}

interface LightMote {
  angle: number;
  orbit: number;
  speed: number;
  size: number;
  phase: number;
  isGold: boolean;
}

interface MistCloud {
  angle: number;
  distance: number;
  radius: number;
  speed: number;
  phase: number;
}

const SQ_A_POINTS = '100,26 174,100 100,174 26,100';
const SQ_B_POINTS = '47.7,47.7 152.3,47.7 152.3,152.3 47.7,152.3';
const INNER_STAR_A = '100,48 152,100 100,152 48,100';
const INNER_STAR_B = '63.2,63.2 136.8,63.2 136.8,136.8 63.2,136.8';

// 8 outer vertices of the Rub el Hizb octagram for razor-sharp faceted geometry
const OCTAGRAM_FACETS: Array<{ points: string; shade: number }> = [
  { points: '100,100 100,26 121.6,47.7', shade: 1.0 },
  { points: '100,100 121.6,47.7 152.3,47.7', shade: 0.72 },
  { points: '100,100 152.3,47.7 152.3,78.4', shade: 0.92 },
  { points: '100,100 152.3,78.4 174,100', shade: 0.65 },
  { points: '100,100 174,100 152.3,121.6', shade: 0.85 },
  { points: '100,100 152.3,121.6 152.3,152.3', shade: 0.52 },
  { points: '100,100 152.3,152.3 121.6,152.3', shade: 0.78 },
  { points: '100,100 121.6,152.3 100,174', shade: 0.48 },
  { points: '100,100 100,174 78.4,152.3', shade: 0.62 },
  { points: '100,100 78.4,152.3 47.7,152.3', shade: 0.42 },
  { points: '100,100 47.7,152.3 47.7,121.6', shade: 0.58 },
  { points: '100,100 47.7,121.6 26,100', shade: 0.75 },
  { points: '100,100 26,100 47.7,78.4', shade: 0.55 },
  { points: '100,100 47.7,78.4 47.7,47.7', shade: 0.82 },
  { points: '100,100 47.7,47.7 78.4,47.7', shade: 0.68 },
  { points: '100,100 78.4,47.7 100,26', shade: 0.96 },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export const ClarityMirror: React.FC<ClarityMirrorProps> = ({
  clarity,
  size = 248,
  interactive = true,
  showCenterValue = false,
  onPulse,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const clampedTarget = clampClarity(clarity);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgWrapRef = useRef<HTMLDivElement | null>(null);
  const outerRingRef = useRef<SVGGElement | null>(null);
  const innerRingRef = useRef<SVGGElement | null>(null);

  const targetClarityRef = useRef<number>(clampedTarget);
  const currentClarityRef = useRef<number>(clampedTarget);
  const syncedClarityRef = useRef<number>(clampedTarget);
  const prevPropClarityRef = useRef<number>(clampedTarget);
  const ripplesRef = useRef<RippleWave[]>([]);
  const [smoothClarity, setSmoothClarity] = useState<number>(clampedTarget);
  const [isPressed, setIsPressed] = useState(false);

  // Sync target clarity and trigger subtle haptic pulse when clarity rises
  useEffect(() => {
    targetClarityRef.current = clampedTarget;

    if (clampedTarget > prevPropClarityRef.current) {
      hapticsService.light();
      ripplesRef.current.push({
        radius: size * 0.16,
        maxRadius: size * 0.48,
        alpha: 0.65,
        gold: clampedTarget >= 45,
      });
    }

    prevPropClarityRef.current = clampedTarget;
  }, [clampedTarget, size]);

  // 60fps requestAnimationFrame loop for atmospheric canvas + breathing motion
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const motes: LightMote[] = Array.from({ length: 24 }, (_, idx) => ({
      angle: (idx / 24) * Math.PI * 2 + (idx % 3) * 0.2,
      orbit: size * (0.24 + ((idx * 37) % 21) / 100),
      speed: (0.00018 + (idx % 5) * 0.000055) * (idx % 2 === 0 ? 1 : -1),
      size: 1.1 + (idx % 4) * 0.55,
      phase: idx * 0.9,
      isGold: idx % 3 !== 0,
    }));

    const mistClouds: MistCloud[] = Array.from({ length: 7 }, (_, idx) => ({
      angle: (idx / 7) * Math.PI * 2,
      distance: size * (0.08 + (idx % 3) * 0.065),
      radius: size * (0.19 + (idx % 3) * 0.055),
      speed: 0.00024 * (idx % 2 === 0 ? 1 : -0.8),
      phase: idx * 1.3,
    }));

    let rafId = 0;
    let lastReactSync = 0;
    let paused = typeof document !== 'undefined' && document.hidden;

    const renderFrame = (timestamp: number) => {
      if (paused) return;
      const target = targetClarityRef.current;
      const diff = target - currentClarityRef.current;

      if (Math.abs(diff) > 0.05) {
        currentClarityRef.current += diff * (reducedMotion ? 0.35 : 0.085);
      } else {
        currentClarityRef.current = target;
      }

      const c = currentClarityRef.current;
      const t = c / 100;

      // Sync lightweight state at ~24fps only while transitioning so SVG gradients stay fluid
      if (Math.abs(c - syncedClarityRef.current) > 0.15 && timestamp - lastReactSync > 40) {
        lastReactSync = timestamp;
        syncedClarityRef.current = c;
        setSmoothClarity(c);
      } else if (Math.abs(diff) <= 0.05 && Math.abs(syncedClarityRef.current - target) > 0.05) {
        syncedClarityRef.current = target;
        setSmoothClarity(target);
      }

      const breathe = reducedMotion ? 0 : Math.sin(timestamp * 0.00145);
      const breatheScale = 1 + breathe * 0.026;
      const center = size / 2;

      // Apply compositor-only breathing transforms to SVG layers
      if (svgWrapRef.current) {
        svgWrapRef.current.style.transform = `scale(${breatheScale.toFixed(4)})`;
      }
      if (!reducedMotion) {
        if (outerRingRef.current) {
          const deg = (timestamp * 0.0045) % 360;
          outerRingRef.current.setAttribute('transform', `rotate(${deg.toFixed(2)} 100 100)`);
        }
        if (innerRingRef.current) {
          const deg = -(timestamp * 0.0065) % 360;
          innerRingRef.current.setAttribute('transform', `rotate(${deg.toFixed(2)} 100 100)`);
        }
      }

      ctx.clearRect(0, 0, size, size);

      // 1. Deep Ambient Obsidian Halo (transitions from calm slate/ocean to luminous gold & teal)
      const haloRadius = size * (0.46 + breathe * 0.02);
      const haloGrad = ctx.createRadialGradient(
        center,
        center,
        size * 0.05,
        center,
        center,
        haloRadius
      );

      const goldAlpha = lerp(0.03, 0.34, Math.pow(t, 1.35));
      const tealAlpha = lerp(0.11, 0.24, t);
      const slateAlpha = lerp(0.24, 0.02, t);

      haloGrad.addColorStop(0, `rgba(229, 184, 105, ${(goldAlpha * 1.15).toFixed(3)})`);
      haloGrad.addColorStop(0.42, `rgba(45, 212, 191, ${tealAlpha.toFixed(3)})`);
      haloGrad.addColorStop(0.74, `rgba(100, 116, 139, ${slateAlpha.toFixed(3)})`);
      haloGrad.addColorStop(1, 'rgba(11, 15, 20, 0)');

      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(center, center, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      // 2. Luminous Crystalline Motes (emerge gracefully as clarity rises)
      const moteVisibility = Math.max(0.12, Math.pow(t, 0.9));
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const a = reducedMotion ? m.angle : m.angle + timestamp * m.speed;
        const radialShift = reducedMotion ? 0 : Math.sin(timestamp * 0.0011 + m.phase) * 5;
        const r = m.orbit + radialShift;
        const mx = center + Math.cos(a) * r;
        const my = center + Math.sin(a) * r;
        const twinkle = reducedMotion
          ? 0.7
          : 0.45 + 0.55 * Math.sin(timestamp * 0.0022 + m.phase);
        const alpha = moteVisibility * twinkle * (m.isGold ? 0.85 : 0.72);

        ctx.fillStyle = m.isGold
          ? `rgba(229, 184, 105, ${alpha.toFixed(3)})`
          : `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.size * lerp(0.75, 1.15, t), 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Layered Atmospheric Slate Mist (calm fog at low clarity 0-45, dissolves smoothly at high clarity)
      const fogStrength = Math.pow(Math.max(0, 1 - t), 1.35);
      if (fogStrength > 0.02) {
        for (let i = 0; i < mistClouds.length; i++) {
          const cloud = mistClouds[i];
          const ca = reducedMotion ? cloud.angle : cloud.angle + timestamp * cloud.speed;
          const drift = reducedMotion ? 0 : Math.sin(timestamp * 0.0009 + cloud.phase) * 6;
          const cx = center + Math.cos(ca) * (cloud.distance + drift);
          const cy = center + Math.sin(ca) * (cloud.distance - drift * 0.6);

          const mistGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cloud.radius);
          const coreAlpha = (0.19 * fogStrength).toFixed(3);
          const midAlpha = (0.09 * fogStrength).toFixed(3);

          mistGrad.addColorStop(0, `rgba(100, 116, 139, ${coreAlpha})`);
          mistGrad.addColorStop(0.55, `rgba(51, 65, 85, ${midAlpha})`);
          mistGrad.addColorStop(1, 'rgba(11, 15, 20, 0)');

          ctx.fillStyle = mistGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, cloud.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Interactive / Clarity-Gain Luminous Ripples
      if (ripplesRef.current.length > 0) {
        const activeRipples: RippleWave[] = [];
        for (let i = 0; i < ripplesRef.current.length; i++) {
          const wave = ripplesRef.current[i];
          wave.radius += 1.6;
          wave.alpha *= 0.955;

          if (wave.alpha > 0.02 && wave.radius < wave.maxRadius) {
            ctx.strokeStyle = wave.gold
              ? `rgba(229, 184, 105, ${wave.alpha.toFixed(3)})`
              : `rgba(45, 212, 191, ${wave.alpha.toFixed(3)})`;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(center, center, wave.radius, 0, Math.PI * 2);
            ctx.stroke();
            activeRipples.push(wave);
          }
        }
        ripplesRef.current = activeRipples;
      }

      if (!paused) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      paused = document.hidden;
      if (!paused) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(renderFrame);
      } else {
        cancelAnimationFrame(rafId);
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    if (!paused) {
      rafId = requestAnimationFrame(renderFrame);
    }
    return () => {
      cancelAnimationFrame(rafId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [size]);

  const visual = getClarityVisualProfile(smoothClarity);
  const t = visual.normalized;

  const handleTap = () => {
    if (!interactive) return;
    hapticsService.selection();
    ripplesRef.current.push({
      radius: size * 0.14,
      maxRadius: size * 0.49,
      alpha: 0.58,
      gold: clampedTarget >= 45,
    });
    onPulse?.();
  };

  // Interpolated crystal colors driven by clarity
  const primaryStroke =
    t >= 0.55
      ? `rgba(229, 184, 105, ${(0.45 + t * 0.52).toFixed(2)})`
      : `rgba(148, 163, 184, ${(0.34 + t * 0.36).toFixed(2)})`;

  const secondaryStroke = `rgba(45, 212, 191, ${(0.22 + t * 0.65).toFixed(2)})`;
  const facetGoldOpacity = (0.06 + Math.pow(t, 1.35) * 0.42).toFixed(3);
  const facetTealOpacity = (0.08 + t * 0.26).toFixed(3);
  const coreRadius = lerp(11, 17, t);

  return (
    <div
      role={interactive ? 'button' : 'img'}
      tabIndex={interactive ? 0 : undefined}
      aria-label={`مرآة الصفاء — مستوى الصفاء ${clampedTarget} بالمئة، ${visual.label}`}
      onClick={handleTap}
      onPointerDown={() => interactive && setIsPressed(true)}
      onPointerUp={() => setIsPressed(false)}
      onPointerLeave={() => setIsPressed(false)}
      onKeyDown={(e) => {
        if (interactive && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleTap();
        }
      }}
      style={{ width: size, height: size }}
      className={`relative mx-auto flex items-center justify-center select-none outline-none focus-visible:ring-2 focus-visible:ring-[#E5B869]/60 rounded-full transition-transform duration-200 ${
        interactive ? 'cursor-pointer' : ''
      } ${isPressed ? 'scale-[0.96]' : 'scale-100'} ${className}`}
    >
      {/* 60fps Atmospheric Light, Motes, and Layered Mist Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Razor-Sharp 8-Point Islamic Geometric Crystal Orb */}
      <div
        ref={svgWrapRef}
        className="pointer-events-none relative h-full w-full will-change-transform"
      >
        <svg
          viewBox="0 0 200 200"
          className="h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={`${uid}-core`} cx="50%" cy="46%" r="54%">
              <stop
                offset="0%"
                stopColor={t > 0.45 ? '#FFF3D4' : '#CBD5E1'}
                stopOpacity={lerp(0.35, 0.95, t)}
              />
              <stop
                offset="38%"
                stopColor="#E5B869"
                stopOpacity={lerp(0.08, 0.72, Math.pow(t, 1.2))}
              />
              <stop
                offset="74%"
                stopColor="#2DD4BF"
                stopOpacity={lerp(0.14, 0.36, t)}
              />
              <stop offset="100%" stopColor="#0B0F14" stopOpacity="0.1" />
            </radialGradient>

            <linearGradient id={`${uid}-gold-teal`} x1="15%" y1="10%" x2="85%" y2="90%">
              <stop offset="0%" stopColor="#F5D594" stopOpacity={lerp(0.3, 0.98, t)} />
              <stop offset="50%" stopColor="#2DD4BF" stopOpacity={lerp(0.28, 0.86, t)} />
              <stop offset="100%" stopColor="#E5B869" stopOpacity={lerp(0.24, 0.92, t)} />
            </linearGradient>

            <radialGradient id={`${uid}-fog-veil`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#94A3B8" stopOpacity={visual.fogOpacity * 0.42} />
              <stop offset="65%" stopColor="#64748B" stopOpacity={visual.fogOpacity * 0.34} />
              <stop offset="100%" stopColor="#0B0F14" stopOpacity="0" />
            </radialGradient>

            <filter id={`${uid}-crystal-blur`} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation={visual.mistBlurPx.toFixed(2)} />
            </filter>

            <filter id={`${uid}-soft-glow`} x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer Celestial Harmonic Rings */}
          <g ref={outerRingRef} opacity={lerp(0.32, 0.85, t)}>
            <circle
              cx="100"
              cy="100"
              r="86"
              fill="none"
              stroke={secondaryStroke}
              strokeWidth="0.65"
              strokeDasharray="2 7"
            />
            <circle
              cx="100"
              cy="100"
              r="76"
              fill="none"
              stroke={primaryStroke}
              strokeWidth="0.7"
              strokeOpacity="0.55"
            />
          </g>

          {/* Main 8-Point Khatam / Rub el Hizb Crystal Geometry */}
          <g filter={visual.mistBlurPx > 0.35 ? `url(#${uid}-crystal-blur)` : undefined}>
            {/* Subtle dark obsidian crystal base */}
            <polygon
              points={SQ_A_POINTS}
              fill="#111822"
              fillOpacity="0.78"
              stroke={primaryStroke}
              strokeWidth={lerp(0.8, 1.35, t)}
            />
            <polygon
              points={SQ_B_POINTS}
              fill="#131C26"
              fillOpacity="0.72"
              stroke={secondaryStroke}
              strokeWidth={lerp(0.75, 1.25, t)}
            />

            {/* 16 Sculpted Crystal Facets catching Gold & Teal light */}
            {OCTAGRAM_FACETS.map((facet, idx) => (
              <polygon
                key={idx}
                points={facet.points}
                fill={idx % 2 === 0 ? '#E5B869' : '#2DD4BF'}
                fillOpacity={
                  idx % 2 === 0
                    ? Number(facetGoldOpacity) * facet.shade
                    : Number(facetTealOpacity) * facet.shade
                }
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="0.45"
              />
            ))}

            {/* Razor-sharp outer 8-point geometric outline */}
            <polygon
              points={SQ_A_POINTS}
              fill="none"
              stroke={`url(#${uid}-gold-teal)`}
              strokeWidth={lerp(0.9, 1.55, t)}
              strokeLinejoin="miter"
              filter={t > 0.65 ? `url(#${uid}-soft-glow)` : undefined}
            />
            <polygon
              points={SQ_B_POINTS}
              fill="none"
              stroke={`url(#${uid}-gold-teal)`}
              strokeWidth={lerp(0.85, 1.45, t)}
              strokeLinejoin="miter"
            />

            {/* Counter-rotating Inner Octagram */}
            <g ref={innerRingRef}>
              <polygon
                points={INNER_STAR_A}
                fill="none"
                stroke={primaryStroke}
                strokeWidth="0.9"
                strokeOpacity={lerp(0.35, 0.9, t)}
              />
              <polygon
                points={INNER_STAR_B}
                fill="none"
                stroke={secondaryStroke}
                strokeWidth="0.85"
                strokeOpacity={lerp(0.3, 0.85, t)}
              />
            </g>

            {/* Luminous Inner Heart Crystal */}
            <circle
              cx="100"
              cy="100"
              r={coreRadius * 1.65}
              fill={`url(#${uid}-core)`}
            />
            <polygon
              points={`100,${100 - coreRadius} ${100 + coreRadius},100 100,${100 + coreRadius} ${100 - coreRadius},100`}
              fill={`url(#${uid}-core)`}
              stroke={t > 0.5 ? '#FCE7B2' : '#94A3B8'}
              strokeWidth={lerp(0.6, 1.15, t)}
              strokeOpacity={lerp(0.4, 0.95, t)}
            />

            {/* 8 Tiny Cardinal Light Vertices (visible at high clarity) */}
            {t > 0.35 &&
              [
                [100, 26],
                [152.3, 47.7],
                [174, 100],
                [152.3, 152.3],
                [100, 174],
                [47.7, 152.3],
                [26, 100],
                [47.7, 47.7],
              ].map(([vx, vy], i) => (
                <circle
                  key={i}
                  cx={vx}
                  cy={vy}
                  r={lerp(1.1, 2.1, t)}
                  fill={i % 2 === 0 ? '#E5B869' : '#2DD4BF'}
                  fillOpacity={lerp(0.1, 0.95, t)}
                />
              ))}
          </g>

          {/* Frosted Calm Slate Mist Veil at Low Clarity (never harsh or ugly) */}
          {visual.fogOpacity > 0.04 && (
            <circle
              cx="100"
              cy="100"
              r="82"
              fill={`url(#${uid}-fog-veil)`}
              pointerEvents="none"
            />
          )}
        </svg>
      </div>

      {/* Optional centered clarity value readout for calibration screen */}
      {showCenterValue && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="text-2xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums drop-shadow-[0_2px_10px_rgba(11,15,20,0.9)]">
            {Math.round(smoothClarity)}%
          </span>
        </div>
      )}
    </div>
  );
};
