import {
  ALL_MUSCLE_IDS,
  ENGAGEMENT_WEIGHT,
  MUSCLE_META_MAP,
  type EngagementLevel,
  type EquipmentKind,
  type ExerciseV2,
  type MuscleId,
  type MuscleRecoveryItem,
  type MuscleVolumeItem,
} from './trainingScience';
import {
  AZM_EXERCISE_LIBRARY_V2,
  EXERCISE_V2_BY_ID,
} from './exerciseLibraryV2';

export type ProgramGoal = 'hypertrophy' | 'strength' | 'recomp' | 'general';
export type ProgramExperience = 'beginner' | 'intermediate' | 'advanced';

export interface UserProgramRequest {
  daysPerWeek: number; // 2..6
  availableEquipment: EquipmentKind[];
  goal: ProgramGoal;
  experience: ProgramExperience;
  sessionMinutes: number; // 30..90
  injuries: string[];
  weakPoints: MuscleId[];
}

export interface ProgramDayExercise {
  exerciseId: string;
  sets: number;
  repRange: [number, number];
  targetRpe: number;
  noteAr?: string;
}

export interface ProgramDay {
  dayIndex: number;
  titleAr: string;
  focusAr: string;
  exercises: ProgramDayExercise[];
}

export interface TrainingProgramPlan {
  id: string;
  titleAr: string;
  splitAr: string;
  rationaleAr: string;
  disclaimerAr: string;
  medicalNoticeAr?: string;
  days: ProgramDay[];
  createdAt: string;
  source: 'rule_based' | 'gemini_validated';
}

export interface AggregateTrainingSummary {
  goal: ProgramGoal;
  daysPerWeek: number;
  experience: ProgramExperience;
  sessionMinutes: number;
  availableEquipment: EquipmentKind[];
  injuries: string[];
  weakPoints: MuscleId[];
  avgReadinessPct: number;
  fatiguedMuscles: Array<{ id: MuscleId; nameAr: string; readiness: number }>;
  weeklyEffectiveSets: Partial<Record<MuscleId, number>>;
}

const INJURY_EXCLUSIONS: Array<{
  keywords: RegExp;
  excludedExerciseIds: Set<string>;
}> = [
  {
    keywords: /back|spine|lumbar|ظهر|الظهر|ديسك|فقرات/i,
    excludedExerciseIds: new Set(['deadlift', 'barbell_row', 'rdl', 't_bar_row', 'back_extension']),
  },
  {
    keywords: /shoulder|rotator|كتف|الكتف/i,
    excludedExerciseIds: new Set(['upright_row', 'chest_dips', 'tricep_dips', 'arnold_press', 'ohp']),
  },
  {
    keywords: /knee|meniscus|acl|ركبة|الركبة/i,
    excludedExerciseIds: new Set(['squat', 'front_squat', 'bulgarian_split', 'lunges', 'goblet_squat']),
  },
  {
    keywords: /wrist|carpal|معصم|رسغ/i,
    excludedExerciseIds: new Set(['wrist_curl', 'barbell_curl', 'skull_crusher', 'pushups']),
  },
  {
    keywords: /elbow|مرفق|كوع/i,
    excludedExerciseIds: new Set(['skull_crusher', 'overhead_tricep', 'preacher_curl']),
  },
];

export function collectExcludedExerciseIds(injuries: string[]): Set<string> {
  const excluded = new Set<string>();
  for (const inj of injuries) {
    for (const rule of INJURY_EXCLUSIONS) {
      if (rule.keywords.test(inj)) {
        rule.excludedExerciseIds.forEach((id) => excluded.add(id));
      }
    }
  }
  return excluded;
}

export function buildAggregateTrainingSummary(params: {
  request: UserProgramRequest;
  recoveryMap: Record<MuscleId, MuscleRecoveryItem>;
  volumeMap: Record<MuscleId, MuscleVolumeItem>;
}): AggregateTrainingSummary {
  const readinessValues = ALL_MUSCLE_IDS.map((m) => params.recoveryMap[m]?.readiness ?? 100);
  const avgReadinessPct = Math.round(
    readinessValues.reduce((a, b) => a + b, 0) / Math.max(1, readinessValues.length)
  );
  const fatiguedMuscles = ALL_MUSCLE_IDS.map((m) => params.recoveryMap[m])
    .filter((item): item is MuscleRecoveryItem => Boolean(item) && item.readiness < 70)
    .sort((a, b) => a.readiness - b.readiness)
    .slice(0, 6)
    .map((item) => ({
      id: item.muscleId,
      nameAr: item.meta.nameAr,
      readiness: item.readiness,
    }));

  const weeklyEffectiveSets: Partial<Record<MuscleId, number>> = {};
  for (const m of ALL_MUSCLE_IDS) {
    const sets = params.volumeMap[m]?.effectiveSets ?? 0;
    if (sets > 0) weeklyEffectiveSets[m] = sets;
  }

  return {
    goal: params.request.goal,
    daysPerWeek: Math.min(6, Math.max(2, Math.round(params.request.daysPerWeek))),
    experience: params.request.experience,
    sessionMinutes: Math.min(90, Math.max(30, Math.round(params.request.sessionMinutes))),
    availableEquipment:
      params.request.availableEquipment.length > 0
        ? params.request.availableEquipment
        : ['bodyweight'],
    injuries: params.request.injuries,
    weakPoints: params.request.weakPoints,
    avgReadinessPct,
    fatiguedMuscles,
    weeklyEffectiveSets,
  };
}

interface DayBlueprint {
  titleAr: string;
  focusAr: string;
  targetMuscles: MuscleId[];
}

function getSplitBlueprints(daysPerWeek: number): DayBlueprint[] {
  const d = Math.min(6, Math.max(2, Math.round(daysPerWeek)));
  if (d === 2) {
    return [
      {
        titleAr: 'اليوم 1: كامل الجسم أ',
        focusAr: 'صدر · أرجل أمامية · ظهر · أكتاف',
        targetMuscles: [
          'pectoralis_major_sternal',
          'quadriceps',
          'latissimus_dorsi',
          'deltoid_anterior',
          'biceps_brachii',
          'rectus_abdominis',
        ],
      },
      {
        titleAr: 'اليوم 2: كامل الجسم ب',
        focusAr: 'أرجل خلفية · أرداف · سحب · ترايسبس',
        targetMuscles: [
          'hamstrings',
          'gluteus_maximus',
          'rhomboids',
          'deltoid_lateral',
          'triceps_lateral_medial',
          'transverse_abdominis',
        ],
      },
    ];
  }
  if (d === 3) {
    return [
      {
        titleAr: 'اليوم 1: دفع (صدر وأكتاف وترايسبس)',
        focusAr: 'صدر · كتف أمامي وجانبي · ترايسبس',
        targetMuscles: [
          'pectoralis_major_sternal',
          'pectoralis_major_clavicular',
          'deltoid_anterior',
          'deltoid_lateral',
          'triceps_lateral_medial',
        ],
      },
      {
        titleAr: 'اليوم 2: سحب (ظهر وكتف خلفي وبايسبس)',
        focusAr: 'مجنص · معينية · كتف خلفي · بايسبس',
        targetMuscles: [
          'latissimus_dorsi',
          'rhomboids',
          'deltoid_posterior',
          'biceps_brachii',
          'trapezius_upper',
        ],
      },
      {
        titleAr: 'اليوم 3: أرجل وجذع',
        focusAr: 'كوادز · خلفية · أرداف · سمانة · بطن',
        targetMuscles: [
          'quadriceps',
          'hamstrings',
          'gluteus_maximus',
          'gastrocnemius',
          'rectus_abdominis',
        ],
      },
    ];
  }
  if (d === 4) {
    return [
      {
        titleAr: 'اليوم 1: علوي (تركيز قوة)',
        focusAr: 'صدر · ظهر · كتف · ذراع',
        targetMuscles: [
          'pectoralis_major_sternal',
          'latissimus_dorsi',
          'deltoid_anterior',
          'rhomboids',
          'biceps_brachii',
        ],
      },
      {
        titleAr: 'اليوم 2: سفلي (كوادز وأرداف)',
        focusAr: 'كوادز · أرداف · سمانة · جذع',
        targetMuscles: [
          'quadriceps',
          'gluteus_maximus',
          'hamstrings',
          'gastrocnemius',
          'transverse_abdominis',
        ],
      },
      {
        titleAr: 'اليوم 3: علوي (تركيز ضخامة)',
        focusAr: 'صدر عالي · ظهر · كتف جانبي · ذراعين',
        targetMuscles: [
          'pectoralis_major_clavicular',
          'latissimus_dorsi',
          'deltoid_lateral',
          'deltoid_posterior',
          'triceps_long_head',
        ],
      },
      {
        titleAr: 'اليوم 4: سفلي وجذع',
        focusAr: 'هامسترينغ · أرداف · سمانة · بطن',
        targetMuscles: [
          'hamstrings',
          'gluteus_maximus',
          'quadriceps',
          'soleus',
          'obliques',
        ],
      },
    ];
  }
  if (d === 5) {
    return [
      {
        titleAr: 'اليوم 1: علوي كامل',
        focusAr: 'صدر · ظهر · أكتاف · ذراع',
        targetMuscles: [
          'pectoralis_major_sternal',
          'latissimus_dorsi',
          'deltoid_anterior',
          'biceps_brachii',
          'triceps_lateral_medial',
        ],
      },
      {
        titleAr: 'اليوم 2: سفلي متكامل',
        focusAr: 'كوادز · خلفية · سمانة',
        targetMuscles: ['quadriceps', 'hamstrings', 'gluteus_maximus', 'gastrocnemius'],
      },
      {
        titleAr: 'اليوم 3: دفع وتفاصيل الكتف',
        focusAr: 'صدر عالي · كتف جانبي · ترايسبس',
        targetMuscles: [
          'pectoralis_major_clavicular',
          'pectoralis_major_sternal',
          'deltoid_lateral',
          'triceps_long_head',
        ],
      },
      {
        titleAr: 'اليوم 4: سحب ووسط الظهر',
        focusAr: 'مجنص · معينية · كتف خلفي · بايسبس',
        targetMuscles: ['latissimus_dorsi', 'rhomboids', 'deltoid_posterior', 'brachialis'],
      },
      {
        titleAr: 'اليوم 5: أرجل وأرداف وجذع',
        focusAr: 'أرداف · كوادز · سمانة · بطن',
        targetMuscles: ['gluteus_maximus', 'quadriceps', 'hamstrings', 'rectus_abdominis', 'obliques'],
      },
    ];
  }
  // 6 days PPL x2
  return [
    {
      titleAr: 'اليوم 1: دفع أ',
      focusAr: 'صدر · كتف أمامي · ترايسبس',
      targetMuscles: ['pectoralis_major_sternal', 'deltoid_anterior', 'deltoid_lateral', 'triceps_lateral_medial'],
    },
    {
      titleAr: 'اليوم 2: سحب أ',
      focusAr: 'ظهر عريض · معينية · بايسبس',
      targetMuscles: ['latissimus_dorsi', 'rhomboids', 'deltoid_posterior', 'biceps_brachii'],
    },
    {
      titleAr: 'اليوم 3: أرجل أ',
      focusAr: 'كوادز · أرداف · سمانة',
      targetMuscles: ['quadriceps', 'gluteus_maximus', 'gastrocnemius', 'rectus_abdominis'],
    },
    {
      titleAr: 'اليوم 4: دفع ب',
      focusAr: 'صدر عالي · كتف جانبي · ترايسبس',
      targetMuscles: ['pectoralis_major_clavicular', 'pectoralis_major_sternal', 'deltoid_lateral', 'triceps_long_head'],
    },
    {
      titleAr: 'اليوم 5: سحب ب',
      focusAr: 'تجديف · ترابيس · كتف خلفي · بايسبس',
      targetMuscles: ['rhomboids', 'latissimus_dorsi', 'trapezius_upper', 'brachialis'],
    },
    {
      titleAr: 'اليوم 6: أرجل ب وجذع',
      focusAr: 'خلفية · أرداف · سمانة · خواصر',
      targetMuscles: ['hamstrings', 'gluteus_maximus', 'soleus', 'obliques'],
    },
  ];
}

export function generateRuleBasedProgram(req: UserProgramRequest): TrainingProgramPlan {
  const daysClamped = Math.min(6, Math.max(2, Math.round(req.daysPerWeek)));
  const eqSet = new Set<EquipmentKind>(
    req.availableEquipment.length > 0 ? req.availableEquipment : ['bodyweight']
  );
  const excluded = collectExcludedExerciseIds(req.injuries);
  const weakSet = new Set<MuscleId>(req.weakPoints);

  const pool = AZM_EXERCISE_LIBRARY_V2.filter(
    (ex) => eqSet.has(ex.equipment) && !excluded.has(ex.id)
  );
  // Guarantee at least bodyweight fallback if user chose strict combo with zero matches
  const safePool =
    pool.length >= 6
      ? pool
      : AZM_EXERCISE_LIBRARY_V2.filter(
          (ex) => (eqSet.has(ex.equipment) || ex.equipment === 'bodyweight') && !excluded.has(ex.id)
        );

  const maxPerSession = req.sessionMinutes <= 40 ? 4 : req.sessionMinutes <= 60 ? 5 : 6;
  const baseSets = req.experience === 'beginner' ? 3 : req.experience === 'intermediate' ? 3 : 4;
  const goalRpe = req.goal === 'strength' ? 8.5 : req.goal === 'hypertrophy' ? 8 : 7.5;

  const blueprints = getSplitBlueprints(daysClamped);
  const weeklyAccum: Record<MuscleId, number> = {} as Record<MuscleId, number>;
  for (const m of ALL_MUSCLE_IDS) weeklyAccum[m] = 0;

  const days: ProgramDay[] = blueprints.map((bp, idx) => {
    const picked: ProgramDayExercise[] = [];
    const usedIds = new Set<string>();

    // Prioritize weak points first if compatible, then day focus muscles
    const desiredTargets = Array.from(
      new Set<MuscleId>([...req.weakPoints.filter((w) => bp.targetMuscles.includes(w)), ...bp.targetMuscles])
    );

    for (const targetM of desiredTargets) {
      if (picked.length >= maxPerSession) break;
      const candidate =
        safePool.find(
          (ex) =>
            !usedIds.has(ex.id) &&
            ex.muscles[targetM] === 'primary'
        ) ??
        safePool.find(
          (ex) =>
            !usedIds.has(ex.id) &&
            Boolean(ex.muscles[targetM])
        );
      if (!candidate) continue;

      // Respect weekly ceiling strictly before adding
      let setsCount = weakSet.has(targetM) ? Math.min(4, baseSets + 1) : baseSets;
      const ceilingRoom = ALL_MUSCLE_IDS.reduce((minRoom, mId) => {
        const lvl = candidate.muscles[mId];
        if (!lvl) return minRoom;
        const w = ENGAGEMENT_WEIGHT[lvl];
        const room = Math.floor((MUSCLE_META_MAP[mId].weeklyCeilingSets - weeklyAccum[mId]) / w);
        return Math.min(minRoom, room);
      }, setsCount);

      setsCount = Math.max(2, Math.min(setsCount, Math.max(2, ceilingRoom)));

      // Check adding wouldn't breach ceiling
      const wouldBreach = (Object.entries(candidate.muscles) as Array<[MuscleId, EngagementLevel]>).some(
        ([mId, lvl]) => weeklyAccum[mId] + setsCount * ENGAGEMENT_WEIGHT[lvl] > MUSCLE_META_MAP[mId].weeklyCeilingSets + 2
      );
      if (wouldBreach && picked.length >= 2) continue;

      usedIds.add(candidate.id);
      const repRange: [number, number] =
        req.goal === 'strength'
          ? [Math.max(4, candidate.repRange[0] - 2), Math.max(6, candidate.repRange[1] - 3)]
          : candidate.repRange;

      picked.push({
        exerciseId: candidate.id,
        sets: setsCount,
        repRange,
        targetRpe: goalRpe,
      });

      for (const [mId, lvl] of Object.entries(candidate.muscles) as Array<[MuscleId, EngagementLevel]>) {
        weeklyAccum[mId] += setsCount * ENGAGEMENT_WEIGHT[lvl];
      }
    }

    // Ensure every day has at least 2 safe exercises
    if (picked.length < 2) {
      for (const fallbackEx of safePool) {
        if (picked.length >= 3) break;
        if (usedIds.has(fallbackEx.id)) continue;
        usedIds.add(fallbackEx.id);
        picked.push({
          exerciseId: fallbackEx.id,
          sets: 3,
          repRange: fallbackEx.repRange,
          targetRpe: goalRpe,
        });
      }
    }

    return {
      dayIndex: idx + 1,
      titleAr: bp.titleAr,
      focusAr: bp.focusAr,
      exercises: picked,
    };
  });

  const goalNameAr =
    req.goal === 'hypertrophy'
      ? 'تضخيم عضلي متوازن'
      : req.goal === 'strength'
        ? 'بناء القوة القصوى'
        : req.goal === 'recomp'
          ? 'تحسين التكوين الجسدي'
          : 'لياقة شاملة';

  return {
    id: `prog_rule_${Date.now().toString(36)}`,
    titleAr: `برنامج ${goalNameAr} (${daysClamped} أيام)`,
    splitAr: daysClamped <= 2 ? 'كامل الجسم' : daysClamped === 3 ? 'دفع / سحب / أرجل' : 'علوي / سفلي متوازن',
    rationaleAr:
      'تم توزيع الحجم الأسبوعي وفق حدود التعافي والعتبة المثلى لكل عضلة في المحرك الرياضي.',
    disclaimerAr: 'هذا المقترح للتوجيه الرياضي العام فقط وليست نصيحة طبية.',
    medicalNoticeAr:
      req.injuries.length > 0
        ? 'نظراً لوجود إصابات مسجّلة، تم استبعاد الحركات الضاغطة عليها ويُنصح باستشارة أخصائي علاج طبيعي أو طبيب رياضي قبل البدء.'
        : undefined,
    days,
    createdAt: new Date().toISOString(),
    source: 'rule_based',
  };
}

export interface ProgramValidationResult {
  valid: boolean;
  reasons: string[];
  program: TrainingProgramPlan;
  usedFallback: boolean;
}

export function validateTrainingProgram(
  candidate: unknown,
  req: UserProgramRequest,
  fallback: TrainingProgramPlan,
  customExercises: ExerciseV2[] = []
): ProgramValidationResult {
  const reasons: string[] = [];
  if (!candidate || typeof candidate !== 'object') {
    return {
      valid: false,
      reasons: ['البرنامج غير صالح بنيوياً'],
      program: fallback,
      usedFallback: true,
    };
  }

  const c = candidate as Partial<TrainingProgramPlan>;
  if (!Array.isArray(c.days) || c.days.length < 1 || c.days.length > 7) {
    reasons.push('عدد أيام التدريب خارج النطاق المسموح');
  }

  const validById = new Map<string, ExerciseV2>();
  AZM_EXERCISE_LIBRARY_V2.forEach((ex) => validById.set(ex.id, ex));
  customExercises.forEach((ex) => validById.set(ex.id, ex));

  const excluded = collectExcludedExerciseIds(req.injuries);
  const maxPerDay = Math.min(8, req.sessionMinutes <= 40 ? 6 : 8);
  const weeklySets: Record<MuscleId, number> = {} as Record<MuscleId, number>;
  for (const m of ALL_MUSCLE_IDS) weeklySets[m] = 0;

  if (Array.isArray(c.days)) {
    for (const day of c.days) {
      if (!day || !Array.isArray(day.exercises) || day.exercises.length === 0) {
        reasons.push('أحد أيام البرنامج فارغ');
        continue;
      }
      if (day.exercises.length > maxPerDay) {
        reasons.push(`تجاوز الحد الأقصى للتمارين في الحصة (${day.exercises.length} > ${maxPerDay})`);
      }
      for (const item of day.exercises) {
        if (!item || typeof item.exerciseId !== 'string') {
          reasons.push('معرّف تمرين مفقود');
          continue;
        }
        const ex = validById.get(item.exerciseId);
        if (!ex) {
          reasons.push(`تمرين غير موجود في المكتبة: ${item.exerciseId}`);
          continue;
        }
        if (excluded.has(ex.id)) {
          reasons.push(`تمرين مستبعد بسبب الإصابة: ${ex.nameAr}`);
          continue;
        }
        const sets = Number(item.sets);
        if (!Number.isFinite(sets) || sets < 1 || sets > 8) {
          reasons.push(`عدد جولات غير منطقي للتمرين ${ex.nameAr}`);
          continue;
        }
        for (const [mId, lvl] of Object.entries(ex.muscles) as Array<[MuscleId, EngagementLevel]>) {
          weeklySets[mId] += sets * ENGAGEMENT_WEIGHT[lvl];
        }
      }
    }
  }

  for (const m of ALL_MUSCLE_IDS) {
    if (weeklySets[m] > MUSCLE_META_MAP[m].weeklyCeilingSets + 4) {
      reasons.push(`تجاوز السقف الأسبوعي لعضلة ${MUSCLE_META_MAP[m].nameAr}`);
    }
  }

  if (reasons.length > 0) {
    return {
      valid: false,
      reasons,
      program: fallback,
      usedFallback: true,
    };
  }

  const normalized: TrainingProgramPlan = {
    id: typeof c.id === 'string' && c.id ? c.id : `prog_ai_${Date.now().toString(36)}`,
    titleAr: typeof c.titleAr === 'string' && c.titleAr.trim() ? c.titleAr.trim() : fallback.titleAr,
    splitAr: typeof c.splitAr === 'string' && c.splitAr.trim() ? c.splitAr.trim() : fallback.splitAr,
    rationaleAr:
      typeof c.rationaleAr === 'string' && c.rationaleAr.trim()
        ? c.rationaleAr.trim()
        : fallback.rationaleAr,
    disclaimerAr: 'هذا المقترح للتوجيه الرياضي العام فقط وليست نصيحة طبية.',
    medicalNoticeAr:
      req.injuries.length > 0
        ? 'نظراً لوجود إصابات مسجّلة، يُنصح بمراجعة مختص طبي قبل التطبيق.'
        : undefined,
    days: c.days!.map((d, idx) => ({
      dayIndex: idx + 1,
      titleAr: typeof d.titleAr === 'string' && d.titleAr.trim() ? d.titleAr : `اليوم ${idx + 1}`,
      focusAr: typeof d.focusAr === 'string' ? d.focusAr : '',
      exercises: d.exercises.map((exItem) => {
        const def = validById.get(exItem.exerciseId)!;
        const rMin = Array.isArray(exItem.repRange) ? Number(exItem.repRange[0]) || def.repRange[0] : def.repRange[0];
        const rMax = Array.isArray(exItem.repRange) ? Number(exItem.repRange[1]) || def.repRange[1] : def.repRange[1];
        return {
          exerciseId: exItem.exerciseId,
          sets: Math.min(8, Math.max(1, Math.round(Number(exItem.sets) || 3))),
          repRange: [Math.min(rMin, rMax), Math.max(rMin, rMax)],
          targetRpe: Math.min(10, Math.max(6, Number(exItem.targetRpe) || def.targetRpe)),
          noteAr: typeof exItem.noteAr === 'string' ? exItem.noteAr.slice(0, 140) : undefined,
        };
      }),
    })),
    createdAt: new Date().toISOString(),
    source: 'gemini_validated',
  };

  return {
    valid: true,
    reasons: [],
    program: normalized,
    usedFallback: false,
  };
}
