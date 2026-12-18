/* 音樂 + 音效：只留壽司小町 A/B 背景音樂與壽司叠叠叠音效 9 種，
   舊合成音樂/舊音效包已全删。存檔選了舊曲目自動切壽司小町 A。
   音檔 base64 懶載入 chunk。瀏覽器要使用者先互動才能出聲。 */
import { platform } from "./platform";

export type SfxName =
  | "click" | "pop" | "coin" | "eat" | "cat" | "merge" | "unlock"
  | "place" | "upgrade" | "error" | "fanfare" | "claim" | "speed"
  | "fresh" | "leave" | "rush" | "tea" | "cheer" | "golden";

export type MusicTrack = "komachi-a" | "komachi-b";
export type SfxPack = "komachi";

export const MUSIC_TRACKS: MusicTrack[] = ["komachi-a", "komachi-b"];
export const SFX_PACKS: SfxPack[] = ["komachi"];

const FILE_SFX: Record<string, string> = {
  serve: "sfx-serve", boss: "sfx-boss", merge: "sfx-merge", click: "sfx-click",
  rare: "sfx-rare", station: "sfx-station", coin: "sfx-coin", stage: "sfx-stage", offline: "sfx-offline",
};
const FILE_SFX_MAP: Partial<Record<SfxName, string>> = {
  pop: "serve", merge: "merge", click: "click", golden: "rare", place: "station",
  upgrade: "station", coin: "coin", eat: "coin", cat: "coin", fanfare: "stage",
  cheer: "boss", claim: "offline", unlock: "stage", error: "click", leave: "click",
  rush: "rare", tea: "coin", fresh: "serve", speed: "serve",
};

let komachiAudio: Record<string, string> | null = null;
let komachiLoading: Promise<void> | null = null;
function loadKomachi(): Promise<void> {
  if (komachiAudio) return Promise.resolve();
  komachiLoading ??= import("./assets/komachiAudio")
    .then((m) => { komachiAudio = m.KOMACHI_AUDIO; syncFileBgm(); })
    .catch(() => { komachiLoading = null; });
  return komachiLoading;
}

export interface AudioPrefs {
  music: boolean;
  sfx: boolean;
  muted: boolean;
  volume: number;
  track: MusicTrack;
  sfxPack: SfxPack;
}

const PREFS_KEY = "ao-noren-audio";
const DEFAULT_PREFS: AudioPrefs = {
  music: true, sfx: true, muted: false, volume: 0.45,
  track: "komachi-a", sfxPack: "komachi",
};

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
      volume: typeof parsed.volume === "number"
        ? Math.min(1, Math.max(0, ver >= 5 ? parsed.volume : Math.min(parsed.volume, 0.45)))
        : DEFAULT_PREFS.volume,
      // v7：舊音樂全删，選了舊曲目自動切壽司小町 A，B 版保留
      track: parsed.track === "komachi-b" ? "komachi-b" : "komachi-a",
      sfxPack: "komachi",
    };
    if (ver < 7) platform.storage.set(PREFS_KEY, JSON.stringify({ ...prefs, v: 7 }));
  }
} catch { /* 存取不到就用預設 */ }

export const getAudioPrefs = (): AudioPrefs => ({ ...prefs });

let previewTrack: MusicTrack | null = null;
let fileBgm: HTMLAudioElement | null = null;
let fileBgmTrack: MusicTrack | null = null;
const fileSfxPool = new Map<string, HTMLAudioElement>();

function syncFileBgm() {
  const track = previewTrack ?? prefs.track;
  const shouldPlay = (prefs.music || !!previewTrack) && !prefs.muted;
  if (!shouldPlay) { fileBgm?.pause(); return; }
  if (!komachiAudio) { void loadKomachi(); return; }
  if (!fileBgm) { fileBgm = new Audio(); fileBgm.loop = true; fileBgm.preload = "auto"; }
  if (fileBgmTrack !== track) { fileBgm.src = komachiAudio[track] as string; fileBgmTrack = track; }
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

export function setAudioPrefs(next: Partial<AudioPrefs>): AudioPrefs {
  prefs = { ...prefs, ...next, sfxPack: "komachi" };
  if (prefs.track !== "komachi-a" && prefs.track !== "komachi-b") prefs.track = "komachi-a";
  if (next.track !== undefined || next.music === false) previewTrack = null;
  platform.storage.set(PREFS_KEY, JSON.stringify({ ...prefs, v: 7 }));
  syncFileBgm();
  return getAudioPrefs();
}

export function previewMusic(track: MusicTrack | null) {
  previewTrack = track;
  syncFileBgm();
}
export function getPreviewTrack(): MusicTrack | null { return previewTrack; }

export function unlockAudio() {
  void loadKomachi();
  syncFileBgm();
}

const lastSfxAt = new Map<string, number>();
export function playSfx(name: SfxName, _intensity = 0) {
  if (prefs.muted || !prefs.sfx) return;
  const now = Date.now();
  if (now - (lastSfxAt.get(name) ?? 0) < 70) return; // 常觸發節流
  lastSfxAt.set(name, now);
  const key = FILE_SFX_MAP[name];
  if (key) playFileSfx(key);
}

export function previewSfxPack(_pack: SfxPack) {
  if (prefs.muted) return;
  playFileSfx("serve");
  setTimeout(() => playFileSfx("merge"), 500);
  setTimeout(() => playFileSfx("coin"), 1100);
}
