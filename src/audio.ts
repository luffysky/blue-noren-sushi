/* 音樂 + 音效（第三版，整套重做）：
   拿掉 lofi 鼓點與介面點擊感素材，改回原創程序化演奏，
   但音色與編曲全部重做：木吉他用 Karplus-Strong 撥弦物理模型、
   鋼琴用多泛音衰減、電鋼琴柔和正弦、輕貝斯、極輕刷鼓，
   三首 32 小節長循環（深夜爵士鋼琴／和風木吉他／輕快小調），
   有完整和弦進行、貝斯線、旋律樂句與休止、段落強弱、
   演奏人性化微偏移、混響與附點延遲空間。
   音效全套溫暖圓潤：木質敲擊、陶盤輕碰、柔和鈴聲、輕水聲、
   木吉他琶音；貓叫用共振峰合成、急行用低通風聲。
   混音：音樂是背景床（匯流排壓低）、常觸發音效節流＋同時播放上限、
   高頻擱架衰減、總線壓縮防爆音、大事件時音樂自動閃避。
   全部原創合成、無第三方音檔，公開 repo 無授權問題。
   瀏覽器規定要使用者先互動才能出聲，AudioContext 在第一次
   點擊/按鍵時才建立；切背景暫停、回前景或任意觸控自動恢復。 */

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
/* 預設選最耐聽不吵的和風木吉他；音量預設降低做背景床 */
const DEFAULT_PREFS: AudioPrefs = {
  music: true,
  sfx: true,
  muted: false,
  volume: 0.7,
  track: "wa",
};

let prefs: AudioPrefs = { ...DEFAULT_PREFS };
try {
  const raw = localStorage.getItem(PREFS_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as Partial<AudioPrefs> & { v?: number };
    const isCurrent = parsed.v === 3;
    prefs = {
      music: parsed.music !== false,
      sfx: parsed.sfx !== false,
      muted: parsed.muted === true,
      volume:
        typeof parsed.volume === "number"
          ? Math.min(1, Math.max(0, isCurrent ? parsed.volume : Math.min(parsed.volume, 0.7)))
          : DEFAULT_PREFS.volume,
      /* 舊版（lofi）存的曲目不沿用：換新風格後先聽預設和風木吉他，
         之後玩家自己選的曲目才保留 */
      track:
        isCurrent && (parsed.track === "wa" || parsed.track === "light" || parsed.track === "jazz")
          ? parsed.track
          : DEFAULT_PREFS.track,
    };
    if (!isCurrent) {
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify({ ...prefs, v: 3 }));
      } catch {
        /* 記不住就算了 */
      }
    }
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

/* 音樂是背景床、音效是點綴：音樂匯流排明顯壓低，不蓋過音效 */
const MUSIC_LEVEL = 0.58;
const SFX_LEVEL = 0.8;

function applyGains() {
  if (!ctx || !master || !musicBus) return;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setTargetAtTime(prefs.muted ? 0 : prefs.volume, now, 0.05);
  musicBus.gain.cancelScheduledValues(now);
  musicBus.gain.setTargetAtTime(prefs.music ? MUSIC_LEVEL : 0, now, 0.3);
}

/* 大事件音效時音樂短暫閃避（ducking），讓獎勵聲站出來又不打架 */
function duckMusic(depth = 0.45, holdSec = 0.7) {
  if (!ctx || !musicBus || !prefs.music) return;
  const now = ctx.currentTime;
  musicBus.gain.cancelScheduledValues(now);
  musicBus.gain.setTargetAtTime(MUSIC_LEVEL * depth, now, 0.04);
  musicBus.gain.setTargetAtTime(MUSIC_LEVEL, now + holdSec, 0.35);
}

export function setAudioPrefs(next: Partial<AudioPrefs>): AudioPrefs {
  const trackChanged = next.track !== undefined && next.track !== prefs.track;
  prefs = { ...prefs, ...next };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...prefs, v: 3 }));
  } catch {
    /* 記不住就算了，本次仍生效 */
  }
  applyGains();
  if (trackChanged && ctx) {
    // 換曲從樂句頭開始，避免舊曲排程音符串進來
    nextStep = 0;
    nextStepTime = ctx.currentTime + 0.12;
  }
  if (prefs.music && !prefs.muted) startMusic();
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
  const peak = opts.gain ?? 0.06;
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
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.03, t0 + (opts.attack ?? 0.015));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(bus);
  src.start(t0);
  src.stop(t0 + dur + 0.05);
}

/* ---------- 樂器音色 ----------
   木吉他：Karplus-Strong 撥弦物理模型，預先算好每個音高的波形快取。
   激發訊號先低通（指腹撥弦、不是指甲），衰減溫暖不尖。 */

const pluckCache = new Map<number, AudioBuffer>();

function pluckBuffer(midi: number): AudioBuffer | null {
  if (!ctx) return null;
  const cached = pluckCache.get(midi);
  if (cached) return cached;
  const sr = ctx.sampleRate;
  const freq = mf(midi);
  const dur = 2.8;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const out = buffer.getChannelData(0);
  const period = Math.max(2, Math.round(sr / freq));
  // 激發：低通噪聲（移動平均兩次）模擬指腹
  const excite = new Float32Array(period);
  let last = 0;
  for (let i = 0; i < period; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.55 + white * 0.45;
    excite[i] = last;
  }
  let last2 = 0;
  for (let i = 0; i < period; i++) {
    last2 = last2 * 0.5 + (excite[i] as number) * 0.5;
    out[i] = last2;
  }
  // 高音衰減快一點、低音留長一點；阻尼係數控制亮度
  const damp = freq > 700 ? 0.994 : freq > 350 ? 0.996 : 0.9975;
  for (let i = period; i < len; i++) {
    const a = out[i - period] as number;
    const b = i - period - 1 >= 0 ? (out[i - period - 1] as number) : a;
    out[i] = damp * 0.5 * (a + b);
  }
  // 正規化峰值，每個音高響度一致
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(out[i] as number));
  if (peak > 0) {
    const scale = 0.85 / peak;
    for (let i = 0; i < len; i++) out[i] = (out[i] as number) * scale;
  }
  pluckCache.set(midi, buffer);
  return buffer;
}

function guitar(midi: number, at: number, gain: number, dur = 2.2, bus: GainNode | null = musicBus) {
  if (!ctx || !bus) return;
  const buffer = pluckBuffer(midi);
  if (!buffer) return;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.setTargetAtTime(0.0001, at + Math.max(0.25, dur - 0.35), 0.12);
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 3400;
  src.connect(g).connect(f).connect(bus);
  src.start(at);
  src.stop(at + dur + 0.1);
}

/* 鋼琴：多泛音、泛音衰減比基音快、微非諧性、極輕槌擊噪聲 */
function piano(midi: number, at: number, gain: number, dur = 2.6, bus: GainNode | null = musicBus) {
  const f = mf(midi);
  const harmonics: [number, number, number][] = [
    [1, 1, 1],
    [2, 0.42, 0.55],
    [3, 0.16, 0.32],
    [4, 0.07, 0.18],
    [5, 0.03, 0.1],
  ];
  for (const [mult, amp, decayRatio] of harmonics) {
    const stretch = 1 + 0.0004 * mult * mult;
    tone(f * mult * stretch, Math.max(0.3, dur * decayRatio), {
      gain: gain * amp,
      at,
      bus,
      attack: 0.004,
      lowpass: 3800,
    });
  }
  // 同音弦微失諧，給一點厚度
  tone(f, dur * 0.9, { gain: gain * 0.32, at, bus, attack: 0.006, detune: 3, lowpass: 3000 });
}

/* 電鋼琴：正弦基音 + 弱八度泛音，圓潤溫暖（爵士伴奏） */
function epiano(midi: number, at: number, gain: number, dur = 2.0) {
  const f = mf(midi);
  tone(f, dur, { gain, at, bus: musicBus, attack: 0.012, lowpass: 2200 });
  tone(f * 2, dur * 0.5, { type: "triangle", gain: gain * 0.18, at, bus: musicBus, attack: 0.008, lowpass: 2400 });
  tone(f, dur * 0.85, { gain: gain * 0.3, at, bus: musicBus, attack: 0.02, detune: 4, lowpass: 1800 });
}

/* 柔和貝斯：正弦為主、三角波補指板感 */
function bassNote(midi: number, at: number, gain: number, dur: number) {
  const f = mf(midi);
  tone(f, dur, { gain, at, bus: musicBus, attack: 0.02, lowpass: 650 });
  tone(f * 2, dur * 0.65, { type: "triangle", gain: gain * 0.22, at, bus: musicBus, attack: 0.015, lowpass: 850 });
}

/* 和弦墊：雙失諧正弦慢起音，幾乎只是空氣 */
function padChord(midis: number[], at: number, gain: number, dur: number) {
  for (const m of midis) {
    const f = mf(m);
    tone(f, dur, { gain, at, bus: musicBus, attack: dur * 0.35, detune: -5, lowpass: 1400 });
    tone(f, dur, { gain: gain * 0.8, at, bus: musicBus, attack: dur * 0.4, detune: 5, lowpass: 1400 });
  }
}

/* 極輕刷鼓：低通噪聲掃過，不打拍子感、只是呼吸 */
function brush(at: number, gain: number, dur = 0.18) {
  noise(dur, { gain, at, from: 1900, to: 1100, q: 0.55, bus: musicBus, attack: 0.04 });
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

/* 深夜爵士：F 大調 ii–V–I–vi，70 BPM，鋼琴旋律 + 電鋼琴伴奏 */
const JAZZ_A: TrackDef["chords"] = [
  [43, 58, 62, 65, 69], [36, 52, 58, 62, 67], [41, 57, 60, 64, 67], [38, 53, 57, 60, 64],
  [43, 58, 62, 65, 69], [36, 52, 58, 62, 67], [41, 57, 60, 64, 67], [41, 57, 60, 64, 67],
];
const JAZZ_B: TrackDef["chords"] = [
  [46, 57, 62, 65, 69], [45, 55, 60, 64], [38, 53, 57, 60, 64], [43, 59, 62, 65, 69],
  [43, 58, 62, 65, 69], [36, 52, 58, 62, 67], [41, 57, 60, 64, 67], [38, 53, 57, 60, 64],
];
const JAZZ_MEL_A: [number, number, number, number][] = [
  [0, 74, 3, 0.9], [4, 72, 2, 0.7], [6, 69, 2, 0.75],
  [8, 67, 2, 0.7], [11, 70, 2, 0.65], [13, 69, 3, 0.8],
  [16, 69, 4, 0.9], [21, 72, 3, 0.7],
  [24, 74, 3, 0.85], [28, 72, 2, 0.65], [30, 69, 2, 0.7],
  [32, 70, 3, 0.8], [36, 74, 2, 0.75], [38, 72, 2, 0.65],
  [40, 76, 3, 0.85], [44, 74, 4, 0.8],
  [48, 72, 6, 0.9],
  [58, 69, 2, 0.6], [60, 67, 2, 0.55], [62, 65, 2, 0.6],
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
  [0, 74, 4, 0.85], [5, 77, 3, 0.8],
  [8, 76, 3, 0.8], [12, 72, 2, 0.65], [14, 69, 2, 0.7],
  [16, 74, 6, 0.9],
  [24, 71, 3, 0.8], [28, 74, 2, 0.7], [30, 72, 2, 0.65],
  [32, 70, 4, 0.8], [37, 69, 3, 0.7],
  [40, 67, 2, 0.65], [43, 70, 2, 0.7], [45, 72, 3, 0.8],
  [48, 74, 4, 0.9], [53, 72, 3, 0.7],
  [56, 69, 8, 0.8],
];

/* 和風輕音樂（預設）：D 大調 Dmaj9–Bm7–Gmaj9–A9，74 BPM，木吉他旋律 */
const WA_A: TrackDef["chords"] = [
  [38, 54, 57, 61, 64], [35, 50, 54, 57, 62], [43, 55, 59, 62, 66], [45, 52, 55, 61, 64],
  [38, 54, 57, 61, 64], [35, 50, 54, 57, 62], [43, 55, 59, 62, 66], [45, 52, 55, 61, 64],
];
const WA_B: TrackDef["chords"] = [
  [40, 52, 55, 59, 62], [42, 52, 57, 61], [43, 55, 59, 62, 66], [45, 52, 55, 61, 64],
  [38, 54, 57, 61, 64], [35, 50, 54, 57, 62], [40, 52, 55, 59, 62], [45, 52, 55, 61, 64],
];
const WA_MEL_A: [number, number, number, number][] = [
  [0, 74, 4, 0.9], [6, 71, 2, 0.7],
  [8, 69, 6, 0.85],
  [16, 71, 3, 0.8], [20, 74, 2, 0.7], [22, 76, 2, 0.75],
  [24, 78, 6, 0.85],
  [32, 76, 3, 0.8], [36, 74, 2, 0.7], [38, 71, 2, 0.65],
  [40, 69, 8, 0.85],
  [48, 71, 3, 0.75], [52, 74, 2, 0.7], [54, 71, 2, 0.65],
  [56, 69, 3, 0.7], [60, 66, 5, 0.65],
];
const WA_MEL_A2: [number, number, number, number][] = [
  [0, 78, 4, 0.9], [6, 76, 2, 0.7],
  [8, 74, 6, 0.85],
  [16, 76, 3, 0.8], [20, 78, 2, 0.75], [22, 81, 2, 0.8],
  [24, 78, 6, 0.85],
  [32, 74, 3, 0.8], [36, 71, 2, 0.65], [38, 69, 2, 0.7],
  [40, 71, 8, 0.85],
  [48, 74, 3, 0.75], [52, 71, 2, 0.65], [54, 69, 2, 0.7],
  [56, 66, 8, 0.7],
];
const WA_MEL_B: [number, number, number, number][] = [
  [0, 76, 6, 0.85],
  [8, 78, 3, 0.8], [12, 76, 2, 0.65], [14, 74, 2, 0.7],
  [16, 71, 6, 0.85],
  [24, 73, 3, 0.8], [28, 76, 2, 0.7], [30, 74, 2, 0.65],
  [32, 74, 8, 0.9],
  [40, 71, 3, 0.75], [44, 69, 2, 0.65], [46, 66, 2, 0.6],
  [48, 64, 6, 0.7],
  [56, 66, 8, 0.65],
];

/* 輕快小調：C 大調 Cmaj9–Am7–Fmaj9–G9，96 BPM，木吉他 + 鋼琴 */
const LIGHT_A: TrackDef["chords"] = [
  [36, 52, 55, 59, 62], [45, 52, 55, 60, 64], [41, 53, 57, 60, 64], [43, 53, 59, 62, 65],
  [36, 52, 55, 59, 62], [45, 52, 55, 60, 64], [41, 53, 57, 60, 64], [43, 53, 59, 62, 65],
];
const LIGHT_B: TrackDef["chords"] = [
  [38, 53, 57, 60, 64], [40, 52, 55, 59, 62], [41, 53, 57, 60, 64], [43, 53, 59, 62, 65],
  [36, 52, 55, 59, 62], [45, 52, 55, 60, 64], [38, 53, 57, 60, 64], [43, 53, 59, 62, 65],
];
const LIGHT_MEL_A: [number, number, number, number][] = [
  [0, 72, 2, 0.85], [3, 76, 2, 0.8], [6, 74, 2, 0.7],
  [8, 72, 4, 0.85], [13, 69, 3, 0.7],
  [16, 69, 2, 0.8], [19, 72, 2, 0.75], [22, 74, 2, 0.7],
  [24, 74, 4, 0.85], [29, 71, 3, 0.7],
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
  [0, 74, 3, 0.85], [4, 72, 2, 0.7], [6, 69, 2, 0.7],
  [8, 71, 4, 0.85], [13, 74, 3, 0.75],
  [16, 77, 3, 0.85], [20, 74, 2, 0.7], [22, 72, 2, 0.7],
  [24, 74, 6, 0.85],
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
  jazz: buildTrack(70, 0.13, "jazz", JAZZ_A, JAZZ_B, JAZZ_MEL_A, JAZZ_MEL_A2, JAZZ_MEL_B),
  wa: buildTrack(74, 0, "wa", WA_A, WA_B, WA_MEL_A, WA_MEL_A2, WA_MEL_B),
  light: buildTrack(96, 0.04, "light", LIGHT_A, LIGHT_B, LIGHT_MEL_A, LIGHT_MEL_A2, LIGHT_MEL_B),
};

let musicTimer: ReturnType<typeof setInterval> | null = null;
let nextStep = 0;
let nextStepTime = 0;

/* 演奏人性化：確定性偽隨機微偏移（±6ms、力度 ±8%），不像機器 */
function humanize(step: number, salt: number): { dt: number; vel: number } {
  const x = Math.sin(step * 127.1 + salt * 311.7) * 43758.5453;
  const frac = x - Math.floor(x);
  const y = Math.sin(step * 269.5 + salt * 183.3) * 28001.8384;
  const frac2 = y - Math.floor(y);
  return { dt: (frac - 0.5) * 0.012, vel: 0.92 + frac2 * 0.16 };
}

function scheduleStep(track: TrackDef, step: number, at: number) {
  const eighth = 60 / track.bpm / 2;
  const bar = Math.floor(step / 8);
  const inBar = step % 8;
  const section = Math.floor(bar / 8); // 0 A, 1 A', 2 B, 3 A''
  const sectionGain = [0.92, 1, 0.86, 0.95][section] as number;
  const chord = track.chords[bar] as [number, ...number[]];
  const root = chord[0];
  const tones = chord.slice(1);
  const t = at + (inBar % 2 === 1 ? track.swing * eighth : 0);
  const h = humanize(step, 1);
  const tg = t + h.dt;
  const vg = sectionGain * h.vel;

  if (track.style === "jazz") {
    if (inBar === 0) bassNote(root + 12, tg, 0.13 * vg, eighth * 3.6);
    if (inBar === 4) bassNote(root + (bar % 2 === 0 ? 19 : 24), tg, 0.105 * vg, eighth * 3.4);
    if (inBar === 7 && bar % 4 === 3) {
      const nextRoot = (track.chords[(bar + 1) % BARS_TOTAL] as [number, ...number[]])[0];
      bassNote(nextRoot + 11, tg, 0.07 * vg, eighth * 0.95);
    }
    if (section === 2) {
      if (inBar === 0) padChord(tones, tg, 0.02 * vg, eighth * 8.5);
    } else {
      // 電鋼琴伴奏和弦，音與音之間 14ms 錯開像手指落下
      if (inBar === 2) tones.slice(0, 3).forEach((m, i) => epiano(m + 12, tg + i * 0.014, 0.036 * vg, 1.5));
      if (inBar === 5) tones.slice(1, 4).forEach((m, i) => epiano(m + 12, tg + i * 0.014, 0.03 * vg, 1.3));
    }
    if (inBar === 2 || inBar === 6) brush(tg, 0.016 * vg);
  } else if (track.style === "wa") {
    if (inBar === 0) bassNote(root + 12, tg, 0.12 * vg, eighth * 7);
    if (inBar === 4) bassNote(root + 19, tg, 0.08 * vg, eighth * 3.6);
    if (inBar === 0) padChord(tones.slice(0, 3), tg, 0.016 * vg, eighth * 8.5);
    // 木吉他分解和弦（B 段稍密）
    const arpSteps = section === 2 ? [0, 2, 4, 6] : [0, 3, 6];
    const arpIdx = arpSteps.indexOf(inBar);
    if (arpIdx >= 0) {
      const m = tones[arpIdx % tones.length] as number;
      guitar(m + 12, tg, 0.055 * vg, 2.0);
    }
  } else {
    const bassLine = [12, 16, 19, 24];
    if (inBar % 2 === 0) {
      bassNote(root + (bassLine[inBar / 2] as number), tg, 0.105 * vg, eighth * 1.9);
    }
    // 木吉他掃弦感分解：1、3 拍各撥兩音
    if (inBar === 0 || inBar === 4) {
      tones.slice(0, 3).forEach((m, i) => guitar(m + 12, tg + i * 0.03, 0.045 * vg, 1.6));
    }
    if (section === 2 && inBar === 0) padChord(tones, tg, 0.014 * vg, eighth * 8.5);
    if (inBar === 2 || inBar === 6) brush(tg, 0.012 * vg, 0.13);
  }

  // 主旋律
  for (const [s, midi, len, vel] of track.melody) {
    if (s !== step) continue;
    const hm = humanize(step, 7);
    const tm = t + hm.dt;
    const dur = Math.max(0.6, len * eighth * 1.7);
    const gain = (0.085 * vel + 0.025) * sectionGain * hm.vel;
    if (track.style === "jazz") {
      piano(midi, tm, gain, dur + 0.9);
    } else if (track.style === "wa") {
      guitar(midi, tm, gain * 1.25, dur + 0.8);
      // 旋律長音時輕輕疊一顆鋼琴同音，像兩人合奏
      if (len >= 6) piano(midi, tm + 0.02, gain * 0.35, dur + 0.6);
    } else {
      guitar(midi, tm, gain * 1.15, dur + 0.5);
      piano(midi + 12, tm, gain * 0.22, dur);
    }
  }
}

function startMusic() {
  if (!ctx || musicTimer !== null) return;
  nextStep = 0;
  nextStepTime = ctx.currentTime + 0.08;
  musicTimer = setInterval(() => {
    if (!ctx) return;
    if (document.visibilityState !== "visible") return;
    const track = TRACKS[prefs.track];
    const eighth = 60 / track.bpm / 2;
    if (nextStepTime < ctx.currentTime - 0.25) nextStepTime = ctx.currentTime + 0.08;
    while (nextStepTime < ctx.currentTime + 0.7) {
      if (prefs.music && !prefs.muted) scheduleStep(track, nextStep, nextStepTime);
      nextStep = (nextStep + 1) % STEPS_TOTAL;
      nextStepTime += eighth;
    }
  }, 200);
}

/* ---------- 背景暫停 / 回前景恢復 ---------- */

function resumeAudio() {
  if (!ctx) return;
  if (ctx.state === "suspended" && document.visibilityState === "visible") {
    void ctx.resume();
    if (nextStepTime < ctx.currentTime) nextStepTime = ctx.currentTime + 0.1;
  }
  if (prefs.music && !prefs.muted) startMusic();
}

let resumeListenersOn = false;
function installResumeListeners() {
  if (resumeListenersOn) return;
  resumeListenersOn = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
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

/* ---------- 啟動（第一次使用者互動） ---------- */

function makeImpulse(seconds: number, decay: number): AudioBuffer | null {
  if (!ctx) return null;
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // 脈衝先低通，混響尾巴溫暖不嘶嘶叫
      last = last * 0.72 + (Math.random() * 2 - 1) * 0.28;
      data[i] = last * Math.pow(1 - i / len, decay);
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

    // 總線壓縮防爆音：多音疊加時自動收斂
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 20;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    comp.connect(ctx.destination);
    master = ctx.createGain();
    master.connect(comp);

    // 小店空間混響（約 2 秒、低通過的脈衝響應）
    const convolver = ctx.createConvolver();
    convolver.buffer = makeImpulse(2.0, 2.8);
    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.5;
    convolver.connect(reverbOut).connect(master);
    const musicReverbSend = ctx.createGain();
    musicReverbSend.gain.value = 0.38;
    musicReverbSend.connect(convolver);
    const sfxReverbSend = ctx.createGain();
    sfxReverbSend.gain.value = 0.1;
    sfxReverbSend.connect(convolver);

    // 音樂附點八分延遲，低通讓回聲變暗不搶戲
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.41;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 1500;
    const delayFb = ctx.createGain();
    delayFb.gain.value = 0.26;
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.1;
    delay.connect(delayFilter).connect(delayFb).connect(delay);
    delay.connect(delayOut).connect(master);

    // 音樂 EQ：高頻擱架 -3.5dB，拿掉尖銳感
    const musicShelf = ctx.createBiquadFilter();
    musicShelf.type = "highshelf";
    musicShelf.frequency.value = 5200;
    musicShelf.gain.value = -3.5;
    musicBus = ctx.createGain();
    musicBus.connect(musicShelf);
    musicShelf.connect(master);
    musicShelf.connect(musicReverbSend);
    musicShelf.connect(delay);

    // 音效 EQ：高頻擱架 -5dB + 低通，圓潤不刺耳
    const sfxShelf = ctx.createBiquadFilter();
    sfxShelf.type = "highshelf";
    sfxShelf.frequency.value = 5800;
    sfxShelf.gain.value = -5;
    const sfxFilter = ctx.createBiquadFilter();
    sfxFilter.type = "lowpass";
    sfxFilter.frequency.value = 4600;
    sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_LEVEL;
    sfxBus.connect(sfxShelf).connect(sfxFilter);
    sfxFilter.connect(master);
    sfxFilter.connect(sfxReverbSend);

    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    applyGains();
  }
  installResumeListeners();
  resumeAudio();
}

/* ---------- 音效 ----------
   全套溫暖圓潤：木質敲擊、陶盤輕碰、柔和鈴聲、輕水聲、木吉他琶音。
   連擊音高走五聲音階緩升，不尖不吵。 */

const lastPlayed = new Map<SfxName, number>();
/* 常觸發音效大幅節流：自動出餐/合成/收銀連發時不疊成噪音 */
const THROTTLE_MS: Partial<Record<SfxName, number>> = {
  coin: 280,
  eat: 200,
  cat: 700,
  speed: 1000,
  fresh: 1000,
  leave: 900,
  tea: 1300,
  click: 90,
  pop: 180,
  merge: 280,
  claim: 220,
  upgrade: 200,
  place: 200,
};
const LOW_PRIORITY: ReadonlySet<SfxName> = new Set([
  "coin", "eat", "click", "pop", "speed", "fresh", "tea", "merge",
]);
let recentSfx: number[] = [];

/* D 大調五聲音階（跟預設和風曲同調性），連擊緩升 */
const PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86];
const pentaMidi = (intensity: number) =>
  PENTA[Math.min(PENTA.length - 1, Math.max(0, Math.floor(intensity / 3)))] as number;

/* 柔和鈴聲：正弦 + 極弱泛音，低通壓亮度 */
function bell(freq: number, at: number, gain: number, dur = 0.7) {
  tone(freq, dur, { gain, at, attack: 0.004, lowpass: 3200 });
  tone(freq * 2, dur * 0.45, { gain: gain * 0.2, at, attack: 0.004, lowpass: 3200 });
  tone(freq * 2.76, dur * 0.25, { gain: gain * 0.08, at, attack: 0.003, lowpass: 3400 });
}

/* 木質敲擊 */
function wood(freq: number, at: number, gain: number, dur = 0.16) {
  tone(freq, dur, { gain, at, slideTo: freq * 0.84, attack: 0.003, lowpass: 1400 });
  noise(0.035, { gain: gain * 0.3, at, from: 950, to: 450, q: 0.7, attack: 0.002 });
}

/* 陶盤輕碰 */
function ceramic(at: number, gain: number, freq = 1800) {
  noise(0.08, { gain, at, from: freq, q: 5, attack: 0.002 });
  tone(freq * 1.02, 0.24, { gain: gain * 0.45, at, attack: 0.002, lowpass: 3200 });
}

/* 馬林巴 */
function marimba(freq: number, at: number, gain: number, dur = 0.5) {
  tone(freq, dur, { gain, at, attack: 0.004, lowpass: 2600 });
  tone(freq * 4, dur * 0.18, { gain: gain * 0.08, at, attack: 0.003, lowpass: 3200 });
}

/* 貓叫：共振峰合成——鋸齒波基頻滑音過帶通共振峰 + 顫音，柔和不突兀 */
function meow(at: number, gain: number, base = 540) {
  if (!ctx || !sfxBus) return;
  const dur = 0.34;
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(base * 0.92, at);
  osc.frequency.exponentialRampToValueAtTime(base * 1.32, at + dur * 0.45);
  osc.frequency.exponentialRampToValueAtTime(base * 1.05, at + dur);
  const vib = ctx.createOscillator();
  vib.frequency.value = 7;
  const vibGain = ctx.createGain();
  vibGain.gain.setValueAtTime(0, at);
  vibGain.gain.linearRampToValueAtTime(base * 0.02, at + dur * 0.5);
  vib.connect(vibGain).connect(osc.frequency);
  const formant = ctx.createBiquadFilter();
  formant.type = "bandpass";
  formant.Q.value = 1.6;
  formant.frequency.setValueAtTime(820, at);
  formant.frequency.exponentialRampToValueAtTime(1250, at + dur * 0.45);
  formant.frequency.exponentialRampToValueAtTime(900, at + dur);
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 2400;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.07);
  g.gain.setValueAtTime(gain, at + dur * 0.62);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(formant).connect(low).connect(g).connect(sfxBus);
  // 基頻正弦補身體感
  tone(base * 0.98, dur, { gain: gain * 0.5, at, slideTo: base * 1.18, attack: 0.06, lowpass: 1600 });
  osc.start(at);
  osc.stop(at + dur + 0.05);
  vib.start(at);
  vib.stop(at + dur + 0.05);
}

/** intensity：連擊數之類，讓音高沿五聲音階緩升（0 起） */
export function playSfx(name: SfxName, intensity = 0) {
  if (!ctx || !prefs.sfx || prefs.muted) return;
  const nowMs = performance.now();
  const throttle = THROTTLE_MS[name] ?? 0;
  if (nowMs - (lastPlayed.get(name) ?? -Infinity) < throttle) return;
  recentSfx = recentSfx.filter((ts) => nowMs - ts < 350);
  /* 同時播放上限：忙碌時低優先音效直接跳過，其餘自動變小聲 */
  if (LOW_PRIORITY.has(name) && recentSfx.length >= 4) return;
  const crowdScale = recentSfx.length >= 3 ? 0.65 : 1;
  lastPlayed.set(name, nowMs);
  recentSfx.push(nowMs);
  const t = ctx.currentTime;
  const jitter = 0.99 + Math.random() * 0.02;
  const noteMidi = pentaMidi(intensity);
  const s = crowdScale;

  switch (name) {
    case "click": // 按鈕：木質輕敲，不是塑膠點擊
      wood(430 * jitter, t, 0.032 * s, 0.09);
      break;
    case "pop": // 出餐：陶盤放上輸送帶
      ceramic(t, 0.018 * s, 1650 * jitter);
      wood(270 * jitter, t, 0.045 * s, 0.14);
      break;
    case "coin": // 收銀：柔和馬林巴單音 + 極輕鈴，音高隨連擊緩升
      marimba(mf(noteMidi + 12), t, 0.03 * s, 0.45);
      bell(mf(noteMidi + 24), t + 0.05, 0.012 * s, 0.5);
      break;
    case "eat": // 客人吃掉：滿足的輕 pop + 馬林巴
      tone(260, 0.13, { gain: 0.055 * s, at: t, slideTo: 470, lowpass: 1500 });
      marimba(mf(noteMidi + 12), t + 0.06, 0.032 * s, 0.5);
      break;
    case "cat": // 貓客人：共振峰柔和喵一聲，偶爾兩聲
      meow(t, 0.04 * s, 520 + Math.random() * 60);
      if (Math.random() < 0.35) meow(t + 0.42, 0.03 * s, 580);
      break;
    case "merge": // 合成升級：木吉他琶音 D-F#-A-D
      [62, 66, 69, 74].forEach((m, i) => guitar(m, t + i * 0.07, 0.075 * s, 1.4, sfxBus));
      ceramic(t + 0.22, 0.012 * s, 2000);
      break;
    case "unlock": // 新食材解鎖：鋼琴琶音 + 低音墊，音樂閃避
      duckMusic(0.5, 0.9);
      [69, 73, 76, 81].forEach((m, i) => piano(m, t + i * 0.1, 0.055, 1.4, sfxBus));
      tone(mf(50), 1.0, { gain: 0.03, at: t, attack: 0.05, lowpass: 1000 });
      break;
    case "place": // 放站點/擴建：木頭落下 + 木吉他單音
      wood(165, t, 0.085 * s, 0.22);
      ceramic(t + 0.04, 0.016 * s, 1500);
      guitar(69, t + 0.08, 0.06 * s, 1.2, sfxBus);
      break;
    case "upgrade": // 強化/服務員升級：木吉他三音上行
      [69, 74, 78].forEach((m, i) => guitar(m, t + i * 0.08, 0.07 * s, 1.2, sfxBus));
      break;
    case "error": // 金幣不夠：低沉木敲兩下，不刺耳
      wood(185, t, 0.05, 0.18);
      wood(165, t + 0.15, 0.045, 0.22);
      break;
    case "fanfare": // 開新店/擴建完成/成就：木吉他掃弦 + 鋼琴和弦進行
      duckMusic(0.4, 1.4);
      [57, 62, 66, 69].forEach((m, i) => guitar(m, t + i * 0.045, 0.075, 2.0, sfxBus));
      [62, 66, 69, 74, 69, 74].forEach((m, i) => {
        piano(m + 12, t + 0.25 + i * 0.15, 0.05, 1.2, sfxBus);
      });
      tone(mf(38), 1.6, { gain: 0.04, at: t, attack: 0.04, lowpass: 800 });
      tone(mf(45), 1.6, { gain: 0.028, at: t, attack: 0.04, lowpass: 800 });
      break;
    case "claim": // 領獎勵/好評/小費：木吉他三音 + 柔鈴
      [74, 78, 81].forEach((m, i) => guitar(m, t + i * 0.08, 0.065 * s, 1.3, sfxBus));
      bell(mf(86), t + 0.18, 0.016 * s, 0.8);
      break;
    case "speed": // 急行站：低通暖風輕掃，不尖
      noise(0.5, { gain: 0.016 * s, at: t, from: 320, to: 850, q: 1.1, type: "lowpass", attack: 0.1 });
      break;
    case "fresh": // 冷藏站：冰晶柔鈴，極輕
      bell(mf(86), t, 0.013 * s, 0.7);
      bell(mf(90), t + 0.1, 0.009 * s, 0.8);
      break;
    case "leave": // 客人離開：木吉他下行
      guitar(71, t, 0.055 * s, 1.1, sfxBus);
      guitar(66, t + 0.2, 0.05 * s, 1.3, sfxBus);
      break;
    case "tea": // 茶水站/服務員送飲料：倒茶水聲 + 茶杯輕碰
      noise(0.42, { gain: 0.014 * s, at: t, from: 1050, to: 600, q: 1, attack: 0.07 });
      ceramic(t + 0.22, 0.016 * s, 1950 * jitter);
      ceramic(t + 0.36, 0.011 * s, 2200 * jitter);
      break;
    case "cheer": // 老闆打氣：太鼓兩下 + 木吉他上行
      duckMusic(0.55, 0.8);
      tone(132, 0.26, { gain: 0.1, at: t, slideTo: 74, lowpass: 620 });
      noise(0.06, { gain: 0.022, at: t, from: 520, to: 200, q: 0.7, attack: 0.003 });
      tone(132, 0.3, { gain: 0.1, at: t + 0.23, slideTo: 74, lowpass: 620 });
      noise(0.06, { gain: 0.022, at: t + 0.23, from: 520, to: 200, q: 0.7, attack: 0.003 });
      [69, 74, 78].forEach((m, i) => guitar(m, t + 0.44 + i * 0.1, 0.07, 1.4, sfxBus));
      break;
    case "golden": // 稀有金盤：木吉他 + 柔鈴琶音，音樂閃避
      duckMusic(0.5, 0.9);
      [74, 78, 81, 86].forEach((m, i) => {
        guitar(m, t + i * 0.08, 0.065, 1.5, sfxBus);
        bell(mf(m + 12), t + i * 0.08, 0.014, 0.9);
      });
      break;
    case "rush": // 限時急單：暖風 + 木敲提醒 + 柔鈴，不突兀
      noise(0.45, { gain: 0.02, at: t, from: 380, to: 1050, q: 1.2, type: "lowpass", attack: 0.09 });
      wood(560, t + 0.12, 0.04, 0.12);
      wood(560, t + 0.3, 0.04, 0.12);
      bell(mf(81), t + 0.48, 0.024, 0.7);
      break;
  }
}
