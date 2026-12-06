import { inferMuscleFromExerciseName } from '../engine/bodyEngine';
import type { MuscleGroupId, WorkoutLog, WorkoutSplitId } from '../types/mizan';
import { authFetch } from './apiClient';

export const LYFTA_MCP_URL = 'https://api.lyftadev.com/v2/mcp';
const LYFTA_TOKEN_STORAGE_KEY = 'mizan:v1:lyfta_mcp_token';

export type LyftaMcpMode = 'recommend_workout' | 'sync_workouts' | 'ask_coach';

export interface LyftaRawWorkout {
  createdAt?: string;
  split?: string;
  exercises?: Array<{
    name: string;
    sets?: number;
    reps?: number;
    weightKg?: number;
  }>;
}

export interface LyftaMcpResponse {
  serverUrl: string;
  model: string;
  output: string;
  steps: Array<{ type: string; detail: string }>;
  workouts: WorkoutLog[];
}

export function loadLyftaToken(): string {
  try {
    return window.localStorage.getItem(LYFTA_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLyftaToken(token: string): void {
  try {
    const trimmed = token.trim();
    if (trimmed) {
      window.localStorage.setItem(LYFTA_TOKEN_STORAGE_KEY, trimmed);
    } else {
      window.localStorage.removeItem(LYFTA_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

function normalizeSplit(raw?: string): WorkoutSplitId {
  if (raw === 'push' || raw === 'pull' || raw === 'legs' || raw === 'full_body') {
    return raw;
  }
  return 'custom';
}

export function mapLyftaWorkoutsToLogs(rawList: LyftaRawWorkout[]): WorkoutLog[] {
  return rawList
    .filter((w) => Array.isArray(w.exercises) && w.exercises.length > 0)
    .map((w, idx) => {
      const exercises = (w.exercises ?? []).map((ex) => ({
        name: ex.name || 'Exercise',
        sets: Math.max(1, Number(ex.sets) || 3),
        reps: Math.max(1, Number(ex.reps) || 10),
        weightKg: Number(ex.weightKg) || 0,
      }));
      const muscleSet = new Set<MuscleGroupId>();
      for (const ex of exercises) {
        muscleSet.add(inferMuscleFromExerciseName(ex.name));
      }
      const muscles = Array.from(muscleSet);
      return {
        id: `lyfta_mcp_${Date.now()}_${idx}`,
        createdAt: w.createdAt || new Date().toISOString(),
        split: normalizeSplit(w.split),
        muscles: muscles.length > 0 ? muscles : ['chest'],
        rating: 'full' as const,
        source: 'csv' as const,
        exercises,
        pointsAwarded: 35,
      };
    });
}

export async function runLyftaMcp(params: {
  mode: LyftaMcpMode;
  prompt?: string;
  authToken?: string;
  recoverySummary?: string;
}): Promise<LyftaMcpResponse> {
  const res = await authFetch('/api/fitness/lyfta-mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: params.mode,
      prompt: params.prompt,
      authToken: params.authToken,
      recoverySummary: params.recoverySummary,
    }),
  });

  const data = (await res.json()) as {
    serverUrl?: string;
    model?: string;
    output?: string;
    steps?: Array<{ type: string; detail: string }>;
    workouts?: LyftaRawWorkout[];
    error?: string;
  };

  if (!res.ok) {
    throw new Error(data.error || 'تعذر الاتصال بخادم Lyfta MCP.');
  }

  return {
    serverUrl: data.serverUrl || LYFTA_MCP_URL,
    model: data.model || 'gemini-3.1-flash-lite',
    output: data.output || '',
    steps: data.steps || [],
    workouts: mapLyftaWorkoutsToLogs(data.workouts || []),
  };
}
