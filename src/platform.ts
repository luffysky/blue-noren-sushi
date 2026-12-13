/* 平台抽象層：遊戲邏輯只依賴這個介面，不直接碰瀏覽器或微信 API。
   網頁版（Muse / Vercel）用下面的 web 實作；之後搬微信小遊戲時，
   只要換一份 wx 實作（wx.getStorageSync / wx.createRewardedVideoAd /
   wx.shareAppMessage / wx.login / wx.requestMidasPayment），
   核心數值、關卡、評語與存檔格式都不用改。
   目前廣告是遊戲內模擬（不收真錢、不接真廣告），登入與支付是佔位。 */

export interface PlatformStorage {
  get(key: string): string | null;
  set(key: string, value: string): boolean;
  remove(key: string): void;
}

export interface RewardedAdResult {
  completed: boolean;
  simulated: boolean;
}

export interface PlatformAdapter {
  name: "web" | "wechat";
  storage: PlatformStorage;
  audio: {
    register(hooks: { unlock: () => void; resume: () => void }): void;
    unlock(): void;
    resume(): void;
  };
  share(payload: { title: string; text: string }): Promise<boolean>;
  rewardedAd: {
    simulated: boolean;
    show(opts: {
      seconds: number;
      onTick?: (leftSec: number) => void;
    }): Promise<RewardedAdResult>;
  };
  login(): Promise<{ ok: false; reason: "not-available" }>;
  payment: {
    available: false;
    pay(): Promise<{ ok: false; reason: "not-available" }>;
  };
}

const webStorage: PlatformStorage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* 存取不到就忽略 */
    }
  },
};

let audioHooks: { unlock: () => void; resume: () => void } | null = null;

export const platform: PlatformAdapter = {
  name: "web",
  storage: webStorage,
  audio: {
    register(hooks) {
      audioHooks = hooks;
    },
    unlock() {
      audioHooks?.unlock();
    },
    resume() {
      audioHooks?.resume();
    },
  },
  async share(payload) {
    try {
      if (typeof navigator !== "undefined" && "share" in navigator) {
        await navigator.share({ title: payload.title, text: payload.text });
        return true;
      }
    } catch {
      /* 使用者取消分享也算結束，不再退回複製 */
      return false;
    }
    try {
      await (navigator as Navigator).clipboard.writeText(payload.text);
      return true;
    } catch {
      return false;
    }
  },
  rewardedAd: {
    simulated: true,
    show({ seconds, onTick }) {
      /* 模擬獎勵廣告：倒數完才算看完。微信版換成
         wx.createRewardedVideoAd，isEnded=true 才 completed。 */
      if (seconds <= 0) return Promise.resolve({ completed: true, simulated: true });
      return new Promise((resolve) => {
        let left = seconds;
        onTick?.(left);
        const iv = setInterval(() => {
          left -= 1;
          if (left <= 0) {
            clearInterval(iv);
            onTick?.(0);
            resolve({ completed: true, simulated: true });
          } else {
            onTick?.(left);
          }
        }, 1000);
      });
    },
  },
  async login() {
    return { ok: false, reason: "not-available" };
  },
  payment: {
    available: false,
    async pay() {
      return { ok: false, reason: "not-available" };
    },
  },
};

/* ============================== 存檔校驗與雙槽 ============================== */

/** FNV-1a 校驗碼：偵測存檔/備份碼被截斷或改壞，不是加密。 */
export function checksum(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export interface SaveEnvelope {
  data: string;
  updatedAt: string;
  checksum?: string;
  recovered?: boolean;
}

function parseEnvelope(raw: string | null): SaveEnvelope | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SaveEnvelope>;
    if (typeof parsed.data !== "string" || typeof parsed.updatedAt !== "string") {
      return null;
    }
    /* 有校驗碼就驗；舊版存檔沒有校驗碼，靠結構檢查放行（遷移） */
    if (parsed.checksum !== undefined && parsed.checksum !== checksum(parsed.data)) {
      return null;
    }
    const inner = JSON.parse(parsed.data) as { coins?: unknown; sushi?: unknown };
    if (typeof inner.coins !== "number" || !Array.isArray(inner.sushi)) return null;
    return { data: parsed.data, updatedAt: parsed.updatedAt, checksum: parsed.checksum };
  } catch {
    return null;
  }
}

/** 寫入主槽前先把目前主槽（若完好）輪替到備份槽，主槽損壞時可回退。 */
export function writeSaveSlot(
  storage: PlatformStorage,
  key: string,
  data: string,
  updatedAt: string,
): boolean {
  const currentRaw = storage.get(key);
  if (currentRaw && parseEnvelope(currentRaw)) {
    storage.set(`${key}-backup`, currentRaw);
  }
  const envelope: SaveEnvelope = { data, updatedAt, checksum: checksum(data) };
  return storage.set(key, JSON.stringify(envelope));
}

/** 讀主槽；主槽損壞/校驗不過時自動用備份槽，並標記 recovered。 */
export function readSaveSlot(storage: PlatformStorage, key: string): SaveEnvelope | null {
  const main = parseEnvelope(storage.get(key));
  if (main) return main;
  const backup = parseEnvelope(storage.get(`${key}-backup`));
  if (backup) return { ...backup, recovered: true };
  return null;
}

export function clearSaveSlot(storage: PlatformStorage, key: string): void {
  storage.remove(key);
  storage.remove(`${key}-backup`);
}

/* 備份碼：AONOREN2.<base64>.<校驗碼>；仍接受舊 AONOREN1（無校驗碼，
   靠存檔結構與版本驗證）。校驗不過直接拒絕，不覆蓋現有進度。 */
export function encodeSaveCode(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return `AONOREN2.${btoa(bin)}.${checksum(json)}`;
}

export function decodeSaveCode(code: string): string | null {
  try {
    const trimmed = code.trim().replace(/\s+/g, "");
    let payload = trimmed;
    let expected: string | null = null;
    if (trimmed.startsWith("AONOREN2.")) {
      const rest = trimmed.slice("AONOREN2.".length);
      const dot = rest.lastIndexOf(".");
      if (dot <= 0) return null;
      payload = rest.slice(0, dot);
      expected = rest.slice(dot + 1);
    } else if (trimmed.startsWith("AONOREN1.")) {
      payload = trimmed.slice("AONOREN1.".length);
    }
    const bin = atob(payload);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    if (expected !== null && checksum(json) !== expected) return null;
    return json;
  } catch {
    return null;
  }
}

/* ============================== 本地數據（調平衡用） ==============================
   只存在這台裝置，不上傳、不接第三方分析、不記個人資料。
   設定裡可查看、匯出 JSON、清除。事件只記次數與首次/最近時間。 */

export type AnalyticsEvent =
  | "first_add"
  | "first_merge"
  | "first_gate"
  | "first_serve"
  | "stage_reached"
  | "ad_click"
  | "ad_complete"
  | "expand_buy"
  | "auto_buy"
  | "offline_return"
  | "claim_all"
  | "batch"
  | "buff_pick"
  | "guide_claim";

export interface AnalyticsData {
  firstSeenAt: number;
  stageMax: number;
  offlineReturns: number;
  events: Partial<
    Record<AnalyticsEvent, { count: number; firstAt: number; lastAt: number }>
  >;
}

const ANALYTICS_KEY = "ao-noren-analytics-v1";
let analyticsCache: AnalyticsData | null = null;

export function readAnalytics(storage: PlatformStorage = platform.storage): AnalyticsData {
  if (analyticsCache) return analyticsCache;
  try {
    const raw = storage.get(ANALYTICS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AnalyticsData>;
      analyticsCache = {
        firstSeenAt: typeof parsed.firstSeenAt === "number" ? parsed.firstSeenAt : Date.now(),
        stageMax: typeof parsed.stageMax === "number" ? parsed.stageMax : 0,
        offlineReturns:
          typeof parsed.offlineReturns === "number" ? parsed.offlineReturns : 0,
        events: parsed.events && typeof parsed.events === "object" ? parsed.events : {},
      };
      return analyticsCache;
    }
  } catch {
    /* 壞掉就重記，不影響遊戲 */
  }
  analyticsCache = { firstSeenAt: Date.now(), stageMax: 0, offlineReturns: 0, events: {} };
  return analyticsCache;
}

function persistAnalytics(storage: PlatformStorage): void {
  if (analyticsCache) storage.set(ANALYTICS_KEY, JSON.stringify(analyticsCache));
}

export function recordEvent(
  name: AnalyticsEvent,
  storage: PlatformStorage = platform.storage,
): void {
  const data = readAnalytics(storage);
  const now = Date.now();
  const entry = data.events[name];
  if (entry) {
    entry.count += 1;
    entry.lastAt = now;
  } else {
    data.events[name] = { count: 1, firstAt: now, lastAt: now };
  }
  if (name === "offline_return") data.offlineReturns += 1;
  persistAnalytics(storage);
}

/** 首次事件只記一次（漏斗起點），回傳是否為首次。 */
export function recordFirstEvent(
  name: AnalyticsEvent,
  storage: PlatformStorage = platform.storage,
): boolean {
  if (readAnalytics(storage).events[name]) return false;
  recordEvent(name, storage);
  return true;
}

export function recordStageReached(
  level: number,
  storage: PlatformStorage = platform.storage,
): void {
  const data = readAnalytics(storage);
  if (level <= data.stageMax) return;
  data.stageMax = level;
  const now = Date.now();
  const entry = data.events.stage_reached;
  if (entry) {
    entry.count += 1;
    entry.lastAt = now;
  } else {
    data.events.stage_reached = { count: 1, firstAt: now, lastAt: now };
  }
  persistAnalytics(storage);
}

export function exportAnalytics(storage: PlatformStorage = platform.storage): string {
  return JSON.stringify(readAnalytics(storage), null, 2);
}

export function clearAnalytics(storage: PlatformStorage = platform.storage): void {
  analyticsCache = { firstSeenAt: Date.now(), stageMax: 0, offlineReturns: 0, events: {} };
  storage.remove(ANALYTICS_KEY);
}
