# AZM + MIZAN: Smart Training, Real 3D Anatomy & Full Data Sync

This plan covers your request: an animated 3D demonstration of every exercise, RPE and progressive overload, deload and program suggestions with AI, a real 3D anatomy showing engagement levels and recovery, and MIZAN receiving all of AZM's data. It is written so that each phase can be handed to AI Studio on its own.

---

## 0. Honest starting point (from the repo you uploaded)

| Area | What exists today | Gap to your goal |
|---|---|---|
| Exercise library | 60 exercises, each with **one** of 6 coarse groups (`chest`, `back`, `shoulders`, `arms`, `legs`, `core`) | No per-muscle detail. "Secondary muscles" come from a `switch` on the primary group, not from real per-exercise data. |
| 3D body | `humanAnatomyGlb.ts` **builds a simple body in code**. There is no real anatomical model file in the repo. | A "real" anatomy needs a modeled, muscle-separated asset. Code cannot produce one. |
| Animation | 8 motion types (`push_horizontal`, `squat`, `hinge`, …) chosen by regex on the exercise name | Coarse, and no hands-on-bar or equipment. |
| RPE / overload / deload | None | Built in this delivery as a tested engine (section 1). |
| MIZAN ← AZM | A verified handoff of recent sessions (8 KB link, 64 KB clipboard) | A link cannot carry "everything". Section 6 explains the proper route. |

**Two things I cannot create from here, and you must decide:**
1. **The 3D anatomy model** (muscle-separated body) and **animation quality.** They are art assets. I define the contract they must meet (sections 2 and 3). Matching Lyfta's polish for every exercise means hand-authored animation, which is a production cost. The plan gets to roughly 80–90% visual coverage with movement templates, and leaves a slot for hand-made clips later.
2. **Muscle-engagement data for every exercise.** Which muscles each exercise works, and how much, should be reviewed by someone who knows the sports-science literature. AI can draft the table, but a person must check it.

---

## 1. Training science engine (DELIVERED and tested)

`trainingScience.ts` (25 passing tests in `test.ts`). It is pure TypeScript with no browser code, so AZM and MIZAN can share it.

- **28 muscles** with Arabic and English names and a size class (large / medium / small).
- **Engagement levels** per exercise: `primary` (counts 1.0), `secondary` (0.5), `stabilizer` (0.2).
- **RPE and 1RM:** `estimate1RM(weight, reps, rpe)` uses reps in reserve (RPE 10 = 0 left). `loadForReps` goes the other way. Low-confidence sets (more than 12 effective reps) are excluded from trends.
- **Progressive overload:** `suggestNextTarget` uses double progression. It adds load when every set reaches the top of the rep range at or below the target RPE, adds a rep when there is room, holds when slightly too hard, and reduces about 5% when far too hard.
- **Recovery per muscle:** fatigue accumulates from hard sets (harder RPE and failure sets cost more) and decays with a half-life of 30 h (large), 24 h (medium) or 18 h (small). Output is readiness 0–100, a color band, and hours until 85% ready. MIZAN can pass a `recoveryModifier` (0.8–1.4) so poor sleep or low clarity slows recovery.
- **Weekly volume** per muscle, weighted by engagement.
- **Deload detection:** a score from five signals (strength stalled on two or more lifts, RPE drift up, volume above the ceiling two weeks running, low MIZAN readiness, weeks since the last deload). A score of 4 or more recommends a deload: 1 week, 50% volume, 90% intensity, RPE capped at 7.

Recovery colors keep the calm palette: ready `#2DD4BF`, recovering `#E5B869`, fatigued `#F59E0B`, very fatigued `#C2410C` (no alarm red).

**UI to build on top (Phase 1):** an RPE picker on every set row (6 to 10 in half steps, optional), "next time" targets shown on each exercise, weekly volume bars per muscle, an e1RM trend, and a deload banner that explains its reasons in Arabic.

---

## 2. Real 3D anatomy viewer

### Asset contract (what the model must be)
- Format: **GLB**, compressed (meshopt or Draco), **at most 6 MB**, **at most about 150k triangles**, so a mid-range phone stays at 60 fps.
- One skeleton using standard humanoid bone names so animations retarget.
- **Every muscle in the taxonomy is a separately named mesh:** `muscle__<id>` (for example `muscle__pec_sternal`, `muscle__lats`). Left and right may be merged or suffixed `__L` / `__R`.
- Optional layers: a skin/silhouette mesh, superficial muscles, and deep muscles (for an "x-ray" toggle).

### Where to get it (your decision)
| Option | Cost | Notes |
|---|---|---|
| **A. Buy a licensed model** with separated muscles (Sketchfab, CGTrader, TurboSquid) | roughly $30–150 | Fastest. Check that the license allows use in a distributed app. |
| **B. Commission an artist** with the contract above | varies | Best fit and polish. |
| **C. Open anatomy data** (Z-Anatomy, BodyParts3D) | free | Share-alike licenses (CC BY-SA), so attribution and share-alike apply to the model. Needs Blender work to group into the 28 muscles and reduce triangles. |

Do not scrape or reuse Lyfta's assets. They are copyrighted.

### Renderer and behavior
- Use **three.js** with `GLTFLoader` for the 3D view. It colors individual meshes easily and AI Studio handles it well. This replaces the current Filament path. Keep the 2D SVG body map as the automatic fallback (no WebGL2, context loss, or low-power mode).
- **Two modes, never mixed in one fill:**
  1. **Engagement mode** for the selected exercise: primary = strong fill plus bright outline, secondary = medium fill, stabilizer = faint fill. The `ENGAGEMENT_WEIGHT` values (1 / 0.5 / 0.2) drive the intensity.
  2. **Recovery mode** for the whole body: each muscle is filled with its recovery band color from the engine, optionally with the percentage label.
  The same teal means "primary" in one mode and "ready" in the other, so the legend must change with the mode and the mode name must always be visible.
- Orbit with one finger, pinch to zoom, double-tap to reset, **auto-rotate to the front or back** so the primary muscle faces the camera. A layer slider goes skin → superficial → deep.
- Tap a muscle to open a bottom sheet: Arabic and English name, engagement level in this exercise, readiness %, hours to ready, sets this week.
- `prefers-reduced-motion`: no auto-rotate or animation loops.

---

## 3. 3D exercise animation

- **Movement templates** (about 20): squat, hinge, horizontal press, incline press, vertical press, horizontal row, vertical pull, curl, triceps extension, lateral raise, fly, lunge, hip thrust, calf raise, crunch, plank, carry, and so on.
- Each exercise stores a template plus parameters: stance width, grip, range of motion, tempo (for example 2-1-2), and equipment.
- The rig is driven by joint-angle curves (hips, knees, ankles, spine, shoulders, elbows, wrists) with simple IK so hands stay on the bar and feet on the floor.
- **Equipment props:** barbell, dumbbells, cable and a generic machine silhouette. Machine-specific motion will look generic.
- The animation drives the muscle highlight: the primary muscle pulses at the contracting phase.
- A `clipId` field lets an artist replace any template with a hand-authored clip later, with no code change.
- **Acceptance:** every exercise in the library resolves to a template or a clip. An unmapped exercise shows its static start and end pose plus the muscle highlight, never an empty viewport.

### Exercise schema v2 (replaces the 6-group `muscle` field)
```ts
interface ExerciseV2 {
  id: string; nameAr: string; nameEn: string;
  equipment: 'barbell'|'dumbbell'|'machine'|'cable'|'bodyweight';
  muscles: Partial<Record<MuscleId, 'primary'|'secondary'|'stabilizer'>>; // reviewed data
  template: MovementTemplateId; params: { stance?: 'narrow'|'normal'|'wide'; grip?: string; romCm?: number; tempo?: string };
  clipId?: string;
  repRange: [number, number]; incrementKg: number; targetRpe: number;
}
```
Library growth: AZM has 60 exercises today. Lyfta-scale (1,000+) is a data-authoring job and should happen in batches that a person reviews.

---

## 4. RPE, overload and deload in the app

- **Logging:** each set has an optional RPE. If it is missing, the engine assumes 8 and marks the e1RM as medium confidence.
- **Before a session:** show "last time → today" per exercise using `suggestNextTarget`, with one short Arabic reason ("زِد الوزن", "أضف تكراراً", "كرّر نفس الوزن", "خفّف قليلاً").
- **After a session:** update weekly volume bars and recovery colors.
- **Deload:** when `detectDeload` recommends, show a banner with the reasons and a one-tap plan (1 week, 50% volume, 90% load, RPE 7 cap). The user can accept or dismiss. A dismissed banner stays quiet for 7 days.
- MIZAN supplies `mizanReadinessLast5Days` and `recoveryModifier` from sleep, clarity and stress.

---

## 5. AI program suggestions (MIZAN)

Never let the model free-write a program. The pipeline is:
1. **Rule-based generator** builds candidates from days per week, equipment, goal, experience, session length, injuries and weak points, using the volume ranges from the engine.
2. **Gemini picks and personalizes** inside a strict JSON schema that may reference **only exercise ids from the library**, and writes the Arabic explanation.
3. **Validator** rejects the answer if an id does not exist, weekly volume per muscle is outside the allowed range, a session has too many exercises, or an excluded (injury) movement appears. On rejection, the rule-based candidate is shown instead.
4. **Privacy:** the AI receives aggregates only (weekly sets per muscle, e1RM trends, readiness averages), never raw notes or photos. Ask for consent the first time.
5. A visible note: "ليست نصيحة طبية"; an injury report suggests seeing a professional.

---

## 6. MIZAN gets all AZM data

**The limit:** a link or clipboard token can only carry a few sessions. "All info" needs a different route. AZM and MIZAN are separate apps with separate storage, so there are three real options:

| Route | Works for | Notes |
|---|---|---|
| **A. One shared store** (recommended): put the shared engine and exercise library in one package, and let MIZAN's Body Lab use the same data model. AZM remains as a lighter standalone built from the same package. | Both distributions | No sync gap at all. The 3D anatomy and recovery live in one place. |
| **B. Backup file v3** (JSON): full export from AZM, validated import in MIZAN with a preview and merge by id | Offline, local APK | User-driven, but complete. |
| **C. Cloud sync** (Firestore) | Signed-in PWA/TWA users | Automatic. Not available in the local APK (no Google sign-in there). |

Keep the verified handoff link only for "send this one session now".

**Dataset to carry (schema v3):** all workouts with every set (weight, reps, RPE, type, done, rest, notes), custom exercises, programs and templates, bodyweight and measurements, PR and e1RM history, deload history, unit and preferences. **Recovery is not synced. It is recomputed** from the sessions on each side, so it never disagrees.

**Rules:** the same validation as the handoff (size caps, schema, `__proto__` check, replay check by id, confirmation with counts before writing). Merge by id so repeated imports never duplicate. Show "last sync" with counts.

---

## 7. Phases and acceptance

| Phase | Deliverable | Acceptance |
|---|---|---|
| **1. Science in the UI** | RPE picker, next-session targets, volume bars, deload banner, e1RM trend | Engine tests still pass. An RPE 10 vs RPE 8 set shows different e1RM. A stalled-and-drifting history shows the deload banner. |
| **2. Exercise data v2** | `ExerciseV2` for all 60 current exercises with reviewed muscle levels | Every exercise has at least one primary muscle and valid ids. A human has reviewed the table. |
| **3. 3D anatomy viewer** | Needs the model asset. Engagement mode, recovery mode, layers, tap-for-detail, 2D fallback | 60 fps on your phone. Both modes color the right meshes. Fallback works with WebGL2 disabled. |
| **4. Animation templates** | About 20 templates plus equipment props, muscle pulse | 100% of exercises resolve to a template or clip. |
| **5. AI programs** | Generator, schema, validator, explanation, consent | 20 generated programs all pass the validator. Invalid model output falls back cleanly. |
| **6. Full sync** | Backup v3 import/export plus the shared store | A 2,000-set history imports once, never twice, with a preview. |

**Decisions needed from you:**
1. Which model source for the anatomy: A (buy), B (commission) or C (open data)?
2. One shared store (route A in section 6) or two separate apps with file and cloud sync?
3. How many exercises do you want at launch: the current 60, or about 200?

---

## 8. Prompt for AI Studio: Phase 1 (paste after adding `trainingScience.ts`)

```
Add the attached file src/engine/trainingScience.ts (pure TypeScript, already tested; do not modify its logic) to BOTH MIZAN and AZM (shared copy or a shared package).

In AZM:
1. Add an optional RPE picker (6, 6.5 ... 10) to each set row. Keep 44px touch targets and RTL. Store `rpe` on the set. Do not change how sets are saved: only checked sets count.
2. Under each exercise in the active workout, show a "next time" target from suggestNextTarget() using the last session's sets, the exercise's repRange, targetRpe (default 8) and incrementKg (default 2.5). Show one short Arabic reason per reason code.
3. After finishing a workout, show weekly volume per muscle (weeklyVolume) as horizontal bars.
4. Show a deload banner when detectDeload().recommend is true, listing the reasons in Arabic, with Accept (apply the 1-week plan) and Dismiss (hide for 7 days).

In MIZAN Body Lab:
5. Compute muscleRecovery() from the stored workouts and show each muscle's readiness % and band color list, using RECOVERY_COLORS. Pass recoveryModifier from the sleep/clarity data MIZAN already has (default 1).

Constraints: weights stay in kg internally; use localDateKey() not UTC day keys; no new dependencies; keep the existing Obsidian theme; reduced-motion respected. Write Vitest tests for any new helper you add.
```
