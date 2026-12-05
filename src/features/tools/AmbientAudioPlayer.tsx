import React, { useEffect, useRef, useState } from 'react';
import { Play, Square, Volume2 } from 'lucide-react';
import { hapticsService } from '../../services/hapticsService';

export type SoundscapeMode = 'white_noise' | 'rain' | 'night_breeze';

const SOUNDSCAPE_MODES: Array<{
  id: SoundscapeMode;
  label: string;
  subtitle: string;
}> = [
  { id: 'white_noise', label: 'ضوضاء ناعمة', subtitle: 'تغطية تشتت المحيط' },
  { id: 'rain', label: 'مطر هادئ', subtitle: 'إيقاع قطرات متزن' },
  { id: 'night_breeze', label: 'نسيم ليلي', subtitle: 'هدوء عميق للنوم' },
];

export const AmbientAudioPlayer: React.FC = () => {
  const [mode, setMode] = useState<SoundscapeMode>('rain');
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(40);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const cleanupNodesRef = useRef<(() => void) | null>(null);

  const stopAudio = () => {
    try {
      cleanupNodesRef.current?.();
    } catch {
      // ignore cleanup errors
    }
    cleanupNodesRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => undefined);
    }
    audioCtxRef.current = null;
    masterGainRef.current = null;
    setPlaying(false);
  };

  const startAudio = (selectedMode: SoundscapeMode, targetVolume: number) => {
    stopAudio();
    setErrorMsg(null);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        setErrorMsg('المتصفح لا يدعم توليد الصوت المحلي.');
        return;
      }

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(
        Math.max(0.01, (targetVolume / 100) * 0.45),
        ctx.currentTime
      );
      masterGain.connect(ctx.destination);
      masterGainRef.current = masterGain;

      // Generate 3-second seamless noise buffer
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);

      // Pink-ish noise smoothing for warmer sound across all presets
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
      }

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const filter = ctx.createBiquadFilter();
      let lfo: OscillatorNode | null = null;
      let lfoGain: GainNode | null = null;

      if (selectedMode === 'white_noise') {
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1650, ctx.currentTime);
        filter.Q.setValueAtTime(0.5, ctx.currentTime);
        noiseSource.connect(filter);
        filter.connect(masterGain);
      } else if (selectedMode === 'rain') {
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(920, ctx.currentTime);
        filter.Q.setValueAtTime(0.65, ctx.currentTime);

        const highShelf = ctx.createBiquadFilter();
        highShelf.type = 'lowpass';
        highShelf.frequency.setValueAtTime(2400, ctx.currentTime);

        lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.28, ctx.currentTime);
        lfoGain = ctx.createGain();
        lfoGain.gain.setValueAtTime(180, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();

        noiseSource.connect(filter);
        filter.connect(highShelf);
        highShelf.connect(masterGain);
      } else {
        // night_breeze
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(380, ctx.currentTime);
        filter.Q.setValueAtTime(1.1, ctx.currentTime);

        lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.14, ctx.currentTime);
        lfoGain = ctx.createGain();
        lfoGain.gain.setValueAtTime(170, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();

        noiseSource.connect(filter);
        filter.connect(masterGain);
      }

      noiseSource.start();
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      cleanupNodesRef.current = () => {
        try {
          noiseSource.stop();
          noiseSource.disconnect();
        } catch {
          // ignore
        }
        try {
          lfo?.stop();
          lfo?.disconnect();
          lfoGain?.disconnect();
          filter.disconnect();
          masterGain.disconnect();
        } catch {
          // ignore
        }
      };

      setPlaying(true);
    } catch {
      setErrorMsg('تعذر تشغيل الصوت، يرجى المحاولة مرة أخرى.');
      setPlaying(false);
    }
  };

  useEffect(() => {
    if (masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(
        Math.max(0.01, (volume / 100) * 0.45),
        audioCtxRef.current.currentTime,
        0.05
      );
    }
  }, [volume]);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, []);

  const handleTogglePlay = () => {
    hapticsService.selection();
    if (playing) {
      stopAudio();
    } else {
      startAudio(mode, volume);
    }
  };

  const handleSelectMode = (nextMode: SoundscapeMode) => {
    hapticsService.selection();
    setMode(nextMode);
    if (playing) {
      startAudio(nextMode, volume);
    }
  };

  return (
    <div className="space-y-3" data-testid="ambient-audio-player">
      <div className="grid grid-cols-3 gap-2">
        {SOUNDSCAPE_MODES.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectMode(item.id)}
              aria-pressed={active}
              className={`min-h-[48px] rounded-xl px-2 py-2 text-center transition-all border ${
                active
                  ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#2DD4BF]'
                  : 'bg-[#0B0F14]/70 border-white/[0.07] text-[#CBD5E1] hover:border-white/15'
              }`}
            >
              <span className="block text-[11px] font-semibold">{item.label}</span>
              <span className="block text-[9.5px] text-[#94A3B8] mt-0.5">{item.subtitle}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-3 rounded-2xl bg-[#0B0F14]/75 border border-white/[0.06] px-3 py-2.5">
        <button
          type="button"
          onClick={handleTogglePlay}
          className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-all active:scale-95 ${
            playing
              ? 'bg-[#E5B869] text-[#0B0F14]'
              : 'bg-[#2DD4BF] text-[#0B0F14]'
          }`}
        >
          {playing ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>إيقاف</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>تشغيل</span>
            </>
          )}
        </button>

        <div className="flex-1 min-w-0 flex items-center gap-2">
          <Volume2 className="h-4 w-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
          <input
            type="range"
            min={5}
            max={100}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="مستوى الصوت"
            className="w-full accent-[#2DD4BF]"
          />
          <span
            dir="ltr"
            className="text-[11px] font-medium text-[#CBD5E1] tabular-nums w-9 text-end shrink-0"
          >
            {volume}%
          </span>
        </div>
      </div>

      {errorMsg && <p className="text-[11px] text-[#E5B869]">{errorMsg}</p>}
    </div>
  );
};
