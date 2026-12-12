/* 音效 + 背景音樂：全部用 WebAudio 即時合成，不載入任何外部音檔。
   音樂是三首原創長循環（32 小節、多段落）：深夜爵士（預設）、
   和風輕音樂、輕快小調。有完整和弦進行、低音線、樂句留白，
   音色走電鋼琴/木吉他/柔和貝斯/輕刷鼓，加混響與延遲空間感。
   音效走木質敲擊、陶盤輕碰、柔和鈴聲，避開尖銳電子嗶聲；
   頻繁觸發的音效有節流與同時播放上限，避免疊加吵雜。
   瀏覽器規定要使用者先互動才能出聲，AudioContext 在第一次
   點擊/按鍵時才建立。 */

import { SFX_URLS, loadMusicUrl } from "./assets/audioAssets";

export type SfxName =
  | "click"
  | "pop"
  | "coin"
  | "eat"
  | "cat"
  | "merge"
  | "unlock"
  | "place"
  | "upgrade"
  | "error"
  | "fanfare"
  | "claim"
  | "speed"
  | "fresh"
  | "leave"
  | "rush"
  | "tea"
  | "cheer"
  | "golden";

export type MusicTrack = "jazz" | "wa" | "light";

export interface AudioPrefs {
  music: boolean;
  sfx: boolean;
  muted: boolean;
  volume: number; // 0..1
  track: MusicTrack;
}

const PREFS_KEY = "ao-noren-audio";
const DEFAULT_PREFS: AudioPrefs = {
  music: true,
  sfx: true,
  muted: false,
  volume: 0.75,
  track: "jazz",
};

let prefs: AudioPrefs = { ...DEFAULT_PREFS };
try {
  const raw = localStorage.getItem(PREFS_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
    prefs = {
      music: parsed.music !== false,
      sfx: parsed.sfx !== false,
      muted: parsed.muted === true,
      volume:
        typeof parsed.volume === "number"
          ? Math.min(1, Math.max(0, parsed.volume))
          : DEFAULT_PREFS.volume,
      track:
        parsed.track === "wa" || parsed.track === "light" || parsed.track === "jazz"
          ? parsed.track
          : DEFAULT_PREFS.track,
    };
  }
} catch {
  /* 存取不到就用預設 */
}

export const getAudioPrefs = (): AudioPrefs => ({ ...prefs });

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

/* 音樂是底、音效是點綴：音樂匯流排本身壓低，不蓋過音效 */
const MUSIC_LEVEL = 0.5;
const SFX_LEVEL = 0.8;

function applyGains() {
  if (!ctx || !master || !musicBus) return;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setTargetAtTime(prefs.muted ? 0 : prefs.volume, now, 0.05);
  musicBus.gain.cancelScheduledValues(now);
  musicBus.gain.setTargetAtTime(prefs.music ? MUSIC_LEVEL : 0, now, 0.25);
  syncMusicElement();
}

export function setAudioPrefs(next: Partial<AudioPrefs>): AudioPrefs {
  const trackChanged = next.track !== undefined && next.track !== prefs.track;
  prefs = { ...prefs, ...next };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* 記不住就算了，本次仍生效 */
  }
  applyGains();
  if (trackChanged) {
    // 換曲從頭播，避免舊曲的排程音符串進來
    if (ctx) {
      nextStep = 0;
      nextStepTime = ctx.currentTime + 0.12;
    }
    if (musicEl) {
      const el = musicEl;
      void loadMusicUrl(prefs.track).then((url) => {
        el.src = url;
        el.currentTime = 0;
        syncMusicElement();
      });
    }
  }
  syncMusicElement();
  if (prefs.music && !prefs.muted && musicFallback) startMusic();
  return getAudioPrefs();
}

/* ---------- 基礎合成 ---------- */

const mf = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

function tone(
  freq: number,
  dur: number,
  opts: {
    type?: OscillatorType;
    gain?: number;
    at?: number;
    slideTo?: number;
    bus?: GainNode | null;
    attack?: number;
    detune?: number;
    lowpass?: number;
  } = {},
) {
  if (!ctx) return;
  const bus = opts.bus ?? sfxBus;
  if (!bus) return;
  const t0 = opts.at ?? ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.detune) osc.detune.value = opts.detune;
  if (opts.slideTo) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.slideTo), t0 + dur);
  }
  const peak = opts.gain ?? 0.08;
  const attack = opts.attack ?? 0.008;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  if (opts.lowpass) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = opts.lowpass;
    osc.connect(g).connect(f).connect(bus);
  } else {
    osc.connect(g).connect(bus);
  }
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(
  dur: number,
  opts: {
    gain?: number;
    at?: number;
    from?: number;
    to?: number;
    type?: BiquadFilterType;
    q?: number;
    bus?: GainNode | null;
    attack?: number;
  } = {},
) {
  if (!ctx || !noiseBuffer) return;
  const bus = opts.bus ?? sfxBus;
  if (!bus) return;
  const t0 = opts.at ?? ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = opts.type ?? "bandpass";
  filter.Q.value = opts.q ?? 0.9;
  filter.frequency.setValueAtTime(opts.from ?? 1200, t0);
  if (opts.to) filter.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.04, t0 + (opts.attack ?? 0.015));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(bus);
  src.start(t0);
  src.stop(t0 + dur + 0.05);
}

/* ---------- 樂器音色（音樂） ---------- */

/* 電鋼琴：正弦基音 + 弱八度泛音 + 微失諧，圓潤溫暖 */
function epiano(midi: number, at: number, gain: number, dur = 2.2) {
  const f = mf(midi);
  tone(f, dur, { gain, at, bus: musicBus, attack: 0.012, lowpass: 2400 });
  tone(f * 2, dur * 0.55, { type: "triangle", gain: gain * 0.22, at, bus: musicBus, attack: 0.008, lowpass: 2600 });
  tone(f, dur * 0.9, { gain: gain * 0.35, at, bus: musicBus, attack: 0.02, detune: 4, lowpass: 2000 });
}

/* 木吉他撥弦：三角波 + 快速衰減的泛音，低通壓掉尖銳感 */
function guitar(midi: number, at: number, gain: number, dur = 1.6) {
  const f = mf(midi);
  tone(f, dur, { type: "triangle", gain, at, bus: musicBus, attack: 0.006, lowpass: 1800 });
  tone(f * 2, dur * 0.4, { gain: gain * 0.28, at, bus: musicBus, attack: 0.004, lowpass: 2200 });
  tone(f * 3, dur * 0.18, { gain: gain * 0.08, at, bus: musicBus, attack: 0.003, lowpass: 2400 });
}

/* 柔和貝斯：正弦為主、三角波補一點指板感 */
function bassNote(midi: number, at: number, gain: number, dur: number) {
  const f = mf(midi);
  tone(f, dur, { gain, at, bus: musicBus, attack: 0.02, lowpass: 700 });
  tone(f * 2, dur * 0.7, { type: "triangle", gain: gain * 0.25, at, bus: musicBus, attack: 0.015, lowpass: 900 });
}

/* 和弦墊：雙失諧正弦慢起音 */
function padChord(midis: number[], at: number, gain: number, dur: number) {
  for (const m of midis) {
    const f = mf(m);
    tone(f, dur, { gain, at, bus: musicBus, attack: dur * 0.35, detune: -5, lowpass: 1600 });
    tone(f, dur, { gain: gain * 0.8, at, bus: musicBus, attack: dur * 0.4, detune: 5, lowpass: 1600 });
  }
}

/* 輕刷鼓 / 沙鈴：低通噪聲，幾乎只是空氣感 */
function brush(at: number, gain: number, dur = 0.16) {
  noise(dur, { gain, at, from: 2600, to: 1400, q: 0.6, bus: musicBus, attack: 0.03 });
}
function shaker(at: number, gain: number) {
  noise(0.07, { gain, at, from: 6800, type: "highpass", bus: musicBus, attack: 0.012 });
}

/* ---------- 曲目資料 ----------
   每首 32 小節（A A' B A''），每小節一個和弦。
   chord: [低音根音 midi, 和弦音 midi...]
   melody: [八分音符位置（0..255）, midi, 長度（八分音符）, 力度 0..1]
   旋律刻意留白：一小節最多 3 個音，讓樂句呼吸。 */

interface TrackDef {
  bpm: number;
  swing: number; // 奇數八分音符延後比例
  style: "jazz" | "wa" | "light";
  chords: [number, ...number[]][];
  melody: [number, number, number, number][];
}

const BARS_TOTAL = 32;
const STEPS_TOTAL = BARS_TOTAL * 8;

/* 深夜爵士：F 大調 ii–V–I–vi，72 BPM，搖擺八分音符。
   Gm9=43|58,62,65,69  C9=36|52,58,62,67  Fmaj9=41|57,60,64,67
   Dm9=38|53,57,60,64  Bbmaj9=46|57,62,65,69  Am7=45|55,60,64
   G9=43|59,62,65,69 */
const JAZZ_A: TrackDef["chords"] = [
  [43, 58, 62, 65, 69], [36, 52, 58, 62, 67], [41, 57, 60, 64, 67], [38, 53, 57, 60, 64],
  [43, 58, 62, 65, 69], [36, 52, 58, 62, 67], [41, 57, 60, 64, 67], [41, 57, 60, 64, 67],
];
const JAZZ_B: TrackDef["chords"] = [
  [46, 57, 62, 65, 69], [45, 55, 60, 64], [38, 53, 57, 60, 64], [43, 59, 62, 65, 69],
  [43, 58, 62, 65, 69], [36, 52, 58, 62, 67], [41, 57, 60, 64, 67], [38, 53, 57, 60, 64],
];
/* 旋律樂句（8 小節）：起—承—轉—合，落在和弦音上 */
const JAZZ_MEL_A: [number, number, number, number][] = [
  [0, 74, 3, 0.9], [4, 72, 2, 0.7], [6, 69, 2, 0.75],          // Gm9: D5 C5 A4
  [8, 67, 2, 0.7], [11, 70, 2, 0.65], [13, 69, 3, 0.8],        // C9: G4 Bb4 A4
  [16, 69, 4, 0.9], [21, 72, 3, 0.7],                          // Fmaj9: A4 C5（留白）
  [24, 74, 3, 0.85], [28, 72, 2, 0.65], [30, 69, 2, 0.7],      // Dm9
  [32, 70, 3, 0.8], [36, 74, 2, 0.75], [38, 72, 2, 0.65],      // Gm9
  [40, 76, 3, 0.85], [44, 74, 4, 0.8],                         // C9: E5 D5
  [48, 72, 6, 0.9],                                            // Fmaj9: C5 長音
  [58, 69, 2, 0.6], [60, 67, 2, 0.55], [62, 65, 2, 0.6],       // 收尾下行
];
const JAZZ_MEL_A2: [number, number, number, number][] = [
  [0, 77, 3, 0.9], [4, 74, 2, 0.7], [6, 72, 2, 0.7],
  [8, 74, 4, 0.85], [13, 72, 3, 0.7],
  [16, 76, 3, 0.85], [20, 72, 2, 0.65], [22, 69, 2, 0.7],
  [24, 69, 6, 0.85],
  [32, 74, 2, 0.75], [35, 77, 3, 0.85], [38, 74, 2, 0.7],
  [40, 72, 3, 0.75], [44, 70, 2, 0.65], [46, 69, 2, 0.7],
  [48, 69, 8, 0.9],
  [56, 67, 2, 0.55], [59, 65, 5, 0.6],
];
const JAZZ_MEL_B: [number, number, number, number][] = [
  [0, 74, 4, 0.85], [5, 77, 3, 0.8],                           // Bbmaj9
  [8, 76, 3, 0.8], [12, 72, 2, 0.65], [14, 69, 2, 0.7],        // Am7
  [16, 74, 6, 0.9],                                            // Dm9 長音
  [24, 71, 3, 0.8], [28, 74, 2, 0.7], [30, 72, 2, 0.65],       // G9: B4 D5 C5
  [32, 70, 4, 0.8], [37, 69, 3, 0.7],                          // Gm9
  [40, 67, 2, 0.65], [43, 70, 2, 0.7], [45, 72, 3, 0.8],       // C9 上行
  [48, 74, 4, 0.9], [53, 72, 3, 0.7],                          // Fmaj9
  [56, 69, 8, 0.8],                                            // Dm9 收
];

/* 和風輕音樂：D 大調 Dmaj9–Bm7–Gmaj9–A9，76 BPM，木吉他旋律。
   Dmaj9=38|54,57,61,64  Bm7=35|50,54,57,62  Gmaj9=43|55,59,62,66
   A9=45|52,55,61,64  Em9=40|52,55,59,62  F#m7=42|52,57,61 */
const WA_A: TrackDef["chords"] = [
  [38, 54, 57, 61, 64], [35, 50, 54, 57, 62], [43, 55, 59, 62, 66], [45, 52, 55, 61, 64],
  [38, 54, 57, 61, 64], [35, 50, 54, 57, 62], [43, 55, 59, 62, 66], [45, 52, 55, 61, 64],
];
const WA_B: TrackDef["chords"] = [
  [40, 52, 55, 59, 62], [42, 52, 57, 61], [43, 55, 59, 62, 66], [45, 52, 55, 61, 64],
  [38, 54, 57, 61, 64], [35, 50, 54, 57, 62], [40, 52, 55, 59, 62], [45, 52, 55, 61, 64],
];
/* D 五聲音階（D E F# A B）樂句，大量留白 */
const WA_MEL_A: [number, number, number, number][] = [
  [0, 74, 4, 0.9], [6, 71, 2, 0.7],                            // D5 B4
  [8, 69, 6, 0.85],                                            // A4 長音
  [16, 71, 3, 0.8], [20, 74, 2, 0.7], [22, 76, 2, 0.75],       // B4 D5 E5
  [24, 78, 6, 0.85],                                           // F#5
  [32, 76, 3, 0.8], [36, 74, 2, 0.7], [38, 71, 2, 0.65],
  [40, 69, 8, 0.85],
  [48, 71, 3, 0.75], [52, 74, 2, 0.7], [54, 71, 2, 0.65],
  [56, 69, 3, 0.7], [60, 66, 5, 0.65],                         // 落 F#4
];
const WA_MEL_A2: [number, number, number, number][] = [
  [0, 78, 4, 0.9], [6, 76, 2, 0.7],
  [8, 74, 6, 0.85],
  [16, 76, 3, 0.8], [20, 78, 2, 0.75], [22, 81, 2, 0.8],       // 到 A5
  [24, 78, 6, 0.85],
  [32, 74, 3, 0.8], [36, 71, 2, 0.65], [38, 69, 2, 0.7],
  [40, 71, 8, 0.85],
  [48, 74, 3, 0.75], [52, 71, 2, 0.65], [54, 69, 2, 0.7],
  [56, 66, 8, 0.7],
];
const WA_MEL_B: [number, number, number, number][] = [
  [0, 76, 6, 0.85],                                            // Em9: E5
  [8, 78, 3, 0.8], [12, 76, 2, 0.65], [14, 74, 2, 0.7],        // F#m7
  [16, 71, 6, 0.85],                                           // Gmaj9: B4
  [24, 73, 3, 0.8], [28, 76, 2, 0.7], [30, 74, 2, 0.65],       // A9: C#5
  [32, 74, 8, 0.9],
  [40, 71, 3, 0.75], [44, 69, 2, 0.65], [46, 66, 2, 0.6],
  [48, 64, 6, 0.7],                                            // Em9: E4
  [56, 66, 8, 0.65],
];

/* 輕快小調：C 大調 Cmaj9–Am7–Fmaj9–G9，100 BPM。
   Cmaj9=36|52,55,59,62  Am7=45|52,55,60,64  Fmaj9=41|53,57,60,64
   G9=43|53,59,62,65  Dm9=38|53,57,60,64  Em7=40|52,55,59,62 */
const LIGHT_A: TrackDef["chords"] = [
  [36, 52, 55, 59, 62], [45, 52, 55, 60, 64], [41, 53, 57, 60, 64], [43, 53, 59, 62, 65],
  [36, 52, 55, 59, 62], [45, 52, 55, 60, 64], [41, 53, 57, 60, 64], [43, 53, 59, 62, 65],
];
const LIGHT_B: TrackDef["chords"] = [
  [38, 53, 57, 60, 64], [40, 52, 55, 59, 62], [41, 53, 57, 60, 64], [43, 53, 59, 62, 65],
  [36, 52, 55, 59, 62], [45, 52, 55, 60, 64], [38, 53, 57, 60, 64], [43, 53, 59, 62, 65],
];
const LIGHT_MEL_A: [number, number, number, number][] = [
  [0, 72, 2, 0.85], [3, 76, 2, 0.8], [6, 74, 2, 0.7],          // C5 E5 D5
  [8, 72, 4, 0.85], [13, 69, 3, 0.7],                          // Am7
  [16, 69, 2, 0.8], [19, 72, 2, 0.75], [22, 74, 2, 0.7],       // Fmaj9
  [24, 74, 4, 0.85], [29, 71, 3, 0.7],                         // G9
  [32, 72, 2, 0.85], [35, 79, 3, 0.85], [38, 76, 2, 0.75],
  [40, 76, 4, 0.85], [45, 74, 3, 0.7],
  [48, 72, 6, 0.9],
  [56, 71, 2, 0.65], [59, 74, 2, 0.7], [61, 72, 3, 0.75],
];
const LIGHT_MEL_A2: [number, number, number, number][] = [
  [0, 76, 2, 0.85], [3, 79, 2, 0.85], [6, 76, 2, 0.75],
  [8, 74, 4, 0.8], [13, 72, 3, 0.7],
  [16, 74, 2, 0.8], [19, 77, 3, 0.85], [22, 74, 2, 0.7],
  [24, 71, 6, 0.85],
  [32, 72, 2, 0.8], [35, 74, 2, 0.75], [38, 76, 2, 0.8],
  [40, 79, 4, 0.85], [45, 76, 3, 0.75],
  [48, 74, 6, 0.85],
  [56, 72, 8, 0.8],
];
const LIGHT_MEL_B: [number, number, number, number][] = [
  [0, 74, 3, 0.85], [4, 72, 2, 0.7], [6, 69, 2, 0.7],          // Dm9
  [8, 71, 4, 0.85], [13, 74, 3, 0.75],                         // Em7
  [16, 77, 3, 0.85], [20, 74, 2, 0.7], [22, 72, 2, 0.7],       // Fmaj9
  [24, 74, 6, 0.85],                                           // G9
  [32, 76, 2, 0.85], [35, 72, 2, 0.7], [38, 74, 2, 0.75],
  [40, 72, 4, 0.85], [45, 69, 3, 0.7],
  [48, 74, 4, 0.85], [53, 72, 3, 0.7],
  [56, 71, 8, 0.75],
];

function buildTrack(
  bpm: number,
  swing: number,
  style: TrackDef["style"],
  a: TrackDef["chords"],
  b: TrackDef["chords"],
  melA: [number, number, number, number][],
  melA2: [number, number, number, number][],
  melB: [number, number, number, number][],
): TrackDef {
  const shift = (mel: [number, number, number, number][], by: number) =>
    mel.map(([s, m, l, v]) => [s + by, m, l, v] as [number, number, number, number]);
  return {
    bpm,
    swing,
    style,
    chords: [...a, ...a, ...b, ...a],
    melody: [...melA, ...shift(melA2, 64), ...shift(melB, 128), ...shift(melA, 192)],
  };
}

const TRACKS: Record<MusicTrack, TrackDef> = {
  jazz: buildTrack(72, 0.14, "jazz", JAZZ_A, JAZZ_B, JAZZ_MEL_A, JAZZ_MEL_A2, JAZZ_MEL_B),
  wa: buildTrack(76, 0, "wa", WA_A, WA_B, WA_MEL_A, WA_MEL_A2, WA_MEL_B),
  light: buildTrack(100, 0.05, "light", LIGHT_A, LIGHT_B, LIGHT_MEL_A, LIGHT_MEL_A2, LIGHT_MEL_B),
};

let musicTimer: ReturnType<typeof setInterval> | null = null;
let nextStep = 0;
let nextStepTime = 0;

function scheduleStep(track: TrackDef, step: number, at: number) {
  const eighth = 60 / track.bpm / 2;
  const bar = Math.floor(step / 8);
  const inBar = step % 8;
  const section = Math.floor(bar / 8); // 0 A, 1 A', 2 B, 3 A''
  const chord = track.chords[bar] as [number, ...number[]];
  const root = chord[0];
  const tones = chord.slice(1);
  const t = at + (inBar % 2 === 1 ? track.swing * eighth : 0);

  if (track.style === "jazz") {
    // 貝斯：1 拍根音、3 拍五度/八度交替，偶爾走音接近下一和弦
    if (inBar === 0) bassNote(root + 12, t, 0.16, eighth * 3.6);
    if (inBar === 4) bassNote(root + (bar % 2 === 0 ? 19 : 24), t, 0.13, eighth * 3.4);
    if (inBar === 7 && bar % 4 === 3) {
      const nextRoot = (track.chords[(bar + 1) % BARS_TOTAL] as [number, ...number[]])[0];
      bassNote(nextRoot + 11, t, 0.09, eighth * 0.95);
    }
    // 電鋼琴伴奏：2、4 拍前的輕和弦（B 段改和弦墊）
    if (section === 2) {
      if (inBar === 0) padChord(tones, t, 0.028, eighth * 8.5);
    } else {
      if (inBar === 2) for (const m of tones.slice(0, 3)) epiano(m + 12, t, 0.045, 1.4);
      if (inBar === 5) for (const m of tones.slice(1, 4)) epiano(m + 12, t, 0.038, 1.2);
    }
    // 刷鼓 2、4 拍 + 沙鈴八分音符
    if (inBar === 2 || inBar === 6) brush(t, 0.035);
    shaker(t, inBar % 2 === 0 ? 0.008 : 0.013);
  } else if (track.style === "wa") {
    if (inBar === 0) bassNote(root + 12, t, 0.15, eighth * 7);
    if (inBar === 4) bassNote(root + 19, t, 0.1, eighth * 3.6);
    if (inBar === 0) padChord(tones.slice(0, 3), t, 0.024, eighth * 8.5);
    // 木吉他分解和弦（B 段更密一點）
    const arpSteps = section === 2 ? [0, 2, 4, 6] : [0, 3, 6];
    const arpIdx = arpSteps.indexOf(inBar);
    if (arpIdx >= 0) {
      const m = tones[arpIdx % tones.length] as number;
      guitar(m + 12, t, 0.05, 1.8);
    }
    if (inBar % 2 === 1) shaker(t, 0.01);
  } else {
    // 輕快：貝斯四分音符根-三-五-八度，電鋼琴 1、3 拍和弦
    const bassLine = [12, 16, 19, 24];
    if (inBar % 2 === 0) {
      bassNote(root + (bassLine[inBar / 2] as number), t, 0.13, eighth * 1.9);
    }
    if (inBar === 0 || inBar === 4) {
      for (const m of tones.slice(0, 3)) epiano(m + 12, t, 0.042, 1.1);
    }
    if (section === 2 && inBar === 0) padChord(tones, t, 0.02, eighth * 8.5);
    if (inBar === 2 || inBar === 6) brush(t, 0.028, 0.12);
    shaker(t, inBar % 2 === 0 ? 0.007 : 0.012);
  }

  // 主旋律
  for (const [s, midi, len, vel] of track.melody) {
    if (s !== step) continue;
    const dur = Math.max(0.5, len * eighth * 1.6);
    if (track.style === "wa") guitar(midi, t, 0.11 * vel + 0.03, dur + 0.6);
    else epiano(midi, t, 0.1 * vel + 0.03, dur + 0.8);
  }
}

/* ---------- 真素材音樂（CC0，見選單「素材出處」） ----------
   主要音樂用音檔循環播放；載入失敗才退回上面的合成曲備援。
   切到背景暫停、回前景自動恢復（visibility/focus/pageshow/任意觸控）。 */

let musicEl: HTMLAudioElement | null = null;
let musicFallback = false; // 音檔載入失敗時改用合成曲

const shouldPlayMusic = () =>
  prefs.music && !prefs.muted && document.visibilityState === "visible";

function syncMusicElement() {
  if (!musicEl) return;
  musicEl.volume = prefs.muted || !prefs.music ? 0 : Math.min(1, prefs.volume * 0.55);
  if (shouldPlayMusic() && !musicFallback) {
    if (musicEl.paused) void musicEl.play().catch(() => { /* 等下一次觸控再恢復 */ });
  } else if (!musicEl.paused) {
    musicEl.pause();
  }
}

function ensureMusicElement() {
  if (musicEl) return;
  musicEl = new Audio();
  void loadMusicUrl(prefs.track).then((url) => {
    if (musicEl && !musicEl.src) {
      musicEl.src = url;
      syncMusicElement();
    }
  });
  musicEl.loop = true;
  musicEl.preload = "auto";
  musicEl.addEventListener("error", () => {
    musicFallback = true;
    if (shouldPlayMusic()) startMusic();
  });
  syncMusicElement();
}

/* 回前景/任意觸控時恢復：AudioContext 不能卡在 suspended，
   音樂從暫停處繼續（音檔 currentTime 不重置、合成排程不爆發補音） */
function resumeAudio() {
  if (ctx && ctx.state === "suspended" && document.visibilityState === "visible") {
    void ctx.resume();
    if (nextStepTime < ctx.currentTime) nextStepTime = ctx.currentTime + 0.1;
  }
  ensureMusicElement();
  syncMusicElement();
  if (musicFallback && shouldPlayMusic()) startMusic();
}

let resumeListenersOn = false;
function installResumeListeners() {
  if (resumeListenersOn) return;
  resumeListenersOn = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      // 切背景：暫停音樂與 AudioContext，不在背景偷偷播
      musicEl?.pause();
      if (ctx && ctx.state === "running") void ctx.suspend();
    } else {
      resumeAudio();
    }
  });
  window.addEventListener("focus", resumeAudio);
  window.addEventListener("pageshow", resumeAudio);
  // 自動播放政策擋住時，玩家點任何地方音樂就回來
  window.addEventListener("pointerdown", resumeAudio, { passive: true });
  window.addEventListener("touchend", resumeAudio, { passive: true });
}

function startMusic() {
  if (!ctx || musicTimer !== null) return;
  nextStep = 0;
  nextStepTime = ctx.currentTime + 0.08;
  musicTimer = setInterval(() => {
    if (!ctx) return;
    const track = TRACKS[prefs.track];
    const eighth = 60 / track.bpm / 2;
    while (nextStepTime < ctx.currentTime + 0.7) {
      if (prefs.music && !prefs.muted) scheduleStep(track, nextStep, nextStepTime);
      nextStep = (nextStep + 1) % STEPS_TOTAL;
      nextStepTime += eighth;
    }
  }, 200);
}

/* ---------- 啟動（第一次使用者互動） ---------- */

function makeImpulse(seconds: number, decay: number): AudioBuffer | null {
  if (!ctx) return null;
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return buffer;
}

export function unlockAudio() {
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    // 總線壓縮，避免多音疊加爆音
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    comp.connect(ctx.destination);
    master = ctx.createGain();
    master.connect(comp);

    // 混響（生成的脈衝響應，約 1.9 秒小店空間感）
    const convolver = ctx.createConvolver();
    convolver.buffer = makeImpulse(1.9, 2.6);
    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.55;
    convolver.connect(reverbOut).connect(master);
    const musicReverbSend = ctx.createGain();
    musicReverbSend.gain.value = 0.5;
    musicReverbSend.connect(convolver);
    const sfxReverbSend = ctx.createGain();
    sfxReverbSend.gain.value = 0.16;
    sfxReverbSend.connect(convolver);

    // 音樂延遲：附點八分回聲，低通讓回聲變暗不搶戲
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.42;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 1800;
    const delayFb = ctx.createGain();
    delayFb.gain.value = 0.3;
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.16;
    delay.connect(delayFilter).connect(delayFb).connect(delay);
    delay.connect(delayOut).connect(master);

    const musicFilter = ctx.createBiquadFilter();
    musicFilter.type = "lowpass";
    musicFilter.frequency.value = 2800;
    musicBus = ctx.createGain();
    musicBus.connect(musicFilter);
    musicFilter.connect(master);
    musicFilter.connect(musicReverbSend);
    musicFilter.connect(delay);

    const sfxFilter = ctx.createBiquadFilter();
    sfxFilter.type = "lowpass";
    sfxFilter.frequency.value = 5200;
    sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_LEVEL;
    sfxBus.connect(sfxFilter);
    sfxFilter.connect(master);
    sfxFilter.connect(sfxReverbSend);

    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    installResumeListeners();
    loadSamples();
    applyGains();
  }
  installResumeListeners();
  resumeAudio();
}

/* ---------- 音效 ----------
   音色：木質敲擊、陶盤輕碰、柔和鈴聲、輕柔水聲。
   連擊音高走 F 大調五聲音階，跟預設爵士曲同調性，不打架。 */

const lastPlayed = new Map<SfxName, number>();
const THROTTLE_MS: Partial<Record<SfxName, number>> = {
  coin: 140,
  eat: 90,
  cat: 180,
  speed: 450,
  fresh: 450,
  leave: 500,
  tea: 800,
  click: 70,
  pop: 90,
  merge: 160,
};
/* 同時播放上限：低優先音效在忙碌時直接跳過，避免疊加吵雜 */
const LOW_PRIORITY: ReadonlySet<SfxName> = new Set(["coin", "eat", "click", "pop", "speed", "fresh"]);
let recentSfx: number[] = [];

/* F 大調五聲音階（F G A C D），連擊越高沿音階往上 */
const PENTA = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89];
const pentaNote = (intensity: number) =>
  mf(PENTA[Math.min(PENTA.length - 1, Math.max(0, Math.floor(intensity / 2)))] as number);

/* 柔和鈴聲：正弦 + 弱非諧泛音，長衰減 */
function bell(freq: number, at: number, gain: number, dur = 0.7) {
  tone(freq, dur, { gain, at, attack: 0.004, lowpass: 4200 });
  tone(freq * 2.76, dur * 0.35, { gain: gain * 0.18, at, attack: 0.003, lowpass: 4600 });
  tone(freq * 2, dur * 0.5, { gain: gain * 0.25, at, attack: 0.004, lowpass: 4200 });
}

/* 木質敲擊：短正弦音高微降 + 低通噪聲 */
function wood(freq: number, at: number, gain: number, dur = 0.16) {
  tone(freq, dur, { gain, at, slideTo: freq * 0.82, attack: 0.003, lowpass: 1600 });
  noise(0.04, { gain: gain * 0.35, at, from: 1100, to: 500, q: 0.7, attack: 0.002 });
}

/* 陶盤輕碰：窄頻噪聲 + 弱高音正弦 */
function ceramic(at: number, gain: number, freq = 2100) {
  noise(0.09, { gain, at, from: freq, q: 6, attack: 0.002 });
  tone(freq * 1.02, 0.28, { gain: gain * 0.5, at, attack: 0.002, lowpass: 4200 });
}

/* 馬林巴：正弦 + 四倍泛音一點點 */
function marimba(freq: number, at: number, gain: number, dur = 0.5) {
  tone(freq, dur, { gain, at, attack: 0.004, lowpass: 3000 });
  tone(freq * 4, dur * 0.22, { gain: gain * 0.12, at, attack: 0.003, lowpass: 4200 });
}

/* ---------- 真素材音效（Kenney CC0，見選單「素材出處」） ----------
   解碼後用 WebAudio 播放，可調音高（連擊）與音量；
   還沒載入或載入失敗時退回下面的合成音效。貓叫與急行風聲
   沒有合適 CC0 素材，保留合成。 */

const sampleBuffers = new Map<string, AudioBuffer>();
let samplesLoading = false;

function loadSamples() {
  if (!ctx || samplesLoading) return;
  samplesLoading = true;
  for (const [name, url] of Object.entries(SFX_URLS)) {
    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((buf) => ctx?.decodeAudioData(buf))
      .then((decoded) => {
        if (decoded) sampleBuffers.set(name, decoded);
      })
      .catch(() => { /* 載不到就用合成備援 */ });
  }
}

function playSample(name: string, gain: number, rate = 1, delay = 0): boolean {
  if (!ctx || !sfxBus) return false;
  const buffer = sampleBuffers.get(name);
  if (!buffer) return false;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(sfxBus);
  src.start(ctx.currentTime + delay);
  return true;
}

/** intensity：連擊數之類，讓音高沿五聲音階升高（0 起） */
export function playSfx(name: SfxName, intensity = 0) {
  if (!ctx || !prefs.sfx || prefs.muted) return;
  const nowMs = performance.now();
  const throttle = THROTTLE_MS[name] ?? 0;
  if (nowMs - (lastPlayed.get(name) ?? -Infinity) < throttle) return;
  recentSfx = recentSfx.filter((ts) => nowMs - ts < 300);
  if (LOW_PRIORITY.has(name) && recentSfx.length >= 7) return;
  lastPlayed.set(name, nowMs);
  recentSfx.push(nowMs);
  const t = ctx.currentTime;
  const jitter = 0.99 + Math.random() * 0.02;
  const note = pentaNote(intensity);
  const comboRate = Math.pow(2, Math.min(10, Math.max(0, intensity)) / 24);

  // 真素材優先；回傳 true 表示已播放，不再跑合成版
  const sampled = ((): boolean => {
    switch (name) {
      case "click": return playSample("click", 0.5, jitter);
      case "pop": return playSample("plate", 0.55, jitter);
      case "coin": return playSample("coins", 0.32, comboRate * jitter);
      case "eat": return playSample("soft", 0.75, comboRate) || playSample("pluck", 0.5, comboRate);
      case "merge": return playSample("merge", 0.6, jitter);
      case "unlock": return playSample("unlock", 0.6, 1);
      case "place": return playSample("wood", 0.75, jitter);
      case "upgrade": return playSample("confirm", 0.55, jitter);
      case "error": return playSample("bong", 0.5, 0.9);
      case "fanfare": return playSample("fanfare", 0.7, 1);
      case "claim": return playSample("glass", 0.5, jitter);
      case "fresh": return playSample("glass2", 0.42, jitter);
      case "leave": return playSample("back", 0.5, 0.95);
      case "tea": {
        const ok = playSample("plate2", 0.5, jitter, 0.18);
        if (ok) noise(0.4, { gain: 0.02, at: t, from: 1200, to: 650, q: 1, attack: 0.06 });
        return ok;
      }
      case "cheer": {
        const ok = playSample("woodHeavy", 0.85, 1);
        if (ok) {
          playSample("woodHeavy", 0.85, 1, 0.22);
          playSample("merge", 0.55, 1.12, 0.44);
        }
        return ok;
      }
      case "golden": return playSample("golden", 0.6, jitter);
      case "rush": return playSample("confirm", 0.55, 1.18);
      default: return false; // cat / speed 保留合成
    }
  })();
  if (sampled) return;

  switch (name) {
    case "click": // 按鈕：木質輕敲
      wood(520 * jitter, t, 0.05, 0.09);
      break;
    case "pop": // 出餐：陶盤放上輸送帶
      ceramic(t, 0.035, 1900 * jitter);
      wood(300 * jitter, t, 0.07, 0.14);
      break;
    case "coin": // 收銀入帳：兩顆柔鈴，音高隨連擊沿音階
      bell(note * 2, t, 0.028, 0.45);
      bell(note * 3, t + 0.06, 0.02, 0.55);
      break;
    case "eat": // 客人吃掉：滿足的木質 pop + 柔鈴
      tone(280, 0.14, { gain: 0.09, at: t, slideTo: 520, lowpass: 1800 });
      marimba(note * 2, t + 0.06, 0.045, 0.5);
      break;
    case "cat": // 貓客人：柔和兩聲上揚（正弦滑音 + 顫音感泛音）
      tone(660, 0.18, { gain: 0.055, at: t, slideTo: 880, attack: 0.03, lowpass: 2400 });
      tone(740, 0.24, { gain: 0.05, at: t + 0.16, slideTo: 990, attack: 0.03, lowpass: 2400 });
      break;
    case "merge": // 合成升級：馬林巴琶音 F-A-C-F
      [65, 69, 72, 77].forEach((m, i) => marimba(mf(m + 12), t + i * 0.07, 0.055, 0.6));
      ceramic(t + 0.21, 0.02, 2400);
      break;
    case "unlock": // 新壽司解鎖：柔鈴琶音 + 低音墊
      [69, 72, 77, 81].forEach((m, i) => bell(mf(m + 12), t + i * 0.1, 0.04, 0.9));
      tone(mf(53), 0.9, { gain: 0.035, at: t, attack: 0.05, lowpass: 1200 });
      break;
    case "place": // 放站點：木頭落下 + 陶盤
      wood(180, t, 0.13, 0.22);
      ceramic(t + 0.04, 0.03, 1700);
      marimba(mf(72), t + 0.07, 0.04, 0.45);
      break;
    case "upgrade": // 強化：木琴三音上行
      [69, 74, 77].forEach((m, i) => marimba(mf(m + 12), t + i * 0.08, 0.05, 0.55));
      break;
    case "error": // 金幣不夠：低沉木敲兩下，不刺耳
      wood(196, t, 0.07, 0.18);
      wood(175, t + 0.14, 0.06, 0.22);
      break;
    case "fanfare": // 開新店 / 轉生：柔鈴 + 馬林巴和弦進行
      [65, 69, 72, 77, 72, 77].forEach((m, i) => {
        marimba(mf(m + 12), t + i * 0.14, 0.055, 0.8);
        bell(mf(m + 24), t + i * 0.14, 0.018, 0.9);
      });
      tone(mf(41), 1.4, { gain: 0.05, at: t, attack: 0.04, lowpass: 900 });
      tone(mf(48), 1.4, { gain: 0.035, at: t, attack: 0.04, lowpass: 900 });
      break;
    case "claim": // 領獎勵：三顆柔鈴
      [77, 81, 84].forEach((m, i) => bell(mf(m + 12), t + i * 0.08, 0.035, 0.8));
      break;
    case "speed": // 急行站：柔和風聲（低通噪聲掃過）
      noise(0.45, { gain: 0.03, at: t, from: 500, to: 1700, q: 1.4, attack: 0.08 });
      break;
    case "fresh": // 冷藏站：冰晶柔鈴
      bell(mf(89), t, 0.025, 0.7);
      bell(mf(93), t + 0.09, 0.018, 0.8);
      break;
    case "leave": // 客人等太久離開：木琴下行
      marimba(mf(72), t, 0.04, 0.5);
      marimba(mf(67), t + 0.18, 0.035, 0.6);
      break;
    case "tea": // 茶水站奉茶：倒茶水聲 + 茶杯輕碰
      noise(0.4, { gain: 0.022, at: t, from: 1200, to: 650, q: 1, attack: 0.06 });
      ceramic(t + 0.2, 0.028, 2300 * jitter);
      ceramic(t + 0.33, 0.02, 2600 * jitter);
      break;
    case "cheer": // 老闆打氣：太鼓兩下 + 馬林巴上行
      tone(140, 0.26, { gain: 0.14, at: t, slideTo: 78, lowpass: 700 });
      noise(0.07, { gain: 0.035, at: t, from: 600, to: 220, q: 0.7, attack: 0.003 });
      tone(140, 0.3, { gain: 0.14, at: t + 0.22, slideTo: 78, lowpass: 700 });
      noise(0.07, { gain: 0.035, at: t + 0.22, from: 600, to: 220, q: 0.7, attack: 0.003 });
      [72, 77, 81].forEach((m, i) => marimba(mf(m + 12), t + 0.42 + i * 0.1, 0.055, 0.7));
      break;
    case "golden": // 稀有金盤：柔鈴琶音 + 星塵
      [84, 89, 93, 96].forEach((m, i) => bell(mf(m), t + i * 0.08, 0.032, 0.9));
      noise(0.4, { gain: 0.01, at: t, from: 5200, type: "highpass", attack: 0.05 });
      break;
    case "rush": // 限時急單：木敲提醒兩下 + 柔鈴
      wood(660, t, 0.06, 0.12);
      wood(660, t + 0.18, 0.06, 0.12);
      bell(mf(84), t + 0.36, 0.035, 0.7);
      break;
  }
}
