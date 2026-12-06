import { describe, expect, it } from 'vitest';
import {
  ALL_MUSCLE_IDS,
  type EquipmentKind,
  type MuscleId,
} from '../trainingScience';
import {
  generateRuleBasedProgram,
  validateTrainingProgram,
  type ProgramGoal,
  type ProgramExperience,
  type UserProgramRequest,
} from '../programGenerator';

describe('AI Training Program Generator & Validator', () => {
  it('generates and validates 20 diverse user configurations cleanly', () => {
    const goals: ProgramGoal[] = ['hypertrophy', 'strength', 'recomp', 'general'];
    const experiences: ProgramExperience[] = ['beginner', 'intermediate', 'advanced'];
    const equipmentSets: EquipmentKind[][] = [
      ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight'],
      ['dumbbell', 'bodyweight'],
      ['barbell', 'bodyweight'],
      ['cable', 'machine'],
      ['bodyweight'],
    ];
    const injuriesList: string[][] = [[], ['lower_back'], ['knee'], ['shoulder'], ['wrist']];

    let count = 0;
    for (let i = 0; i < 20; i += 1) {
      const req: UserProgramRequest = {
        daysPerWeek: (i % 5) + 2, // 2..6
        availableEquipment: equipmentSets[i % equipmentSets.length],
        goal: goals[i % goals.length],
        experience: experiences[i % experiences.length],
        sessionMinutes: i % 2 === 0 ? 45 : 70,
        injuries: injuriesList[i % injuriesList.length],
        weakPoints: [ALL_MUSCLE_IDS[i % ALL_MUSCLE_IDS.length] as MuscleId],
      };
      const prog = generateRuleBasedProgram(req);
      const check = validateTrainingProgram(prog, req, prog);
      expect(check.valid).toBe(true);
      expect(check.usedFallback).toBe(false);
      expect(check.program.days.length).toBe(req.daysPerWeek);
      expect(check.program.disclaimerAr).toContain('ليست نصيحة طبية');
      count += 1;
    }
    expect(count).toBe(20);
  });

  it('rejects broken AI output (unknown exercise id, excessive volume, injury conflict) and falls back cleanly', () => {
    const req: UserProgramRequest = {
      daysPerWeek: 3,
      availableEquipment: ['barbell', 'dumbbell', 'bodyweight'],
      goal: 'hypertrophy',
      experience: 'intermediate',
      sessionMinutes: 60,
      injuries: ['lower_back'],
      weakPoints: ['pectoralis_major_sternal'],
    };
    const fallback = generateRuleBasedProgram(req);

    const brokenAiOutput = {
      titleAr: 'برنامج وهمي',
      splitAr: 'غير صالح',
      rationaleAr: 'اختبار',
      days: [
        {
          dayIndex: 1,
          titleAr: 'اليوم 1',
          focusAr: 'صدر',
          exercises: [
            { exerciseId: 'non_existent_magic_lift', sets: 4, repRange: [8, 12], targetRpe: 8 },
            { exerciseId: 'deadlift', sets: 4, repRange: [5, 8], targetRpe: 9 }, // injury violation!
          ],
        },
      ],
    };

    const validated = validateTrainingProgram(brokenAiOutput, req, fallback);
    expect(validated.valid).toBe(false);
    expect(validated.usedFallback).toBe(true);
    expect(validated.reasons.length).toBeGreaterThanOrEqual(2);
    expect(validated.program.id).toBe(fallback.id);
    expect(validated.program.source).toBe('rule_based');
  });
});
