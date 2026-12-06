import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

export type ExerciseMotionType =
  | 'push_horizontal'
  | 'push_incline'
  | 'pull_vertical'
  | 'row_horizontal'
  | 'squat'
  | 'hinge'
  | 'press_overhead'
  | 'curl'
  | 'tricep'
  | 'core_plank';

interface Exercise3DAnimationProps {
  motionType: ExerciseMotionType;
  size?: 'sm' | 'lg';
  equipment?: string;
}

/**
 * 3D-shaded anatomical exercise animation with perspective floor shadow,
 * metallic barbell/dumbbell gradients, and biomechanical motion loop.
 */
export const Exercise3DAnimation: React.FC<Exercise3DAnimationProps> = ({
  motionType,
  size = 'sm',
}) => {
  const dim = size === 'lg' ? 'w-44 h-44' : 'w-14 h-14';
  const uid = React.useId().replace(/:/g, '');
  const prefersReducedMotion = useReducedMotion();

  const renderAnimatedRig = () => {
    switch (motionType) {
      case 'push_horizontal':
      case 'push_incline':
        return (
          <g>
            {/* 3D Bench */}
            <path d="M24 72 L76 68 L80 76 L20 80 Z" fill="#1E293B" stroke="rgba(255,255,255,0.14)" />
            {/* Athlete Torso */}
            <rect
              x="28"
              y={motionType === 'push_incline' ? 56 : 62}
              width="38"
              height="10"
              rx="5"
              transform={motionType === 'push_incline' ? 'rotate(-16 47 61)' : undefined}
              fill={`url(#bodyGrad-${uid})`}
            />
            <circle cx="24" cy={motionType === 'push_incline' ? 54 : 64} r="6.5" fill={`url(#bodyGrad-${uid})`} />
            {/* Animated Pressing Barbell + Arms */}
            <motion.g
              animate={prefersReducedMotion ? undefined : { y: [0, -14, 0] }}
              transition={prefersReducedMotion ? undefined : { duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
            >
              <line x1="46" y1="62" x2="46" y2="42" stroke="#2DD4BF" strokeWidth="4.5" strokeLinecap="round" />
              <line x1="54" y1="62" x2="54" y2="42" stroke="#2DD4BF" strokeWidth="4.5" strokeLinecap="round" />
              <rect x="26" y="38" width="48" height="4" rx="2" fill={`url(#goldGrad-${uid})`} />
              <rect x="23" y="32" width="5" height="16" rx="2" fill="#E5B869" />
              <rect x="72" y="32" width="5" height="16" rx="2" fill="#E5B869" />
            </motion.g>
          </g>
        );

      case 'squat':
        return (
          <g>
            <motion.g
              animate={prefersReducedMotion ? undefined : { y: [0, 15, 0] }}
              transition={prefersReducedMotion ? undefined : { duration: 2.3, repeat: Infinity, ease: 'easeInOut' }}
            >
              {/* Head & Torso */}
              <circle cx="50" cy="24" r="6.5" fill={`url(#bodyGrad-${uid})`} />
              <rect x="44" y="31" width="12" height="24" rx="5" fill={`url(#bodyGrad-${uid})`} />
              {/* Barbell across traps */}
              <rect x="24" y="33" width="52" height="3.5" rx="1.7" fill={`url(#goldGrad-${uid})`} />
              <rect x="21" y="27" width="5" height="15" rx="2" fill="#E5B869" />
              <rect x="74" y="27" width="5" height="15" rx="2" fill="#E5B869" />
            </motion.g>
            {/* Knees flexing */}
            <motion.path
              d="M45 55 L42 70 L44 84 M55 55 L58 70 L56 84"
              animate={
                prefersReducedMotion
                  ? undefined
                  : {
                      d: [
                        'M45 55 L42 70 L44 84 M55 55 L58 70 L56 84',
                        'M45 68 L36 74 L44 84 M55 68 L64 74 L56 84',
                        'M45 55 L42 70 L44 84 M55 55 L58 70 L56 84',
                      ],
                    }
              }
              transition={prefersReducedMotion ? undefined : { duration: 2.3, repeat: Infinity, ease: 'easeInOut' }}
              stroke="#2DD4BF"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </g>
        );

      case 'hinge':
        return (
          <g>
            {/* Legs */}
            <line x1="46" y1="54" x2="46" y2="82" stroke={`url(#bodyGrad-${uid})`} strokeWidth="5" strokeLinecap="round" />
            <line x1="54" y1="54" x2="54" y2="82" stroke={`url(#bodyGrad-${uid})`} strokeWidth="5" strokeLinecap="round" />
            {/* Hinged Torso + Barbell */}
            <motion.g
              animate={prefersReducedMotion ? undefined : { rotate: [0, 32, 0] }}
              transition={prefersReducedMotion ? undefined : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '50px 54px' }}
            >
              <rect x="44" y="30" width="12" height="25" rx="5" fill="#2DD4BF" />
              <circle cx="50" cy="23" r="6.5" fill={`url(#bodyGrad-${uid})`} />
              <line x1="45" y1="36" x2="40" y2="58" stroke={`url(#bodyGrad-${uid})`} strokeWidth="4" strokeLinecap="round" />
              <rect x="26" y="57" width="48" height="3.5" rx="1.7" fill={`url(#goldGrad-${uid})`} />
              <circle cx="26" cy="59" r="6" fill="#E5B869" />
              <circle cx="74" cy="59" r="6" fill="#E5B869" />
            </motion.g>
          </g>
        );

      case 'pull_vertical':
        return (
          <g>
            {/* Pull-up bar */}
            <rect x="20" y="16" width="60" height="4" rx="2" fill={`url(#goldGrad-${uid})`} />
            <motion.g
              animate={prefersReducedMotion ? undefined : { y: [0, -14, 0] }}
              transition={prefersReducedMotion ? undefined : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            >
              <line x1="36" y1="18" x2="42" y2="42" stroke="#2DD4BF" strokeWidth="4" strokeLinecap="round" />
              <line x1="64" y1="18" x2="58" y2="42" stroke="#2DD4BF" strokeWidth="4" strokeLinecap="round" />
              <circle cx="50" cy="34" r="6" fill={`url(#bodyGrad-${uid})`} />
              <rect x="43" y="41" width="14" height="24" rx="5" fill="#2DD4BF" />
              <line x1="46" y1="65" x2="46" y2="82" stroke={`url(#bodyGrad-${uid})`} strokeWidth="4.5" strokeLinecap="round" />
              <line x1="54" y1="65" x2="54" y2="82" stroke={`url(#bodyGrad-${uid})`} strokeWidth="4.5" strokeLinecap="round" />
            </motion.g>
          </g>
        );

      case 'row_horizontal':
        return (
          <g>
            <line x1="44" y1="54" x2="40" y2="82" stroke={`url(#bodyGrad-${uid})`} strokeWidth="4.5" strokeLinecap="round" />
            <line x1="54" y1="54" x2="58" y2="82" stroke={`url(#bodyGrad-${uid})`} strokeWidth="4.5" strokeLinecap="round" />
            <rect x="34" y="34" width="28" height="12" rx="5" transform="rotate(-24 48 40)" fill="#2DD4BF" />
            <circle cx="64" cy="30" r="6" fill={`url(#bodyGrad-${uid})`} />
            <motion.g
              animate={prefersReducedMotion ? undefined : { y: [0, -11, 0] }}
              transition={prefersReducedMotion ? undefined : { duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
            >
              <line x1="56" y1="42" x2="56" y2="66" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
              <rect x="36" y="65" width="40" height="3.5" rx="1.7" fill={`url(#goldGrad-${uid})`} />
              <circle cx="36" cy="67" r="5" fill="#E5B869" />
              <circle cx="76" cy="67" r="5" fill="#E5B869" />
            </motion.g>
          </g>
        );

      case 'press_overhead':
        return (
          <g>
            <circle cx="50" cy="28" r="6.5" fill={`url(#bodyGrad-${uid})`} />
            <rect x="43" y="36" width="14" height="24" rx="5" fill={`url(#bodyGrad-${uid})`} />
            <line x1="46" y1="60" x2="46" y2="82" stroke={`url(#bodyGrad-${uid})`} strokeWidth="4.5" strokeLinecap="round" />
            <line x1="54" y1="60" x2="54" y2="82" stroke={`url(#bodyGrad-${uid})`} strokeWidth="4.5" strokeLinecap="round" />
            <motion.g
              animate={prefersReducedMotion ? undefined : { y: [0, -16, 0] }}
              transition={prefersReducedMotion ? undefined : { duration: 2.0, repeat: Infinity, ease: 'easeInOut' }}
            >
              <line x1="38" y1="42" x2="36" y2="28" stroke="#2DD4BF" strokeWidth="4" strokeLinecap="round" />
              <line x1="62" y1="42" x2="64" y2="28" stroke="#2DD4BF" strokeWidth="4" strokeLinecap="round" />
              <rect x="24" y="25" width="52" height="3.5" rx="1.7" fill={`url(#goldGrad-${uid})`} />
              <rect x="21" y="20" width="5" height="13" rx="2" fill="#E5B869" />
              <rect x="74" y="20" width="5" height="13" rx="2" fill="#E5B869" />
            </motion.g>
          </g>
        );

      case 'curl':
      case 'tricep':
        return (
          <g>
            <circle cx="50" cy="25" r="6.5" fill={`url(#bodyGrad-${uid})`} />
            <rect x="43" y="33" width="14" height="26" rx="5" fill={`url(#bodyGrad-${uid})`} />
            <line x1="46" y1="59" x2="46" y2="82" stroke={`url(#bodyGrad-${uid})`} strokeWidth="4.5" strokeLinecap="round" />
            <line x1="54" y1="59" x2="54" y2="82" stroke={`url(#bodyGrad-${uid})`} strokeWidth="4.5" strokeLinecap="round" />
            <motion.g
              animate={
                prefersReducedMotion
                  ? undefined
                  : { rotate: motionType === 'curl' ? [0, -68, 0] : [-40, 20, -40] }
              }
              transition={prefersReducedMotion ? undefined : { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '60px 44px' }}
            >
              <line x1="60" y1="44" x2="72" y2="56" stroke="#2DD4BF" strokeWidth="4.5" strokeLinecap="round" />
              <circle cx="74" cy="58" r="4.5" fill="#E5B869" />
            </motion.g>
          </g>
        );

      case 'core_plank':
      default:
        return (
          <g>
            <motion.g
              animate={prefersReducedMotion ? undefined : { y: [0, -3, 0] }}
              transition={prefersReducedMotion ? undefined : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            >
              <circle cx="24" cy="52" r="6" fill={`url(#bodyGrad-${uid})`} />
              <rect x="29" y="51" width="44" height="10" rx="5" fill="#2DD4BF" />
              <line x1="34" y1="60" x2="30" y2="76" stroke={`url(#bodyGrad-${uid})`} strokeWidth="4.5" strokeLinecap="round" />
              <line x1="72" y1="58" x2="78" y2="76" stroke={`url(#bodyGrad-${uid})`} strokeWidth="4" strokeLinecap="round" />
            </motion.g>
          </g>
        );
    }
  };

  return (
    <div
      className={`${dim} relative shrink-0 rounded-2xl bg-[#070B10] border border-white/[0.08] overflow-hidden flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <defs>
          <radialGradient id={`floorGlow-${uid}`} cx="50%" cy="84%" r="42%">
            <stop offset="0%" stopColor="rgba(45,212,191,0.28)" />
            <stop offset="100%" stopColor="rgba(45,212,191,0)" />
          </radialGradient>
          <linearGradient id={`bodyGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <linearGradient id={`goldGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E5B869" />
            <stop offset="50%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>

        {/* 3D Perspective Floor & Shadow */}
        <ellipse cx="50" cy="84" rx="34" ry="7" fill={`url(#floorGlow-${uid})`} />
        <ellipse cx="50" cy="84" rx="22" ry="3.5" fill="rgba(0,0,0,0.65)" />

        {renderAnimatedRig()}
      </svg>
    </div>
  );
};
