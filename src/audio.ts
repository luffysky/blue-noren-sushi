/* 音樂 + 音效（第四版：試聽選風格）：
   音樂四種新方向——日式祭典（太鼓＋篠笛＋三味線）、
   深夜爵士吧（鋼琴＋低音提琴行走貝斯＋刷鼓）、
   療癒鋼琴（慢鋼琴＋弦樂墊、無鼓）、輕快小店（烏克麗麗刷弦＋口哨）；
   舊三首（和風木吉他／深夜爵士鋼琴／輕快小調）保留可切回。
   每首 32 小節長循環（A A' B A''），完整和弦進行、貝斯、
   旋律樂句留白與段落強弱，演奏人性化微偏移；
   各風格有響度校準（level），切換不忽大忽小，音樂是背景床。
   音效三套新包——木質陶盤（打磨版）／鈴鐺玻璃／水滴泡泡，
   舊版音效保留可切回；常觸發節流＋同時播放上限。
   試聽（previewMusic/previewSfxPack）不寫入設定，套用才記住。
   全部原創程序化合成、無第三方音檔，公開 repo 無授權問題。
   瀏覽器規定要使用者先互動才能出聲，AudioContext 在第一次
   點擊/按鍵時才建立；切背景暫停、回前景或任意觸控自動恢復。 */

import { platform } from "./platform";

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

export type MusicTrack =
  | "komachi-a"
  | "komachi-b"
  | "festival"
  | "jazzbar"
  | "healing"
  | "ukulele"
  | "wa"
  | "jazz"
  | "light";

/* 音效包：木質陶盤（打磨版）／鈴鐺玻璃／水滴泡泡／舊版 */
export type SfxPack = "komachi" | "wood" | "bell" | "bubble" | "classic";

export const MUSIC_TRACKS: MusicTrack[] = [
  "komachi-a", "komachi-b", "festival", "jazzbar", "healing", "ukulele", "wa", "jazz", "light",
];
export const SFX_PACKS: SfxPack[] = ["komachi", "wood", "bell", "bubble", "classic"];

/* 壽司小町：使用者提供的 BGM 兩版 + 9 種音效（base64 懶載入 chunk） */
const FILE_TRACKS: Partial<Record<MusicTrack, string>> = {
  "komachi-a": "komachi-a",
  "komachi-b": "komachi-b",
};
const FILE_SFX: Record<string, string> = {
  serve: "sfx-serve", boss: "sfx-boss", merge: "sfx-merge", click: "sfx-click",
  rare: "sfx-rare", station: "sfx-station", coin: "sfx-coin", stage: "sfx-stage", offline: "sfx-offline",
};
const FILE_SFX_MAP: Partial<Record<SfxName, string>> = {
  pop: "serve", merge: "merge", click: "click", golden: "rare", place: "station",
  upgrade: "station", coin: "coin", eat: "coin", fanfare: "stage", cheer: "boss", claim: "offline",
};
let komachiAudio: Record<string, string> | null = null;
let komachiLoading: Promise<void> | null = null;
function loadKomachi(): Promise<void> {
  if (komachiAudio) return Promise.resolve();
  komachiLoading ??= import("./assets/komachiAudio").then((m) => { komachiAudio = m.KOMACHI_AUDIO; }).catch(() => { /* 載入失敗下次再試 */ komachiLoading = null; });
  return komachiLoading;
}
let fileBgm: HTMLAudioElement | null = null;
let fileBgmTrack: MusicTrack | null = null;
const fileSfxPool = new Map<string, HTMLAudioElement>();
function syncFileBgm() {
  const track = previewTrack ?? prefs.track;
  const src = FILE_TRACKS[track];
  const shouldPlay = !!src && (prefs.music || !!previewTrack) && !prefs.muted;
  if (!shouldPlay) { fileBgm?.pause(); return; }
  if (!fileBgm) { fileBgm = new Audio(); fileBgm.loop = true; fileBgm.preload = "auto"; }
  if (fileBgmTrack !== track) { fileBgm.src = src as string; fileBgmTrack = track; }
  fileBgm.volume = Math.min(1, prefs.volume * 0.9);
  void fileBgm.play().catch(() => { /* 下次互動再播 */ });
}
function playFileSfx(key: string): boolean {
  const src = FILE_SFX[key];
  if (!src) return false;
  if (!komachiAudio) { void loadKomachi(); return false; }
  let a = fileSfxPool.get(key);
  if (!a) { a = new Audio(komachiAudio[src]); a.preload = "auto"; fileSfxPool.set(key, a); }
  a.volume = Math.min(1, prefs.volume);
  try { a.currentTime = 0; } catch { /* ignore */ }
  void a.play().catch(() => { /* ignore */ });
  return true;
}

export interface AudioPrefs {
  music: boolean;
  sfx: boolean;
  muted: boolean;
  volume: number; // 0..1
  track: MusicTrack;
  sfxPack: SfxPack;
}

const PREFS_KEY = "ao-noren-audio";
/* 第四版預設：新風格「輕快小店」+「木質陶盤」音效包；
   舊三首與舊音效保留在選單試聽區，可隨時切回 */
const DEFAULT_PREFS: AudioPrefs = {
  music: true,
  sfx: true,
  muted: false,
  volume: 0.45,
  track: "komachi-a",
  sfxPack: "komachi",
};

const isMusicTrack = (v: unknown): v is MusicTrack =>
  v === "komachi-a" || v === "komachi-b" || v === "festival" || v === "jazzbar" || v === "healing" || v === "ukulele" ||
  v === "wa" || v === "jazz" || v === "light";
const isSfxPack = (v: unknown): v is SfxPack =>
  v === "komachi" || v === "wood" || v === "bell" || v === "bubble" || v === "classic";

let prefs: AudioPrefs = { ...DEFAULT_PREFS };
try {
  const raw = platform.storage.get(PREFS_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as Partial<AudioPrefs> & { v?: number };
    const ver = typeof parsed.v === "number" ? parsed.v : 0;
    prefs = {
      music: parsed.music !== false,
      sfx: parsed.sfx !== false,
      muted: parsed.muted === true,
      volume:
        typeof parsed.volume === "number"
          ? Math.min(1, Math.max(0, ver >= 5 ? parsed.volume : Math.min(parsed.volume, 0.45) /* v5 預設音量調低，避免刺耳 */))
          : DEFAULT_PREFS.volume,
      /* 第四版起才沿用玩家選的曲目/音效包；舊版存的先換新風格預設，
         舊三首與舊音效都還在試聽區，切回去就記住 */
      track: ver >= 6 && isMusicTrack(parsed.track) ? parsed.track : DEFAULT_PREFS.track,
      sfxPack: ver >= 6 && isSfxPack(parsed.sfxPack) ? parsed.sfxPack : DEFAULT_PREFS.sfxPack,
    };
    if (ver < 6) {
      platform.storage.set(PREFS_KEY, JSON.stringify({ ...prefs, v: 6 }));
    }
  }
} catch {
  /* 存取不到就用預設 */
}

export const getAudioPrefs = (): AudioPrefs => ({ ...prefs });

/* 試聽中的曲目（不寫入設定）；null = 播玩家選的曲目 */
let previewTrack: MusicTrack | null = null;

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
  musicBus.gain.setTargetAtTime(prefs.music || previewTrack ? MUSIC_LEVEL : 0, now, 0.3);
}

/* 大事件音效時音樂短暫閃避（ducking），讓獎勵聲站出來又不打架 */
function duckMusic(depth = 0.45, holdSec = 0.7) {
  if (!ctx || !musicBus || (!prefs.music && !previewTrack)) return;
  const now = ctx.currentTime;
  musicBus.gain.cancelScheduledValues(now);
  musicBus.gain.setTargetAtTime(MUSIC_LEVEL * depth, now, 0.04);
  musicBus.gain.setTargetAtTime(MUSIC_LEVEL, now + holdSec, 0.35);
}

export function setAudioPrefs(next: Partial<AudioPrefs>): AudioPrefs {
  const trackChanged = next.track !== undefined && next.track !== prefs.track;
  prefs = { ...prefs, ...next };
  if (next.track !== undefined || next.music === false) previewTrack = null;
  platform.storage.set(PREFS_KEY, JSON.stringify({ ...prefs, v: 6 }));
  applyGains();
  if (trackChanged && ctx) {
    // 換曲從樂句頭開始，避免舊曲排程音符串進來
    nextStep = 0;
    nextStepTime = ctx.currentTime + 0.12;
  }
  syncFileBgm();
  if ((prefs.music || previewTrack) && !prefs.muted) startMusic();
  return getAudioPrefs();
}

/* 試聽：暫時播指定風格，不寫入設定；套用（setAudioPrefs track）或
   傳 null 就回到玩家選的曲目。音樂開關關著時試聽仍出聲（明確點試聽），
   總靜音仍尊重。 */
export function previewMusic(track: MusicTrack | null) {
  previewTrack = track;
  if (ctx) {
    nextStep = 0;
    nextStepTime = ctx.currentTime + 0.1;
  }
  applyGains();
  syncFileBgm();
  if (track && !prefs.muted) startMusic();
}

export function getPreviewTrack(): MusicTrack | null {
  return previewTrack;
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

function pluckNote(
  midi: number,
  at: number,
  gain: number,
  dur: number,
  lowpassFreq: number,
  bus: GainNode | null = musicBus,
) {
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
  f.frequency.value = lowpassFreq;
  src.connect(g).connect(f).connect(bus);
  src.start(at);
  src.stop(at + dur + 0.1);
}

function guitar(midi: number, at: number, gain: number, dur = 2.2, bus: GainNode | null = musicBus) {
  pluckNote(midi, at, gain, dur, 3400, bus);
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

/* 太鼓：大鼓定拍、小鼓切分，皮面拍擊噪聲 + 鼓身低頻 */
function taiko(at: number, gain: number, big = false) {
  const f0 = big ? 148 : 196;
  tone(f0, big ? 0.5 : 0.32, { gain, at, slideTo: big ? 54 : 82, attack: 0.004, lowpass: 720, bus: musicBus });
  tone(f0 * 1.5, 0.18, { gain: gain * 0.35, at, slideTo: f0 * 0.8, attack: 0.003, lowpass: 900, bus: musicBus });
  noise(0.07, { gain: gain * 0.4, at, from: 900, to: 300, q: 0.7, bus: musicBus, attack: 0.002 });
}

/* 拍子木（hyoshigi）：祭典的木塊敲擊 */
function hyoshigi(at: number, gain: number) {
  tone(1180, 0.07, { gain, at, slideTo: 940, attack: 0.002, lowpass: 2600, bus: musicBus });
  noise(0.03, { gain: gain * 0.5, at, from: 2400, q: 1.4, bus: musicBus, attack: 0.001 });
}

/* 笛類旋律共用：滑入音高、延遲顫音、氣聲、二倍泛音 */
function fluteTone(
  midi: number,
  at: number,
  gain: number,
  dur: number,
  opts: { vibratoRate: number; vibratoDepth: number; breath: number; lowpass: number },
) {
  if (!ctx || !musicBus) return;
  const f = mf(midi);
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(f * 0.985, at);
  osc.frequency.exponentialRampToValueAtTime(f, at + 0.09);
  const vib = ctx.createOscillator();
  vib.frequency.value = opts.vibratoRate;
  const vibGain = ctx.createGain();
  vibGain.gain.setValueAtTime(0, at);
  vibGain.gain.linearRampToValueAtTime(f * opts.vibratoDepth, at + Math.min(0.5, dur * 0.6));
  vib.connect(vibGain).connect(osc.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + 0.07);
  g.gain.setValueAtTime(Math.max(0.0002, gain), at + Math.max(0.08, dur - 0.12));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = opts.lowpass;
  osc.connect(g).connect(lp).connect(musicBus);
  tone(f * 2, dur * 0.8, { gain: gain * 0.12, at: at + 0.02, bus: musicBus, attack: 0.08, lowpass: opts.lowpass });
  noise(dur, { gain: gain * opts.breath, at, from: f * 2, q: 2.2, bus: musicBus, attack: 0.09 });
  osc.start(at);
  osc.stop(at + dur + 0.05);
  vib.start(at);
  vib.stop(at + dur + 0.05);
}

/* 篠笛：氣聲多一點、顫音慢一點 */
function shinobue(midi: number, at: number, gain: number, dur: number) {
  fluteTone(midi, at, gain, dur, { vibratoRate: 5.2, vibratoDepth: 0.006, breath: 0.35, lowpass: 2500 });
}

/* 口哨：氣聲少、顫音稍快 */
function whistle(midi: number, at: number, gain: number, dur: number) {
  fluteTone(midi, at, gain, dur, { vibratoRate: 5.8, vibratoDepth: 0.008, breath: 0.22, lowpass: 2900 });
}

/* 三味線：撥弦模型亮一點、衰減快 + 撥子噪聲 */
function shamisen(midi: number, at: number, gain: number) {
  pluckNote(midi, at, gain, 0.85, 4300);
  noise(0.025, { gain: gain * 0.35, at, from: 2800, q: 1.2, bus: musicBus, attack: 0.001 });
}

/* 低音提琴：撥弦感，指板輕響 */
function uprightBass(midi: number, at: number, gain: number, dur: number) {
  const f = mf(midi);
  tone(f, dur, { gain, at, bus: musicBus, attack: 0.018, lowpass: 560 });
  tone(f * 2, dur * 0.55, { type: "triangle", gain: gain * 0.3, at, bus: musicBus, attack: 0.01, lowpass: 760 });
  noise(0.05, { gain: gain * 0.12, at, from: 700, to: 300, q: 0.8, bus: musicBus, attack: 0.004 });
}

/* 弦樂墊：三角波+正弦雙失諧，慢起音，像空氣一樣鋪底 */
function stringsPad(midis: number[], at: number, gain: number, dur: number) {
  for (const m of midis) {
    const f = mf(m);
    tone(f, dur, { type: "triangle", gain, at, bus: musicBus, attack: dur * 0.4, detune: -6, lowpass: 1500 });
    tone(f, dur, { gain: gain * 0.85, at, bus: musicBus, attack: dur * 0.45, detune: 6, lowpass: 1500 });
    tone(f * 2, dur, { gain: gain * 0.18, at, bus: musicBus, attack: dur * 0.5, lowpass: 1800 });
  }
}

/* 烏克麗麗刷弦：四音快速錯開，下刷/上刷 */
function ukuleleStrum(midis: number[], at: number, gain: number, up = false) {
  const notes = up ? [...midis].reverse() : midis;
  notes.forEach((m, i) => pluckNote(m, at + i * 0.016, gain, 1.1, 3900));
}

/* 沙鈴：極輕高頻沙沙，反拍稍重 */
function shaker(at: number, gain: number) {
  noise(0.09, { gain, at, from: 4200, q: 0.6, type: "highpass", bus: musicBus, attack: 0.012 });
}

/* 刷鼓畫圓：一小節的呼吸感噪聲 */
function brushSwish(at: number, gain: number, dur: number) {
  noise(dur, { gain, at, from: 1500, to: 900, q: 0.5, bus: musicBus, attack: dur * 0.45 });
}

/* ---------- 曲目資料 ----------
   每首 32 小節（A A' B A''），每小節一個和弦。
   chord: [低音根音 midi, 和弦音 midi...]
   melody: [八分音符位置（0..255）, midi, 長度（八分音符）, 力度 0..1]
   旋律刻意留白：一小節最多 3 個音，讓樂句呼吸。 */

interface TrackDef {
  bpm: number;
  swing: number; // 奇數八分音符延後比例
  style: MusicTrack;
  level: number; // 響度校準：各風格切換不忽大忽小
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

/* 日式祭典：D 小調都節音階（D Eb G A Bb），112 BPM，
   太鼓定拍 + 三味線 ostinato + 篠笛旋律 */
const FEST_A: TrackDef["chords"] = [
  [38, 50, 53, 57, 62], [38, 50, 53, 57, 62], [34, 46, 50, 53, 58], [43, 55, 58, 62, 65],
  [38, 50, 53, 57, 62], [34, 46, 50, 53, 58], [43, 55, 58, 62, 65], [45, 52, 55, 61, 64],
];
const FEST_B: TrackDef["chords"] = [
  [41, 53, 57, 60, 65], [43, 55, 58, 62, 65], [38, 50, 53, 57, 62], [45, 52, 55, 61, 64],
  [38, 50, 53, 57, 62], [34, 46, 50, 53, 58], [45, 52, 55, 61, 64], [38, 50, 53, 57, 62],
];
const FEST_MEL_A: [number, number, number, number][] = [
  [0, 74, 3, 0.95], [4, 75, 2, 0.8], [6, 74, 2, 0.75],
  [8, 69, 4, 0.85], [13, 70, 3, 0.8],
  [16, 70, 3, 0.9], [20, 74, 2, 0.8], [22, 75, 2, 0.75],
  [24, 79, 4, 0.9], [29, 75, 3, 0.75],
  [32, 74, 3, 0.9], [36, 69, 2, 0.75], [38, 70, 2, 0.7],
  [40, 74, 6, 0.85],
  [48, 79, 2, 0.85], [51, 81, 2, 0.9], [54, 79, 2, 0.75],
  [56, 76, 3, 0.8], [60, 73, 4, 0.75],
];
const FEST_MEL_A2: [number, number, number, number][] = [
  [0, 81, 3, 0.95], [4, 79, 2, 0.8], [6, 75, 2, 0.75],
  [8, 74, 6, 0.85],
  [16, 75, 3, 0.85], [20, 79, 2, 0.8], [22, 81, 2, 0.85],
  [24, 82, 4, 0.9], [29, 79, 3, 0.75],
  [32, 81, 3, 0.9], [36, 79, 2, 0.75], [38, 75, 2, 0.7],
  [40, 74, 6, 0.85],
  [48, 70, 2, 0.8], [51, 74, 2, 0.85], [54, 75, 2, 0.8],
  [56, 76, 3, 0.8], [60, 73, 4, 0.8],
];
const FEST_MEL_B: [number, number, number, number][] = [
  [0, 77, 4, 0.9], [5, 74, 3, 0.75],
  [8, 79, 3, 0.9], [12, 75, 2, 0.7], [14, 74, 2, 0.7],
  [16, 81, 6, 0.9],
  [24, 79, 2, 0.8], [27, 76, 2, 0.75], [30, 73, 2, 0.75],
  [32, 74, 3, 0.9], [36, 75, 2, 0.8], [38, 74, 2, 0.75],
  [40, 70, 4, 0.85], [45, 74, 3, 0.75],
  [48, 76, 2, 0.85], [51, 79, 2, 0.85], [54, 81, 2, 0.9],
  [56, 74, 8, 0.9],
];

/* 深夜爵士吧：降 B 大調 ii–V–I–vi，66 BPM 搖擺，
   鋼琴旋律/伴奏 + 低音提琴行走貝斯 + 刷鼓 */
const JAZZBAR_A: TrackDef["chords"] = [
  [36, 51, 55, 58, 62], [41, 57, 60, 64, 67], [34, 50, 53, 57, 60], [43, 53, 57, 58, 62],
  [36, 51, 55, 58, 62], [41, 57, 60, 64, 67], [34, 50, 53, 57, 60], [41, 57, 60, 64, 67],
];
const JAZZBAR_B: TrackDef["chords"] = [
  [39, 51, 55, 58, 62], [38, 53, 57, 60, 64], [36, 51, 55, 58, 62], [41, 57, 60, 64, 67],
  [34, 50, 53, 57, 60], [43, 53, 57, 58, 62], [36, 51, 55, 58, 62], [41, 57, 60, 64, 67],
];
const JAZZBAR_MEL_A: [number, number, number, number][] = [
  [0, 70, 4, 0.9], [5, 74, 3, 0.8],
  [8, 72, 3, 0.85], [12, 69, 2, 0.7], [14, 70, 2, 0.75],
  [16, 74, 6, 0.9],
  [24, 72, 3, 0.8], [28, 70, 2, 0.7], [30, 67, 2, 0.65],
  [32, 65, 4, 0.85], [37, 69, 3, 0.75],
  [40, 70, 3, 0.85], [44, 74, 2, 0.8], [46, 77, 2, 0.85],
  [48, 74, 6, 0.9],
  [56, 72, 3, 0.75], [60, 69, 4, 0.7],
];
const JAZZBAR_MEL_A2: [number, number, number, number][] = [
  [0, 77, 4, 0.9], [5, 74, 3, 0.8],
  [8, 72, 6, 0.85],
  [16, 70, 3, 0.85], [20, 74, 2, 0.8], [22, 72, 2, 0.7],
  [24, 69, 6, 0.85],
  [32, 74, 3, 0.85], [36, 77, 2, 0.85], [38, 74, 2, 0.75],
  [40, 72, 4, 0.8], [45, 69, 3, 0.7],
  [48, 70, 8, 0.9],
  [56, 67, 3, 0.7], [60, 65, 4, 0.65],
];
const JAZZBAR_MEL_B: [number, number, number, number][] = [
  [0, 75, 4, 0.9], [5, 74, 3, 0.8],
  [8, 72, 3, 0.85], [12, 69, 2, 0.7], [14, 72, 2, 0.75],
  [16, 74, 6, 0.9],
  [24, 76, 3, 0.85], [28, 72, 2, 0.7], [30, 69, 2, 0.7],
  [32, 70, 4, 0.9], [37, 74, 3, 0.8],
  [40, 72, 3, 0.8], [44, 70, 2, 0.7], [46, 67, 2, 0.65],
  [48, 65, 6, 0.8],
  [56, 69, 3, 0.75], [60, 72, 4, 0.7],
];

/* 療癒鋼琴：A 小調 Am9–Fmaj9–Cmaj9–G6/9，58 BPM，無鼓，
   慢鋼琴分解 + 弦樂墊 + 稀疏長音旋律 */
const HEAL_A: TrackDef["chords"] = [
  [33, 48, 52, 55, 59], [41, 53, 57, 60, 64], [36, 52, 55, 59, 62], [43, 55, 59, 62, 64],
  [33, 48, 52, 55, 59], [41, 53, 57, 60, 64], [36, 52, 55, 59, 62], [43, 55, 59, 62, 64],
];
const HEAL_B: TrackDef["chords"] = [
  [38, 53, 57, 60, 64], [43, 53, 59, 64, 69], [36, 52, 55, 59, 62], [33, 48, 52, 55, 59],
  [41, 53, 57, 60, 64], [40, 52, 55, 59, 62], [38, 53, 57, 60, 64], [43, 55, 59, 62, 64],
];
const HEAL_MEL_A: [number, number, number, number][] = [
  [0, 76, 8, 0.85],
  [12, 72, 4, 0.7],
  [16, 74, 8, 0.85],
  [28, 71, 4, 0.7],
  [32, 72, 8, 0.85],
  [44, 69, 4, 0.65],
  [48, 71, 8, 0.8],
  [60, 67, 4, 0.6],
];
const HEAL_MEL_A2: [number, number, number, number][] = [
  [0, 79, 8, 0.85],
  [12, 76, 4, 0.7],
  [16, 79, 8, 0.85],
  [28, 74, 4, 0.7],
  [32, 76, 8, 0.85],
  [44, 72, 4, 0.65],
  [48, 74, 8, 0.8],
  [60, 71, 4, 0.6],
];
const HEAL_MEL_B: [number, number, number, number][] = [
  [0, 77, 8, 0.85],
  [12, 76, 4, 0.7],
  [16, 79, 8, 0.85],
  [28, 76, 4, 0.7],
  [32, 72, 8, 0.8],
  [44, 71, 4, 0.65],
  [48, 74, 8, 0.8],
  [60, 71, 4, 0.6],
];

/* 輕快小店：G 大調 Gmaj9–Em9–Cmaj9–D9，104 BPM，
   烏克麗麗刷弦 + 沙鈴 + 口哨旋律 */
const UKE_A: TrackDef["chords"] = [
  [43, 55, 59, 62, 66], [40, 52, 55, 59, 62], [36, 52, 55, 59, 62], [38, 54, 57, 60, 64],
  [43, 55, 59, 62, 66], [40, 52, 55, 59, 62], [36, 52, 55, 59, 62], [38, 54, 57, 60, 64],
];
const UKE_B: TrackDef["chords"] = [
  [33, 52, 55, 59, 64], [38, 54, 57, 60, 64], [43, 55, 59, 62, 66], [40, 52, 55, 59, 62],
  [36, 52, 55, 59, 62], [38, 54, 57, 60, 64], [43, 55, 59, 62, 66], [38, 54, 57, 60, 64],
];
const UKE_MEL_A: [number, number, number, number][] = [
  [0, 79, 2, 0.9], [3, 76, 2, 0.8], [6, 74, 2, 0.75],
  [8, 71, 4, 0.85], [13, 74, 3, 0.75],
  [16, 76, 2, 0.85], [19, 79, 2, 0.9], [22, 76, 2, 0.75],
  [24, 74, 6, 0.85],
  [32, 79, 2, 0.9], [35, 81, 2, 0.9], [38, 79, 2, 0.8],
  [40, 76, 4, 0.85], [45, 74, 3, 0.7],
  [48, 71, 2, 0.8], [51, 74, 2, 0.8], [54, 76, 2, 0.8],
  [56, 74, 8, 0.85],
];
const UKE_MEL_A2: [number, number, number, number][] = [
  [0, 83, 2, 0.9], [3, 79, 2, 0.85], [6, 76, 2, 0.75],
  [8, 74, 4, 0.85], [13, 71, 3, 0.7],
  [16, 72, 2, 0.8], [19, 76, 2, 0.85], [22, 79, 2, 0.85],
  [24, 81, 6, 0.9],
  [32, 79, 3, 0.9], [36, 76, 2, 0.75], [38, 74, 2, 0.7],
  [40, 71, 6, 0.85],
  [48, 76, 2, 0.85], [51, 74, 2, 0.75], [54, 71, 2, 0.7],
  [56, 74, 8, 0.85],
];
const UKE_MEL_B: [number, number, number, number][] = [
  [0, 76, 2, 0.85], [3, 72, 2, 0.75], [6, 69, 2, 0.7],
  [8, 74, 4, 0.85], [13, 78, 3, 0.8],
  [16, 79, 2, 0.9], [19, 83, 2, 0.9], [22, 79, 2, 0.8],
  [24, 76, 6, 0.85],
  [32, 79, 2, 0.9], [35, 76, 2, 0.8], [38, 72, 2, 0.7],
  [40, 74, 4, 0.85], [45, 78, 3, 0.8],
  [48, 79, 6, 0.9],
  [56, 74, 3, 0.8], [60, 71, 4, 0.7],
];

function buildTrack(
  bpm: number,
  swing: number,
  style: TrackDef["style"],
  level: number,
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
    level,
    chords: [...a, ...a, ...b, ...a],
    melody: [...melA, ...shift(melA2, 64), ...shift(melB, 128), ...shift(melA, 192)],
  };
}

const TRACKS: Partial<Record<MusicTrack, TrackDef>> = {
  festival: buildTrack(112, 0, "festival", 0.8, FEST_A, FEST_B, FEST_MEL_A, FEST_MEL_A2, FEST_MEL_B),
  jazzbar: buildTrack(66, 0.16, "jazzbar", 0.95, JAZZBAR_A, JAZZBAR_B, JAZZBAR_MEL_A, JAZZBAR_MEL_A2, JAZZBAR_MEL_B),
  healing: buildTrack(58, 0, "healing", 1.2, HEAL_A, HEAL_B, HEAL_MEL_A, HEAL_MEL_A2, HEAL_MEL_B),
  ukulele: buildTrack(104, 0.02, "ukulele", 0.95, UKE_A, UKE_B, UKE_MEL_A, UKE_MEL_A2, UKE_MEL_B),
  wa: buildTrack(74, 0, "wa", 1.0, WA_A, WA_B, WA_MEL_A, WA_MEL_A2, WA_MEL_B),
  jazz: buildTrack(70, 0.13, "jazz", 1.0, JAZZ_A, JAZZ_B, JAZZ_MEL_A, JAZZ_MEL_A2, JAZZ_MEL_B),
  light: buildTrack(96, 0.04, "light", 1.0, LIGHT_A, LIGHT_B, LIGHT_MEL_A, LIGHT_MEL_A2, LIGHT_MEL_B),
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
  const vg = sectionGain * track.level * h.vel;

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
  } else if (track.style === "festival") {
    // 太鼓：大鼓定拍、小鼓切分；B 段加花，段尾小滾奏
    if (inBar === 0) taiko(tg, 0.15 * vg, true);
    if (inBar === 3) taiko(tg, 0.075 * vg);
    if (inBar === 4) taiko(tg, 0.11 * vg, true);
    if (inBar === 6) taiko(tg, 0.07 * vg);
    if (section === 2 && inBar === 7 && bar % 2 === 1) taiko(tg, 0.06 * vg);
    if (bar % 8 === 7 && (inBar === 5 || inBar === 7)) taiko(tg, 0.055 * vg);
    if (section === 1 && (inBar === 2 || inBar === 6)) hyoshigi(tg, 0.02 * vg);
    // 三味線 ostinato：和弦音短撥，B 段加密
    const ostSteps = section === 2 ? [0, 2, 3, 4, 5, 6] : [0, 2, 3, 5, 6];
    const ostIdx = ostSteps.indexOf(inBar);
    if (ostIdx >= 0) {
      const m = tones[ostIdx % tones.length] as number;
      shamisen(m + 12, tg, (inBar === 0 ? 0.052 : 0.036) * vg);
    }
    if (inBar === 0) bassNote(root + 12, tg, 0.1 * vg, eighth * 3.4);
    if (section === 2 && inBar === 4) bassNote(root + 19, tg, 0.07 * vg, eighth * 3);
  } else if (track.style === "jazzbar") {
    // 行走貝斯四分音符：根音-五度-八度-趨近下一小節
    if (inBar % 2 === 0) {
      const beat = inBar / 2;
      const nextRoot = (track.chords[(bar + 1) % BARS_TOTAL] as [number, ...number[]])[0];
      const walk = [root + 12, root + 19, root + 24, nextRoot + 11][beat] as number;
      uprightBass(walk, tg, 0.115 * vg, eighth * 1.95);
    }
    // 鋼琴伴奏：1 拍與 3 拍後半，手指錯開落在旋律下方
    if (inBar === 0) tones.slice(0, 3).forEach((m, i) => piano(m, tg + i * 0.016, 0.034 * vg, 1.9));
    if (inBar === 5 && section !== 2) tones.slice(1, 4).forEach((m, i) => piano(m, tg + i * 0.016, 0.027 * vg, 1.5));
    if (section === 2 && inBar === 0) stringsPad(tones, tg, 0.013 * vg, eighth * 8.5);
    if (inBar === 2 || inBar === 6) brush(tg, 0.017 * vg, 0.22);
    if (inBar === 0) brushSwish(tg, 0.0055 * vg, eighth * 7.5);
  } else if (track.style === "healing") {
    // 無鼓：弦樂墊鋪底、慢鋼琴分解、貝斯全音符
    if (inBar === 0) {
      bassNote(root + 12, tg, 0.085 * vg, eighth * 8.5);
      stringsPad(tones, tg, 0.017 * vg, eighth * 8.8);
    }
    const arp: [number, number, number][] = [[0, 0, 0.042], [3, 2, 0.033], [6, 1, 0.037]];
    for (const [s, idx, g0] of arp) {
      if (inBar === s) piano((tones[idx % tones.length] as number) + 12, tg, g0 * vg, 3.4);
    }
    if (section === 2 && inBar === 4) {
      piano((tones[3 % tones.length] as number) + 12, tg, 0.028 * vg, 3);
    }
  } else if (track.style === "ukulele") {
    // 烏克麗麗刷弦：下-上-下-上，沙鈴墊底
    const strumNotes = tones.map((m) => m + 12).slice(0, 4);
    if (inBar === 0) ukuleleStrum(strumNotes, tg, 0.036 * vg);
    if (inBar === 3) ukuleleStrum(strumNotes, tg, 0.024 * vg, true);
    if (inBar === 4) ukuleleStrum(strumNotes, tg, 0.032 * vg);
    if (inBar === 6) ukuleleStrum(strumNotes, tg, 0.024 * vg, true);
    if (inBar === 0) bassNote(root + 12, tg, 0.1 * vg, eighth * 3.6);
    if (inBar === 4) bassNote(root + 19, tg, 0.082 * vg, eighth * 3.4);
    if (section === 2 && inBar === 7) bassNote(root + 24, tg, 0.05 * vg, eighth * 0.95);
    shaker(tg, (inBar % 2 === 1 ? 0.0075 : 0.0045) * vg);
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
    const gain = (0.085 * vel + 0.025) * sectionGain * track.level * hm.vel;
    if (track.style === "jazz" || track.style === "jazzbar") {
      piano(midi, tm, gain, dur + 0.9);
    } else if (track.style === "festival") {
      shinobue(midi, tm, gain * 0.95, Math.max(0.5, len * eighth * 1.25));
    } else if (track.style === "healing") {
      piano(midi, tm, gain * 0.82, dur + 1.6);
    } else if (track.style === "ukulele") {
      whistle(midi, tm, gain * 0.8, Math.max(0.45, len * eighth * 1.35));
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
  syncFileBgm();
  if (!ctx || musicTimer !== null) return;
  nextStep = 0;
  nextStepTime = ctx.currentTime + 0.08;
  musicTimer = setInterval(() => {
    if (!ctx) return;
    if (document.visibilityState !== "visible") return;
    if (FILE_TRACKS[previewTrack ?? prefs.track]) { syncFileBgm(); return; }
    const track = TRACKS[previewTrack ?? prefs.track];
    if (!track) return;
    const eighth = 60 / track.bpm / 2;
    if (nextStepTime < ctx.currentTime - 0.25) nextStepTime = ctx.currentTime + 0.08;
    while (nextStepTime < ctx.currentTime + 0.7) {
      if ((prefs.music || previewTrack) && !prefs.muted) scheduleStep(track, nextStep, nextStepTime);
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
  syncFileBgm();
  if ((prefs.music || previewTrack) && !prefs.muted) startMusic();
}

let resumeListenersOn = false;
function installResumeListeners() {
  if (resumeListenersOn) return;
  resumeListenersOn = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (ctx && ctx.state === "running") void ctx.suspend();
      fileBgm?.pause();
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

/* 玻璃鈴：非諧泛音快速衰減，音量壓低不刺耳 */
function glass(freq: number, at: number, gain: number, dur = 0.9) {
  tone(freq, dur, { gain, at, attack: 0.003, lowpass: 4200 });
  if (freq < 2200) {
    tone(freq * 2.76, dur * 0.4, { gain: gain * 0.32, at, attack: 0.003, lowpass: 4600 });
  }
  if (freq < 1400) {
    tone(freq * 5.4, dur * 0.16, { gain: gain * 0.1, at, attack: 0.002, lowpass: 5200 });
  }
}

/* 水滴：正弦音高上滑，圓潤的「叮咚」 */
function droplet(at: number, gain: number, from = 520, to = 980, dur = 0.22) {
  tone(from, dur, { gain, at, slideTo: to, attack: 0.006, lowpass: 2400 });
  tone(from * 2, dur * 0.5, { gain: gain * 0.18, at, slideTo: to * 2, attack: 0.005, lowpass: 2800 });
}

/* 泡泡破裂：短促下墜 + 一點水聲 */
function bubblePop(at: number, gain: number, base = 640) {
  tone(base, 0.11, { gain, at, slideTo: base * 0.55, attack: 0.004, lowpass: 1800 });
  noise(0.03, { gain: gain * 0.25, at, from: 1500, to: 700, q: 1, attack: 0.002 });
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
  if (!prefs.sfx || prefs.muted) return;
  if (prefs.sfxPack === "komachi") {
    const key = FILE_SFX_MAP[name];
    if (key && playFileSfx(key)) return;
  }
  if (!ctx) return;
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
  renderSfx(name, prefs.sfxPack, t, s, noteMidi, jitter);
}

/* ---------- 音效包：舊版（第三版原樣保留） ---------- */
function renderSfxClassic(name: SfxName, t: number, s: number, noteMidi: number, jitter: number) {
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

/* ---------- 音效包 A：木質陶盤（打磨版） ----------
   同方向但更圓潤：常觸發聲更小、陶盤更低更短、馬林巴為主 */
function renderSfxWood(name: SfxName, t: number, s: number, noteMidi: number, jitter: number) {
  switch (name) {
    case "click":
      wood(380 * jitter, t, 0.026 * s, 0.09);
      break;
    case "pop":
      ceramic(t, 0.014 * s, 1400 * jitter);
      wood(240 * jitter, t, 0.04 * s, 0.15);
      break;
    case "coin":
      marimba(mf(noteMidi + 12), t, 0.028 * s, 0.5);
      break;
    case "eat":
      tone(240, 0.13, { gain: 0.048 * s, at: t, slideTo: 420, lowpass: 1400 });
      marimba(mf(noteMidi + 12), t + 0.06, 0.028 * s, 0.5);
      break;
    case "cat":
      meow(t, 0.036 * s, 500 + Math.random() * 50);
      if (Math.random() < 0.3) meow(t + 0.42, 0.027 * s, 560);
      break;
    case "merge":
      [62, 66, 69, 74].forEach((m, i) => marimba(mf(m + 12), t + i * 0.07, 0.034 * s, 0.7));
      guitar(74, t + 0.21, 0.05 * s, 1.3, sfxBus);
      break;
    case "unlock":
      duckMusic(0.5, 0.9);
      [69, 73, 76, 81].forEach((m, i) => marimba(mf(m + 12), t + i * 0.1, 0.036, 0.9));
      tone(mf(50), 1.0, { gain: 0.028, at: t, attack: 0.05, lowpass: 950 });
      break;
    case "place":
      wood(150, t, 0.08 * s, 0.24);
      ceramic(t + 0.04, 0.013 * s, 1350);
      marimba(mf(81), t + 0.08, 0.03 * s, 0.7);
      break;
    case "upgrade":
      [69, 74, 78].forEach((m, i) => marimba(mf(m + 12), t + i * 0.08, 0.034 * s, 0.8));
      break;
    case "error":
      wood(170, t, 0.045, 0.18);
      wood(152, t + 0.15, 0.04, 0.22);
      break;
    case "fanfare":
      duckMusic(0.4, 1.4);
      [57, 62, 66, 69].forEach((m, i) => guitar(m, t + i * 0.045, 0.07, 2.0, sfxBus));
      [74, 78, 81, 86].forEach((m, i) => marimba(mf(m + 12), t + 0.25 + i * 0.14, 0.034, 0.9));
      tone(mf(38), 1.6, { gain: 0.038, at: t, attack: 0.04, lowpass: 760 });
      break;
    case "claim":
      [74, 78, 81].forEach((m, i) => marimba(mf(m + 12), t + i * 0.08, 0.034 * s, 0.85));
      ceramic(t + 0.2, 0.01 * s, 1800);
      break;
    case "speed":
      noise(0.5, { gain: 0.014 * s, at: t, from: 300, to: 780, q: 1.1, type: "lowpass", attack: 0.1 });
      break;
    case "fresh":
      marimba(mf(86), t, 0.02 * s, 0.6);
      marimba(mf(90), t + 0.1, 0.014 * s, 0.7);
      break;
    case "leave":
      marimba(mf(83), t, 0.026 * s, 0.7);
      marimba(mf(78), t + 0.2, 0.024 * s, 0.8);
      break;
    case "tea":
      noise(0.42, { gain: 0.012 * s, at: t, from: 950, to: 550, q: 1, attack: 0.07 });
      ceramic(t + 0.22, 0.014 * s, 1750 * jitter);
      ceramic(t + 0.36, 0.01 * s, 1950 * jitter);
      break;
    case "cheer":
      duckMusic(0.55, 0.8);
      tone(126, 0.26, { gain: 0.095, at: t, slideTo: 70, lowpass: 600 });
      noise(0.06, { gain: 0.02, at: t, from: 480, to: 190, q: 0.7, attack: 0.003 });
      tone(126, 0.3, { gain: 0.095, at: t + 0.23, slideTo: 70, lowpass: 600 });
      noise(0.06, { gain: 0.02, at: t + 0.23, from: 480, to: 190, q: 0.7, attack: 0.003 });
      [69, 74, 78].forEach((m, i) => marimba(mf(m + 12), t + 0.44 + i * 0.1, 0.036, 0.9));
      break;
    case "golden":
      duckMusic(0.5, 0.9);
      [74, 78, 81, 86].forEach((m, i) => {
        marimba(mf(m + 12), t + i * 0.08, 0.034, 0.9);
        ceramic(t + i * 0.08, 0.008, 2100);
      });
      break;
    case "rush":
      noise(0.45, { gain: 0.018, at: t, from: 360, to: 950, q: 1.2, type: "lowpass", attack: 0.09 });
      wood(520, t + 0.12, 0.036, 0.12);
      wood(520, t + 0.3, 0.036, 0.12);
      marimba(mf(93), t + 0.48, 0.026, 0.7);
      break;
  }
}

/* ---------- 音效包 B：鈴鐺玻璃 ----------
   清脆但音量壓低、高頻擱架擋著，不刺耳 */
function renderSfxBell(name: SfxName, t: number, s: number, noteMidi: number, jitter: number) {
  switch (name) {
    case "click":
      glass(1560 * jitter, t, 0.016 * s, 0.35);
      break;
    case "pop":
      glass(1180 * jitter, t, 0.02 * s, 0.45);
      tone(320, 0.1, { gain: 0.03 * s, at: t, slideTo: 210, lowpass: 1200 });
      break;
    case "coin":
      glass(mf(noteMidi + 24), t, 0.02 * s, 0.7);
      glass(mf(noteMidi + 31), t + 0.06, 0.012 * s, 0.6);
      break;
    case "eat":
      glass(mf(noteMidi + 19), t, 0.018 * s, 0.5);
      tone(280, 0.12, { gain: 0.04 * s, at: t, slideTo: 460, lowpass: 1400 });
      break;
    case "cat":
      meow(t, 0.034 * s, 560 + Math.random() * 60);
      glass(mf(93), t + 0.3, 0.01 * s, 0.6);
      break;
    case "merge":
      [74, 78, 81, 86].forEach((m, i) => glass(mf(m + 12), t + i * 0.07, 0.02 * s, 0.8));
      break;
    case "unlock":
      duckMusic(0.5, 0.9);
      [81, 85, 88, 93].forEach((m, i) => glass(mf(m), t + i * 0.1, 0.022, 1.0));
      tone(mf(50), 1.0, { gain: 0.026, at: t, attack: 0.05, lowpass: 950 });
      break;
    case "place":
      glass(980, t, 0.022 * s, 0.6);
      tone(180, 0.18, { gain: 0.05 * s, at: t, slideTo: 120, lowpass: 700 });
      break;
    case "upgrade":
      [81, 86, 90].forEach((m, i) => glass(mf(m), t + i * 0.08, 0.02 * s, 0.8));
      break;
    case "error":
      glass(620, t, 0.02, 0.4);
      glass(554, t + 0.16, 0.018, 0.5);
      break;
    case "fanfare":
      duckMusic(0.4, 1.4);
      [74, 78, 81, 86, 90, 93].forEach((m, i) => glass(mf(m + 12), t + i * 0.11, 0.022, 1.1));
      [62, 66, 69].forEach((m) => piano(m, t + 0.1, 0.04, 1.6, sfxBus));
      tone(mf(38), 1.6, { gain: 0.036, at: t, attack: 0.04, lowpass: 760 });
      break;
    case "claim":
      [86, 90, 93].forEach((m, i) => glass(mf(m), t + i * 0.08, 0.02 * s, 0.9));
      break;
    case "speed":
      noise(0.5, { gain: 0.011 * s, at: t, from: 1400, to: 2600, q: 0.8, attack: 0.12 });
      glass(mf(93), t + 0.18, 0.008 * s, 0.5);
      break;
    case "fresh":
      glass(mf(93), t, 0.014 * s, 0.8);
      glass(mf(97), t + 0.1, 0.01 * s, 0.9);
      break;
    case "leave":
      glass(mf(86), t, 0.016 * s, 0.7);
      glass(mf(81), t + 0.2, 0.014 * s, 0.8);
      break;
    case "tea":
      noise(0.42, { gain: 0.01 * s, at: t, from: 1200, to: 700, q: 1, attack: 0.07 });
      glass(2100 * jitter, t + 0.22, 0.014 * s, 0.5);
      glass(2400 * jitter, t + 0.36, 0.01 * s, 0.5);
      break;
    case "cheer":
      duckMusic(0.55, 0.8);
      [0, 0.09, 0.18].forEach((off) => glass(mf(93), t + off, 0.016, 0.5));
      [81, 86, 90].forEach((m, i) => glass(mf(m), t + 0.34 + i * 0.1, 0.022, 0.9));
      tone(126, 0.28, { gain: 0.08, at: t, slideTo: 70, lowpass: 600 });
      break;
    case "golden":
      duckMusic(0.5, 0.9);
      [86, 90, 93, 98, 102].forEach((m, i) => glass(mf(m), t + i * 0.07, 0.02, 1.0));
      break;
    case "rush":
      glass(mf(93), t, 0.02, 0.6);
      glass(mf(93), t + 0.18, 0.02, 0.6);
      glass(mf(98), t + 0.4, 0.022, 0.8);
      break;
  }
}

/* ---------- 音效包 C：水滴泡泡 ----------
   柔和水感：水滴上滑、泡泡破裂、輕水聲 */
function renderSfxBubble(name: SfxName, t: number, s: number, noteMidi: number, jitter: number) {
  switch (name) {
    case "click":
      droplet(t, 0.03 * s, 620 * jitter, 1050 * jitter, 0.14);
      break;
    case "pop":
      bubblePop(t, 0.055 * s, 660 * jitter);
      droplet(t + 0.05, 0.026 * s, 520, 900, 0.18);
      break;
    case "coin":
      droplet(t, 0.04 * s, mf(noteMidi) * 0.9, mf(noteMidi + 7), 0.24);
      break;
    case "eat":
      bubblePop(t, 0.045 * s, 540);
      droplet(t + 0.09, 0.034 * s, 460, 860, 0.2);
      break;
    case "cat":
      meow(t, 0.033 * s, 480 + Math.random() * 50);
      bubblePop(t + 0.36, 0.03 * s, 720);
      break;
    case "merge":
      [0, 1, 2, 3].forEach((i) =>
        droplet(t + i * 0.07, 0.036 * s, 480 + i * 130, 900 + i * 190, 0.22),
      );
      break;
    case "unlock":
      duckMusic(0.5, 0.9);
      [0, 1, 2, 3, 4].forEach((i) =>
        droplet(t + i * 0.09, 0.038, 520 + i * 140, 980 + i * 200, 0.26),
      );
      tone(mf(50), 1.0, { gain: 0.026, at: t, attack: 0.05, lowpass: 900 });
      break;
    case "place":
      tone(160, 0.2, { gain: 0.06 * s, at: t, slideTo: 105, lowpass: 650 });
      bubblePop(t + 0.05, 0.04 * s, 520);
      droplet(t + 0.12, 0.03 * s, 560, 980, 0.2);
      break;
    case "upgrade":
      [0, 1, 2].forEach((i) => droplet(t + i * 0.08, 0.036 * s, 560 + i * 160, 1020 + i * 220, 0.22));
      break;
    case "error":
      droplet(t, 0.04, 420, 260, 0.24);
      droplet(t + 0.17, 0.036, 380, 230, 0.28);
      break;
    case "fanfare":
      duckMusic(0.4, 1.4);
      [0, 1, 2, 3, 4, 5].forEach((i) =>
        droplet(t + i * 0.1, 0.04, 520 + i * 130, 980 + i * 190, 0.3),
      );
      [62, 66, 69].forEach((m) => piano(m, t + 0.15, 0.038, 1.6, sfxBus));
      tone(mf(38), 1.6, { gain: 0.036, at: t, attack: 0.04, lowpass: 740 });
      break;
    case "claim":
      [0, 1, 2].forEach((i) => droplet(t + i * 0.08, 0.038 * s, 640 + i * 170, 1150 + i * 230, 0.24));
      bubblePop(t + 0.28, 0.032 * s, 820);
      break;
    case "speed":
      noise(0.55, { gain: 0.015 * s, at: t, from: 500, to: 1300, q: 0.9, type: "lowpass", attack: 0.12 });
      droplet(t + 0.2, 0.024 * s, 700, 1250, 0.2);
      break;
    case "fresh":
      droplet(t, 0.03 * s, 880, 1500, 0.24);
      droplet(t + 0.12, 0.024 * s, 1020, 1700, 0.26);
      break;
    case "leave":
      droplet(t, 0.034 * s, 760, 480, 0.26);
      droplet(t + 0.22, 0.03 * s, 640, 400, 0.3);
      break;
    case "tea":
      noise(0.45, { gain: 0.014 * s, at: t, from: 900, to: 520, q: 0.9, attack: 0.08 });
      droplet(t + 0.24, 0.03 * s, 720, 1240, 0.2);
      droplet(t + 0.38, 0.024 * s, 840, 1400, 0.2);
      break;
    case "cheer":
      duckMusic(0.55, 0.8);
      [0, 1, 2, 3].forEach((i) => bubblePop(t + i * 0.09, 0.045, 600 + i * 110));
      [0, 1, 2].forEach((i) => droplet(t + 0.42 + i * 0.1, 0.038, 640 + i * 170, 1150 + i * 230, 0.26));
      break;
    case "golden":
      duckMusic(0.5, 0.9);
      [0, 1, 2, 3, 4].forEach((i) =>
        droplet(t + i * 0.07, 0.038, 700 + i * 150, 1250 + i * 210, 0.28),
      );
      break;
    case "rush":
      droplet(t, 0.038, 700, 1250, 0.2);
      droplet(t + 0.16, 0.038, 700, 1250, 0.2);
      droplet(t + 0.36, 0.042, 860, 1500, 0.24);
      break;
  }
}

function renderSfx(name: SfxName, pack: SfxPack, t: number, s: number, noteMidi: number, jitter: number) {
  if (pack === "wood") renderSfxWood(name, t, s, noteMidi, jitter);
  else if (pack === "bell") renderSfxBell(name, t, s, noteMidi, jitter);
  else if (pack === "bubble") renderSfxBubble(name, t, s, noteMidi, jitter);
  else renderSfxClassic(name, t, s, noteMidi, jitter);
}

/* 試聽音效包：依序播出餐、合成、收銀、領獎四個代表音。
   不受節流影響；總靜音時不出聲。 */
export function previewSfxPack(pack: SfxPack) {
  if (prefs.muted) return;
  if (pack === "komachi") {
    playFileSfx("serve");
    setTimeout(() => playFileSfx("merge"), 500);
    setTimeout(() => playFileSfx("coin"), 1100);
    return;
  }
  if (!ctx) return;
  const t = ctx.currentTime + 0.03;
  const seq: [SfxName, number][] = [["pop", 0], ["merge", 0.5], ["coin", 1.25], ["claim", 1.75]];
  for (const [name, off] of seq) renderSfx(name, pack, t + off, 1, pentaMidi(6), 1);
}

/* 客觀檢查用（峰值/響度估算、調音）：不影響遊戲行為 */
export const audioDebug = { TRACKS, scheduleStep, renderSfx };
