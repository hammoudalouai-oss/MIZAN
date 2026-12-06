import React from 'react';
import type { MuscleGroupId } from '../data/exercises';

interface AzmBodyMapSvgProps {
  view: 'front' | 'back';
  selectedMuscle: MuscleGroupId | 'all';
  onSelectMuscle: (m: MuscleGroupId) => void;
  muscleVolume?: Partial<Record<MuscleGroupId, number>>;
}

export const AzmBodyMapSvg: React.FC<AzmBodyMapSvgProps> = ({
  view,
  selectedMuscle,
  onSelectMuscle,
  muscleVolume = {},
}) => {
  const styleFor = (muscle: MuscleGroupId) => {
    const isSelected = selectedMuscle === muscle;
    const trained = (muscleVolume[muscle] ?? 0) > 0;
    const fill = isSelected ? '#2DD4BF' : trained ? '#E5B869' : '#2DD4BF';
    const fillOpacity = isSelected ? 0.68 : trained ? 0.42 : 0.18;
    const stroke = isSelected ? '#F8FAFC' : trained ? '#F3CF8A' : 'rgba(94, 234, 212, 0.4)';
    return {
      fill,
      fillOpacity,
      stroke,
      strokeWidth: isSelected ? 1.8 : 0.9,
      cursor: 'pointer' as const,
      transition: 'all 0.25s ease',
    };
  };

  return (
    <svg
      viewBox="0 0 220 340"
      className="w-full max-w-[185px] h-auto mx-auto select-none"
      role="img"
      aria-label={view === 'front' ? 'خريطة العضلات الأمامية' : 'خريطة العضلات الخلفية'}
    >
      {/* Anatomical Silhouette Base matching MIZAN */}
      <g fill="#131A22" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2">
        <circle cx="110" cy="30" r="17" />
        <path d="M101 46 L119 46 L122 59 L98 59 Z" />
        <path d="M74 62 Q110 54 146 62 L152 108 L138 175 L82 175 L68 108 Z" />
        <path d="M73 64 L52 72 L40 124 L35 168 L48 171 L58 128 L68 88 Z" />
        <path d="M147 64 L168 72 L180 124 L185 168 L172 171 L162 128 L152 88 Z" />
        <path d="M82 175 L107 175 L103 255 L98 320 L78 320 L77 250 Z" />
        <path d="M113 175 L138 175 L143 250 L142 320 L122 320 L117 255 Z" />
      </g>

      {view === 'front' ? (
        <>
          <g onClick={() => onSelectMuscle('shoulders')} style={styleFor('shoulders')}>
            <path d="M62 67 Q72 60 80 68 L74 90 Q60 88 57 78 Z" />
            <path d="M158 67 Q148 60 140 68 L146 90 Q160 88 163 78 Z" />
          </g>
          <g onClick={() => onSelectMuscle('chest')} style={styleFor('chest')}>
            <path d="M81 68 L108 72 L108 104 Q88 106 78 93 Z" />
            <path d="M139 68 L112 72 L112 104 Q132 106 142 93 Z" />
          </g>
          <g onClick={() => onSelectMuscle('core')} style={styleFor('core')}>
            <rect x="92" y="109" width="16" height="17" rx="4" />
            <rect x="112" y="109" width="16" height="17" rx="4" />
            <rect x="92" y="129" width="16" height="17" rx="4" />
            <rect x="112" y="129" width="16" height="17" rx="4" />
            <path d="M93 149 L127 149 L121 171 L99 171 Z" />
          </g>
          <g onClick={() => onSelectMuscle('arms')} style={styleFor('arms')}>
            <path d="M56 90 L70 93 L63 127 L49 124 Z" />
            <path d="M164 90 L150 93 L157 127 L171 124 Z" />
            <path d="M48 128 L61 131 L50 163 L40 160 Z" />
            <path d="M172 128 L159 131 L170 163 L180 160 Z" />
          </g>
          <g onClick={() => onSelectMuscle('legs')} style={styleFor('legs')}>
            <path d="M82 180 L105 182 L101 245 L80 243 Z" />
            <path d="M138 180 L115 182 L119 245 L140 243 Z" />
            <path d="M81 255 L99 257 L95 305 L81 305 Z" />
            <path d="M139 255 L121 257 L125 305 L139 305 Z" />
          </g>
        </>
      ) : (
        <>
          <g onClick={() => onSelectMuscle('shoulders')} style={styleFor('shoulders')}>
            <path d="M62 67 Q72 60 80 68 L74 88 Q60 87 57 78 Z" />
            <path d="M158 67 Q148 60 140 68 L146 88 Q160 87 163 78 Z" />
          </g>
          <g onClick={() => onSelectMuscle('back')} style={styleFor('back')}>
            <path d="M88 64 L110 56 L132 64 L110 100 Z" />
            <path d="M77 82 L108 98 L108 148 L84 142 Z" />
            <path d="M143 82 L112 98 L112 148 L136 142 Z" />
            <path d="M92 149 L128 149 L124 171 L96 171 Z" />
          </g>
          <g onClick={() => onSelectMuscle('arms')} style={styleFor('arms')}>
            <path d="M56 90 L70 93 L63 127 L49 124 Z" />
            <path d="M164 90 L150 93 L157 127 L171 124 Z" />
          </g>
          <g onClick={() => onSelectMuscle('legs')} style={styleFor('legs')}>
            <path d="M82 178 L106 180 L103 244 L80 242 Z" />
            <path d="M138 178 L114 180 L117 244 L140 242 Z" />
            <path d="M81 255 L99 257 L96 306 L81 306 Z" />
            <path d="M139 255 L121 257 L124 306 L139 306 Z" />
          </g>
        </>
      )}
    </svg>
  );
};
