/* 音效 + 背景音樂：全部用 WebAudio 即時合成（原創五聲音階旋律），
   不載入任何外部音檔。瀏覽器規定要使用者先互動才能出聲，
   所以 AudioContext 在第一次點擊/按鍵時才建立並開始播放。 */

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

export interface AudioPrefs {
  music: boolean;
  sfx: boolean;
  muted: boolean;
  volume: number; // 0..1
}

const PREFS_KEY = "ao-noren-audio";
const DEFAULT_PREFS: AudioPrefs = { music: true, sfx: true, muted: false, volume: 0.8 };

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

function applyGains() {
  if (!ctx || !master || !musicBus) return;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setTargetAtTime(prefs.muted ? 0 : prefs.volume, now, 0.05);
  musicBus.gain.cancelScheduledValues(now);
  musicBus.gain.setTargetAtTime(prefs.music ? 1 : 0, now, 0.15);
}

export function setAudioPrefs(next: Partial<AudioPrefs>): AudioPrefs {
  prefs = { ...prefs, ...next };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* 記不住就算了，本次仍生效 */
  }
  applyGains();
  if (prefs.music && !prefs.muted) startMusic();
  return getAudioPrefs();
}

/* ---------- 基礎合成 ---------- */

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
  if (opts.slideTo) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.slideTo), t0 + dur);
  }
  const peak = opts.gain ?? 0.1;
  const attack = opts.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(bus);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(
  dur: number,
  opts: { gain?: number; at?: number; from?: number; to?: number; type?: BiquadFilterType; q?: number; bus?: GainNode | null } = {},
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
  filter.Q.value = opts.q ?? 1.2;
  filter.frequency.setValueAtTime(opts.from ?? 1200, t0);
  if (opts.to) filter.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.05, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(bus);
  src.start(t0);
  src.stop(t0 + dur + 0.05);
}

/* ---------- 背景音樂：原創 D 調陽旋法（D E G A B）循環 ---------- */

const BPM = 88;
const EIGHTH = 60 / BPM / 2;
const TOTAL_STEPS = 64; // 8 小節
const D4 = 293.66;
const semi = (n: number) => D4 * Math.pow(2, n / 12);

/* [八分音符位置, 半音（相對 D4）]，留白讓旋律呼吸 */
const MELODY: [number, number][] = [
  [0, 0], [3, 7], [4, 9], [6, 7],
  [8, 5], [11, 2], [12, 0], [14, 2],
  [16, 5], [19, 9], [20, 12], [22, 9],
  [24, 7], [27, 5], [28, 7], [30, 9],
  [32, 12], [35, 9], [36, 7], [38, 9],
  [40, 5], [43, 2], [44, 0], [46, 2],
  [48, 5], [51, 7], [52, 9], [54, 7],
  [56, 2], [58, 0], [60, -3], [62, 0],
];
/* 每小節低音根音與和聲墊（D – Bm – G – A ×2） */
const BARS: { root: number; pad: [number, number] }[] = [
  { root: 73.42, pad: [146.83, 220] },
  { root: 61.74, pad: [123.47, 185] },
  { root: 98, pad: [196, 293.66] },
  { root: 110, pad: [220, 329.63] },
  { root: 73.42, pad: [146.83, 220] },
  { root: 61.74, pad: [123.47, 185] },
  { root: 98, pad: [196, 293.66] },
  { root: 110, pad: [220, 329.63] },
];

function pluck(freq: number, at: number, gain: number) {
  // 箏/三味線感撥弦：三角波主體 + 高八度泛音快速衰減
  tone(freq, 1.5, { type: "triangle", gain, at, bus: musicBus, attack: 0.004 });
  tone(freq * 2, 0.45, { type: "sine", gain: gain * 0.35, at, bus: musicBus, attack: 0.003 });
}

let musicTimer: ReturnType<typeof setInterval> | null = null;
let nextStep = 0;
let nextStepTime = 0;

function scheduleStep(step: number, at: number) {
  const bar = Math.floor(step / 8);
  const inBar = step % 8;
  const chord = BARS[bar] as (typeof BARS)[number];
  if (inBar === 0) {
    // 低音根音 + 和聲墊
    tone(chord.root, EIGHTH * 7, { type: "sine", gain: 0.085, at, bus: musicBus, attack: 0.02 });
    tone(chord.root * 2, EIGHTH * 7, { type: "triangle", gain: 0.028, at, bus: musicBus, attack: 0.02 });
    for (const f of chord.pad) {
      tone(f, EIGHTH * 8, { type: "sine", gain: 0.016, at, bus: musicBus, attack: 0.5 });
    }
  }
  if (inBar === 4) {
    tone(chord.root * 1.5, EIGHTH * 3.5, { type: "sine", gain: 0.05, at, bus: musicBus, attack: 0.02 });
  }
  // 輕沙鈴：奇數八分音符，幾乎只是空氣感
  if (step % 2 === 1) {
    noise(0.05, { gain: 0.006, at, from: 6500, type: "highpass", bus: musicBus });
  }
  for (const [s, n] of MELODY) {
    if (s === step) pluck(semi(n), at, 0.1);
  }
}

function startMusic() {
  if (!ctx || musicTimer !== null) return;
  nextStep = 0;
  nextStepTime = ctx.currentTime + 0.08;
  musicTimer = setInterval(() => {
    if (!ctx) return;
    while (nextStepTime < ctx.currentTime + 0.7) {
      if (prefs.music && !prefs.muted) scheduleStep(nextStep, nextStepTime);
      nextStep = (nextStep + 1) % TOTAL_STEPS;
      nextStepTime += EIGHTH;
    }
  }, 200);
}

/* ---------- 啟動（第一次使用者互動） ---------- */

export function unlockAudio() {
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    const musicFilter = ctx.createBiquadFilter();
    musicFilter.type = "lowpass";
    musicFilter.frequency.value = 3200;
    musicBus = ctx.createGain();
    musicBus.connect(musicFilter).connect(master);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.9;
    sfxBus.connect(master);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    document.addEventListener("visibilitychange", () => {
      if (!ctx) return;
      if (document.visibilityState === "hidden") void ctx.suspend();
      else void ctx.resume();
    });
    applyGains();
  }
  if (ctx.state === "suspended" && document.visibilityState === "visible") {
    void ctx.resume();
  }
  if (prefs.music && !prefs.muted) startMusic();
}

/* ---------- 音效 ---------- */

const lastPlayed = new Map<SfxName, number>();
const THROTTLE_MS: Partial<Record<SfxName, number>> = {
  coin: 110,
  eat: 70,
  cat: 150,
  speed: 350,
  fresh: 350,
  leave: 400,
  tea: 700,
  click: 60,
  pop: 70,
};

/** intensity：連擊數之類，讓音高隨之升高（0 起） */
export function playSfx(name: SfxName, intensity = 0) {
  if (!ctx || !prefs.sfx || prefs.muted) return;
  const nowMs = performance.now();
  const throttle = THROTTLE_MS[name] ?? 0;
  if (nowMs - (lastPlayed.get(name) ?? -Infinity) < throttle) return;
  lastPlayed.set(name, nowMs);
  const t = ctx.currentTime;
  const lift = Math.pow(2, Math.min(12, Math.max(0, intensity)) / 24); // 連擊越高音越亮
  const jitter = 0.98 + Math.random() * 0.04;

  switch (name) {
    case "click":
      tone(620 * jitter, 0.06, { type: "triangle", gain: 0.05, at: t });
      break;
    case "pop": // 出餐：盤子放上輸送帶
      tone(340 * jitter, 0.14, { gain: 0.11, at: t, slideTo: 680 * jitter });
      noise(0.05, { gain: 0.02, at: t, from: 2400, type: "highpass" });
      break;
    case "coin": // 收銀站入帳
      tone(1318 * jitter, 0.09, { type: "triangle", gain: 0.045, at: t });
      tone(1760 * jitter, 0.16, { type: "triangle", gain: 0.04, at: t + 0.055 });
      break;
    case "eat": // 客人吃掉：滿足的 pop + 金幣
      tone(300 * lift, 0.13, { gain: 0.12, at: t, slideTo: 620 * lift });
      tone(990 * lift * jitter, 0.14, { type: "triangle", gain: 0.05, at: t + 0.07 });
      tone(1480 * lift, 0.2, { type: "triangle", gain: 0.035, at: t + 0.13 });
      break;
    case "cat": // 貓客人：兩聲短促上揚
      tone(840 * lift, 0.12, { gain: 0.08, at: t, slideTo: 1180 * lift });
      tone(980 * lift, 0.16, { gain: 0.07, at: t + 0.13, slideTo: 1320 * lift });
      break;
    case "merge": // 合成升級琶音
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        tone(f, 0.32, { type: "triangle", gain: 0.075, at: t + i * 0.065 }),
      );
      noise(0.25, { gain: 0.015, at: t, from: 5000, type: "highpass" });
      break;
    case "unlock": // 新壽司解鎖
      [587.33, 739.99, 880, 1174.66].forEach((f, i) =>
        tone(f, 0.45, { type: "triangle", gain: 0.08, at: t + i * 0.09 }),
      );
      tone(587.33, 0.7, { gain: 0.04, at: t + 0.27 });
      break;
    case "place": // 放站點：木頭落下
      tone(170, 0.16, { gain: 0.14, at: t, slideTo: 95 });
      noise(0.06, { gain: 0.05, at: t, from: 900, to: 300, q: 0.8 });
      tone(523.25, 0.2, { type: "triangle", gain: 0.05, at: t + 0.05 });
      break;
    case "upgrade":
      [440, 587.33, 880].forEach((f, i) =>
        tone(f, 0.26, { type: "triangle", gain: 0.07, at: t + i * 0.07 }),
      );
      break;
    case "error": // 金幣不夠：低沉兩下，不刺耳
      tone(196, 0.14, { type: "triangle", gain: 0.07, at: t, slideTo: 165 });
      tone(165, 0.18, { type: "triangle", gain: 0.06, at: t + 0.12, slideTo: 147 });
      break;
    case "fanfare": // 開新店 / 轉生
      [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) =>
        tone(f, 0.5, { type: "triangle", gain: 0.09, at: t + i * 0.13 }),
      );
      tone(261.63, 1.1, { gain: 0.05, at: t });
      tone(392, 1.1, { gain: 0.04, at: t });
      break;
    case "claim": // 領獎勵
      [880, 1174.66, 1567.98].forEach((f, i) =>
        tone(f, 0.3, { type: "triangle", gain: 0.06, at: t + i * 0.07 }),
      );
      break;
    case "speed": // 急行站：風聲
      noise(0.4, { gain: 0.045, at: t, from: 500, to: 2600, q: 2.5 });
      break;
    case "fresh": // 冷藏站：冰晶鈴聲
      tone(1567.98 * jitter, 0.35, { gain: 0.04, at: t });
      tone(2093 * jitter, 0.45, { gain: 0.03, at: t + 0.08 });
      break;
    case "leave": // 客人等太久離開
      tone(392, 0.22, { type: "triangle", gain: 0.05, at: t, slideTo: 330 });
      tone(330, 0.3, { type: "triangle", gain: 0.045, at: t + 0.16, slideTo: 262 });
      break;
    case "tea": // 茶水站奉茶：倒茶水聲 + 茶杯輕碰
      noise(0.35, { gain: 0.03, at: t, from: 1400, to: 700, q: 1.2 });
      tone(1975 * jitter, 0.22, { type: "triangle", gain: 0.035, at: t + 0.18 });
      tone(2637 * jitter, 0.3, { type: "triangle", gain: 0.025, at: t + 0.3 });
      break;
    case "cheer": // 老闆打氣：太鼓兩下 + 上揚吆喝琶音
      tone(150, 0.22, { gain: 0.16, at: t, slideTo: 82 });
      noise(0.08, { gain: 0.05, at: t, from: 700, to: 240, q: 0.8 });
      tone(150, 0.26, { gain: 0.16, at: t + 0.2, slideTo: 82 });
      noise(0.08, { gain: 0.05, at: t + 0.2, from: 700, to: 240, q: 0.8 });
      [659.25, 783.99, 1046.5].forEach((f, i) =>
        tone(f, 0.4, { type: "triangle", gain: 0.08, at: t + 0.38 + i * 0.09 }),
      );
      break;
    case "golden": // 稀有金盤：閃亮琶音 + 星塵噪聲
      [1567.98, 2093, 2637, 3135.96].forEach((f, i) =>
        tone(f * jitter, 0.4, { type: "triangle", gain: 0.055, at: t + i * 0.07 }),
      );
      noise(0.35, { gain: 0.018, at: t, from: 6000, type: "highpass" });
      break;
    case "rush": // 限時急單出現
      tone(880, 0.14, { type: "triangle", gain: 0.08, at: t });
      tone(880, 0.14, { type: "triangle", gain: 0.08, at: t + 0.18 });
      tone(1318.5, 0.3, { type: "triangle", gain: 0.08, at: t + 0.36 });
      break;
  }
}
