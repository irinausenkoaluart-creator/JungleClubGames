"use client";

import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  GAME_INSTRUCTIONS,
  MAGIC_LEVELS,
  SOUND_LEVELS,
} from "./game-data";

type GameId = "hunt" | "magic" | "temple";
type AppView = "home" | GameId | "toucan" | "certificate";
type MapPieces = Record<GameId, boolean>;
type MapReward = {
  game: GameId | null;
  count: number;
  complete: boolean;
};
type Progress = Record<
  GameId,
  { stars: number; score: number; completed: boolean }
>;

const EMPTY_PROGRESS: Progress = {
  hunt: { stars: 0, score: 0, completed: false },
  magic: { stars: 0, score: 0, completed: false },
  temple: { stars: 0, score: 0, completed: false },
};

const JUNGLE_CLUB_VK_URL = "https://vk.ru/id8373911";
const PUBLIC_BASE = import.meta.env.BASE_URL;

function assetPath(path: string) {
  return `${PUBLIC_BASE}${path.replace(/^\/+/, "")}`;
}

const EMPTY_MAP: MapPieces = {
  hunt: false,
  magic: false,
  temple: false,
};

const GAME_META: {
  id: GameId;
  number: string;
  icon: string;
  name: string;
  description: string;
  className: string;
  cover: string;
  coverAlt: string;
}[] = [
  {
    id: "hunt",
    number: "EXPEDITION 01",
    icon: "🔎",
    name: "JUNGLE SOUND HUNT",
    description: "Listen. Spot. Catch!",
    className: "hunt-card",
    cover: assetPath("assets/images/game-cards/sound-hunt-new.png"),
    coverAlt: "Jungle Sound Hunt with Miss Irish and Straw Berry",
  },
  {
    id: "magic",
    number: "EXPEDITION 02",
    icon: "✨",
    name: "MAGIC E ADVENTURE",
    description: "Add the magic E!",
    className: "magic-card",
    cover: assetPath("assets/images/game-cards/magic-e-new.png"),
    coverAlt: "Magic E Adventure with Miss Irish and Straw Berry",
  },
  {
    id: "temple",
    number: "EXPEDITION 03",
    icon: "🏛️",
    name: "PHONICS TEMPLE",
    description: "Choose the right sound!",
    className: "temple-card",
    cover: assetPath("assets/images/game-cards/phonics-temple-new.png"),
    coverAlt: "Phonics Temple sound-door adventure",
  },
];

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapWith = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapWith]] = [copy[swapWith], copy[index]];
  }
  return copy;
}

function rating(value: number) {
  return (
    <span className="star-rating" aria-label={`${value} out of 3 stars`}>
      {[0, 1, 2].map((star) => (
        <span key={star} className={star < value ? "star won" : "star"}>
          ★
        </span>
      ))}
    </span>
  );
}

function starsForAccuracy(accuracy: number) {
  if (accuracy >= 0.9) return 3;
  if (accuracy >= 0.7) return 2;
  return 1;
}

function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 20 }, (_, index) => (
        <i key={index} style={{ "--i": index } as React.CSSProperties} />
      ))}
    </div>
  );
}

function HowToPlayModal({
  game,
  onClose,
}: {
  game: GameId;
  onClose: () => void;
}) {
  const meta = GAME_META.find((item) => item.id === game)!;
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="instruction-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="instruction-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        <div className="instruction-icon">{meta.icon}</div>
        <p className="eyebrow">КАК ИГРАТЬ</p>
        <h2 id="instruction-title">{meta.name}</h2>
        <ol>
          {GAME_INSTRUCTIONS[game].map((line, index) => (
            <li key={line}>
              <span>{index + 1}</span>
              {line}
            </li>
          ))}
        </ol>
        <button className="button primary" onClick={onClose}>
          GOT IT! <span>✓</span>
        </button>
      </section>
    </div>
  );
}

type SfxKind =
  | "click"
  | "wrong"
  | "forestSpirit"
  | "timerWarning";

type VoiceFeedback = "try-again";

type AudioTools = {
  muted: boolean;
  toggle: () => void;
  sfx: (kind: SfxKind) => void;
  speak: (word: string) => void;
  hearPhoneme: (sound: string, example: string) => void;
  speakWord: (
    word: string,
    feedback?: VoiceFeedback,
    onComplete?: () => void,
  ) => void;
  feedback: (kind: VoiceFeedback) => void;
  mapPieceReveal: () => void;
  silenceCompletion: () => void;
};

const PHONEME_SPEECH_CUES: Record<string, string> = {
  "/æ/": "At. At. Cat.",
  "/eɪ/": "A. A. Cake.",
  "/e/": "Ed. Ed. Bed.",
  "/iː/": "E. E. He.",
  "/ɪ/": "It. It. Sit.",
  "/aɪ/": "Eye. Eye. Sky.",
  "/ɒ/": "Odd. Odd. Hot.",
  "/oʊ/": "Oh. Oh. Home.",
  "/ʌ/": "Up. Up. Sun.",
  "/juː/": "You. You. Cube.",
};

const AUDIO_ROOT = assetPath("publicgame-assets/audio");
const MENU_MUSIC_FILE = `${AUDIO_ROOT}/music/menu.mp3`;
const MENU_MUSIC_VOLUME = 0.03;
const MENU_MUSIC_DUCK_VOLUME = 0.006;
const VOICE_ROOT = `${AUDIO_ROOT}/voice`;
const RESULT_NARRATION_PAUSE_MS = 400;

function clampMediaVolume(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

const PHONEME_AUDIO_FILES: Record<string, string> = {
  "/æ/": `${VOICE_ROOT}/phoneme-short-a.wav`,
  "/eɪ/": `${VOICE_ROOT}/phoneme-long-a.mp3`,
  "/e/": `${VOICE_ROOT}/phoneme-short-e.mp3`,
  "/iː/": `${VOICE_ROOT}/phoneme-long-e.mp3`,
  "/ɪ/": `${VOICE_ROOT}/phoneme-short-i.mp3`,
  "/aɪ/": `${VOICE_ROOT}/phoneme-long-i.mp3`,
  "/ɒ/": `${VOICE_ROOT}/phoneme-short-o.mp3`,
  "/oʊ/": `${VOICE_ROOT}/phoneme-long-o.mp3`,
  "/əʊ/": `${VOICE_ROOT}/phoneme-long-o.mp3`,
  "/ʌ/": `${VOICE_ROOT}/phoneme-short-u.mp3`,
  "/juː/": `${VOICE_ROOT}/phoneme-long-u.mp3`,
};

const SFX_AUDIO_FILES: Record<SfxKind, { path: string; volume: number }> = {
  click: { path: `${AUDIO_ROOT}/sfx/button.mp3`, volume: 0.2 },
  wrong: { path: `${AUDIO_ROOT}/sfx/wrong.mp3`, volume: 0.35 },
  forestSpirit: { path: `${AUDIO_ROOT}/sfx/spirit.wav`, volume: 0.3 },
  timerWarning: { path: `${AUDIO_ROOT}/sfx/timer-warning.mp3`, volume: 0.3 },
};

function SoundToggle({ audio }: { audio: AudioTools }) {
  return (
    <button
      className="round-button"
      onClick={audio.toggle}
      aria-label={audio.muted ? "Turn sound on" : "Turn sound off"}
      title={audio.muted ? "Sound on" : "Sound off"}
    >
      {audio.muted ? "🔇" : "🔊"}
    </button>
  );
}

function useJungleAudio(view: AppView, completionOverlayOpen: boolean) {
  const [muted, setMuted] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.sessionStorage.getItem("jungle-muted") === "true";
    } catch {
      return false;
    }
  });
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const audioCacheRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const missingAudioRef = useRef<Set<string>>(new Set());
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const musicFadeRef = useRef<number | null>(null);
  const currentVoiceRef = useRef<HTMLAudioElement | null>(null);
  const speechUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const wrongContextRef = useRef<AudioContext | null>(null);
  const mapRevealContextRef = useRef<AudioContext | null>(null);
  const voiceRequestRef = useRef(0);
  const mutedRef = useRef(muted);
  const viewRef = useRef(view);
  const unlockedRef = useRef(audioUnlocked);
  const completionOverlayRef = useRef(completionOverlayOpen);

  useEffect(() => {
    mutedRef.current = muted;
    viewRef.current = view;
    unlockedRef.current = audioUnlocked;
    completionOverlayRef.current = completionOverlayOpen;
  }, [audioUnlocked, completionOverlayOpen, muted, view]);

  const getAudio = useCallback((path: string) => {
    const cached = audioCacheRef.current.get(path);
    if (cached) return cached;
    const clip = new Audio(path);
    clip.preload = "auto";
    audioCacheRef.current.set(path, clip);
    return clip;
  }, []);

  const restoreMenuMusic = useCallback(() => {
    const music = musicRef.current;
    if (!music || music.paused) return;
    music.volume = clampMediaVolume(
      viewRef.current === "home" &&
        unlockedRef.current &&
        !mutedRef.current &&
        !completionOverlayRef.current
        ? MENU_MUSIC_VOLUME
        : 0,
    );
  }, []);

  const stopVoice = useCallback(() => {
    voiceRequestRef.current += 1;
    if (currentVoiceRef.current) {
      currentVoiceRef.current.onended = null;
      currentVoiceRef.current.onerror = null;
      currentVoiceRef.current.pause();
      currentVoiceRef.current.currentTime = 0;
      currentVoiceRef.current = null;
    }
    window.speechSynthesis?.cancel();
    speechUtteranceRef.current = null;
    restoreMenuMusic();
  }, [restoreMenuMusic]);

  useEffect(() => {
    let disposed = false;
    const unlock = () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      setAudioUnlocked(true);
      const music = musicRef.current;
      if (
        !music ||
        !music.paused ||
        viewRef.current !== "home" ||
        mutedRef.current ||
        completionOverlayRef.current ||
        missingAudioRef.current.has(MENU_MUSIC_FILE)
      ) {
        return;
      }
      music.volume = clampMediaVolume(0);
      void music.play().catch(() => {});
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });

    const music = getAudio(MENU_MUSIC_FILE);
    const audioCache = audioCacheRef.current;
    music.loop = true;
    music.volume = clampMediaVolume(0);
    music.onerror = () => missingAudioRef.current.add(MENU_MUSIC_FILE);
    musicRef.current = music;

    if (
      viewRef.current === "home" &&
      !mutedRef.current &&
      !completionOverlayRef.current
    ) {
      music.volume = clampMediaVolume(MENU_MUSIC_VOLUME);
      void music.play().then(
        () => {
          if (!disposed) setAudioUnlocked(true);
        },
        () => {
          music.volume = clampMediaVolume(0);
        },
      );
    }

    return () => {
      disposed = true;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      if (musicFadeRef.current !== null) cancelAnimationFrame(musicFadeRef.current);
      stopVoice();
      const wrongContext = wrongContextRef.current;
      wrongContextRef.current = null;
      if (wrongContext) void wrongContext.close();
      const mapRevealContext = mapRevealContextRef.current;
      mapRevealContextRef.current = null;
      if (mapRevealContext) void mapRevealContext.close();
      audioCache.forEach((clip) => {
        clip.pause();
        clip.src = "";
      });
      audioCache.clear();
    };
  }, [getAudio, stopVoice]);

  useEffect(() => {
    const music = musicRef.current;
    if (!music) return;
    if (musicFadeRef.current !== null) cancelAnimationFrame(musicFadeRef.current);

    if (view === "magic") {
      music.volume = clampMediaVolume(0);
      music.pause();
      musicFadeRef.current = null;
      return;
    }

    const shouldPlay =
      audioUnlocked && view === "home" && !muted && !completionOverlayOpen;
    const targetVolume = shouldPlay ? MENU_MUSIC_VOLUME : 0;
    const startVolume = clampMediaVolume(music.volume);
    const startedAt = performance.now();
    const duration = shouldPlay ? 700 : 420;
    let cancelled = false;
    let animationFrame: number | null = null;

    if (shouldPlay && !missingAudioRef.current.has(MENU_MUSIC_FILE)) {
      void music.play().catch(() => {});
    }

    const fade = (now: number) => {
      if (cancelled) return;
      const progress = Math.min(1, Math.max(0, (now - startedAt) / duration));
      const nextVolume =
        startVolume + (targetVolume - startVolume) * progress;
      music.volume = clampMediaVolume(nextVolume);
      if (progress < 1) {
        animationFrame = requestAnimationFrame(fade);
        musicFadeRef.current = animationFrame;
      } else {
        musicFadeRef.current = null;
        if (!shouldPlay) music.pause();
      }
    };
    animationFrame = requestAnimationFrame(fade);
    musicFadeRef.current = animationFrame;
    return () => {
      cancelled = true;
      if (animationFrame !== null) cancelAnimationFrame(animationFrame);
      if (musicFadeRef.current === animationFrame) musicFadeRef.current = null;
    };
  }, [audioUnlocked, completionOverlayOpen, muted, view]);

  const playVoice = useCallback(
    (
      path: string | null,
      fallbackText: string,
      rate: number,
      pitch: number,
      onComplete?: () => void,
    ) => {
      if (mutedRef.current) {
        onComplete?.();
        return;
      }
      setAudioUnlocked(true);
      stopVoice();
      const requestId = voiceRequestRef.current;
      const music = musicRef.current;
      if (music && !music.paused) {
        music.volume = clampMediaVolume(MENU_MUSIC_DUCK_VOLUME);
      }
      let finished = false;

      const finish = () => {
        if (finished || voiceRequestRef.current !== requestId) return;
        finished = true;
        currentVoiceRef.current = null;
        speechUtteranceRef.current = null;
        restoreMenuMusic();
        onComplete?.();
      };

      const playBrowserFallback = () => {
        if (voiceRequestRef.current !== requestId) return;
        const available =
          "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
        if (!available || !fallbackText) {
          finish();
          return;
        }
        const speech = window.speechSynthesis;
        speech.cancel();
        const voices = speech.getVoices();
        const voice =
          voices.find((item) => item.lang.toLowerCase().startsWith("en-gb")) ??
          voices.find((item) => item.lang.toLowerCase().startsWith("en-us")) ??
          voices.find((item) => item.lang.toLowerCase().startsWith("en"));
        const utterance = new SpeechSynthesisUtterance(fallbackText);
        utterance.lang = voice?.lang || "en-GB";
        utterance.rate = rate;
        utterance.pitch = pitch;
        utterance.volume = 0.9;
        if (voice) utterance.voice = voice;
        utterance.onend = finish;
        utterance.onerror = finish;
        speechUtteranceRef.current = utterance;
        try {
          speech.speak(utterance);
        } catch {
          finish();
        }
      };

      if (path === null) {
        playBrowserFallback();
        return;
      }

      if (missingAudioRef.current.has(path)) {
        playBrowserFallback();
        return;
      }

      const clip = getAudio(path);
      currentVoiceRef.current = clip;
      clip.pause();
      clip.currentTime = 0;
      clip.volume = clampMediaVolume(0.85);
      let fallbackStarted = false;
      const fallback = () => {
        if (fallbackStarted || voiceRequestRef.current !== requestId) return;
        fallbackStarted = true;
        missingAudioRef.current.add(path);
        clip.onended = null;
        clip.onerror = null;
        currentVoiceRef.current = null;
        playBrowserFallback();
      };
      clip.onended = finish;
      clip.onerror = fallback;
      void clip.play().catch(fallback);
    },
    [getAudio, restoreMenuMusic, stopVoice],
  );

  const playFeedback = useCallback(
    (_kind: VoiceFeedback) => {
      playVoice(
        `${VOICE_ROOT}/try-again.mp3`,
        "Try again.",
        0.82,
        1.05,
      );
    },
    [playVoice],
  );

  const speak = useCallback(
    (word: string) => {
      playVoice(null, word, 0.78, 1.05);
    },
    [playVoice],
  );

  const speakWord = useCallback(
    (word: string, feedback?: VoiceFeedback, onComplete?: () => void) => {
      playVoice(
        null,
        word,
        0.76,
        1.04,
        feedback ? () => playFeedback(feedback) : onComplete,
      );
    },
    [playFeedback, playVoice],
  );

  const hearPhoneme = useCallback(
    (sound: string, example: string) => {
      const cue = PHONEME_SPEECH_CUES[sound] ?? `${example}. ${example}.`;
      const path = PHONEME_AUDIO_FILES[sound] ?? `${VOICE_ROOT}/phoneme-${example}.mp3`;
      playVoice(path, cue, 0.62, 1.03);
    },
    [playVoice],
  );

  const playWrongOops = useCallback(() => {
    let context = wrongContextRef.current;
    if (!context) {
      context = new AudioContext();
      wrongContextRef.current = context;
    }

    const oops = () => {
      if (mutedRef.current || !context) return;
      const startedAt = context.currentTime;
      const duration = 0.42;
      const master = context.createGain();
      const oscillator = context.createOscillator();
      const tone = context.createGain();

      master.gain.setValueAtTime(0.0001, startedAt);
      master.gain.exponentialRampToValueAtTime(0.07, startedAt + 0.008);
      master.gain.exponentialRampToValueAtTime(0.0001, startedAt + duration);
      master.connect(context.destination);

      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(392, startedAt);
      oscillator.frequency.exponentialRampToValueAtTime(349.23, startedAt + 0.16);
      tone.gain.setValueAtTime(0.62, startedAt);
      tone.gain.exponentialRampToValueAtTime(0.0001, startedAt + 0.36);
      oscillator.connect(tone);
      tone.connect(master);
      oscillator.start(startedAt);
      oscillator.stop(startedAt + duration);
      oscillator.onended = () => {
        oscillator.disconnect();
        tone.disconnect();
        master.disconnect();
      };
    };

    if (context.state === "suspended") {
      void context.resume().then(oops).catch(() => {});
    } else {
      oops();
    }
  }, []);

  const playMapPieceReveal = useCallback(() => {
    if (mutedRef.current) return;
    setAudioUnlocked(true);

    let context = mapRevealContextRef.current;
    if (!context || context.state === "closed") {
      try {
        context = new AudioContext();
        mapRevealContextRef.current = context;
      } catch {
        return;
      }
    }

    const reveal = () => {
      if (mutedRef.current || !context) return;
      const startedAt = context.currentTime;
      const duration = 0.9;
      const master = context.createGain();
      master.gain.setValueAtTime(0.0001, startedAt);
      master.gain.exponentialRampToValueAtTime(0.09, startedAt + 0.012);
      master.gain.exponentialRampToValueAtTime(0.0001, startedAt + duration);
      master.connect(context.destination);

      const notes = [
        { delay: 0, frequency: 1046.5, decay: 0.4 },
        { delay: 0.14, frequency: 1318.51, decay: 0.48 },
        { delay: 0.28, frequency: 1567.98, decay: 0.58 },
      ];

      notes.forEach(({ delay, frequency, decay }, index) => {
        const noteStart = startedAt + delay;
        const bell = context.createOscillator();
        const shimmer = context.createOscillator();
        const bellGain = context.createGain();
        const shimmerGain = context.createGain();

        bell.type = "sine";
        bell.frequency.setValueAtTime(frequency, noteStart);
        shimmer.type = "sine";
        shimmer.frequency.setValueAtTime(frequency * 2, noteStart);
        bellGain.gain.setValueAtTime(0.42, noteStart);
        bellGain.gain.exponentialRampToValueAtTime(0.0001, noteStart + decay);
        shimmerGain.gain.setValueAtTime(0.08, noteStart);
        shimmerGain.gain.exponentialRampToValueAtTime(
          0.0001,
          noteStart + decay * 0.72,
        );

        bell.connect(bellGain);
        shimmer.connect(shimmerGain);
        bellGain.connect(master);
        shimmerGain.connect(master);
        bell.start(noteStart);
        shimmer.start(noteStart);
        bell.stop(noteStart + decay);
        shimmer.stop(noteStart + decay);
        bell.onended = () => {
          bell.disconnect();
          shimmer.disconnect();
          bellGain.disconnect();
          shimmerGain.disconnect();
          if (index === notes.length - 1) master.disconnect();
        };
      });
    };

    if (context.state === "suspended") {
      void context.resume().then(reveal).catch(() => {});
    } else {
      reveal();
    }
  }, []);

  const silenceCompletion = useCallback(() => {
    stopVoice();
    audioCacheRef.current.forEach((clip, path) => {
      if (path === MENU_MUSIC_FILE) return;
      clip.pause();
      clip.currentTime = 0;
    });
    const context = wrongContextRef.current;
    wrongContextRef.current = null;
    if (context && context.state !== "closed") void context.close();
  }, [stopVoice]);

  const sfx = useCallback(
    (kind: SfxKind) => {
      if (mutedRef.current) return;
      setAudioUnlocked(true);
      if (kind === "wrong") {
        playWrongOops();
        return;
      }
      const config = SFX_AUDIO_FILES[kind];
      if (missingAudioRef.current.has(config.path)) return;
      const clip = getAudio(config.path);
      clip.pause();
      clip.currentTime = 0;
      clip.volume = clampMediaVolume(config.volume);
      clip.onerror = () => missingAudioRef.current.add(config.path);
      void clip.play().catch(() => missingAudioRef.current.add(config.path));
    },
    [getAudio, playWrongOops],
  );

  const toggle = useCallback(() => {
    const next = !mutedRef.current;
    setMuted(next);
    try {
      window.sessionStorage.setItem("jungle-muted", String(next));
    } catch {}
    if (next) {
      stopVoice();
      musicRef.current?.pause();
    } else {
      setAudioUnlocked(true);
      window.setTimeout(() => sfx("click"), 0);
    }
  }, [sfx, stopVoice]);

  const audio = useMemo<AudioTools>(
    () => ({
      muted,
      toggle,
      sfx,
      speak,
      hearPhoneme,
      speakWord,
      feedback: playFeedback,
      mapPieceReveal: playMapPieceReveal,
      silenceCompletion,
    }),
    [
      hearPhoneme,
      muted,
      playFeedback,
      playMapPieceReveal,
      sfx,
      silenceCompletion,
      speak,
      speakWord,
      toggle,
    ],
  );

  return { audio, unlockAudio: () => setAudioUnlocked(true) };
}

function ProgressBar({ value, max }: { value: number; max: number }) {
  return (
    <div className="progress-track" aria-label={`${value} of ${max}`}>
      <span style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
    </div>
  );
}

function GameHeader({
  title,
  level,
  totalLevels,
  score,
  audio,
  onHome,
  onHelp,
  extra,
  showSoundToggle = true,
}: {
  title: string;
  level: number;
  totalLevels: number;
  score: number;
  audio: AudioTools;
  onHome: () => void;
  onHelp: () => void;
  extra?: React.ReactNode;
  showSoundToggle?: boolean;
}) {
  return (
    <header className="game-header">
      <button className="home-chip" onClick={onHome}>
        ← <span>GAMES</span>
      </button>
      <div className="game-title-block">
        <p>{title}</p>
        <div>
          <span>
            LEVEL {level}/{totalLevels}
          </span>
          <ProgressBar value={level} max={totalLevels} />
        </div>
      </div>
      <div className="game-stats">
        {extra}
        <span className="score-pill">⭐ {score}</span>
        <button className="round-button" onClick={onHelp} aria-label="How to play">
          ?
        </button>
        {showSoundToggle && <SoundToggle audio={audio} />}
      </div>
    </header>
  );
}

function ResultScreen({
  title,
  subtitle,
  stars,
  score,
  accuracy,
  bestCombo,
  badge,
  theme,
  final,
  onNext,
  onReplay,
  onHome,
}: {
  title: string;
  subtitle: string;
  stars: number;
  score: number;
  accuracy?: number;
  bestCombo?: number;
  badge?: string;
  theme?: "sound";
  final: boolean;
  onNext: () => void;
  onReplay: () => void;
  onHome: () => void;
}) {
  return (
    <main className={`result-page ${theme === "sound" ? "sound-result" : ""}`}>
      <Confetti />
      <section className="result-card">
        <div className={`result-medal ${final ? "treasure" : ""}`}>
          {theme === "sound" ? "🧭" : final ? "🏆" : "🌟"}
        </div>
        <p className="eyebrow">{subtitle}</p>
        <h1>{title}</h1>
        {rating(stars)}
        <div className="result-stats">
          <div>
            <span>SCORE</span>
            <strong>{score}</strong>
          </div>
          {accuracy !== undefined && (
            <div>
              <span>ACCURACY</span>
              <strong>{accuracy}%</strong>
            </div>
          )}
          {bestCombo !== undefined && (
            <div>
              <span>BEST COMBO</span>
              <strong>×{bestCombo}</strong>
            </div>
          )}
        </div>
        {badge && <div className="badge-earned">🏅 {badge}</div>}
        <div className="result-actions">
          <button className="button primary" onClick={onNext}>
            {final ? "BACK TO GAMES" : "NEXT LEVEL"} <span>→</span>
          </button>
          <button className="button secondary" onClick={onReplay}>
            ↻ PLAY AGAIN
          </button>
          {!final && (
            <button className="text-button" onClick={onHome}>
              BACK TO GAMES
            </button>
          )}
        </div>
      </section>
    </main>
  );
}

function MapPieceDisplay({
  pieces,
  large = false,
  highlightPiece = null,
}: {
  pieces: MapPieces;
  large?: boolean;
  highlightPiece?: GameId | null;
}) {
  const complete = Object.values(pieces).every(Boolean);
  return (
    <div
      className={`map-piece-display ${large ? "large" : ""} ${
        complete ? "is-complete" : ""
      }`}
      aria-label={`${Object.values(pieces).filter(Boolean).length} of 3 map pieces found`}
    >
      {GAME_META.map((game, index) => (
        <span
          className={`map-piece piece-${index + 1} ${
            pieces[game.id] ? "unlocked" : "locked"
          } ${
            !complete && pieces[game.id] && highlightPiece === game.id
              ? "newly-unlocked"
              : ""
          }`}
          key={game.id}
          title={`${game.name}: ${pieces[game.id] ? "map piece found" : "locked"}`}
        >
          {pieces[game.id] ? (
            <img
              className="map-piece-art"
              src={assetPath("publicgame-assets/map/adventure-map-final.png")}
              alt=""
              aria-hidden="true"
            />
          ) : (
            <i>🔒</i>
          )}
        </span>
      ))}
    </div>
  );
}

function AdventureMapIndicator({
  pieces,
  onOpen,
}: {
  pieces: MapPieces;
  onOpen: () => void;
}) {
  const count = Object.values(pieces).filter(Boolean).length;
  const complete = count === 3;
  return (
    <button
      className={`adventure-map-indicator ${complete ? "complete" : ""}`}
      onClick={onOpen}
      disabled={!complete}
      aria-label={
        complete
          ? "Adventure Map complete. Open the map."
          : `Adventure Map: ${count} of 3 pieces found`
      }
    >
      <span className="adventure-map-label">
        <b>ADVENTURE MAP</b>
        <small>{complete ? "MAP COMPLETE!" : `${count} / 3 FOUND`}</small>
      </span>
      <MapPieceDisplay pieces={pieces} />
    </button>
  );
}

function MapRewardModal({
  reward,
  pieces,
  onContinue,
  onReplay,
  onFollow,
}: {
  reward: MapReward;
  pieces: MapPieces;
  onContinue: () => void;
  onReplay: () => void;
  onFollow: () => void;
}) {
  const gameName = reward.game
    ? GAME_META.find((game) => game.id === reward.game)?.name
    : undefined;
  return (
    <div className="modal-backdrop map-reward-backdrop">
      <Confetti />
      <section className="map-reward-modal" role="dialog" aria-modal="true">
        <p className="eyebrow">
          {reward.complete ? "THE HIDDEN PATH APPEARS" : gameName}
        </p>
        <h2>
          {reward.complete
            ? "The map is complete!"
            : "You found a map piece!"}
        </h2>
        <MapPieceDisplay pieces={pieces} large highlightPiece={reward.game} />
        <div className="map-reward-progress">
          <span>MAP PIECES</span>
          <strong>{reward.count} of 3</strong>
        </div>
        {reward.complete && (
          <p className="map-complete-copy">Follow the glowing path to the Toucan!</p>
        )}
        <div className="map-reward-actions">
          <button
            className="button primary"
            onClick={reward.complete ? onFollow : onContinue}
          >
            {reward.complete ? "FOLLOW THE MAP" : "CONTINUE ADVENTURE"}
            <span> →</span>
          </button>
          {reward.game && (
            <button className="button secondary" onClick={onReplay}>
              ↻ PLAY AGAIN
            </button>
          )}
          {reward.complete && reward.game && (
            <button className="text-button" onClick={onContinue}>
              BACK TO GAMES
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function ToucanPlaceholder({
  audio,
  onHome,
  onCertificate,
}: {
  audio: AudioTools;
  onHome: () => void;
  onCertificate: () => void;
}) {
  return (
    <main className="toucan-placeholder-page">
      <Confetti />
      <button className="home-chip toucan-home" onClick={onHome}>
        ← <span>BACK TO GAMES</span>
      </button>
      <section className="toucan-placeholder-card">
        <p className="eyebrow">THE END OF THE HIDDEN TRAIL</p>
        <div className="toucan-logo-window">
          <img
            src={assetPath("assets/images/logo.jpg")}
            alt="Jungle Club Toucan and sloth logo"
          />
        </div>
        <h1>You found the Jungle Club Toucan!</h1>
        <p>Your Reading Adventure is complete!</p>
        <button
          className="button primary"
          onClick={() => {
            onCertificate();
          }}
        >
          GET MY CERTIFICATE 🏆
        </button>
      </section>
    </main>
  );
}

function CertificateScreen({
  audio,
  onHome,
}: {
  audio: AudioTools;
  onHome: () => void;
}) {
  const [mode, setMode] = useState<"form" | "preview">("form");
  const [fullName, setFullName] = useState("");
  const [certificateName, setCertificateName] = useState("");
  const [certificateDate, setCertificateDate] = useState("");
  const [certificateUrl, setCertificateUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);
  const certificateUrlRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (certificateUrlRef.current) {
        URL.revokeObjectURL(certificateUrlRef.current);
      }
    },
    [],
  );

  const createCertificate = async () => {
    const normalizedName = fullName.trim().replace(/\s+/g, " ");
    if (!normalizedName) {
      setError("Please enter your first name and last name.");
      return;
    }
    if (!/^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u.test(normalizedName)) {
      setError("Use letters, spaces, hyphens, and apostrophes only.");
      return;
    }

    setGenerating(true);
    setError("");
    try {
      const template = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Certificate template could not be loaded."));
        image.src = assetPath(
          "publicgame-assets/certificate/reading-certificate-template.png",
        );
      });
      const canvas = document.createElement("canvas");
      canvas.width = template.naturalWidth;
      canvas.height = template.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Certificate canvas is unavailable.");

      context.drawImage(template, 0, 0, canvas.width, canvas.height);
      context.fillStyle = "#174d2b";
      context.textAlign = "center";
      context.textBaseline = "middle";

      const nameMaxWidth = canvas.width * 0.62;
      let nameFontSize = Math.round(canvas.height * 0.048);
      const minimumNameFontSize = Math.round(canvas.height * 0.013);
      do {
        context.font = `600 ${nameFontSize}px Georgia, "Times New Roman", serif`;
        if (context.measureText(normalizedName).width <= nameMaxWidth) break;
        nameFontSize -= 1;
      } while (nameFontSize > minimumNameFontSize);
      context.fillText(
        normalizedName,
        canvas.width * 0.5,
        canvas.height * 0.529,
        nameMaxWidth,
      );

      const currentDate = new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date());
      context.font = `600 ${Math.round(canvas.height * 0.015)}px Georgia, "Times New Roman", serif`;
      context.textBaseline = "bottom";
      context.fillText(
        currentDate,
        canvas.width * 0.535,
        canvas.height * 0.807,
        canvas.width * 0.27,
      );

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => {
          if (value) resolve(value);
          else reject(new Error("Certificate image could not be created."));
        }, "image/png");
      });
      if (certificateUrlRef.current) {
        URL.revokeObjectURL(certificateUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(blob);
      certificateUrlRef.current = nextUrl;
      setCertificateUrl(nextUrl);
      setCertificateName(normalizedName);
      setCertificateDate(currentDate);
      setFullName(normalizedName);
      setMode("preview");
    } catch (certificateError) {
      setError(
        certificateError instanceof Error
          ? certificateError.message
          : "Certificate could not be created. Please try again.",
      );
    } finally {
      setGenerating(false);
    }
  };

  const downloadName = certificateName
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");

  return (
    <main className="certificate-page">
      <div className="certificate-jungle-glow" aria-hidden="true" />
      <section
        className={`certificate-card personalized-certificate-card certificate-${mode}-mode`}
        aria-labelledby="certificate-title"
      >
        {mode === "form" ? (
          <>
            <p className="eyebrow">JUNGLE CLUB READING ADVENTURE</p>
            <h1 id="certificate-title">CREATE YOUR CERTIFICATE</h1>
            <p className="certificate-form-copy">Type your first name and last name</p>
            <form
              className="certificate-form"
              onSubmit={(event) => {
                event.preventDefault();
                void createCertificate();
              }}
            >
              <label htmlFor="certificate-name">Full name</label>
              <input
                id="certificate-name"
                name="certificate-name"
                type="text"
                value={fullName}
                placeholder="Anna Brown"
                autoComplete="name"
                maxLength={80}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "certificate-error" : undefined}
                onChange={(event) => {
                  setFullName(event.target.value);
                  if (error) setError("");
                }}
              />
              {error && (
                <p className="certificate-error" id="certificate-error" role="alert">
                  {error}
                </p>
              )}
              <button className="button primary" type="submit" disabled={generating}>
                {generating ? "CREATING…" : "CREATE MY CERTIFICATE"}
              </button>
            </form>
            <button className="text-button certificate-form-back" onClick={onHome}>
              ← BACK TO GAMES
            </button>
          </>
        ) : (
          <>
            <p className="eyebrow">JUNGLE CLUB READING ADVENTURE</p>
            <h1 id="certificate-title">Your Certificate</h1>
            <div className="certificate-image-frame">
              {certificateUrl && (
                <img
                  src={certificateUrl}
                  alt={`Jungle Club Reading Adventure certificate for ${certificateName}, dated ${certificateDate}`}
                />
              )}
            </div>
            <div className="certificate-actions certificate-actions-three">
              {certificateUrl && (
                <a
                  className="button primary"
                  href={certificateUrl}
                  download={`Jungle-Club-Reading-Certificate-${downloadName || "Explorer"}.png`}
                >
                  DOWNLOAD CERTIFICATE
                  <span aria-hidden="true"> ↓</span>
                </a>
              )}
              <button
                className="button secondary"
                onClick={() => {
                  audio.sfx("click");
                  setMode("form");
                }}
              >
                EDIT NAME
              </button>
              <button
                className="button secondary"
                onClick={() => {
                  audio.sfx("click");
                  onHome();
                }}
              >
                ← BACK TO GAMES
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

function HomeScreen({
  progress,
  mapPieces,
  onPlay,
  onHelp,
  onOpenMap,
  onReset,
}: {
  progress: Progress;
  mapPieces: MapPieces;
  onPlay: (id: GameId) => void;
  onHelp: (id: GameId) => void;
  onOpenMap: () => void;
  onReset: () => void;
}) {
  return (
    <main className="home-page">
      <div className="leaf-layer leaf-left" aria-hidden="true" />
      <div className="leaf-layer leaf-right" aria-hidden="true" />
      <div className="fireflies" aria-hidden="true">
        {Array.from({ length: 10 }, (_, index) => (
          <i key={index} style={{ "--i": index } as React.CSSProperties} />
        ))}
      </div>
      <header className="home-topbar">
        <a
          className="brand-badge brand-link"
          href={JUNGLE_CLUB_VK_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open Jungle Club on VK in a new tab"
          title="Visit Jungle Club"
        >
          <img
            className="brand-logo"
            src={assetPath("assets/images/logo.jpg")}
            alt="Jungle Club logo with sloth and toucan"
          />
        </a>
        <AdventureMapIndicator pieces={mapPieces} onOpen={onOpenMap} />
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="hero-kicker">
            <span />
            READ • PLAY • GROW
            <span />
          </p>
          <h1>
            PHONICS
            <em>GAMES</em>
          </h1>
          <p className="hero-subtitle">Learn • Play • Explore</p>
          <div className="vowel-trail" aria-label="Sounds A E I O U Y">
            {["A", "E", "I", "O", "U", "Y"].map((letter, index) => (
              <span key={letter} style={{ "--i": index } as React.CSSProperties}>
                {letter}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="games-section" aria-labelledby="choose-adventure">
        <div className="section-heading">
          <span />
          <div>
            <p>CHOOSE YOUR</p>
            <h2 id="choose-adventure">JUNGLE ADVENTURE</h2>
          </div>
          <span />
        </div>
        <div className="game-grid">
          {GAME_META.map((game) => (
            <article className={`game-card ${game.className}`} key={game.id}>
              <div className="card-art has-cover">
                <img
                  className="card-cover"
                  src={game.cover}
                  alt={game.coverAlt}
                />
              </div>
              <div className="card-content">
                <p className="card-number">{game.number}</p>
                <h3>{game.name}</h3>
                <p className="card-description">{game.description}</p>
                <div className="card-rating">
                  {rating(progress[game.id].stars)}
                  <small>
                    {progress[game.id].completed ? "BEST SCORE" : "NOT EXPLORED"}
                    {progress[game.id].completed && (
                      <b>{progress[game.id].score}</b>
                    )}
                  </small>
                </div>
                <button
                  className="button primary card-play"
                  onClick={() => onPlay(game.id)}
                >
                  PLAY <span>▶</span>
                </button>
                <button
                  className="button secondary card-help"
                  onClick={() => onHelp(game.id)}
                >
                  ? &nbsp; HOW TO PLAY
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer>
        <img src={assetPath("assets/images/logo.jpg")} alt="" />
        <p>Keep exploring. Every sound is a new adventure!</p>
        <button className="reset-button" onClick={onReset}>
          Reset progress
        </button>
      </footer>
    </main>
  );
}

const GAME_TIMER_SECONDS = 30;

function useGameCountdown({
  resetKey,
  active,
  onWarning,
  onTimeout,
}: {
  resetKey: string;
  active: boolean;
  onWarning?: () => void;
  onTimeout: () => void;
}) {
  const [timer, setTimer] = useState({ key: resetKey, seconds: GAME_TIMER_SECONDS });
  const timeoutRef = useRef(onTimeout);
  const warningRef = useRef(onWarning);

  useEffect(() => {
    timeoutRef.current = onTimeout;
  }, [onTimeout]);

  useEffect(() => {
    warningRef.current = onWarning;
  }, [onWarning]);

  useEffect(() => {
    if (timer.key !== resetKey) {
      setTimer({ key: resetKey, seconds: GAME_TIMER_SECONDS });
      return;
    }
    if (!active || timer.seconds <= 0) return;
    const tick = window.setTimeout(() => {
      setTimer((current) => ({
        ...current,
        seconds: Math.max(0, current.seconds - 1),
      }));
    }, 1000);
    return () => window.clearTimeout(tick);
  }, [active, resetKey, timer]);

  useEffect(() => {
    if (active && timer.key === resetKey && timer.seconds === 5) {
      warningRef.current?.();
    }
  }, [active, resetKey, timer.key, timer.seconds]);

  useEffect(() => {
    if (active && timer.key === resetKey && timer.seconds === 0) {
      timeoutRef.current();
    }
  }, [active, resetKey, timer]);

  return {
    seconds: timer.key === resetKey ? timer.seconds : GAME_TIMER_SECONDS,
    reset: () => setTimer({ key: resetKey, seconds: GAME_TIMER_SECONDS }),
  };
}

function GameCountdown({ seconds }: { seconds: number }) {
  return (
    <div
      className={`game-countdown ${seconds <= 5 ? "ending" : ""}`}
      role="timer"
      aria-label={`${seconds} seconds remaining`}
      aria-live={seconds <= 5 ? "polite" : "off"}
    >
      <span className="game-countdown-hourglass" aria-hidden="true">⌛</span>
      <strong>0:{String(seconds).padStart(2, "0")}</strong>
    </div>
  );
}

function ForestSpiritGameOver({
  audio,
  gameLabel,
  titleId,
  title = "THE FOREST SPIRIT STOPPED YOU!",
  message = "Try again and listen carefully.",
  onRetry,
  onHome,
}: {
  audio: AudioTools;
  gameLabel: string;
  titleId: string;
  title?: string;
  message?: string;
  onRetry: () => void;
  onHome: () => void;
}) {
  const playForestSpirit = audio.sfx;

  useEffect(() => {
    playForestSpirit("forestSpirit");
  }, [playForestSpirit]);

  return (
    <div className="hunt-game-over-backdrop" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <section className="hunt-game-over-panel">
        <div className="hunt-game-over-particles" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => <i key={index}>✦</i>)}
        </div>
        <img
          src={assetPath(
            "publicgame-assets/characters/forest-spirit-game-over.png",
          )}
          alt="The magical Forest Spirit guarding the jungle path"
          draggable="false"
        />
        <div className="hunt-game-over-copy">
          <p>{gameLabel}</p>
          <h1 id={titleId}>{title}</h1>
          <span>{message}</span>
        </div>
        <div className="hunt-game-over-actions">
          <button className="hunt-retry-button" onClick={onRetry}>TRY AGAIN</button>
          <button className="hunt-home-button" onClick={onHome}>BACK TO GAMES</button>
        </div>
      </section>
    </div>
  );
}

function SoundHunt({
  audio,
  onHome,
  onComplete,
  onHelp,
}: {
  audio: AudioTools;
  onHome: () => void;
  onComplete: (stars: number, score: number) => void;
  onHelp: () => void;
}) {
  const [levelIndex, setLevelIndex] = useState(0);
  const [roundKey, setRoundKey] = useState(0);
  const [caught, setCaught] = useState<string[]>([]);
  const [shaking, setShaking] = useState<string | null>(null);
  const [hearts, setHearts] = useState(3);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [levelCorrect, setLevelCorrect] = useState(0);
  const [berryReaction, setBerryReaction] = useState<
    "idle" | "happy" | "surprised"
  >("idle");
  const berryTimerRef = useRef<number | null>(null);
  const [levelStars, setLevelStars] = useState<number[]>([]);
  const [gameOver, setGameOver] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [result, setResult] = useState<{
    stars: number;
    accuracy: number;
  } | null>(null);
  const level = SOUND_LEVELS[levelIndex];
  const words = useMemo(
    () =>
      shuffle(
        level.groups.flatMap((group, sound) =>
          group.map((word) => ({ word, sound })),
        ),
      ),
    [level, roundKey],
  );
  const targetWords = level.groups[level.target];
  const comboFeedback =
    combo >= 4
      ? "Jungle Combo!"
      : combo === 3
        ? "Amazing!"
        : combo === 2
          ? "Great!"
          : "";
  const { seconds: timeLeft, reset: resetGameTimer } = useGameCountdown({
    resetKey: `${levelIndex}-${roundKey}`,
    active: !result && !gameOver && levelCorrect < targetWords.length,
    onWarning: () => audio.sfx("timerWarning"),
    onTimeout: () => {
      setTimedOut(true);
      setGameOver(true);
    },
  });

  const showBerryReaction = (reaction: "happy" | "surprised") => {
    if (berryTimerRef.current !== null) {
      window.clearTimeout(berryTimerRef.current);
    }
    setBerryReaction(reaction);
    berryTimerRef.current = window.setTimeout(() => {
      setBerryReaction("idle");
      berryTimerRef.current = null;
    }, 900);
  };

  const choose = (word: string, sound: number) => {
    if (result || gameOver || caught.includes(word)) return;
    const isCorrect = sound === level.target;
    setAttempts((value) => value + 1);
    if (isCorrect) {
      const nextCorrect = levelCorrect + 1;
      const nextCombo = combo + 1;
      const nextScore = score + 10 + Math.max(0, nextCombo - 1) * 2;
      setCaught((items) => [...items, word]);
      setLevelCorrect(nextCorrect);
      setCombo(nextCombo);
      setBestCombo((value) => Math.max(value, nextCombo));
      setScore(nextScore);
      showBerryReaction("happy");
      if (nextCorrect === targetWords.length) {
        const accuracy = Math.round((nextCorrect / (attempts + 1)) * 100);
        const stars = starsForAccuracy(accuracy / 100);
        const nextLevelStars = [...levelStars];
        nextLevelStars[levelIndex] = stars;
        setLevelStars(nextLevelStars);
        audio.speakWord(word, undefined, () => {
          window.setTimeout(() => {
            audio.silenceCompletion();
            setResult({ stars, accuracy });
            if (levelIndex === SOUND_LEVELS.length - 1) {
              const average = Math.round(
                nextLevelStars.reduce((sum, item) => sum + (item || 1), 0) /
                  SOUND_LEVELS.length,
              );
              onComplete(Math.max(1, average), nextScore);
            }
          }, RESULT_NARRATION_PAUSE_MS);
        });
      } else {
        audio.speakWord(word);
      }
    } else {
      audio.speakWord(word, "try-again");
      setCombo(0);
      setShaking(word);
      showBerryReaction("surprised");
      audio.sfx("wrong");
      const nextHearts = Math.max(0, hearts - 1);
      setHearts(nextHearts);
      if (nextHearts === 0) {
        setTimedOut(false);
        setGameOver(true);
      }
      window.setTimeout(() => setShaking(null), 500);
    }
  };

  const resetRound = () => {
    setRoundKey((value) => value + 1);
    setCaught([]);
    setShaking(null);
    setCombo(0);
    setAttempts(0);
    setLevelCorrect(0);
    if (berryTimerRef.current !== null) {
      window.clearTimeout(berryTimerRef.current);
      berryTimerRef.current = null;
    }
    setBerryReaction("idle");
    setResult(null);
  };

  const restartGame = () => {
    setLevelIndex(0);
    setRoundKey((value) => value + 1);
    setCaught([]);
    setShaking(null);
    setHearts(3);
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setAttempts(0);
    setLevelCorrect(0);
    setLevelStars([]);
    setTimedOut(false);
    setGameOver(false);
    setResult(null);
    if (berryTimerRef.current !== null) {
      window.clearTimeout(berryTimerRef.current);
      berryTimerRef.current = null;
    }
    setBerryReaction("idle");
    resetGameTimer();
  };

  if (result) {
    const final = levelIndex === SOUND_LEVELS.length - 1;
    return (
      <ResultScreen
        title="SOUND EXPLORER!"
        subtitle={`${level.letter} SOUND EXPEDITION`}
        stars={result.stars}
        score={score}
        accuracy={result.accuracy}
        bestCombo={bestCombo}
        badge={final ? "SHARP-EARED EXPLORER" : "SOUND EXPLORER"}
        theme="sound"
        final={final}
        onNext={() => {
          if (final) onHome();
          else {
            setLevelIndex((value) => value + 1);
            resetRound();
          }
        }}
        onReplay={resetRound}
        onHome={onHome}
      />
    );
  }

  return (
    <main
      className={`game-page hunt-game reward-${Math.min(levelCorrect, 4)} ${
        gameOver ? "is-game-over" : ""
      }`}
    >
      <GameHeader
        title="JUNGLE SOUND HUNT"
        level={levelIndex + 1}
        totalLevels={SOUND_LEVELS.length}
        score={score}
        audio={audio}
        onHome={onHome}
        onHelp={onHelp}
        showSoundToggle={false}
        extra={
          <>
            <GameCountdown seconds={timeLeft} />
            <span className="hearts">{"❤️".repeat(hearts)}</span>
            {combo > 1 && <span className="combo-pill">🔥 ×{combo}</span>}
          </>
        }
      />
      <section className="hunt-stage">
        <div
          className={`jungle-rewards progress-${Math.min(levelCorrect, 4)}`}
          aria-hidden="true"
        >
          <span className="alive-glow" />
          {Array.from({ length: 10 }, (_, index) => (
            <i
              className="hunt-firefly"
              key={index}
              style={{ "--i": index } as React.CSSProperties}
            />
          ))}
        </div>
        <div className="guide-bubble">
          <img
            className="guide-avatar"
            src={assetPath("assets/images/characters/miss-irish.png")}
            alt=""
            aria-hidden="true"
            draggable="false"
          />
          <p>
            <span>MISS IRISH SAYS</span>
            Listen with your explorer ears!
          </p>
        </div>
        <div className={`berry-reaction-card ${berryReaction}`}>
          <img
            className="berry-reaction-face"
            src={assetPath("assets/images/characters/straw-berry.png")}
            alt=""
            aria-hidden="true"
            draggable="false"
          />
          <span aria-live="polite">
            {berryReaction === "happy"
              ? "Yay!"
              : berryReaction === "surprised"
                ? "Oops! Try again!"
                : "I'm listening!"}
          </span>
        </div>
        <div className="target-sign">
          <span>FIND THE SOUND</span>
          <strong>{level.sounds[level.target]}</strong>
          <small>{level.labels[level.target]}</small>
          <button
            disabled={gameOver}
            onClick={() => {
              const targetSound = level.sounds[level.target];
              console.info("[Sound Hunt] HEAR clicked", {
                level: levelIndex + 1,
                phoneme: targetSound,
              });
              audio.hearPhoneme(targetSound, targetWords[0]);
            }}
            aria-label="Hear an example"
          >
            🔊 HEAR
          </button>
        </div>
        <div className="combo-feedback" aria-live="polite">
          {comboFeedback && <span key={combo}>{comboFeedback}</span>}
        </div>
        <p className="hunt-progress">
          Caught {levelCorrect} of {targetWords.length}
        </p>
        <div className="word-clearing">
          {words.map(({ word, sound }, index) => (
            <button
              key={word}
              className={`word-leaf leaf-${(index % 4) + 1} ${
                caught.includes(word) ? "caught" : ""
              } ${shaking === word ? "shake" : ""}`}
              onClick={() => {
                console.info("[Sound Hunt] word tile clicked", word.toUpperCase());
                choose(word, sound);
              }}
              disabled={gameOver || caught.includes(word)}
            >
              <span>{word.toUpperCase()}</span>
              {caught.includes(word) && <i>+10 ✨</i>}
            </button>
          ))}
        </div>
      </section>
      {gameOver && (
        <ForestSpiritGameOver
          audio={audio}
          gameLabel="JUNGLE SOUND HUNT"
          titleId="hunt-game-over-title"
          title={timedOut ? "TIME’S UP!" : undefined}
          message={timedOut ? "The Forest Spirit stopped your journey. Try again!" : undefined}
          onRetry={restartGame}
          onHome={onHome}
        />
      )}
    </main>
  );
}

type MagicStep = "add" | "transform" | "sound" | "word" | "summary";

const MAGIC_SOUND_CHOICES = {
  A: { short: "/æ/", shortLabel: "SHORT A", long: "/eɪ/", longLabel: "LONG A" },
  I: { short: "/ɪ/", shortLabel: "SHORT I", long: "/aɪ/", longLabel: "LONG I" },
  O: { short: "/ɒ/", shortLabel: "SHORT O", long: "/oʊ/", longLabel: "LONG O" },
  U: { short: "/ʌ/", shortLabel: "SHORT U", long: "/juː/", longLabel: "LONG U" },
} as const;

function MagicE({
  audio,
  onHome,
  onComplete,
  onHelp,
}: {
  audio: AudioTools;
  onHome: () => void;
  onComplete: (stars: number, score: number) => void;
  onHelp: () => void;
}) {
  const [levelIndex, setLevelIndex] = useState(0);
  const [pairIndex, setPairIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [gameOver, setGameOver] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [levelStars, setLevelStars] = useState<number[]>([]);
  const [step, setStep] = useState<MagicStep>("add");
  const [choiceFeedback, setChoiceFeedback] = useState<{
    type: "sound" | "word";
    value: string;
    status: "correct" | "wrong";
  } | null>(null);
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const [returning, setReturning] = useState(false);
  const [result, setResult] = useState<{ stars: number } | null>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const startRef = useRef({ x: 0, y: 0 });
  const movedRef = useRef(false);
  const level = MAGIC_LEVELS[levelIndex];
  const pair = level.pairs[pairIndex];
  const sounds = MAGIC_SOUND_CHOICES[level.letter];
  const transformed = step !== "add";
  const finalChallenge =
    levelIndex === MAGIC_LEVELS.length - 1 && pairIndex === level.pairs.length - 1;
  const laterRound = pairIndex >= Math.ceil(level.pairs.length / 2);
  const completedSteps =
    step === "add" ? 0 : step === "transform" || step === "sound" ? 1 : step === "word" ? 2 : 3;
  const otherMagic = level.pairs[(pairIndex + 1) % level.pairs.length].magic;
  const rawWordChoices = [pair.magic, pair.base, otherMagic];
  const choiceOffset = pairIndex % rawWordChoices.length;
  const wordChoices = [
    ...rawWordChoices.slice(choiceOffset),
    ...rawWordChoices.slice(0, choiceOffset),
  ];
  const activeTimedStep = step === "add" || step === "sound" || step === "word";
  const { seconds: timeLeft, reset: resetGameTimer } = useGameCountdown({
    resetKey: `${levelIndex}-${pairIndex}-${step}`,
    active:
      activeTimedStep &&
      !result &&
      !gameOver &&
      choiceFeedback?.status !== "correct",
    onWarning: () => audio.sfx("timerWarning"),
    onTimeout: () => {
      setTimedOut(true);
      setGameOver(true);
    },
  });

  const loseHeart = () => {
    const nextHearts = Math.max(0, hearts - 1);
    setHearts(nextHearts);
    if (nextHearts === 0) {
      setTimedOut(false);
      setGameOver(true);
    }
  };

  const solve = useCallback(() => {
    if (step !== "add" || gameOver) return;
    setStep("transform");
    setChoiceFeedback(null);
    setDrag({ x: 0, y: 0, active: false });
    setScore((value) => value + 5);
    audio.speak(pair.base);
    window.setTimeout(() => audio.speak(pair.magic), 550);
    window.setTimeout(() => setStep("sound"), 900);
  }, [audio, gameOver, pair.base, pair.magic, step]);

  const chooseSound = (choice: "short" | "long") => {
    if (step !== "sound" || choiceFeedback || gameOver) return;
    if (choice === "long") {
      setChoiceFeedback({ type: "sound", value: choice, status: "correct" });
      setScore((value) => value + 5);
      window.setTimeout(() => {
        setChoiceFeedback(null);
        setStep("word");
      }, 650);
    } else {
      setChoiceFeedback({ type: "sound", value: choice, status: "wrong" });
      setMistakes((value) => value + 1);
      loseHeart();
      audio.sfx("wrong");
      audio.feedback("try-again");
      window.setTimeout(() => setChoiceFeedback(null), 520);
    }
  };

  const chooseWord = (word: string) => {
    if (step !== "word" || choiceFeedback || gameOver) return;
    const isCorrect = word === pair.magic;
    if (isCorrect) {
      const finalPair = pairIndex === level.pairs.length - 1;
      const nextScore = score + 5;
      setChoiceFeedback({ type: "word", value: word, status: "correct" });
      setScore(nextScore);
      if (finalPair) {
        audio.speakWord(word, undefined, () => {
          setChoiceFeedback(null);
          setStep("summary");
          window.setTimeout(() => {
            const stars = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
            const nextLevelStars = [...levelStars];
            nextLevelStars[levelIndex] = stars;
            setLevelStars(nextLevelStars);
            audio.silenceCompletion();
            setResult({ stars });
            if (levelIndex === MAGIC_LEVELS.length - 1) {
              const average = Math.round(
                nextLevelStars.reduce((sum, item) => sum + (item || 1), 0) /
                  MAGIC_LEVELS.length,
              );
              onComplete(Math.max(1, average), nextScore);
            }
          }, RESULT_NARRATION_PAUSE_MS);
        });
      } else {
        audio.speakWord(word);
        window.setTimeout(() => {
          setChoiceFeedback(null);
          setStep("summary");
        }, 520);
      }
    } else {
      audio.speakWord(word, "try-again");
      setChoiceFeedback({ type: "word", value: word, status: "wrong" });
      setMistakes((value) => value + 1);
      loseHeart();
      audio.sfx("wrong");
      window.setTimeout(() => setChoiceFeedback(null), 520);
    }
  };

  useEffect(() => {
    if (
      step !== "summary" ||
      result ||
      pairIndex >= level.pairs.length - 1
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setPairIndex((value) => value + 1);
      setStep("add");
      setChoiceFeedback(null);
      setDrag({ x: 0, y: 0, active: false });
    }, 1300);
    return () => window.clearTimeout(timer);
  }, [level.pairs.length, pairIndex, result, step]);

  const returnLetter = () => {
    if (gameOver) return;
    setMistakes((value) => value + 1);
    loseHeart();
    setReturning(true);
    audio.sfx("wrong");
    audio.feedback("try-again");
    setDrag({ x: 0, y: 0, active: false });
    window.setTimeout(() => setReturning(false), 400);
  };

  const pointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (step !== "add" || gameOver) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    startRef.current = { x: event.clientX, y: event.clientY };
    movedRef.current = false;
    setDrag({ x: 0, y: 0, active: true });
  };

  const pointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag.active || gameOver) return;
    const x = event.clientX - startRef.current.x;
    const y = event.clientY - startRef.current.y;
    if (Math.abs(x) + Math.abs(y) > 8) movedRef.current = true;
    setDrag({ x, y, active: true });
  };

  const pointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag.active || gameOver) return;
    const box = dropRef.current?.getBoundingClientRect();
    const inside =
      box &&
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    setDrag((value) => ({ ...value, active: false }));
    if (inside) solve();
    else if (movedRef.current) returnLetter();
  };

  const resetLevel = () => {
    setPairIndex(0);
    setMistakes(0);
    setStep("add");
    setChoiceFeedback(null);
    setDrag({ x: 0, y: 0, active: false });
    setResult(null);
  };

  const restartMagicGame = () => {
    setLevelIndex(0);
    setPairIndex(0);
    setScore(0);
    setMistakes(0);
    setHearts(3);
    setTimedOut(false);
    setGameOver(false);
    setLevelStars([]);
    setStep("add");
    setChoiceFeedback(null);
    setDrag({ x: 0, y: 0, active: false });
    setReturning(false);
    setResult(null);
    movedRef.current = false;
    resetGameTimer();
  };

  if (result) {
    const final = levelIndex === MAGIC_LEVELS.length - 1;
    return (
      <ResultScreen
        title={final ? "MAGIC E MASTER!" : "LEVEL COMPLETE!"}
        subtitle={`${level.letter} MAGIC COMPLETE`}
        stars={result.stars}
        score={score}
        accuracy={Math.max(
          50,
          Math.round(
            ((level.pairs.length * 3) / (level.pairs.length * 3 + mistakes)) * 100,
          ),
        )}
        badge={final ? "MAGIC WORD MAKER" : undefined}
        final={final}
        onNext={() => {
          if (final) onHome();
          else {
            setLevelIndex((value) => value + 1);
            resetLevel();
          }
        }}
        onReplay={resetLevel}
        onHome={onHome}
      />
    );
  }

  const vowelIndex = pair.base.search(/[aeiou]/i);
  const transformedParts = transformed
    ? [
        pair.magic.slice(0, vowelIndex),
        pair.magic[vowelIndex],
        pair.magic.slice(vowelIndex + 1, -1),
        pair.magic.slice(-1),
      ]
    : [];
  const magicWordMarkup = transformed ? (
    <strong className="transformed-word">
      {transformedParts[0]}
      <em>{transformedParts[1]}</em>
      {transformedParts[2]}
      <i>{transformedParts[3]}</i>
    </strong>
  ) : null;
  const currentStep = step === "add" || step === "transform" ? 1 : step === "sound" ? 2 : 3;
  const instructionTitle = finalChallenge
    ? "Final Magic E Challenge"
    : step === "sound"
      ? "Choose the new sound!"
      : step === "word"
        ? "Find the new word!"
        : step === "summary"
          ? "Magic complete!"
          : "Add the magic E!";
  const instructionText =
    step === "add"
      ? "Drag it to the final space — or tap E."
      : step === "transform"
        ? "Watch the vowel change from short to long."
        : step === "sound"
          ? "Magic E makes the vowel say its name."
          : step === "word"
            ? "Choose the word you just made."
            : "A temple rune is glowing!";
  const feedbackClass = (type: "sound" | "word", value: string) =>
    choiceFeedback?.type === type && choiceFeedback.value === value ? choiceFeedback.status : "";

  return (
    <main className={`game-page magic-game ${gameOver ? "is-game-over" : ""}`}>
      <GameHeader
        title="MAGIC E ADVENTURE"
        level={levelIndex + 1}
        totalLevels={MAGIC_LEVELS.length}
        score={score}
        audio={audio}
        onHome={onHome}
        onHelp={onHelp}
        showSoundToggle={false}
        extra={
          <>
            <GameCountdown seconds={timeLeft} />
            <span className="hearts">{"❤️".repeat(hearts)}</span>
          </>
        }
      />
      <section className="magic-stage">
        <div className="temple-glow" aria-hidden="true" />
        <div className="magic-instruction">
          <span>{finalChallenge ? "✨ FINAL MAGIC E CHALLENGE" : "✨ TEMPLE CHALLENGE"}</span>
          <h1>{instructionTitle}</h1>
          <p>{instructionText}</p>
        </div>
        <div className="magic-progress">
          <span>
            WORD {pairIndex + 1} / {level.pairs.length} · STEP {currentStep} / 3
          </span>
          <ProgressBar value={pairIndex * 3 + completedSteps} max={level.pairs.length * 3} />
        </div>
        <div
          className={`magic-board magic-step-${step} ${transformed ? "is-magic" : ""} ${
            finalChallenge ? "final-magic-challenge" : ""
          }`}
        >
          <div
            className="magic-runes"
            aria-label={`${pairIndex + (step === "summary" ? 1 : 0)} temple runes illuminated`}
          >
            {level.pairs.map((item, index) => (
              <i
                className={index < pairIndex || (index === pairIndex && step === "summary") ? "lit" : ""}
                key={item.magic}
              >
                ✦
              </i>
            ))}
          </div>

          {step === "add" && (
            <div className="magic-add-step">
              <div className="base-word">
                <strong>{pair.base.toUpperCase()}</strong>
                <button
                  disabled={gameOver}
                  onClick={() => audio.speak(pair.base)}
                  aria-label={`Hear ${pair.base}`}
                >
                  🔊
                </button>
              </div>
              <span className="plus-sign">+</span>
              <div
                className={`drop-slot ${laterRound ? "subtle-drop" : ""}`}
                ref={dropRef}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  solve();
                }}
              >
                {laterRound ? (
                  <b>E?</b>
                ) : (
                  <>
                    <b>DROP E</b>
                    <small>HERE</small>
                  </>
                )}
              </div>
            </div>
          )}

          {step === "transform" && (
            <div className="magic-transformation" aria-live="polite">
              <span>{pair.base.toUpperCase()}</span>
              <b>→</b>
              {magicWordMarkup}
              <small>+5</small>
              <div className="magic-particles" aria-hidden="true">
                {Array.from({ length: finalChallenge ? 12 : 8 }, (_, index) => (
                  <i
                    key={index}
                    style={{
                      left: `${8 + ((index * 13) % 84)}%`,
                      top: `${12 + ((index * 29) % 72)}%`,
                      animationDelay: `${index * -90}ms`,
                    }}
                  >
                    ✦
                  </i>
                ))}
              </div>
            </div>
          )}

          {step === "sound" && (
            <div className="magic-challenge-content magic-sound-step">
              <h2>WHAT SOUND DOES {level.letter} MAKE NOW?</h2>
              <div className="magic-sound-choices">
                <button
                  className={feedbackClass("sound", "short")}
                  disabled={gameOver}
                  onClick={() => chooseSound("short")}
                >
                  <strong>{sounds.short}</strong>
                  <span>{sounds.shortLabel}</span>
                </button>
                <button
                  className={feedbackClass("sound", "long")}
                  disabled={gameOver}
                  onClick={() => chooseSound("long")}
                >
                  <strong>{sounds.long}</strong>
                  <span>{sounds.longLabel}</span>
                </button>
              </div>
            </div>
          )}

          {step === "word" && (
            <div className="magic-challenge-content magic-word-step">
              <h2>FIND THE NEW WORD!</h2>
              <div className="magic-word-choices">
                {wordChoices.map((word) => (
                  <button
                    className={feedbackClass("word", word)}
                    key={word}
                    disabled={gameOver}
                    onClick={() => chooseWord(word)}
                  >
                    {word.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === "summary" && (
            <div className="magic-round-summary" aria-live="polite">
              <span>{pair.icon}</span>
              <h2>MAGIC!</h2>
              <strong>
                {pair.base.toUpperCase()} <b>→</b> {pair.magic.toUpperCase()}
              </strong>
              <p>
                {sounds.short} <b>→</b> {sounds.long}
              </p>
              <small>+5 · RUNE UNLOCKED</small>
              <div className="magic-particles" aria-hidden="true">
                {Array.from({ length: finalChallenge ? 14 : 9 }, (_, index) => (
                  <i
                    key={index}
                    style={{
                      left: `${7 + ((index * 11) % 86)}%`,
                      top: `${10 + ((index * 31) % 76)}%`,
                      animationDelay: `${index * -85}ms`,
                    }}
                  >
                    ✦
                  </i>
                ))}
              </div>
            </div>
          )}
        </div>
        {step === "add" && (
          <button
            className={`magic-letter ${drag.active ? "dragging" : ""} ${
              returning ? "returning" : ""
            }`}
            disabled={gameOver}
            style={{ transform: `translate(${drag.x}px, ${drag.y}px)` }}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData("text/plain", "E");
              event.dataTransfer.effectAllowed = "move";
            }}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onClick={() => {
              if (!movedRef.current) solve();
            }}
            aria-label="Magic E. Drag to the word or tap to place it."
          >
            E<span>✨</span>
          </button>
        )}
        <p className="magic-hint">
          {step === "add" || step === "transform" ? (
            <><span>SHORT VOWEL</span> + CONSONANT + <b>MAGIC E</b></>
          ) : step === "sound" ? (
            <><b>MAGIC E</b> MAKES THE VOWEL SAY ITS NAME</>
          ) : step === "word" ? (
            <>LOOK FOR THE WORD WITH <b>MAGIC E</b></>
          ) : (
            <><b>THE TEMPLE MAGIC IS GROWING!</b></>
          )}
        </p>
      </section>
      {gameOver && (
        <ForestSpiritGameOver
          audio={audio}
          gameLabel="MAGIC E ADVENTURE"
          titleId="magic-game-over-title"
          title={timedOut ? "TIME’S UP!" : undefined}
          message={timedOut ? "The Forest Spirit stopped your journey. Try again!" : undefined}
          onRetry={restartMagicGame}
          onHome={onHome}
        />
      )}
    </main>
  );
}

type TempleRoom = {
  word: string;
  rule: string;
  background: string;
  options: { sound: string; label: string }[];
  correct: number;
};

const TEMPLE_ROOMS: TempleRoom[] = [
  {
    word: "cat",
    rule: "Short A /æ/",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-01-short-a-cat.png"),
    options: [
      { sound: "/æ/", label: "SHORT A" },
      { sound: "/eɪ/", label: "LONG A" },
    ],
    correct: 0,
  },
  {
    word: "cake",
    rule: "Long A /eɪ/",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-02-long-a-cake.png"),
    options: [
      { sound: "/æ/", label: "SHORT A" },
      { sound: "/eɪ/", label: "LONG A" },
    ],
    correct: 1,
  },
  {
    word: "pen",
    rule: "Short E /e/",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-03-short-e-pen.png"),
    options: [
      { sound: "/iː/", label: "LONG E" },
      { sound: "/e/", label: "SHORT E" },
    ],
    correct: 1,
  },
  {
    word: "he",
    rule: "Long E /iː/",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-04-long-e-he.png"),
    options: [
      { sound: "/iː/", label: "LONG E" },
      { sound: "/e/", label: "SHORT E" },
    ],
    correct: 0,
  },
  {
    word: "pig",
    rule: "Short I /ɪ/",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-05-short-i-pig.png"),
    options: [
      { sound: "/ɪ/", label: "SHORT I" },
      { sound: "/aɪ/", label: "LONG I" },
    ],
    correct: 0,
  },
  {
    word: "kite",
    rule: "Long I /aɪ/",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-06-long-i-kite.png"),
    options: [
      { sound: "/aɪ/", label: "LONG I" },
      { sound: "/ɪ/", label: "SHORT I" },
    ],
    correct: 0,
  },
  {
    word: "dog",
    rule: "Short O",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-07-short-o-dog.png"),
    options: [
      { sound: "/əʊ/", label: "LONG O" },
      { sound: "/ɒ/", label: "SHORT O" },
    ],
    correct: 1,
  },
  {
    word: "home",
    rule: "Long O /əʊ/",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-08-long-o-home.png"),
    options: [
      { sound: "/ɒ/", label: "SHORT O" },
      { sound: "/əʊ/", label: "LONG O" },
    ],
    correct: 1,
  },
  {
    word: "sun",
    rule: "Short U /ʌ/",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-09-short-u-sun.png"),
    options: [
      { sound: "/ʌ/", label: "SHORT U" },
      { sound: "/juː/", label: "LONG U" },
    ],
    correct: 0,
  },
  {
    word: "cube",
    rule: "Long U /juː/",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-10-long-u-cube.png"),
    options: [
      { sound: "/ʌ/", label: "SHORT U" },
      { sound: "/juː/", label: "LONG U" },
    ],
    correct: 1,
  },
  {
    word: "my",
    rule: "Y → /aɪ/",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-11-y-my.png"),
    options: [
      { sound: "/i/", label: "Y AS IN HAPPY" },
      { sound: "/aɪ/", label: "Y AS IN MY" },
    ],
    correct: 1,
  },
  {
    word: "happy",
    rule: "Y → /i/",
    background: assetPath("publicgame-assets/temple-rooms/temple-room-12-y-happy.png"),
    options: [
      { sound: "/aɪ/", label: "Y AS IN MY" },
      { sound: "/i/", label: "Y AS IN HAPPY" },
    ],
    correct: 1,
  },
];

function PhonicsTemple({
  audio,
  onHome,
  onComplete,
  onHelp,
}: {
  audio: AudioTools;
  onHome: () => void;
  onComplete: (stars: number, score: number) => void;
  onHelp: () => void;
}) {
  const [roomIndex, setRoomIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [gameOver, setGameOver] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [doorState, setDoorState] = useState<{
    correct?: number;
    wrong?: number;
  }>({});
  const [result, setResult] = useState<{ stars: number } | null>(null);
  const room = TEMPLE_ROOMS[roomIndex];
  const { seconds: timeLeft, reset: resetGameTimer } = useGameCountdown({
    resetKey: String(roomIndex),
    active: !result && !gameOver && doorState.correct === undefined,
    onWarning: () => audio.sfx("timerWarning"),
    onTimeout: () => {
      setTimedOut(true);
      setGameOver(true);
    },
  });

  const loseHeart = () => {
    const nextHearts = Math.max(0, hearts - 1);
    setHearts(nextHearts);
    if (nextHearts === 0) {
      setTimedOut(false);
      setGameOver(true);
    }
  };

  const chooseDoor = (optionIndex: number) => {
    if (doorState.correct !== undefined || gameOver) return;
    if (optionIndex === room.correct) {
      const nextScore = score + 12;
      setScore(nextScore);
      setDoorState({ correct: optionIndex });
      if (roomIndex < TEMPLE_ROOMS.length - 1) {
        audio.speakWord(room.word);
        window.setTimeout(() => {
          setRoomIndex((value) => value + 1);
          setDoorState({});
        }, 950);
      } else {
        audio.speakWord(room.word, undefined, () => {
          window.setTimeout(() => {
            const stars = wrong === 0 ? 3 : wrong <= 2 ? 2 : 1;
            audio.silenceCompletion();
            setResult({ stars });
            onComplete(stars, nextScore);
          }, RESULT_NARRATION_PAUSE_MS);
        });
      }
    } else {
      setWrong((value) => value + 1);
      loseHeart();
      setDoorState({ wrong: optionIndex });
      audio.sfx("wrong");
      audio.feedback("try-again");
      window.setTimeout(() => setDoorState({}), 600);
    }
  };

  const resetLevel = () => {
    setRoomIndex(0);
    setWrong(0);
    setDoorState({});
    setResult(null);
  };

  const restartTempleGame = () => {
    setRoomIndex(0);
    setScore(0);
    setWrong(0);
    setHearts(3);
    setTimedOut(false);
    setGameOver(false);
    setDoorState({});
    setResult(null);
    resetGameTimer();
  };

  if (result) {
    return (
      <ResultScreen
        title="YOU COMPLETED THE PHONICS TEMPLE!"
        subtitle="ALL 12 MAGICAL ROOMS CLEARED"
        stars={result.stars}
        score={score}
        accuracy={Math.max(
          50,
          Math.round((TEMPLE_ROOMS.length / (TEMPLE_ROOMS.length + wrong)) * 100),
        )}
        badge="JUNGLE PHONICS MASTER"
        final
        onNext={onHome}
        onReplay={resetLevel}
        onHome={onHome}
      />
    );
  }

  return (
    <main className={`game-page temple-game ${gameOver ? "is-game-over" : ""}`}>
      <GameHeader
        title="PHONICS TEMPLE"
        level={roomIndex + 1}
        totalLevels={TEMPLE_ROOMS.length}
        score={score}
        audio={audio}
        onHome={onHome}
        onHelp={onHelp}
        showSoundToggle={false}
        extra={
          <>
            <GameCountdown seconds={timeLeft} />
            <span className="hearts">{"❤️".repeat(hearts)}</span>
          </>
        }
      />
      <section
        className={`temple-stage ${doorState.correct !== undefined ? "room-cleared" : ""}`}
        style={{ "--temple-room-image": `url("${room.background}")` } as React.CSSProperties}
      >
        <div className="temple-room-transition" key={room.background} aria-hidden="true" />
        <div className="temple-path" aria-hidden="true">
          {TEMPLE_ROOMS.map((_, index) => (
            <i
              key={index}
              className={index <= roomIndex ? "visited" : ""}
            >
              {index < roomIndex ? "✓" : index + 1}
            </i>
          ))}
        </div>
        <div className="room-heading">
          <p>ROOM {roomIndex + 1} OF {TEMPLE_ROOMS.length}</p>
          <h1>Choose the sound door</h1>
        </div>
        <div className="temple-word">
          <span>READ THE WORD</span>
          <strong>{room.word.toUpperCase()}</strong>
          <button
            disabled={gameOver}
            onClick={() => audio.speak(room.word)}
            aria-label={`Hear ${room.word}`}
          >
            🔊
          </button>
        </div>
        <div className="doors">
          {room.options.map((option, index) => (
            <button
              key={`${room.word}-${option.sound}`}
              disabled={gameOver}
              className={`sound-door ${
                doorState.correct === index ? "open" : ""
              } ${doorState.wrong === index ? "shake wrong" : ""}`}
              onClick={() => chooseDoor(index)}
            >
              <div className="door-vines">☘</div>
              <span className="door-number">{["I", "II", "III"][index]}</span>
              <strong>{option.sound}</strong>
              <small>{option.label}</small>
              <i>{doorState.correct === index ? "OPEN!" : "ENTER"}</i>
            </button>
          ))}
        </div>
        {doorState.wrong !== undefined && (
          <div className="try-again">Almost! Try the other sound 🌿</div>
        )}
        {doorState.correct !== undefined && (
          <div className="door-success">GREAT JOB! +12 ✨</div>
        )}
      </section>
      {gameOver && (
        <ForestSpiritGameOver
          audio={audio}
          gameLabel="PHONICS TEMPLE"
          titleId="temple-game-over-title"
          title={timedOut ? "TIME’S UP!" : undefined}
          message={timedOut ? "The Forest Spirit stopped your journey. Try again!" : undefined}
          onRetry={restartTempleGame}
          onHome={onHome}
        />
      )}
    </main>
  );
}

export function GameApp() {
  const [view, setView] = useState<AppView>("home");
  const [modal, setModal] = useState<GameId | null>(null);
  const [progress, setProgress] = useState<Progress>(EMPTY_PROGRESS);
  const [mapPieces, setMapPieces] = useState<MapPieces>(EMPTY_MAP);
  const mapPiecesRef = useRef<MapPieces>(EMPTY_MAP);
  const [mapReward, setMapReward] = useState<MapReward | null>(null);
  const [gameRunKey, setGameRunKey] = useState(0);
  const [master, setMaster] = useState(false);
  const [masterCelebration, setMasterCelebration] = useState(false);
  const [pendingMaster, setPendingMaster] = useState(false);
  const { audio, unlockAudio } = useJungleAudio(
    view,
    masterCelebration || mapReward !== null,
  );

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("jungle-club-progress");
      const restoredProgress: Progress = saved
        ? { ...EMPTY_PROGRESS, ...JSON.parse(saved) }
        : EMPTY_PROGRESS;
      setProgress(restoredProgress);

      const savedMap = window.localStorage.getItem("jungle-adventure-map");
      const parsedMap = savedMap ? JSON.parse(savedMap) : EMPTY_MAP;
      const restoredMap: MapPieces = {
        hunt: parsedMap.hunt === true || restoredProgress.hunt.completed,
        magic: parsedMap.magic === true || restoredProgress.magic.completed,
        temple: parsedMap.temple === true || restoredProgress.temple.completed,
      };
      mapPiecesRef.current = restoredMap;
      setMapPieces(restoredMap);
      window.localStorage.setItem(
        "jungle-adventure-map",
        JSON.stringify(restoredMap),
      );
      setMaster(
        window.localStorage.getItem("jungle-phonics-master") === "true",
      );
    } catch {
      // The games remain fully playable when browser storage is unavailable.
    }
  }, []);

  const play = (id: GameId) => {
    unlockAudio();
    audio.sfx("click");
    setView(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const backHome = () => {
    audio.sfx("click");
    setView("home");
    if (pendingMaster) {
      audio.silenceCompletion();
      setMasterCelebration(true);
      setPendingMaster(false);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const complete = (id: GameId, stars: number, score: number) => {
    audio.silenceCompletion();
    if (!mapPiecesRef.current[id]) {
      const nextMap: MapPieces = {
        ...mapPiecesRef.current,
        [id]: true,
      };
      const pieceCount = Object.values(nextMap).filter(Boolean).length;
      mapPiecesRef.current = nextMap;
      setMapPieces(nextMap);
      setMapReward({
        game: id,
        count: pieceCount,
        complete: pieceCount === 3,
      });
      audio.mapPieceReveal();
      try {
        window.localStorage.setItem(
          "jungle-adventure-map",
          JSON.stringify(nextMap),
        );
      } catch {}
    }

    setProgress((current) => {
      const next: Progress = {
        ...current,
        [id]: {
          stars: Math.max(current[id].stars, stars),
          score: Math.max(current[id].score, score),
          completed: true,
        },
      };
      try {
        window.localStorage.setItem(
          "jungle-club-progress",
          JSON.stringify(next),
        );
      } catch {}
      const allComplete = Object.values(next).every((game) => game.completed);
      if (allComplete && !master) {
        setMaster(true);
        setPendingMaster(true);
        try {
          window.localStorage.setItem("jungle-phonics-master", "true");
        } catch {}
      }
      return next;
    });
  };

  const reset = () => {
    if (!window.confirm("Reset all stars, scores and badges?")) return;
    setProgress(EMPTY_PROGRESS);
    setMapPieces(EMPTY_MAP);
    mapPiecesRef.current = EMPTY_MAP;
    setMapReward(null);
    setMaster(false);
    setPendingMaster(false);
    setMasterCelebration(false);
    try {
      window.localStorage.removeItem("jungle-club-progress");
      window.localStorage.removeItem("jungle-phonics-master");
      window.localStorage.removeItem("jungle-adventure-map");
    } catch {}
    audio.sfx("click");
  };

  return (
    <div className="app-shell">
      {view === "home" && (
        <HomeScreen
          progress={progress}
          mapPieces={mapPieces}
          onPlay={play}
          onHelp={setModal}
          onOpenMap={() =>
            setMapReward({ game: null, count: 3, complete: true })
          }
          onReset={reset}
        />
      )}
      {view === "hunt" && (
        <SoundHunt
          key={`hunt-${gameRunKey}`}
          audio={audio}
          onHome={backHome}
          onComplete={(stars, score) => complete("hunt", stars, score)}
          onHelp={() => setModal("hunt")}
        />
      )}
      {view === "magic" && (
        <MagicE
          key={`magic-${gameRunKey}`}
          audio={audio}
          onHome={backHome}
          onComplete={(stars, score) => complete("magic", stars, score)}
          onHelp={() => setModal("magic")}
        />
      )}
      {view === "temple" && (
        <PhonicsTemple
          key={`temple-${gameRunKey}`}
          audio={audio}
          onHome={backHome}
          onComplete={(stars, score) => complete("temple", stars, score)}
          onHelp={() => setModal("temple")}
        />
      )}
      {view === "toucan" && (
        <ToucanPlaceholder
          audio={audio}
          onHome={backHome}
          onCertificate={() => {
            setView("certificate");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}
      {view === "certificate" && (
        <CertificateScreen audio={audio} onHome={backHome} />
      )}
      {modal && (
        <HowToPlayModal
          game={modal}
          onClose={() => {
            audio.sfx("click");
            setModal(null);
          }}
        />
      )}
      {masterCelebration && (
        <div className="modal-backdrop master-backdrop">
          <Confetti />
          <section className="master-modal" role="dialog" aria-modal="true">
            <div className="chest">🎁</div>
            <p>THE PHONICS TREASURE!</p>
            <h2>JUNGLE PHONICS MASTER</h2>
            {rating(3)}
            <p className="master-copy">
              You completed every jungle adventure!
            </p>
            <button
              className="button primary"
              onClick={() => {
                setMasterCelebration(false);
              }}
            >
              CLAIM BADGE 🏆
            </button>
          </section>
        </div>
      )}
      {mapReward && (
        <MapRewardModal
          reward={mapReward}
          pieces={mapPieces}
          onContinue={() => {
            audio.sfx("click");
            if (mapReward.complete) setPendingMaster(false);
            setMapReward(null);
            setView("home");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onReplay={() => {
            audio.sfx("click");
            setMapReward(null);
            setGameRunKey((value) => value + 1);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onFollow={() => {
            setPendingMaster(false);
            setMasterCelebration(false);
            setMapReward(null);
            setView("toucan");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}
    </div>
  );
}
