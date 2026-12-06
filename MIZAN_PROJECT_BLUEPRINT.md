# مِيزَان (MIZAN) & منظومة مِيزَان — Ultra Project Blueprint

> **Generated:** 2026-12-06  
> **Repository:** `https://github.com/hammoudalouai-oss/MIZAN.git` (`main`)  
> **Ecosystem Family:** **مِيزَان (MIZAN)** · **عَزْم (AZM)** · **بَيَان (BAYAN)** · **إِتْقَان (ITQAN)**

---

## 1. Founder Intentions, Style & Core Philosophy

- **Core Identity:** An **Arabic-first (`dir="rtl"`), calm, anti-guilt Personal Life OS** built around clarity, balance, and consistency—never manipulative dark patterns, harsh red alarms, or noisy clutter.
- **AI-Essential, Manual-Optional:** The AI Command Center sits directly on the `Today` home screen (`TodayView.tsx`), allowing the user to run the entire app via natural Arabic commands (log prayers, sleep, water, expenses, workouts, start focus, navigate), while preserving crisp 1–2 tap manual controls everywhere.
- **Hub-and-Spoke Ecosystem:**
  - **مِيزَان (`MIZAN` — `app.mizan.os`, `mizan://`)**: Central Life OS Hub (Clarity Mirror, Spirit/Prayer, Focus GPS, Insights, Shield, Finance/Wishlist, Body Recovery, AI Studio).
  - **عَزْم (`AZM` — `app.mizan.azm`, `mizanazm://`)**: Standalone offline-first Gym & Strength app (`apps/azm/`) inspired by **GymMane**, **Lyfta**, and **OpenLyfta**, linked to MIZAN via native Android deep links (`mizan://ingest?event=...`) and clipboard fallback.
  - **بَيَان (`BAYAN` — `app.mizan.bayan`, `mizanbayan://`)**: *Planned* standalone Quran, Books & Adhkar app.
  - **إِتْقَان (`ITQAN` — `app.mizan.itqan`, `mizanitqan://`)**: *Planned* simple, fast Task Manager app.
- **Ethical Hybrid Design:** Every psychological, retention, UX, and motion pattern is implemented transparently to serve the user’s real goals—never fake scarcity, guilt-tripping, or paywall traps.

---

## 2. Design System & Exact Visual Parameters

### Color Palette (`@theme` in `src/index.css` & `apps/azm/src/index.css`)
| Token | Hex | Role |
| :--- | :--- | :--- |
| `--color-obsidian-deep` | `#06090D` / `#070A0E` | Primary app canvas & Android navigation bar |
| `--color-obsidian` | `#0B0F14` | Card inner surface & Android status bar |
| `--color-surface` | `#131A22` | Elevated inputs, buttons, and panels |
| `--color-recovery-teal` | `#2DD4BF` | **Exclusive primary CTA accent** (Von Restorff), Ready/Primary muscles, high clarity |
| `--color-clarity-gold` | `#E5B869` | Secondary highlights, points, streaks, Secondary muscles, warm accents |
| `--color-deep-ocean` | `#0F766E` | Calm momentum/radar accents |
| `--color-fog-slate` | `#64748B` / `#94A3B8` | Secondary metadata & quiet dividers |
| Text Primary | `#F1F5F9` / `#F8FAFC` | Crisp high-contrast Arabic & numeric (`tabular-nums`) typography |

### Typography & Layout
- **Font Family:** `"IBM Plex Sans Arabic", system-ui, -apple-system, sans-serif` (weights `300, 400, 500, 600, 700`).
- **Direction & Viewport:** `lang="ar" dir="rtl"`, mobile shell capped at `max-w-[430px]`, safe-area padding (`.pt-safe`, `.pb-safe`).
- **Obsidian Liquid Glass Classes:**
  - `.mizan-card` — Subtle top catchlight + dark gradient surface (`rgba(15, 22, 31, 0.86)`)
  - `.liquid-glass` / `.liquid-glass-elevated` — Multi-layered optical blur (`backdrop-filter: blur(26px–30px) saturate(185%–195%)`)
  - `.liquid-glass-dock` — Floating bottom navigation dock
  - `.liquid-glass-pill` / `.liquid-glass-active` / `.liquid-glass-btn` / `.liquid-glass-header`
  - `.liquid-orb` — Slow `16s` floating ambient radial orbs (`#2DD4BF/10`, `#E5B869/10`)

### Motion & Spatial Consistency Parameters (`motion/react`)
- **Duration:** `200ms–280ms` (fast, purposeful, zero decorative lag).
- **Easings:** `[0.16, 1, 0.3, 1]` (snappy deceleration), `[0.22, 1, 0.36, 1]` (card-to-page morphs), `[0.2, 0.8, 0.2, 1]` (drawer/form origin).
- **Sense of Place Rules:**
  1. Shared `<LayoutGroup>` + `layoutId` card-to-page morphs (`TodayView` Focus tile → `FocusGpsView`, `MoreView` hub cards → sticky drill-down header, `AZM` routines & exercise rows).
  2. Symmetric reverse animations on Back/Close.
  3. Origin-anchored menus/drawers (`transformOrigin: 'top left'` / `'top right'` for RTL, `WaveBreakerOverlay` radial morph, `SmartSave` popover).
  4. Directional horizontal tab transitions (`TAB_ORDER` `x: dir * -16 → 0`) + gliding active nav pills (`layoutId`).

---

## 3. Unified Tech Stack

- **Frontend:** React `19.0.1`, TypeScript, Vite (`vite build`), Tailwind CSS v4 (`@tailwindcss/vite`), `motion` (`motion/react`), `lucide-react`, `recharts`, `canvas-confetti`.
- **Backend (`server.ts`):** Node.js + Express (`tsx server.ts`), `@google/genai`, Gemini Interactions API, built-in MCP server (`GET/POST /mcp`), remote MCP proxy (`POST /api/ai/mcp-run`), and Lyfta MCP endpoint (`POST /api/fitness/lyfta-mcp` → `https://api.lyftadev.com/v2/mcp`).
- **Cloud & Auth:** Firebase Auth (Google Sign-In) + Firestore sync (`src/services/firebaseService.ts`), offline-first `localStorage` persistence.
- **3D Engine:** **Google Filament** (`filament@1.53.4`, `filament.js` + `filament.wasm`) with procedural glTF 2.0 binary (`.glb`) anatomical human mesh & keyframe animation builder (`humanAnatomyGlb.ts` + `FilamentAnatomy3D.tsx`).
- **Mobile (Android):** Native WebView shell for MIZAN (`app.mizan.os`, `android/`) and Capacitor Android (`@capacitor/core` + `@capacitor/android`) for **عَزْم (AZM)** (`app.mizan.azm`, `apps/azm/android/`).

---

## 4. All Prompts, Frameworks & Improvements Applied

1. **AI-Essential Home Control:** Placed the AI Command Bar on `TodayView.tsx` (`runTodayAiCommand`) so natural Arabic prompts execute actions across Prayer, Health, Focus, Finance, and Navigation.
2. **Duolingo-Inspired Hybrid Retention (`src/core/churn/`):**
   - `tomorrow_prob` logistic regression model (`previous_record_date`, streak, sessions, incorrect challenges, crash flag, last active).
   - Open-source tracking (`notification`, `widget`, `shortcut`, `launcher`, `deep_link`).
   - Android `WifiReminderJobService` (hashed `SHA-256(gateway + dns + bssid)` home network detection, ringer mode tracking, opt-in privacy).
   - Notification pitch rotation (`friend_streak`, `streak_freeze`, `streak_extended`, `leaderboard`, `progress_loss`).
3. **Candy Crush-Inspired `goalProximityEngine`:**
   - Calculates `0.0–1.0` goal proximity vs `expectedProgressPerAction` (remote config `/api/config/goal-proximity`).
   - Dynamic help (`MakeEasierAction` / `MakeHarderAction`) + **Smart Save** offer (`buildSmartSaveOffer`) in Focus & AZM.
4. **Codebase Anti-Pattern & 20-Point Security Audit:**
   - Removed legacy fallbacks/polling bloat; enforced `server/security.ts` (SSRF protection, rate limiting, CSV formula-injection guard `^[=+\-@]`, strict input bounds).
5. **10 Ethical Behavioral Psychology Features (`#1–#10`):**
   - `#1` Living Clarity Companion, `#2` Ethical Fresh-Start Banner, `#3` Co-Created Blueprint, `#4` Effort-Time & Cooling Reframe, `#5` Value-First Correlation & Safe Share Card, `#6` Sunk Cost Investment Bank, `#7` Real Attention Scarcity Budget, `#8` Honest Effort Decoy Selector (`15m / 50m / 90m`), `#9` Personal Mastery Status Tiers (`مبتدئ هادئ` → `راسخ`), `#10` Ethical Time-Window Opportunity (`progressPercent >= 70`).
6. **10 Hybrid UX Laws:**
   - Hick’s Law (2 contextual AI chips), Fitts’s Law (bottom thumb-zone verification sheet & `min-h-[52px]` CTAs), Jakob’s Law (standard `BottomNav`), Miller’s Law, Peak-End Rule, Doherty Threshold (instant `Loader2` + shimmer `<0.4s`), Tesler’s Law, Aesthetic-Usability, Von Restorff (`#2DD4BF` exclusive primary CTA), Goal-Gradient.
7. **3 Spatial Consistency & Motion Rules:**
   - Applied across both MIZAN and AZM (`LayoutGroup`, `layoutId`, directional tabs, origin-anchored drawers/overlays).
8. **GymMane + Lyfta + OpenLyfta + Google Filament 3D (`عَزْم / AZM`):**
   - **GymMane:** 100% offline-first, 60-exercise library + custom exercises, front/back anatomical body map, set types (`working`, `warmup`, `dropset`, `failure`), supersets, PR detection, 1RM & Barbell Plate calculators, body measurements, CSV import/export, JSON backup.
   - **Lyfta:** Mobile-first Start Workout Hub vs Active Session (`-2.5/+2.5 kg` & `-1/+1 rep` touch steppers), slow-motion `1x / 0.5x` & pause controls, plus `POST /api/fitness/lyfta-mcp` in `server.ts`.
   - **OpenLyfta:** High-res PNG Workout Share-Card generator (`WorkoutShareCard.tsx`), Telegram/WhatsApp summary formatter, and global `kg ↔ lbs` unit toggle.
   - **Google Filament 3D:** Real-time WebGL2/WASM PBR renderer (`engine.execute()`, 3-band SH Studio `IndirectLight`, articulated shoulder/elbow/hip/knee `.glb` animation, Essential `#2DD4BF` vs Secondary `#E5B869` muscle highlighting, 360° touch orbit).

---

## 5. Exact Current State & Verification

| Component | Path | Status |
| :--- | :--- | :--- |
| **MIZAN Core App** | `src/` (`app.mizan.os`) | `vitest run`: **15/15** passed · `tsc --noEmit`: **0 errors** |
| **MIZAN Ecosystem Bridge** | `src/ecosystem/mizanBridge.ts` + `MainActivity.java` | Native `mizan://ingest` & `mizanazm://open` deep-link intent bridge active |
| **AZM Fitness App** | `apps/azm/` (`app.mizan.azm`) | `tsc --noEmit`: **0 errors** · `vite build` & `cap copy android`: **passing** |
| **Filament 3D Engine** | `src/components/filament/` & `apps/azm/src/components/filament/` | `filament.js` + `filament.wasm` bundled in both `public/` roots |
| **Android APKs** | `mizan-debug.apk` & `azm-debug.apk` | Both built (`BUILD SUCCESSFUL`) and verified installed on Android (`app.mizan.os`, `app.mizan.azm`) |
