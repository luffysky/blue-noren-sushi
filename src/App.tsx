import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  gateCoinImg,
  gateFreshImg,
  gateMergeImg,
  gateSpeedImg,
  gateTeaImg,
} from "./gateImages";
import { fxStarImg, fxSparkImg, fxFlareImg } from "./assets/fxAssets";
import {
  getAudioPrefs,
  playSfx,
  previewMusic,
  previewSfxPack,
  setAudioPrefs,
  unlockAudio,
  type AudioPrefs,
  type MusicTrack,
  type SfxPack,
} from "./audio";
import {
  clearAnalytics,
  clearSaveSlot,
  decodeSaveCode,
  encodeSaveCode,
  exportAnalytics,
  platform,
  readAnalytics,
  readSaveSlot,
  recordEvent,
  recordFirstEvent,
  recordStageReached,
  writeSaveSlot,
  type AnalyticsEvent,
} from "./platform";

/* ============================== 資料定義 ============================== */

type GateType = "coin" | "speed" | "fresh" | "merge" | "tea";

/* ============================== 語言 ============================== */

type Lang = "zh-TW" | "zh-CN" | "en" | "ja" | "ko";
const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: "zh-TW", label: "繁體中文", short: "繁" },
  { id: "zh-CN", label: "简体中文", short: "简" },
  { id: "en", label: "English", short: "EN" },
  { id: "ja", label: "日本語", short: "日" },
  { id: "ko", label: "한국어", short: "한" },
];
const isLang = (v: unknown): v is Lang =>
  v === "zh-TW" || v === "zh-CN" || v === "en" || v === "ja" || v === "ko";
/* 目前語言（引擎的浮字/建議也讀它）；React state 同步更新並存檔 */
/* 預設語言：已存設定優先，其次依瀏覽器語言判斷（繁體中文地區優先 zh-TW），
   都判斷不出來就用 zh-TW */
const detectBrowserLang = (): Lang => {
  try {
    const tags = (navigator.languages?.length ? navigator.languages : [navigator.language])
      .filter(Boolean)
      .map((x) => x.toLowerCase());
    for (const tag of tags) {
      if (tag.startsWith("zh-tw") || tag.startsWith("zh-hk") || tag.startsWith("zh-mo") || tag.includes("hant")) return "zh-TW";
      if (tag.startsWith("zh")) return "zh-CN";
      if (tag.startsWith("ja")) return "ja";
      if (tag.startsWith("ko")) return "ko";
      if (tag.startsWith("en")) return "en";
    }
  } catch {
    /* 沒有 navigator（非瀏覽器環境）就用預設 */
  }
  return "zh-TW";
};
let LANG: Lang = detectBrowserLang();
try {
  const stored = platform.storage.get("ao-noren-lang");
  if (isLang(stored)) LANG = stored;
} catch {
  /* 存取不到就用瀏覽器判斷的預設 */
}
type LText = Record<Lang, string>;
const lt = (t: LText) => t[LANG];

interface TierDef {
  names: LText;
  topping: string;
  topping2: string;
  accent: string;
  value: number;
}

const TIERS: TierDef[] = [
  { names: { "zh-TW": "玉子燒", "zh-CN": "玉子烧", en: "Tamago", ja: "玉子", ko: "계란말이" }, topping: "#ffd93c", topping2: "#f5b921", accent: "#3a3a3a", value: 6 },
  { names: { "zh-TW": "豆皮稻荷", "zh-CN": "豆皮稻荷", en: "Inari", ja: "いなり", ko: "유부초밥" }, topping: "#d9a05b", topping2: "#b57a35", accent: "#8a5a24", value: 14 },
  { names: { "zh-TW": "鮭魚", "zh-CN": "三文鱼", en: "Salmon", ja: "サーモン", ko: "연어" }, topping: "#ff9a66", topping2: "#f9733c", accent: "#ffd9c4", value: 32 },
  { names: { "zh-TW": "鮪魚", "zh-CN": "金枪鱼", en: "Tuna", ja: "マグロ", ko: "참치" }, topping: "#ff7d7d", topping2: "#e84a5f", accent: "#ff9db0", value: 72 },
  { names: { "zh-TW": "鰻魚", "zh-CN": "鳗鱼", en: "Eel", ja: "うなぎ", ko: "장어" }, topping: "#9a6a42", topping2: "#6f4525", accent: "#e0aa6e", value: 160 },
  { names: { "zh-TW": "鮭魚卵", "zh-CN": "三文鱼籽", en: "Ikura", ja: "いくら", ko: "연어알" }, topping: "#ff7a29", topping2: "#e85d0c", accent: "#ffb37a", value: 360 },
  { names: { "zh-TW": "甜蝦", "zh-CN": "甜虾", en: "Sweet Shrimp", ja: "甘エビ", ko: "단새우" }, topping: "#ffc2d1", topping2: "#ff8fab", accent: "#ff7d9c", value: 800 },
  { names: { "zh-TW": "海膽", "zh-CN": "海胆", en: "Uni", ja: "うに", ko: "성게알" }, topping: "#f5a623", topping2: "#d9820a", accent: "#2f4f3e", value: 1800 },
  { names: { "zh-TW": "大腹", "zh-CN": "大腹", en: "Otoro", ja: "大トロ", ko: "오도로" }, topping: "#ffd0da", topping2: "#ff9db4", accent: "#ffffff", value: 4200 },
  { names: { "zh-TW": "干貝", "zh-CN": "干贝", en: "Scallop", ja: "ホタテ", ko: "가리비" }, topping: "#fff4e0", topping2: "#f2d5a0", accent: "#ff8a3c", value: 9800 },
  { names: { "zh-TW": "鮑魚", "zh-CN": "鲍鱼", en: "Abalone", ja: "アワビ", ko: "전복" }, topping: "#cbb59a", topping2: "#a8895f", accent: "#6e5636", value: 23000 },
  { names: { "zh-TW": "金箔大腹", "zh-CN": "金箔大腹", en: "Gold Otoro", ja: "金箔大トロ", ko: "금박 오도로" }, topping: "#ffe3ec", topping2: "#ffb4c8", accent: "#f0b84a", value: 56000 },
  { names: { "zh-TW": "黑松露和牛", "zh-CN": "黑松露和牛", en: "Truffle Wagyu", ja: "黒トリュフ和牛", ko: "블랙 트러플 와규" }, topping: "#b5654d", topping2: "#8a4430", accent: "#2b2b3a", value: 132000 },
  { names: { "zh-TW": "魚子醬海膽", "zh-CN": "鱼子酱海胆", en: "Caviar Uni", ja: "キャビアうに", ko: "캐비아 우니" }, topping: "#f5a623", topping2: "#d9820a", accent: "#1d2c4e", value: 310000 },
  { names: { "zh-TW": "藍鰭大腹", "zh-CN": "蓝鳍大腹", en: "Bluefin Otoro", ja: "本マグロ大トロ", ko: "참다랑어 오도로" }, topping: "#ffb4c8", topping2: "#ff7d9c", accent: "#33508c", value: 730000 },
  { names: { "zh-TW": "帝王蟹", "zh-CN": "帝王蟹", en: "King Crab", ja: "タラバガニ", ko: "킹크랩" }, topping: "#ff8a5c", topping2: "#e4572e", accent: "#fff4e0", value: 1700000 },
  { names: { "zh-TW": "白松露干貝", "zh-CN": "白松露干贝", en: "White Truffle Scallop", ja: "白トリュフホタテ", ko: "화이트 트러플 가리비" }, topping: "#fff8ea", topping2: "#e8dcc0", accent: "#c9a227", value: 4000000 },
  { names: { "zh-TW": "金箔魚子醬", "zh-CN": "金箔鱼子酱", en: "Gold Caviar", ja: "金箔キャビア", ko: "금박 캐비아" }, topping: "#2b2b3a", topping2: "#17171f", accent: "#f0b84a", value: 9500000 },
  { names: { "zh-TW": "龍蝦刺身", "zh-CN": "龙虾刺身", en: "Lobster Sashimi", ja: "伊勢海老", ko: "랍스터 사시미" }, topping: "#ffb59a", topping2: "#ff8a5c", accent: "#b23c1a", value: 22000000 },
  { names: { "zh-TW": "傳說龍宮宴", "zh-CN": "传说龙宫宴", en: "Dragon Palace Feast", ja: "竜宮の宴", ko: "용궁 연회" }, topping: "#ffe3ec", topping2: "#c9a227", accent: "#3ec6a7", value: 52000000 },
  { names: { "zh-TW": "深海金目鯛", "zh-CN": "深海金目鲷", en: "Deep Kinmedai", ja: "深海キンメダイ", ko: "심해 금눈돔" }, topping: "#e46958", topping2: "#efa89f", accent: "#11bdd4", value: 80600000 },
  { names: { "zh-TW": "紅喉", "zh-CN": "喉黑鱼", en: "Nodoguro", ja: "ノドグロ", ko: "눈볼대" }, topping: "#5870e4", topping2: "#9facef", accent: "#d4b311", value: 124930000 },
  { names: { "zh-TW": "章紅", "zh-CN": "章红鱼", en: "Amberjack", ja: "カンパチ", ko: "잿방어" }, topping: "#99e458", topping2: "#c4ef9f", accent: "#7a11d4", value: 193642000 },
  { names: { "zh-TW": "石鯛", "zh-CN": "石鲷", en: "Striped Beakfish", ja: "イシダイ", ko: "돌돔" }, topping: "#e458c2", topping2: "#ef9fdc", accent: "#11d441", value: 300145000 },
  { names: { "zh-TW": "白星笛鯛", "zh-CN": "白星笛鲷", en: "White-spotted Snapper", ja: "シロホシフエダイ", ko: "백성퉁돔" }, topping: "#58e4dd", topping2: "#9fefeb", accent: "#d4111b", value: 465225000 },
  { names: { "zh-TW": "藍鰭鮪魚腹", "zh-CN": "蓝鳍金枪鱼腩", en: "Bluefin Belly", ja: "本マグロの腹身", ko: "참다랑어 뱃살" }, topping: "#e4b458", topping2: "#efd49f", accent: "#1154d4", value: 721099000 },
  { names: { "zh-TW": "雪蟹", "zh-CN": "雪蟹", en: "Snow Crab", ja: "ズワイガニ", ko: "대게" }, topping: "#8c58e4", topping2: "#bc9fef", accent: "#8cd411", value: 1117703000 },
  { names: { "zh-TW": "毛蟹", "zh-CN": "毛蟹", en: "Hairy Crab", ja: "ケガニ", ko: "털게" }, topping: "#58e463", topping2: "#9fefa5", accent: "#d411c5", value: 1732440000 },
  { names: { "zh-TW": "花咲蟹", "zh-CN": "花咲蟹", en: "Hanasaki Crab", ja: "ハナサキガニ", ko: "하나사키게" }, topping: "#e45876", topping2: "#ef9fb0", accent: "#11d4aa", value: 2685282000 },
  { names: { "zh-TW": "松葉蟹", "zh-CN": "松叶蟹", en: "Matsuba Crab", ja: "松葉ガニ", ko: "마쓰바게" }, topping: "#589fe4", topping2: "#9fc8ef", accent: "#d47111", value: 4162187000 },
  { names: { "zh-TW": "越前蟹", "zh-CN": "越前蟹", en: "Echizen Crab", ja: "越前ガニ", ko: "에치젠게" }, topping: "#c8e458", topping2: "#dfef9f", accent: "#3811d4", value: 5910306000 },
  { names: { "zh-TW": "紅魽", "zh-CN": "间八鱼", en: "Kanpachi", ja: "ヒレナガカンパチ", ko: "긴지느러미잿방어" }, topping: "#d758e4", topping2: "#e89fef", accent: "#23d411", value: 8392635000 },
  { names: { "zh-TW": "寒鰤", "zh-CN": "寒鰤", en: "Winter Yellowtail", ja: "寒ブリ", ko: "겨울 방어" }, topping: "#58e4ae", topping2: "#9fefd0", accent: "#d4115c", value: 11917542000 },
  { names: { "zh-TW": "天然真鯛", "zh-CN": "天然真鲷", en: "Wild Sea Bream", ja: "天然マダイ", ko: "자연산 참돔" }, topping: "#e48658", topping2: "#efb99f", accent: "#1195d4", value: 16922910000 },
  { names: { "zh-TW": "櫻鯛", "zh-CN": "樱鲷", en: "Sakura Bream", ja: "桜鯛", ko: "벚꽃돔" }, topping: "#5d58e4", topping2: "#a19fef", accent: "#ced411", value: 24030532000 },
  { names: { "zh-TW": "金目鯛王", "zh-CN": "金目鲷王", en: "Kinmedai King", ja: "キンメダイ王", ko: "금눈돔 왕" }, topping: "#7de458", topping2: "#b4ef9f", accent: "#a211d4", value: 34123355000 },
  { names: { "zh-TW": "深海紅寶石魚", "zh-CN": "深海红宝石鱼", en: "Deep Ruby Fish", ja: "深海ルビーフィッシュ", ko: "심해 루비피시" }, topping: "#e458a5", topping2: "#ef9fcb", accent: "#11d469", value: 48455164000 },
  { names: { "zh-TW": "月光鯛", "zh-CN": "月光鲷", en: "Moonlight Bream", ja: "月光鯛", ko: "달빛돔" }, topping: "#58cee4", topping2: "#9fe3ef", accent: "#d43011", value: 68806333000 },
  { names: { "zh-TW": "極光鮭魚", "zh-CN": "极光三文鱼", en: "Aurora Salmon", ja: "オーロラサーモン", ko: "오로라 연어" }, topping: "#e4d158", topping2: "#efe49f", accent: "#112cd4", value: 97704993000 },
  { names: { "zh-TW": "冰海帝王鮭", "zh-CN": "冰海帝王鲑", en: "Ice Sea King Salmon", ja: "氷海キングサーモン", ko: "빙해 킹연어" }, topping: "#a858e4", topping2: "#cd9fef", accent: "#65d411", value: 138741090000 },
  { names: { "zh-TW": "黑鑽魚子醬", "zh-CN": "黑钻鱼子酱", en: "Black Diamond Caviar", ja: "黒ダイヤキャビア", ko: "블랙다이아 캐비아" }, topping: "#58e47f", topping2: "#9fefb5", accent: "#d4119e", value: 197012348000 },
  { names: { "zh-TW": "白金海膽", "zh-CN": "白金海胆", en: "Platinum Uni", ja: "プラチナうに", ko: "플래티넘 성게알" }, topping: "#e4585a", topping2: "#ef9f9f", accent: "#11d4d2", value: 279757534000 },
  { names: { "zh-TW": "玫瑰金大腹", "zh-CN": "玫瑰金大腹", en: "Rose Gold Otoro", ja: "ローズゴールド大トロ", ko: "로즈골드 오도로" }, topping: "#5883e4", topping2: "#9fb7ef", accent: "#d49911", value: 397255698000 },
  { names: { "zh-TW": "翡翠鮑魚", "zh-CN": "翡翠鲍鱼", en: "Jade Abalone", ja: "翡翠アワビ", ko: "비취 전복" }, topping: "#abe458", topping2: "#cfef9f", accent: "#6011d4", value: 564103091000 },
  { names: { "zh-TW": "紅寶石龍蝦", "zh-CN": "红宝石龙虾", en: "Ruby Lobster", ja: "ルビーロブスター", ko: "루비 랍스터" }, topping: "#e458d4", topping2: "#ef9fe6", accent: "#11d427", value: 801026389000 },
  { names: { "zh-TW": "藍寶石蟹", "zh-CN": "蓝宝石蟹", en: "Sapphire Crab", ja: "サファイアクラブ", ko: "사파이어 게" }, topping: "#58e4cb", topping2: "#9fefe1", accent: "#d41134", value: 1057354833000 },
  { names: { "zh-TW": "紫水晶海膽", "zh-CN": "紫水晶海胆", en: "Amethyst Uni", ja: "アメジストうに", ko: "자수정 성게알" }, topping: "#e4a258", topping2: "#efc99f", accent: "#116dd4", value: 1395708380000 },
  { names: { "zh-TW": "珍珠干貝", "zh-CN": "珍珠干贝", en: "Pearl Scallop", ja: "真珠ホタテ", ko: "진주 가리비" }, topping: "#7958e4", topping2: "#b29fef", accent: "#a6d411", value: 1842335062000 },
  { names: { "zh-TW": "黃金帝王蟹", "zh-CN": "黄金帝王蟹", en: "Golden King Crab", ja: "黄金タラバガニ", ko: "황금 킹크랩" }, topping: "#60e458", topping2: "#a3ef9f", accent: "#c911d4", value: 2431882282000 },
  { names: { "zh-TW": "鑽石龍宮宴", "zh-CN": "钻石龙宫宴", en: "Diamond Dragon Feast", ja: "ダイヤモンド竜宮宴", ko: "다이아몬드 용궁 연회" }, topping: "#ee4f86", topping2: "#f599b9", accent: "#7bf4ca", value: 3210084612000 },
  { names: { "zh-TW": "人魚之淚", "zh-CN": "人鱼之泪", en: "Mermaid Tear", ja: "人魚の涙", ko: "인어의 눈물" }, topping: "#4fb4ee", topping2: "#99d4f5", accent: "#f4a77b", value: 4237311688000 },
  { names: { "zh-TW": "海神三叉戟", "zh-CN": "海神三叉戟", en: "Poseidon Trident", ja: "海神の三叉槍", ko: "해신의 삼지창" }, topping: "#e3ee4f", topping2: "#eff599", accent: "#837bf4", value: 5593251428000 },
  { names: { "zh-TW": "龍王逆鱗", "zh-CN": "龙王逆鳞", en: "Dragon Reverse Scale", ja: "竜王の逆鱗", ko: "용왕의 역린" }, topping: "#ca4fee", topping2: "#e099f5", accent: "#96f47b", value: 7383091885000 },
  { names: { "zh-TW": "鳳凰羽翼捲", "zh-CN": "凤凰羽翼卷", en: "Phoenix Wing Roll", ja: "鳳凰の羽巻き", ko: "봉황 날개 롤" }, topping: "#4fee9c", topping2: "#99f5c5", accent: "#f47bba", value: 9745681288000 },
  { names: { "zh-TW": "麒麟祥雲捲", "zh-CN": "麒麟祥云卷", en: "Qilin Cloud Roll", ja: "麒麟の祥雲巻き", ko: "기린 상운 롤" }, topping: "#ee6d4f", topping2: "#f5ab99", accent: "#7bddf4", value: 12864299300000 },
  { names: { "zh-TW": "玄武鎮海捲", "zh-CN": "玄武镇海卷", en: "Xuanwu Sea Roll", ja: "玄武鎮海巻き", ko: "현무 진해 롤" }, topping: "#4f5fee", topping2: "#99a2f5", accent: "#f4e87b", value: 16980875076000 },
  { names: { "zh-TW": "白虎嘯天捲", "zh-CN": "白虎啸天卷", en: "White Tiger Roll", ja: "白虎嘯天巻き", ko: "백호 효천 롤" }, topping: "#8dee4f", topping2: "#bdf599", accent: "#c57bf4", value: 22414755100000 },
  { names: { "zh-TW": "朱雀焚天捲", "zh-CN": "朱雀焚天卷", en: "Vermilion Bird Roll", ja: "朱雀焚天巻き", ko: "주작 분천 롤" }, topping: "#ee4fbb", topping2: "#f599d8", accent: "#7bf4a1", value: 29587476732000 },
  { names: { "zh-TW": "青龍出海捲", "zh-CN": "青龙出海卷", en: "Azure Dragon Roll", ja: "青龍出海巻き", ko: "청룡 출해 롤" }, topping: "#4feaee", topping2: "#99f3f5", accent: "#f47e7b", value: 39055469286000 },
  { names: { "zh-TW": "四象歸元宴", "zh-CN": "四象归元宴", en: "Four Symbols Feast", ja: "四象帰元宴", ko: "사상 귀원 연회" }, topping: "#eec34f", topping2: "#f5dc99", accent: "#7b9bf4", value: 51553219458000 },
  { names: { "zh-TW": "流星鯛", "zh-CN": "流星鲷", en: "Meteor Bream", ja: "流星鯛", ko: "유성돔" }, topping: "#954fee", topping2: "#c199f5", accent: "#bff47b", value: 68050249685000 },
  { names: { "zh-TW": "彗星龍蝦", "zh-CN": "彗星龙虾", en: "Comet Lobster", ja: "彗星ロブスター", ko: "혜성 랍스터" }, topping: "#4fee66", topping2: "#99f5a7", accent: "#f47be2", value: 89826329584000 },
  { names: { "zh-TW": "銀河海膽", "zh-CN": "银河海胆", en: "Galaxy Uni", ja: "銀河うに", ko: "은하 성게알" }, topping: "#ee4f66", topping2: "#f599a6", accent: "#7bf4e3", value: 118570755051000 },
  { names: { "zh-TW": "星雲大腹", "zh-CN": "星云大腹", en: "Nebula Otoro", ja: "星雲大トロ", ko: "성운 오도로" }, topping: "#4f94ee", topping2: "#99c1f5", accent: "#f4bf7b", value: 156513396667000 },
  { names: { "zh-TW": "黑洞魚子醬", "zh-CN": "黑洞鱼子酱", en: "Black Hole Caviar", ja: "ブラックホールキャビア", ko: "블랙홀 캐비아" }, topping: "#c2ee4f", topping2: "#dcf599", accent: "#9c7bf4", value: 206597683600000 },
  { names: { "zh-TW": "超新星干貝", "zh-CN": "超新星干贝", en: "Supernova Scallop", ja: "超新星ホタテ", ko: "초신성 가리비" }, topping: "#ea4fee", topping2: "#f399f5", accent: "#7df47b", value: 256181127664000 },
  { names: { "zh-TW": "月球背面鯛", "zh-CN": "月球背面鲷", en: "Far Side Bream", ja: "月の裏側鯛", ko: "달 뒷면 돔" }, topping: "#4feebc", topping2: "#99f5d8", accent: "#f47ba1", value: 317664598303000 },
  { names: { "zh-TW": "火星紅寶石蟹", "zh-CN": "火星红宝石蟹", en: "Mars Ruby Crab", ja: "火星ルビークラブ", ko: "화성 루비 게" }, topping: "#ee8e4f", topping2: "#f5bd99", accent: "#7bc4f4", value: 393904101896000 },
  { names: { "zh-TW": "木星風暴捲", "zh-CN": "木星风暴卷", en: "Jupiter Storm Roll", ja: "木星嵐巻き", ko: "목성 폭풍 롤" }, topping: "#5f4fee", topping2: "#a299f5", accent: "#e8f47b", value: 488441086351000 },
  { names: { "zh-TW": "土星光環宴", "zh-CN": "土星光环宴", en: "Saturn Ring Feast", ja: "土星リング宴", ko: "토성 고리 연회" }, topping: "#5dec3c", topping2: "#9bf386", accent: "#dd7bf4", value: 605666947075000 },
  { names: { "zh-TW": "春櫻鯛", "zh-CN": "春樱鲷", en: "Spring Sakura Bream", ja: "春桜鯛", ko: "봄 벚꽃돔" }, topping: "#ec3c90", topping2: "#f386bb", accent: "#7bf4ba", value: 751027014373000 },
  { names: { "zh-TW": "夏浪龍蝦", "zh-CN": "夏浪龙虾", en: "Summer Wave Lobster", ja: "夏波ロブスター", ko: "여름 파도 랍스터" }, topping: "#3cc4ec", topping2: "#86daf3", accent: "#f4977b", value: 931273497823000 },
  { names: { "zh-TW": "秋楓蟹", "zh-CN": "秋枫蟹", en: "Autumn Maple Crab", ja: "秋楓ガニ", ko: "가을 단풍 게" }, topping: "#ece03c", topping2: "#f3ec86", accent: "#7b83f4", value: 1154779137301000 },
  { names: { "zh-TW": "冬雪海膽", "zh-CN": "冬雪海胆", en: "Winter Snow Uni", ja: "冬雪うに", ko: "겨울 눈 성게알" }, topping: "#ad3cec", topping2: "#cc86f3", accent: "#a6f47b", value: 1431926130253000 },
  { names: { "zh-TW": "四季輪迴宴", "zh-CN": "四季轮回宴", en: "Four Seasons Feast", ja: "四季輪廻宴", ko: "사계 윤회 연회" }, topping: "#3cec7a", topping2: "#86f3ad", accent: "#f47bca", value: 1775588401514000 },
  { names: { "zh-TW": "桃花源鯛", "zh-CN": "桃花源鲷", en: "Peach Blossom Bream", ja: "桃源郷鯛", ko: "도화원 돔" }, topping: "#ec473c", topping2: "#f38d86", accent: "#7bedf4", value: 2201729617877000 },
  { names: { "zh-TW": "蓬萊仙島捲", "zh-CN": "蓬莱仙岛卷", en: "Penglai Roll", ja: "蓬莱仙島巻き", ko: "봉래선도 롤" }, topping: "#3c65ec", topping2: "#86a0f3", accent: "#f4d87b", value: 2730144726167000 },
  { names: { "zh-TW": "瑤池蟠桃捲", "zh-CN": "瑶池蟠桃卷", en: "Immortality Peach Roll", ja: "瑶池蟠桃巻き", ko: "요지 반도 롤" }, topping: "#98ec3c", topping2: "#bff386", accent: "#b57bf4", value: 3385379460447000 },
  { names: { "zh-TW": "天宮御膳捲", "zh-CN": "天宫御膳卷", en: "Heavenly Banquet Roll", ja: "天宮御膳巻き", ko: "천궁 어선 롤" }, topping: "#ec3ccb", topping2: "#f386df", accent: "#7bf491", value: 4197870530954000 },
  { names: { "zh-TW": "玉皇大帝宴", "zh-CN": "玉皇大帝宴", en: "Jade Emperor Feast", ja: "玉皇大帝宴", ko: "옥황상제 연회" }, topping: "#3cecd9", topping2: "#86f3e7", accent: "#f47b88", value: 5205359458383000 },
  { names: { "zh-TW": "王母娘娘宴", "zh-CN": "王母娘娘宴", en: "Queen Mother Feast", ja: "王母娘娘宴", ko: "서왕모 연회" }, topping: "#eca53c", topping2: "#f3c886", accent: "#7babf4", value: 6454645728395000 },
  { names: { "zh-TW": "八仙過海宴", "zh-CN": "八仙过海宴", en: "Eight Immortals Feast", ja: "八仙過海宴", ko: "팔선과해 연회" }, topping: "#723cec", topping2: "#a886f3", accent: "#cff47b", value: 8003760703210000 },
  { names: { "zh-TW": "嫦娥奔月捲", "zh-CN": "嫦娥奔月卷", en: "Chang'e Moon Roll", ja: "嫦娥奔月巻き", ko: "항아 분월 롤" }, topping: "#3cec3f", topping2: "#86f388", accent: "#f47bf2", value: 9924663271980000 },
  { names: { "zh-TW": "夸父追日捲", "zh-CN": "夸父追日卷", en: "Kuafu Sun Roll", ja: "夸父追日巻き", ko: "과보 추일 롤" }, topping: "#ec3c6d", topping2: "#f386a4", accent: "#7bf4d3", value: 12306582457255000 },
  { names: { "zh-TW": "女媧補天捲", "zh-CN": "女娲补天卷", en: "Nuwa Sky Roll", ja: "女媧補天巻き", ko: "여와 보천 롤" }, topping: "#3ca0ec", topping2: "#86c4f3", accent: "#f4af7b", value: 15260162246996000 },
  { names: { "zh-TW": "盤古開天捲", "zh-CN": "盘古开天卷", en: "Pangu Creation Roll", ja: "盤古開天巻き", ko: "반고 개천 롤" }, topping: "#d3ec3c", topping2: "#e4f386", accent: "#8c7bf4", value: 18006991451455000 },
  { names: { "zh-TW": "混沌初開宴", "zh-CN": "混沌初开宴", en: "Chaos Feast", ja: "混沌初開宴", ko: "혼돈 초개 연회" }, topping: "#d13cec", topping2: "#e386f3", accent: "#8df47b", value: 21248249912717000 },
  { names: { "zh-TW": "鴻蒙紫氣捲", "zh-CN": "鸿蒙紫气卷", en: "Primordial Qi Roll", ja: "鴻蒙紫気巻き", ko: "홍몽 자기 롤" }, topping: "#3cec9e", topping2: "#86f3c3", accent: "#f47bb1", value: 25072934897006000 },
  { names: { "zh-TW": "天道輪迴宴", "zh-CN": "天道轮回宴", en: "Heavenly Cycle Feast", ja: "天道輪廻宴", ko: "천도 윤회 연회" }, topping: "#ec6a3c", topping2: "#f3a386", accent: "#7bd4f4", value: 29586063178467000 },
  { names: { "zh-TW": "宇宙大爆炸捲", "zh-CN": "宇宙大爆炸卷", en: "Big Bang Roll", ja: "ビッグバン巻き", ko: "빅뱅 롤" }, topping: "#3c41ec", topping2: "#8689f3", accent: "#f4f17b", value: 34911554550591000 },
  { names: { "zh-TW": "暗物質海膽", "zh-CN": "暗物质海胆", en: "Dark Matter Uni", ja: "暗黒物質うに", ko: "암흑물질 성게알" }, topping: "#74ec3c", topping2: "#a9f386", accent: "#cd7bf4", value: 41195634369697000 },
  { names: { "zh-TW": "反物質龍蝦", "zh-CN": "反物质龙虾", en: "Antimatter Lobster", ja: "反物質ロブスター", ko: "반물질 랍스터" }, topping: "#ec3ca8", topping2: "#f386c9", accent: "#7bf4aa", value: 48610848556242000 },
  { names: { "zh-TW": "時空裂縫鯛", "zh-CN": "时空裂缝鲷", en: "Spacetime Bream", ja: "時空の裂け目鯛", ko: "시공 균열 돔" }, topping: "#3cdbec", topping2: "#86e9f3", accent: "#f4877b", value: 57360801296366000 },
  { names: { "zh-TW": "平行宇宙宴", "zh-CN": "平行宇宙宴", en: "Parallel Universe Feast", ja: "並行宇宙宴", ko: "평행우주 연회" }, topping: "#ecc93c", topping2: "#f3de86", accent: "#7b93f4", value: 67685745529712000 },
  { names: { "zh-TW": "維度之門捲", "zh-CN": "维度之门卷", en: "Dimension Gate Roll", ja: "次元の門巻き", ko: "차원의 문 롤" }, topping: "#963cec", topping2: "#be86f3", accent: "#b6f47b", value: 79869179725060000 },
  { names: { "zh-TW": "永恆之心捲", "zh-CN": "永恒之心卷", en: "Eternal Heart Roll", ja: "永遠の心巻き", ko: "영원의 심장 롤" }, topping: "#3cec63", topping2: "#86f39e", accent: "#f47bda", value: 94245632075571000 },
  { names: { "zh-TW": "創世神之手捲", "zh-CN": "创世神之手卷", en: "Creator Hand Roll", ja: "創世神の手巻き", ko: "창세신 핸드롤" }, topping: "#ec3c49", topping2: "#f3868e", accent: "#7bf4ec", value: 111209845849174000 },
  { names: { "zh-TW": "萬物歸一宴", "zh-CN": "万物归一宴", en: "All Things One Feast", ja: "万物帰一宴", ko: "만물귀일 연회" }, topping: "#3c7cec", topping2: "#86aef3", accent: "#f4c87b", value: 131227618102025000 },
  { names: { "zh-TW": "壽司疊疊疊・終焉", "zh-CN": "寿司叠叠叠・终焉", en: "Sushi Stack Finale", ja: "寿司重ね重ね・終焉", ko: "스시 겹겹・종언" }, topping: "#afec3c", topping2: "#cef386", accent: "#a57bf4", value: 154848589360389000 },
];
const MAX_TIER = TIERS.length;
const tierDef = (tier: number): TierDef =>
  TIERS[Math.min(MAX_TIER, Math.max(1, tier)) - 1] ?? (TIERS[0] as TierDef);
const tierName = (tier: number) => lt(tierDef(tier).names);

/* 飲料/小菜：正式菜品目錄（各 12 級，客人會點、服務員專送不上軌道、不拼盤、進圖鑑）。
   等級是菜品自己的 Lv.1~12；售價以「同關壽司」為錨（見 dishValue），
   不會因為關卡推進就變成零頭，也不會壓過壽司主菜。 */
type DishKind = "sushi" | "drink" | "side";
const DISH_MAX_LV = 12;
interface DishDef { names: LText; color: string; accent: string }
const DRINKS: DishDef[] = [
  { names: { "zh-TW": "熱茶", "zh-CN": "热茶", en: "Hot Tea", ja: "熱いお茶", ko: "따뜻한 차" }, color: "#7fae4c", accent: "#2d6a4f" },
  { names: { "zh-TW": "果汁", "zh-CN": "果汁", en: "Juice", ja: "ジュース", ko: "주스" }, color: "#f5b921", accent: "#e4572e" },
  { names: { "zh-TW": "汽水", "zh-CN": "汽水", en: "Soda", ja: "ソーダ", ko: "탄산음료" }, color: "#57cc99", accent: "#1c7a5a" },
  { names: { "zh-TW": "檸檬茶", "zh-CN": "柠檬茶", en: "Lemon Tea", ja: "レモンティー", ko: "레몬차" }, color: "#ffd93c", accent: "#c98a1b" },
  { names: { "zh-TW": "奶茶", "zh-CN": "奶茶", en: "Milk Tea", ja: "ミルクティー", ko: "밀크티" }, color: "#e0aa6e", accent: "#8a5a2b" },
  { names: { "zh-TW": "抹茶拿鐵", "zh-CN": "抹茶拿铁", en: "Matcha Latte", ja: "抹茶ラテ", ko: "말차 라떼" }, color: "#6d9c4a", accent: "#f2ead9" },
  { names: { "zh-TW": "楊枝甘露", "zh-CN": "杨枝甘露", en: "Mango Pomelo Sago", ja: "楊枝甘露", ko: "망고 사고" }, color: "#ffb59a", accent: "#e4572e" },
  { names: { "zh-TW": "青葡萄氣泡飲", "zh-CN": "青提气泡饮", en: "Green Grape Soda", ja: "青ぶどうソーダ", ko: "청포도 탄산음료" }, color: "#a7e8c9", accent: "#2a9d8f" },
  { names: { "zh-TW": "櫻花氣泡飲", "zh-CN": "樱花气泡饮", en: "Sakura Soda", ja: "桜ソーダ", ko: "벚꽃 탄산음료" }, color: "#f2a7bb", accent: "#c9184a" },
  { names: { "zh-TW": "金箔烏龍茶", "zh-CN": "金箔乌龙茶", en: "Gold-leaf Oolong Tea", ja: "金箔ウーロン茶", ko: "금박 우롱차" }, color: "#c9a227", accent: "#fff3bf" },
  { names: { "zh-TW": "星空特調飲", "zh-CN": "星空特调饮", en: "Starry Special Drink", ja: "星空スペシャルドリンク", ko: "별하늘 특제 음료" }, color: "#5a7ab8", accent: "#ffd97a" },
  { names: { "zh-TW": "龍宮瓊漿飲", "zh-CN": "龙宫琼浆饮", en: "Dragon Palace Nectar", ja: "竜宮の瓊漿ドリンク", ko: "용궁 감로 음료" }, color: "#3ec6d8", accent: "#ffd700" },
];
const SIDES: DishDef[] = [
  { names: { "zh-TW": "毛豆", "zh-CN": "毛豆", en: "Edamame", ja: "枝豆", ko: "풋콩" }, color: "#7fae4c", accent: "#2d6a4f" },
  { names: { "zh-TW": "涼拌小黃瓜", "zh-CN": "凉拌黄瓜", en: "Cucumber Salad", ja: "きゅうりの和え物", ko: "오이무침" }, color: "#57cc99", accent: "#1c7a5a" },
  { names: { "zh-TW": "泡菜", "zh-CN": "泡菜", en: "Kimchi", ja: "キムチ", ko: "김치" }, color: "#e4572e", accent: "#a33327" },
  { names: { "zh-TW": "味噌湯", "zh-CN": "味噌汤", en: "Miso Soup", ja: "味噌汁", ko: "미소국" }, color: "#e0aa6e", accent: "#8a5a2b" },
  { names: { "zh-TW": "茶碗蒸", "zh-CN": "茶碗蒸", en: "Chawanmushi", ja: "茶碗蒸し", ko: "차완무시" }, color: "#ffd93c", accent: "#f0765c" },
  { names: { "zh-TW": "蟹肉沙拉", "zh-CN": "蟹肉沙拉", en: "Crab Salad", ja: "蟹サラダ", ko: "게살 샐러드" }, color: "#ffb59a", accent: "#57cc99" },
  { names: { "zh-TW": "章魚燒", "zh-CN": "章鱼小丸子", en: "Takoyaki", ja: "たこ焼き", ko: "타코야키" }, color: "#c68b4e", accent: "#7fae4c" },
  { names: { "zh-TW": "天婦羅拼盤", "zh-CN": "天妇罗拼盘", en: "Tempura Platter", ja: "天ぷら盛り合わせ", ko: "튀김 모둠" }, color: "#f4a261", accent: "#c0392b" },
  { names: { "zh-TW": "海膽布丁", "zh-CN": "海胆布丁", en: "Uni Pudding", ja: "うにプリン", ko: "성게 푸딩" }, color: "#f5a623", accent: "#fff3bf" },
  { names: { "zh-TW": "松露茶碗蒸", "zh-CN": "松露茶碗蒸", en: "Truffle Chawanmushi", ja: "トリュフ茶碗蒸し", ko: "트러플 차완무시" }, color: "#8a6a42", accent: "#ffd93c" },
  { names: { "zh-TW": "金箔蟹肉羹", "zh-CN": "金箔蟹肉羹", en: "Gold-leaf Crab Soup", ja: "金箔蟹スープ", ko: "금박 게살 수프" }, color: "#f0b84a", accent: "#c9184a" },
  { names: { "zh-TW": "龍宮小菜宴", "zh-CN": "龙宫小菜宴", en: "Dragon Palace Side Feast", ja: "竜宮小鉢宴", ko: "용궁 사이드 연회" }, color: "#e45876", accent: "#ffd700" },
];
const dishDef = (kind: "drink" | "side", lv: number): DishDef =>
  (kind === "drink" ? DRINKS : SIDES)[Math.min(DISH_MAX_LV, Math.max(1, lv)) - 1] as DishDef;
const dishName = (kind: "drink" | "side", lv: number) => lt(dishDef(kind, lv).names);
/* 帶上物品的顯示名：壽司用等級名，飲料/小菜用菜品名 */
const itemName = (kind: DishKind | undefined, tier: number) =>
  kind === "drink" || kind === "side" ? dishName(kind, tier) : tierName(tier);

/* 站點效果公式集中一處：觸發、浮字、面板說明共用，避免說明與實際不一致
   （2026-12-20 老板回報「一直升級看不到效果」：急行說明秒數原本寫錯、
   主廚機率 Lv.7 就封頂、茶水 Lv.1 只補 0.7 秒。以下為加強後公式，
   微信版同步時照此組數值）：
   收銀 約售價 (0.45+0.18(lv-1))*12%（同種多站 sqrt 分攤，未改）
   急行 x(2.0+0.4lv) 持續 3+lv 秒（倍率 +0.2）
   冷藏 新鮮度 +(12+3lv)（+2）
   主廚 機率 min(85%, 20%+8%lv)、冷卻 max(0.5, 2.5-0.1(lv-1)) 秒（每級都變強）
   茶水 心情 +(1.0+0.65lv) 秒、只補到一半、冷卻 6 秒（低等有感、滿級同舊） */
const coinGatePct = (lv: number) => (0.45 + 0.18 * (lv - 1)) * 12;
const speedGateMult = (lv: number) => 2.0 + 0.4 * lv;
const speedGateSec = (lv: number) => 3 + lv;
const freshGateAmt = (lv: number) => 12 + 3 * lv;
const mergeGateChance = (lv: number) => Math.min(0.85, 0.2 + 0.08 * lv);
const mergeGateCooldown = (lv: number) => Math.max(0.5, 2.5 - 0.1 * (lv - 1));
const teaGateSec = (lv: number) => 1.0 + 0.65 * lv;

const GATE_DEFS: Record<
  GateType,
  {
    names: LText;
    color: string;
    light: string;
    dark: string;
    desc: Record<Lang, (lv: number) => string>;
  }
> = {
  coin: {
    names: { "zh-TW": "收銀站", "zh-CN": "收银站", en: "Cashier", ja: "レジ", ko: "계산대" },
    color: "#f0b84a",
    light: "#ffd97a",
    dark: "#b97f14",
    desc: {
      "zh-TW": (lv) => `經過入帳約售價的 ${coinGatePct(lv).toFixed(1)}%（同種多站會分攤）`,
      "zh-CN": (lv) => `经过入账约售价的 ${coinGatePct(lv).toFixed(1)}%（同种多站会分摊）`,
      en: (lv) => `Pays about ${coinGatePct(lv).toFixed(1)}% of the plate price (split among same-type stations)`,
      ja: (lv) => `売値の約${coinGatePct(lv).toFixed(1)}%を入金（同種で按分）`,
      ko: (lv) => `판매가의 약 ${coinGatePct(lv).toFixed(1)}% 입금 (같은 종류끼리 나눔)`,
    },
  },
  speed: {
    names: { "zh-TW": "急行站", "zh-CN": "急行站", en: "Express", ja: "急行", ko: "급행" },
    color: "#2fae9c",
    light: "#5fd3bf",
    dark: "#1e7d6f",
    desc: {
      "zh-TW": (lv) => `經過後加速 x${speedGateMult(lv).toFixed(1)}・持續 ${speedGateSec(lv)} 秒`,
      "zh-CN": (lv) => `经过后加速 x${speedGateMult(lv).toFixed(1)}・持续 ${speedGateSec(lv)} 秒`,
      en: (lv) => `Boosts plates to x${speedGateMult(lv).toFixed(1)} for ${speedGateSec(lv)}s`,
      ja: (lv) => `x${speedGateMult(lv).toFixed(1)}に加速・${speedGateSec(lv)}秒間`,
      ko: (lv) => `x${speedGateMult(lv).toFixed(1)} 가속・${speedGateSec(lv)}초간`,
    },
  },
  fresh: {
    names: { "zh-TW": "冷藏站", "zh-CN": "冷藏站", en: "Chiller", ja: "冷蔵", ko: "냉장" },
    color: "#5aa9e6",
    light: "#93c9f5",
    dark: "#3574ad",
    desc: {
      "zh-TW": (lv) => `新鮮度 +${freshGateAmt(lv)}；已很新鮮改給小費（約售價 ${3 * lv}%）`,
      "zh-CN": (lv) => `新鲜度 +${freshGateAmt(lv)}；已很新鲜改给小费（约售价 ${3 * lv}%）`,
      en: (lv) => `Freshness +${freshGateAmt(lv)}; already-fresh plates earn a tip (about ${3 * lv}% of price)`,
      ja: (lv) => `鮮度 +${freshGateAmt(lv)}。新鮮ならチップ（売値の約${3 * lv}%）`,
      ko: (lv) => `신선도 +${freshGateAmt(lv)}. 이미 신선하면 팁 (판매가의 약 ${3 * lv}%)`,
    },
  },
  merge: {
    names: { "zh-TW": "主廚站", "zh-CN": "主厨站", en: "Chef", ja: "職人", ko: "셰프" },
    color: "#e4572e",
    light: "#ff8a5c",
    dark: "#b23c1a",
    desc: {
      "zh-TW": (lv) => `合成機率 ${Math.round(mergeGateChance(lv) * 100)}%・冷卻 ${mergeGateCooldown(lv).toFixed(1)} 秒，有富餘才合`,
      "zh-CN": (lv) => `合成机率 ${Math.round(mergeGateChance(lv) * 100)}%・冷却 ${mergeGateCooldown(lv).toFixed(1)} 秒，有富余才合`,
      en: (lv) => `${Math.round(mergeGateChance(lv) * 100)}% merge chance, ${mergeGateCooldown(lv).toFixed(1)}s cooldown; only merges surplus plates`,
      ja: (lv) => `合体確率 ${Math.round(mergeGateChance(lv) * 100)}%・クールダウン ${mergeGateCooldown(lv).toFixed(1)}秒。余った皿だけ合体`,
      ko: (lv) => `합체 확률 ${Math.round(mergeGateChance(lv) * 100)}%・쿨다운 ${mergeGateCooldown(lv).toFixed(1)}초. 남는 접시만 합체`,
    },
  },
  tea: {
    names: { "zh-TW": "茶水站", "zh-CN": "茶水站", en: "Tea House", ja: "お茶処", ko: "찻집" },
    color: "#7fae4c",
    light: "#a8cc7a",
    dark: "#557a2e",
    desc: {
      "zh-TW": (lv) => `每 6 秒奉茶：等候客人心情回復 +${teaGateSec(lv).toFixed(1)} 秒（只補到一半）；沒人需要改收茶資`,
      "zh-CN": (lv) => `每 6 秒奉茶：等候客人心情回复 +${teaGateSec(lv).toFixed(1)} 秒（只补到一半）；没人需要改收茶资`,
      en: (lv) => `Tea every 6s: waiting guests regain +${teaGateSec(lv).toFixed(1)}s mood (up to half); otherwise earns a tea tip`,
      ja: (lv) => `6秒ごとにお茶：待つ客の気分 +${teaGateSec(lv).toFixed(1)}秒（半分まで）。不要なら茶代`,
      ko: (lv) => `6초마다 차 대접: 기다리는 손님 기분 +${teaGateSec(lv).toFixed(1)}초 (절반까지). 필요 없으면 찻값`,
    },
  },
};
const GATE_TYPES: GateType[] = ["coin", "speed", "fresh", "merge", "tea"];
const gateName = (type: GateType) => lt(GATE_DEFS[type].names);
/* 站點用圖片表示（不用文字/圖示/emoji）：收銀機、急行列車、冷藏櫃、主廚工作台 */
const GATE_IMAGES: Record<GateType, string> = {
  coin: gateCoinImg,
  speed: gateSpeedImg,
  fresh: gateFreshImg,
  merge: gateMergeImg,
  tea: gateTeaImg,
};
const gateDesc = (type: GateType, lv: number) => GATE_DEFS[type].desc[LANG](lv);

interface BranchDef {
  names: LText;
  shape: ShapeKind;
  cost: number;
  traits: LText;
}
type ShapeKind = "rect" | "oval" | "u" | "hex" | "fig8";
const BRANCHES: BranchDef[] = [
  {
    names: { "zh-TW": "本店・長方形", "zh-CN": "本店・长方形", en: "Main Shop · Rectangle", ja: "本店・長方形", ko: "본점・직사각형" },
    shape: "rect", cost: 0,
    traits: { "zh-TW": "均衡的起點，座位多、路線穩。", "zh-CN": "均衡的起点，座位多、路线稳。", en: "A balanced start with plenty of seats.", ja: "バランスの良い出発点。席が多く安定。", ko: "균형 잡힌 시작점. 좌석이 많고 안정적입니다." },
  },
  {
    names: { "zh-TW": "二號店・橢圓形", "zh-CN": "二号店・椭圆形", en: "Shop 2 · Oval", ja: "2号店・楕円形", ko: "2호점・타원형" },
    shape: "oval", cost: 1500,
    traits: { "zh-TW": "圈小轉得快，壽司很快回到客人面前。", "zh-CN": "圈小转得快，寿司很快回到客人面前。", en: "A tight loop brings sushi back to guests quickly.", ja: "小回りで、寿司がすぐ客の前へ戻る。", ko: "작은 원이라 초밥이 금방 손님 앞으로 돌아옵니다." },
  },
  {
    names: { "zh-TW": "三號店・U 型", "zh-CN": "三号店・U 型", en: "Shop 3 · U Shape", ja: "3号店・U字型", ko: "3호점・U자형" },
    shape: "u", cost: 12000,
    traits: { "zh-TW": "路線最長，經過站點的機會多，但要顧新鮮度。", "zh-CN": "路线最长，经过站点的机会多，但要顾新鲜度。", en: "The longest route: more station hits, more freshness to watch.", ja: "最長のルート。駅に当たる機会が多いが鮮度管理が必要。", ko: "가장 긴 코스. 스테이션을 자주 지나지만 신선도 관리가 필요합니다." },
  },
  {
    names: { "zh-TW": "四號店・六邊形", "zh-CN": "四号店・六边形", en: "Shop 4 · Hexagon", ja: "4号店・六角形", ko: "4호점・육각형" },
    shape: "hex", cost: 70000,
    traits: { "zh-TW": "六個轉角都好放站點，客人分布均勻。", "zh-CN": "六个转角都好放站点，客人分布均匀。", en: "Six corners made for stations, guests spread evenly.", ja: "六つの角が駅向き。客の分布も均等。", ko: "여섯 모서리가 스테이션에 좋고 손님 분포도 고릅니다." },
  },
  {
    names: { "zh-TW": "五號店・8 字型", "zh-CN": "五号店・8 字型", en: "Shop 5 · Figure-8", ja: "5号店・8の字型", ko: "5호점・8자형" },
    shape: "fig8", cost: 350000,
    traits: { "zh-TW": "中央交會點的站點每圈會觸發兩次，策略核心。", "zh-CN": "中央交会点的站点每圈会触发两次，策略核心。", en: "The center crossing triggers twice per lap — the strategic core.", ja: "中央の交差点は1周で2回発動。戦略の要。", ko: "중앙 교차점은 한 바퀴에 두 번 발동하는 전략의 핵심입니다." },
  },
];
const branchName = (idx: number) => lt((BRANCHES[idx] as BranchDef).names);
const branchTrait = (idx: number) => lt((BRANCHES[idx] as BranchDef).traits);

const SETS: { names: LText; tiers: number[]; bonus: number }[] = [
  { names: { "zh-TW": "經典三貫", "zh-CN": "经典三贯", en: "Classic Trio", ja: "定番三貫", ko: "클래식 3종" }, tiers: [1, 3, 4], bonus: 0.1 },
  { names: { "zh-TW": "海味三貫", "zh-CN": "海味三贯", en: "Ocean Trio", ja: "海の幸三貫", ko: "바다 3종" }, tiers: [7, 8, 10], bonus: 0.2 },
  { names: { "zh-TW": "傳說三貫", "zh-CN": "传说三贯", en: "Legendary Trio", ja: "伝説の三貫", ko: "전설의 3종" }, tiers: [18, 19, 20], bonus: 0.5 },
  { names: { "zh-TW": "深海三貫", "zh-CN": "深海三贯", en: "Deep Sea Trio", ja: "深海三貫", ko: "심해 3종" }, tiers: [21, 28, 30], bonus: 0.35 },
  { names: { "zh-TW": "寶石三貫", "zh-CN": "宝石三贯", en: "Gem Trio", ja: "宝石三貫", ko: "보석 3종" }, tiers: [41, 45, 50], bonus: 0.45 },
  { names: { "zh-TW": "神話三貫", "zh-CN": "神话三贯", en: "Myth Trio", ja: "神話三貫", ko: "신화 3종" }, tiers: [53, 60, 70], bonus: 0.55 },
  { names: { "zh-TW": "天宮三貫", "zh-CN": "天宫三贯", en: "Heaven Trio", ja: "天宮三貫", ko: "천궁 3종" }, tiers: [79, 82, 89], bonus: 0.7 },
  { names: { "zh-TW": "終焉三貫", "zh-CN": "终焉三贯", en: "Finale Trio", ja: "終焉三貫", ko: "종언 3종" }, tiers: [97, 98, 99], bonus: 1.0 },
];
const setName = (idx: number) => lt((SETS[idx] as (typeof SETS)[number]).names);


/* ============================== 季節活動 / 稀有客人 / 每日任務 / 外觀 ============================== */

interface EventDef { id: string; names: LText; descs: LText; color: string }
const EVENTS: EventDef[] = [
  { id: "onsen", color: "#5aa9e6",
    names: { "zh-TW": "冬日溫泉祭", "zh-CN": "冬日温泉祭", en: "Winter Onsen Festival", ja: "冬の温泉祭", ko: "겨울 온천 축제" },
    descs: { "zh-TW": "連擊維持時間變長，慢慢吃也沒關係。", "zh-CN": "连击维持时间变长，慢慢吃也没关系。", en: "Combos last longer — take your time.", ja: "コンボの持続時間が長くなります。", ko: "콤보 유지 시간이 길어집니다." } },
  { id: "catfest", color: "#e08a3c",
    names: { "zh-TW": "貓咪祭", "zh-CN": "猫咪祭", en: "Cat Festival", ja: "猫祭り", ko: "고양이 축제" },
    descs: { "zh-TW": "貓客人變多，小費也更大方。", "zh-CN": "猫客人变多，小费也更大方。", en: "More cat guests, and they tip better.", ja: "猫客が増えて、チップも弾みます。", ko: "고양이 손님이 늘고 팁도 후해집니다." } },
  { id: "sakura", color: "#d96a8a",
    names: { "zh-TW": "櫻花季", "zh-CN": "樱花季", en: "Sakura Season", ja: "桜の季節", ko: "벚꽃 시즌" },
    descs: { "zh-TW": "春風保鮮，壽司不新鮮的速度變慢。", "zh-CN": "春风保鲜，寿司不新鲜的速度变慢。", en: "Spring breeze keeps sushi fresh longer.", ja: "春風で鮮度が落ちにくくなります。", ko: "봄바람에 신선도가 천천히 떨어집니다." } },
  { id: "summer", color: "#2fae9c",
    names: { "zh-TW": "夏日祭", "zh-CN": "夏日祭", en: "Summer Festival", ja: "夏祭り", ko: "여름 축제" },
    descs: { "zh-TW": "祭典氣氛好，客人耐心變長。", "zh-CN": "祭典气氛好，客人耐心变长。", en: "Festival mood: guests wait longer.", ja: "祭りの雰囲気で客の忍耐が長くなります。", ko: "축제 분위기에 손님 인내심이 길어집니다." } },
  { id: "autumn", color: "#c96a2e",
    names: { "zh-TW": "秋味祭", "zh-CN": "秋味祭", en: "Autumn Flavors", ja: "秋の味覚祭", ko: "가을 맛 축제" },
    descs: { "zh-TW": "高級壽司（Tier 5 以上）售價 +50%。", "zh-CN": "高级寿司（Tier 5 以上）售价 +50%。", en: "Premium sushi (Tier 5+) sells for +50%.", ja: "高級寿司（Tier 5以上）が +50%。", ko: "고급 초밥(Tier 5 이상) 가격 +50%." } },
  { id: "star", color: "#8e6cc8",
    names: { "zh-TW": "星空祭", "zh-CN": "星空祭", en: "Starlight Festival", ja: "星空祭", ko: "별빛 축제" },
    descs: { "zh-TW": "收銀站入帳 +30%，活動壽司幣有機會雙倍。", "zh-CN": "收银站入账 +30%，活动寿司币有机会双倍。", en: "Cashier stations pay +30%; event sushi coins can double.", ja: "レジの入金 +30%、イベント寿司コインが倍になることも。", ko: "계산대 입금 +30%, 이벤트 스시 코인이 두 배가 될 수도 있습니다." } },
];
const currentEvent = (): EventDef =>
  EVENTS[(new Date().getMonth()) % EVENTS.length] as EventDef;
const eventName = () => lt(currentEvent().names);

interface GuestDef {
  id: string; kind: "critic" | "regular"; favorite: number; color: string;
  names: LText; stories: LText;
}
const GUESTS: GuestDef[] = [
  { id: "critic", kind: "critic", favorite: 9, color: "#5b3a8e",
    names: { "zh-TW": "美食評論家・阿岑", "zh-CN": "美食评论家・阿岑", en: "Food Critic Cen", ja: "美食評論家・岑さん", ko: "미식 평론가 천" },
    stories: { "zh-TW": "她寫專欄從不留情面，卻在這裡吃完大腹後默默續了一貫。招待好她，小費與壽司幣都豐厚。", "zh-CN": "她写专栏从不留情面，却在这里吃完大腹后默默续了一贯。招待好她，小费与寿司币都丰厚。", en: "Her column spares no one, yet here she quietly orders a second otoro. Serve her well for rich tips and sushi coins.", ja: "辛口コラムで知られる彼女が、ここでは黙って大トロをおかわり。チップも寿司コインも弾みます。", ko: "칼럼에서는 가차 없지만 여기서는 조용히 오도로를 한 접시 더 주문합니다. 팁과 스시 코인이 후합니다." } },
  { id: "grandma", kind: "regular", favorite: 3, color: "#d96a8a",
    names: { "zh-TW": "巷口阿婆", "zh-CN": "巷口阿婆", en: "Granny from the Alley", ja: "路地のおばあちゃん", ko: "골목 할머니" },
    stories: { "zh-TW": "每天散步經過都要坐一下，說鮭魚的顏色像她年輕時的圍巾。", "zh-CN": "每天散步经过都要坐一下，说三文鱼的颜色像她年轻时的围巾。", en: "She stops by on her daily walk; the salmon reminds her of a scarf from her youth.", ja: "毎日の散歩で必ず立ち寄り、サーモンの色が若い頃のスカーフに似ていると言います。", ko: "매일 산책길에 들러 연어 색이 젊을 때 스카프 같다고 합니다." } },
  { id: "student", kind: "regular", favorite: 2, color: "#2fae9c",
    names: { "zh-TW": "夜讀學生小葵", "zh-CN": "夜读学生小葵", en: "Night-owl Student Aoi", ja: "夜更かし学生あおい", ko: "밤샘 학생 아오이" },
    stories: { "zh-TW": "考試前夜的固定座位，豆皮稻荷是她的幸運物，吃完就覺得能過。", "zh-CN": "考试前夜的固定座位，豆皮稻荷是她的幸运物，吃完就觉得能过。", en: "Her pre-exam seat. Inari is her lucky charm — after one, she feels she will pass.", ja: "試験前夜の定位置。いなりは幸運のお守りで、食べると受かる気がするそうです。", ko: "시험 전날 고정석. 유부초밥은 행운의 부적이라 먹고 나면 붙을 것 같다고 합니다." } },
  { id: "fisherman", kind: "regular", favorite: 6, color: "#3574ad",
    names: { "zh-TW": "老漁夫海叔", "zh-CN": "老渔夫海叔", en: "Old Fisherman Kai", ja: "老漁師の海さん", ko: "늙은 어부 해 아저씨" },
    stories: { "zh-TW": "年輕時在海上討生活，只認鮭魚卵的亮度，說那是清晨海面的顏色。", "zh-CN": "年轻时在海上讨生活，只认三文鱼籽的亮度，说那是清晨海面的颜色。", en: "He spent his youth at sea and judges ikura by its shine — the color of dawn on water.", ja: "若い頃は海で暮らし、いくらの輝きだけは譲らない。夜明けの海の色だそうです。", ko: "젊은 시절 바다에서 살았고 연어알의 빛깔만은 양보하지 않습니다. 새벽 바다 색이라고 합니다." } },
  { id: "catboss", kind: "regular", favorite: 4, color: "#e08a3c",
    names: { "zh-TW": "招財貓店長", "zh-CN": "招财猫店长", en: "Lucky Cat Manager", ja: "招き猫店長", ko: "복고양이 점장" },
    stories: { "zh-TW": "沒人知道牠什麼時候來的，只知道牠坐過的座位，那天生意特別好。", "zh-CN": "没人知道它什么时候来的，只知道它坐过的座位，那天生意特别好。", en: "Nobody knows when it arrived, but whichever seat it takes, business booms that day.", ja: "いつ来たのか誰も知らない。座った席の日は、なぜか商売繁盛。", ko: "언제 왔는지 아무도 모르지만, 앉은 자리 그날은 장사가 잘됩니다." } },
];
const guestDef = (id: string) => GUESTS.find((x) => x.id === id);

type DailyMetric = "served" | "earned" | "merges" | "cats" | "high" | "combo" | "reviews" | "addons";
interface DailyTaskDef { id: string; metric: DailyMetric; target: number; reward: number; names: LText }
const DAILY_POOL: DailyTaskDef[] = [
  { id: "serve25", metric: "served", target: 25, reward: 600,
    names: { "zh-TW": "服務 {n} 位客人", "zh-CN": "服务 {n} 位客人", en: "Serve {n} guests", ja: "客を{n}人接客", ko: "손님 {n}명 접대" } },
  { id: "serve50", metric: "served", target: 50, reward: 1200,
    names: { "zh-TW": "服務 {n} 位客人", "zh-CN": "服务 {n} 位客人", en: "Serve {n} guests", ja: "客を{n}人接客", ko: "손님 {n}명 접대" } },
  { id: "earn5k", metric: "earned", target: 5000, reward: 800,
    names: { "zh-TW": "今日賺取 {n} 金幣", "zh-CN": "今日赚取 {n} 金币", en: "Earn {n} coins today", ja: "今日{n}コイン稼ぐ", ko: "오늘 {n}코인 벌기" } },
  { id: "merge8", metric: "merges", target: 8, reward: 700,
    names: { "zh-TW": "拼盤升級 {n} 次", "zh-CN": "拼盘升级 {n} 次", en: "Merge {n} times", ja: "{n}回合体する", ko: "{n}회 합체하기" } },
  { id: "cats5", metric: "cats", target: 5, reward: 700,
    names: { "zh-TW": "招待 {n} 位貓客人", "zh-CN": "招待 {n} 位猫客人", en: "Serve {n} cat guests", ja: "猫客を{n}匹接客", ko: "고양이 손님 {n}마리 접대" } },
  { id: "high3", metric: "high", target: 3, reward: 1000,
    names: { "zh-TW": "賣出 {n} 貫高級壽司", "zh-CN": "卖出 {n} 贯高级寿司", en: "Sell {n} premium sushi", ja: "高級寿司を{n}貫売る", ko: "고급 초밥 {n}개 판매" } },
  { id: "combo8", metric: "combo", target: 8, reward: 900,
    names: { "zh-TW": "達成 {n} 連擊", "zh-CN": "达成 {n} 连击", en: "Reach a {n} combo", ja: "{n}コンボ達成", ko: "{n}콤보 달성" } },
  { id: "review5", metric: "reviews", target: 5, reward: 800,
    names: { "zh-TW": "收到 {n} 則評語", "zh-CN": "收到 {n} 则评语", en: "Receive {n} reviews", ja: "口コミを{n}件もらう", ko: "리뷰 {n}개 받기" } },
  { id: "addon8", metric: "addons", target: 8, reward: 1000,
    names: { "zh-TW": "賣出 {n} 份飲料或小菜", "zh-CN": "卖出 {n} 份饮料或小菜", en: "Sell {n} drinks or sides", ja: "飲み物・小鉢を{n}個売る", ko: "음료·사이드 {n}개 판매" } },
];
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
function dailyTasks(dateKey: string): DailyTaskDef[] {
  let seed = 0;
  for (const ch of dateKey) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const pool = [...DAILY_POOL];
  const picked: DailyTaskDef[] = [];
  while (picked.length < 3 && pool.length > 0) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const idx = seed % pool.length;
    picked.push(pool.splice(idx, 1)[0] as DailyTaskDef);
  }
  return picked;
}

type CosmeticSlot = "lantern" | "plate" | "cat" | "belt" | "sushi" | "guest" | "boss";
interface CosmeticDef {
  id: string; slot: CosmeticSlot; names: LText; swatch: string;
  priceCoins?: number; priceTokens?: number;
}
const COSMETICS: CosmeticDef[] = [
  { id: "lantern-sakura", slot: "lantern", swatch: "#f2a7bb", priceTokens: 40,
    names: { "zh-TW": "櫻花粉燈籠", "zh-CN": "樱花粉灯笼", en: "Sakura Lantern", ja: "桜色ランタン", ko: "벚꽃 등불" } },
  { id: "lantern-star", slot: "lantern", swatch: "#8e6cc8", priceCoins: 30000,
    names: { "zh-TW": "星空紫燈籠", "zh-CN": "星空紫灯笼", en: "Starlight Lantern", ja: "星空ランタン", ko: "별빛 등불" } },
  { id: "plate-sakura", slot: "plate", swatch: "#f2c4ce", priceTokens: 60,
    names: { "zh-TW": "櫻花盤面", "zh-CN": "樱花盘面", en: "Sakura Plates", ja: "桜の皿", ko: "벚꽃 접시" } },
  { id: "plate-gold", slot: "plate", swatch: "#c9a227", priceCoins: 80000,
    names: { "zh-TW": "金箔盤面", "zh-CN": "金箔盘面", en: "Gold-leaf Plates", ja: "金箔の皿", ko: "금박 접시" } },
  { id: "cat-bell", slot: "cat", swatch: "#f0b84a", priceTokens: 30,
    names: { "zh-TW": "貓客人・鈴鐺", "zh-CN": "猫客人・铃铛", en: "Cat Guests: Bell", ja: "猫客・鈴", ko: "고양이 손님・방울" } },
  { id: "cat-scarf", slot: "cat", swatch: "#e4572e", priceCoins: 15000,
    names: { "zh-TW": "貓客人・紅圍巾", "zh-CN": "猫客人・红围巾", en: "Cat Guests: Red Scarf", ja: "猫客・赤いマフラー", ko: "고양이 손님・빨간 목도리" } },
  { id: "belt-walnut", slot: "belt", swatch: "#4a2f1d", priceCoins: 20000,
    names: { "zh-TW": "胡桃木櫃檯", "zh-CN": "胡桃木柜台", en: "Walnut Counter", ja: "クルミ材カウンター", ko: "호두나무 카운터" } },
  { id: "belt-mint", slot: "belt", swatch: "#2fae9c", priceTokens: 80,
    names: { "zh-TW": "薄荷綠櫃檯", "zh-CN": "薄荷绿柜台", en: "Mint Counter", ja: "ミントカウンター", ko: "민트 카운터" } },
  /* 壽司風格（經典免費，可換回原樣） */
  { id: "sushi-classic", slot: "sushi", swatch: "#f3e3bc", priceCoins: 0,
    names: { "zh-TW": "經典壽司", "zh-CN": "经典寿司", en: "Classic Sushi", ja: "クラシック寿司", ko: "클래식 초밥" } },
  { id: "sushi-bow", slot: "sushi", swatch: "#f28bb4", priceTokens: 50,
    names: { "zh-TW": "蝴蝶結壽司", "zh-CN": "蝴蝶结寿司", en: "Bow Sushi", ja: "リボン寿司", ko: "리본 초밥" } },
  { id: "sushi-neko", slot: "sushi", swatch: "#f4a259", priceTokens: 90,
    names: { "zh-TW": "貓耳壽司", "zh-CN": "猫耳寿司", en: "Cat-ear Sushi", ja: "猫耳寿司", ko: "고양이귀 초밥" } },
  { id: "sushi-crown", slot: "sushi", swatch: "#f0b84a", priceCoins: 60000,
    names: { "zh-TW": "皇冠壽司", "zh-CN": "皇冠寿司", en: "Crown Sushi", ja: "王冠寿司", ko: "왕관 초밥" } },
  /* 客人風格（人類客人配件；貓客人看貓欄位） */
  { id: "guest-classic", slot: "guest", swatch: "#b9c8e8", priceCoins: 0,
    names: { "zh-TW": "經典客人", "zh-CN": "经典客人", en: "Classic Guests", ja: "クラシック客", ko: "클래식 손님" } },
  { id: "guest-flower", slot: "guest", swatch: "#f2a7bb", priceTokens: 45,
    names: { "zh-TW": "櫻花髮夾", "zh-CN": "樱花发夹", en: "Sakura Hairpin", ja: "桜の髪飾り", ko: "벚꽃 머리핀" } },
  { id: "guest-party", slot: "guest", swatch: "#8e6cc8", priceCoins: 25000,
    names: { "zh-TW": "派對尖帽", "zh-CN": "派对尖帽", en: "Party Hats", ja: "パーティーハット", ko: "파티 모자" } },
  { id: "guest-glasses", slot: "guest", swatch: "#5aa9e6", priceCoins: 45000,
    names: { "zh-TW": "圓框眼鏡", "zh-CN": "圆框眼镜", en: "Round Glasses", ja: "丸メガネ", ko: "동그란 안경" } },
  /* 老闆造型（站在輸送帶中央招呼客人） */
  { id: "boss-classic", slot: "boss", swatch: "#33508c", priceCoins: 0,
    names: { "zh-TW": "經典老闆", "zh-CN": "经典老板", en: "Classic Boss", ja: "クラシック店主", ko: "클래식 사장님" } },
  { id: "boss-cat", slot: "boss", swatch: "#f4a259", priceTokens: 70,
    names: { "zh-TW": "貓耳老闆", "zh-CN": "猫耳老板", en: "Cat-ear Boss", ja: "猫耳店主", ko: "고양이귀 사장님" } },
  { id: "boss-sakura", slot: "boss", swatch: "#f2a7bb", priceTokens: 100,
    names: { "zh-TW": "櫻花老闆", "zh-CN": "樱花老板", en: "Sakura Boss", ja: "桜の店主", ko: "벚꽃 사장님" } },
  { id: "boss-gold", slot: "boss", swatch: "#c9a227", priceCoins: 120000,
    names: { "zh-TW": "金裝老闆", "zh-CN": "金装老板", en: "Golden Boss", ja: "金ピカ店主", ko: "황금 사장님" } },
];
const cosmeticName = (c: CosmeticDef) => lt(c.names);
/* 目前裝備的外觀（壽司/客人 SVG 讀它，跟 LANG 同樣的模式） */
let PLATE_SKIN = "";
let CAT_SKIN = "";
let SUSHI_SKIN = "";
let GUEST_SKIN = "";

/* ============================== 外觀工坊：程序化生成外觀 ==============================
   本地演算法版（不接真 AI）：玩家輸入一句描述，關鍵詞庫 JSON 解析主題／顏色／
   配件／圖案，認不出來的部分用描述雜湊出的固定種子決定——同一句永遠同一款，
   換一句就換一款。架構預留：之後要換真 AI 生成，只要把 parseLookPrompt 換成
   後端回傳同樣 GeneratedLook 結構即可，存檔與渲染不用改。 */
type GenSlot = "boss" | "sushi" | "guest" | "decor";
const GEN_SLOTS: GenSlot[] = ["boss", "sushi", "guest", "decor"];
const GEN_MAX_LOOKS = 24;
const GEN_COST_TOKENS = 15;
const genCostCoins = (prestige: number) =>
  Math.round(8000 * Math.pow(1.6, prestige));

type AccessoryId =
  | "catears" | "crown" | "bow" | "glasses" | "party" | "flower"
  | "bell" | "scarf" | "star" | "moon" | "heart" | "leaf";
type PatternId =
  | "dots" | "stripes" | "waves" | "stars" | "petals" | "hearts" | "checks";

interface LookPalette {
  primary: string; secondary: string; accent: string; dark: string; light: string;
}
interface GeneratedLook {
  id: string;
  name: string;
  prompt: string;
  slot: GenSlot;
  seed: number;
  theme: string;
  accessory: AccessoryId;
  accessories?: AccessoryId[]; // 多配件疊加（工坊加強）
  glow?: boolean;
  pattern: PatternId;
  palette: LookPalette;
  createdAt: number;
}

/* 配色庫：每個主題一組完整配色（主色／副色／點綴／深色／淺色） */
interface PaletteDef { id: string; names: LText; palette: LookPalette }
const LOOK_PALETTES: PaletteDef[] = [
  { id: "sakura", names: { "zh-TW": "櫻花", "zh-CN": "樱花", en: "Sakura", ja: "桜", ko: "벚꽃" },
    palette: { primary: "#e58bb0", secondary: "#f7c3d4", accent: "#c7431f", dark: "#a84a72", light: "#fdeef4" } },
  { id: "night", names: { "zh-TW": "深夜", "zh-CN": "深夜", en: "Midnight", ja: "深夜", ko: "한밤중" },
    palette: { primary: "#2b3a67", secondary: "#49639c", accent: "#f0b84a", dark: "#182544", light: "#dbe6ff" } },
  { id: "ocean", names: { "zh-TW": "海洋", "zh-CN": "海洋", en: "Ocean", ja: "海", ko: "바다" },
    palette: { primary: "#2a7fa8", secondary: "#5aa9e6", accent: "#ffd97a", dark: "#1c5a78", light: "#e3f2fb" } },
  { id: "starlight", names: { "zh-TW": "星空", "zh-CN": "星空", en: "Starlight", ja: "星空", ko: "별빛" },
    palette: { primary: "#6d4da8", secondary: "#a987dd", accent: "#ffd97a", dark: "#46306e", light: "#efe7fb" } },
  { id: "gold", names: { "zh-TW": "金色", "zh-CN": "金色", en: "Golden", ja: "金色", ko: "황금" },
    palette: { primary: "#c9a227", secondary: "#f6c453", accent: "#e4572e", dark: "#8a6d14", light: "#fdf3d0" } },
  { id: "matcha", names: { "zh-TW": "抹茶", "zh-CN": "抹茶", en: "Matcha", ja: "抹茶", ko: "말차" },
    palette: { primary: "#6d9c4a", secondary: "#a8cc7a", accent: "#f2ead9", dark: "#476b2c", light: "#eef6df" } },
  { id: "strawberry", names: { "zh-TW": "草莓", "zh-CN": "草莓", en: "Strawberry", ja: "いちご", ko: "딸기" },
    palette: { primary: "#d94f6a", secondary: "#f28bb4", accent: "#7fae4c", dark: "#a33327", light: "#fdeef1" } },
  { id: "snow", names: { "zh-TW": "雪國", "zh-CN": "雪国", en: "Snow", ja: "雪国", ko: "눈" },
    palette: { primary: "#a8c8e8", secondary: "#dbe6ff", accent: "#e4572e", dark: "#6d93bd", light: "#ffffff" } },
  { id: "autumn", names: { "zh-TW": "秋日", "zh-CN": "秋日", en: "Autumn", ja: "秋", ko: "가을" },
    palette: { primary: "#c96a2e", secondary: "#e8a15c", accent: "#7a3b12", dark: "#8a4520", light: "#fbeed9" } },
  { id: "neon", names: { "zh-TW": "霓虹", "zh-CN": "霓虹", en: "Neon", ja: "ネオン", ko: "네온" },
    palette: { primary: "#3a2a5e", secondary: "#e04f9c", accent: "#3ec6d8", dark: "#241a3d", light: "#ffe3f2" } },
  { id: "royal", names: { "zh-TW": "皇家", "zh-CN": "皇家", en: "Royal", ja: "王室", ko: "로열" },
    palette: { primary: "#5b3a8e", secondary: "#8e6cc8", accent: "#f0b84a", dark: "#3a2560", light: "#f3eafd" } },
  { id: "mint", names: { "zh-TW": "薄荷", "zh-CN": "薄荷", en: "Mint", ja: "ミント", ko: "민트" },
    palette: { primary: "#2fae9c", secondary: "#7fd8c8", accent: "#f28bb4", dark: "#1e7d6f", light: "#e6f7f2" } },
  { id: "coral", names: { "zh-TW": "珊瑚", "zh-CN": "珊瑚", en: "Coral", ja: "サンゴ", ko: "산호" },
    palette: { primary: "#f0765c", secondary: "#ffb59a", accent: "#2a7fa8", dark: "#b84a34", light: "#fdeee8" } },
  { id: "lavender", names: { "zh-TW": "薰衣草", "zh-CN": "薰衣草", en: "Lavender", ja: "ラベンダー", ko: "라벤더" },
    palette: { primary: "#9a86c8", secondary: "#c9b8ec", accent: "#f2c4ce", dark: "#6d5a9c", light: "#f4f0fc" } },
  { id: "peach", names: { "zh-TW": "蜜桃", "zh-CN": "蜜桃", en: "Peach", ja: "桃", ko: "복숭아" },
    palette: { primary: "#f2a488", secondary: "#ffc9b0", accent: "#d96a8a", dark: "#c4744f", light: "#fdf0e8" } },
  { id: "mono", names: { "zh-TW": "黑白", "zh-CN": "黑白", en: "Mono", ja: "モノクロ", ko: "흑백" },
    palette: { primary: "#2b2b3a", secondary: "#5a5a6e", accent: "#e4572e", dark: "#17171f", light: "#f2ead9" } },
  { id: "crimson", names: { "zh-TW": "緋紅", "zh-CN": "绯红", en: "Crimson", ja: "緋色", ko: "진홍" },
    palette: { primary: "#a33327", secondary: "#d95f4a", accent: "#f0b84a", dark: "#70221a", light: "#fbeae6" } },
  { id: "indigo", names: { "zh-TW": "藍染", "zh-CN": "蓝染", en: "Indigo", ja: "藍染め", ko: "쪽빛" },
    palette: { primary: "#33508c", secondary: "#5a7ab8", accent: "#f2ead9", dark: "#24365e", light: "#e6edfa" } },
];
const paletteDef = (id: string): PaletteDef =>
  LOOK_PALETTES.find((p) => p.id === id) ?? (LOOK_PALETTES[0] as PaletteDef);

/* 關鍵詞庫 JSON：主題／顏色／配件／圖案，中英日韓都能認 */
interface KeywordDef {
  id: string;
  words: string[];
  palette?: string;
  accessory?: AccessoryId;
  pattern?: PatternId;
}
const THEME_KEYWORDS: KeywordDef[] = [
  { id: "sakura", palette: "sakura", pattern: "petals", accessory: "flower",
    words: ["櫻花", "樱花", "sakura", "桜", "벚꽃", "cherry blossom", "櫻", "樱"] },
  { id: "night", palette: "night", pattern: "stars", accessory: "moon",
    words: ["深夜", "夜晚", "午夜", "midnight", "night", "夜", "밤", "한밤중"] },
  { id: "ocean", palette: "ocean", pattern: "waves", accessory: "star",
    words: ["海洋", "大海", "海邊", "海边", "ocean", "sea", "海", "바다"] },
  { id: "starlight", palette: "starlight", pattern: "stars", accessory: "star",
    words: ["星空", "滿天星", "满天星", "starlight", "starry", "星空", "별빛"] },
  { id: "gold", palette: "gold", pattern: "dots", accessory: "crown",
    words: ["金色", "黃金", "黄金", "金箔", "golden", "gold", "金", "황금"] },
  { id: "matcha", palette: "matcha", pattern: "dots", accessory: "leaf",
    words: ["抹茶", "matcha", "말차"] },
  { id: "strawberry", palette: "strawberry", pattern: "dots", accessory: "heart",
    words: ["草莓", "strawberry", "いちご", "딸기"] },
  { id: "snow", palette: "snow", pattern: "dots", accessory: "scarf",
    words: ["雪國", "雪国", "雪花", "snow", "雪", "눈"] },
  { id: "autumn", palette: "autumn", pattern: "dots", accessory: "leaf",
    words: ["秋天", "秋日", "autumn", "fall", "秋", "가을"] },
  { id: "neon", palette: "neon", pattern: "stripes", accessory: "glasses",
    words: ["霓虹", "賽博", "赛博", "neon", "cyber", "ネオン", "네온"] },
  { id: "royal", palette: "royal", pattern: "checks", accessory: "crown",
    words: ["皇家", "王室", "royal", "로열"] },
  { id: "mint", palette: "mint", pattern: "stripes", accessory: "leaf",
    words: ["薄荷", "mint", "ミント", "민트"] },
  { id: "coral", palette: "coral", pattern: "waves", accessory: "flower",
    words: ["珊瑚", "coral", "サンゴ", "산호"] },
  { id: "lavender", palette: "lavender", pattern: "dots", accessory: "flower",
    words: ["薰衣草", "lavender", "ラベンダー", "라벤더"] },
  { id: "peach", palette: "peach", pattern: "dots", accessory: "heart",
    words: ["蜜桃", "桃子", "peach", "桃", "복숭아"] },
  { id: "festival", palette: "crimson", pattern: "stripes", accessory: "party",
    words: ["祭典", "慶典", "庆典", "festival", "祭り", "축제", "祭"] },
  { id: "party", palette: "starlight", pattern: "dots", accessory: "party",
    words: ["派對", "派对", "生日", "party", "birthday", "パーティー", "파티"] },
];
const COLOR_KEYWORDS: KeywordDef[] = [
  { id: "pink", palette: "sakura", words: ["粉紅", "粉红", "粉色", "pink", "ピンク", "핑크"] },
  { id: "red", palette: "crimson", words: ["紅色", "红色", "大紅", "red", "赤", "빨강", "紅", "红"] },
  { id: "blue", palette: "ocean", words: ["藍色", "蓝色", "blue", "青", "파랑", "藍", "蓝"] },
  { id: "purple", palette: "royal", words: ["紫色", "purple", "紫", "보라"] },
  { id: "green", palette: "matcha", words: ["綠色", "绿色", "green", "緑", "초록", "綠", "绿"] },
  { id: "black", palette: "mono", words: ["黑色", "black", "黒", "검정", "黑"] },
  { id: "white", palette: "snow", words: ["白色", "white", "白", "하양"] },
  { id: "orange", palette: "autumn", words: ["橘色", "橙色", "orange", "オレンジ", "주황", "橘"] },
  { id: "teal", palette: "mint", words: ["藍綠", "蓝绿", "湖水綠", "teal"] },
  { id: "indigo", palette: "indigo", words: ["藍染", "蓝染", "indigo", "藍染め", "쪽빛"] },
];
const ACCESSORY_KEYWORDS: KeywordDef[] = [
  { id: "catears", accessory: "catears",
    words: ["貓耳", "猫耳", "貓耳朵", "cat ear", "cat-ear", "neko", "고양이귀", "貓", "猫"] },
  { id: "crown", accessory: "crown", words: ["皇冠", "王冠", "crown", "왕관"] },
  { id: "bow", accessory: "bow",
    words: ["蝴蝶結", "蝴蝶结", "bow", "ribbon", "リボン", "리본"] },
  { id: "glasses", accessory: "glasses",
    words: ["墨鏡", "墨镜", "眼鏡", "眼镜", "sunglasses", "glasses", "メガネ", "안경"] },
  { id: "party", accessory: "party",
    words: ["派對帽", "派对帽", "尖帽", "party hat", "パーティーハット", "파티 모자"] },
  { id: "flower", accessory: "flower",
    words: ["髮夾", "发夹", "花飾", "花饰", "flower", "꽃", "花"] },
  { id: "bell", accessory: "bell", words: ["鈴鐺", "铃铛", "bell", "鈴", "방울"] },
  { id: "scarf", accessory: "scarf", words: ["圍巾", "围巾", "scarf", "マフラー", "목도리"] },
  { id: "star", accessory: "star", words: ["星星", "star", "星", "별"] },
  { id: "moon", accessory: "moon", words: ["月亮", "moon", "月", "달"] },
  { id: "heart", accessory: "heart", words: ["愛心", "爱心", "heart", "ハート", "하트"] },
  { id: "leaf", accessory: "leaf", words: ["葉子", "叶子", "leaf", "葉", "잎"] },
];
const PATTERN_KEYWORDS: KeywordDef[] = [
  { id: "dots", pattern: "dots",
    words: ["圓點", "圆点", "點點", "点点", "polka", "dots", "ドット", "물방울"] },
  { id: "stripes", pattern: "stripes",
    words: ["條紋", "条纹", "stripes", "stripe", "ストライプ", "줄무늬"] },
  { id: "waves", pattern: "waves",
    words: ["海浪", "波浪", "青海波", "waves", "wave", "波", "파도"] },
  { id: "stars", pattern: "stars", words: ["星空", "滿天星", "starry"] },
  { id: "petals", pattern: "petals",
    words: ["花瓣", "petals", "petal", "花びら", "꽃잎", "櫻花", "樱花"] },
  { id: "hearts", pattern: "hearts", words: ["愛心", "爱心", "hearts"] },
  { id: "checks", pattern: "checks",
    words: ["格子", "格紋", "格纹", "checks", "check", "チェック", "체크"] },
];
const ACCESSORY_NAMES: Record<AccessoryId, LText> = {
  catears: { "zh-TW": "貓耳", "zh-CN": "猫耳", en: "Cat Ears", ja: "猫耳", ko: "고양이귀" },
  crown: { "zh-TW": "皇冠", "zh-CN": "皇冠", en: "Crown", ja: "王冠", ko: "왕관" },
  bow: { "zh-TW": "蝴蝶結", "zh-CN": "蝴蝶结", en: "Bow", ja: "リボン", ko: "리본" },
  glasses: { "zh-TW": "眼鏡", "zh-CN": "眼镜", en: "Glasses", ja: "メガネ", ko: "안경" },
  party: { "zh-TW": "派對帽", "zh-CN": "派对帽", en: "Party Hat", ja: "パーティーハット", ko: "파티 모자" },
  flower: { "zh-TW": "花飾", "zh-CN": "花饰", en: "Flower", ja: "花飾り", ko: "꽃 장식" },
  bell: { "zh-TW": "鈴鐺", "zh-CN": "铃铛", en: "Bell", ja: "鈴", ko: "방울" },
  scarf: { "zh-TW": "圍巾", "zh-CN": "围巾", en: "Scarf", ja: "マフラー", ko: "목도리" },
  star: { "zh-TW": "星星", "zh-CN": "星星", en: "Star", ja: "星", ko: "별" },
  moon: { "zh-TW": "月亮", "zh-CN": "月亮", en: "Moon", ja: "月", ko: "달" },
  heart: { "zh-TW": "愛心", "zh-CN": "爱心", en: "Heart", ja: "ハート", ko: "하트" },
  leaf: { "zh-TW": "葉子", "zh-CN": "叶子", en: "Leaf", ja: "葉", ko: "잎" },
};
const PATTERN_NAMES: Record<PatternId, LText> = {
  dots: { "zh-TW": "圓點", "zh-CN": "圆点", en: "Dots", ja: "ドット", ko: "물방울" },
  stripes: { "zh-TW": "條紋", "zh-CN": "条纹", en: "Stripes", ja: "ストライプ", ko: "줄무늬" },
  waves: { "zh-TW": "波浪", "zh-CN": "波浪", en: "Waves", ja: "波", ko: "파도" },
  stars: { "zh-TW": "星星圖案", "zh-CN": "星星图案", en: "Stars", ja: "星柄", ko: "별 무늬" },
  petals: { "zh-TW": "花瓣", "zh-CN": "花瓣", en: "Petals", ja: "花びら", ko: "꽃잎" },
  hearts: { "zh-TW": "愛心圖案", "zh-CN": "爱心图案", en: "Hearts", ja: "ハート柄", ko: "하트 무늬" },
  checks: { "zh-TW": "格紋", "zh-CN": "格纹", en: "Checks", ja: "チェック", ko: "체크" },
};
const GEN_SLOT_NAMES: Record<GenSlot, LText> = {
  boss: { "zh-TW": "老闆", "zh-CN": "老板", en: "Boss", ja: "店主", ko: "사장님" },
  sushi: { "zh-TW": "壽司", "zh-CN": "寿司", en: "Sushi", ja: "寿司", ko: "초밥" },
  guest: { "zh-TW": "客人", "zh-CN": "客人", en: "Guest", ja: "客", ko: "손님" },
  decor: { "zh-TW": "店面", "zh-CN": "店面", en: "Decor", ja: "店内", ko: "가게" },
};
const ACCESSORY_IDS = Object.keys(ACCESSORY_NAMES) as AccessoryId[];
const PATTERN_IDS = Object.keys(PATTERN_NAMES) as PatternId[];

/* 描述雜湊種子：FNV-1a，同一句永遠同一個種子 */
function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
/* 種子亂數：mulberry32，保證同一種子同一串選擇 */
function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pickSeeded = <T,>(rng: () => number, arr: readonly T[]): T =>
  arr[Math.floor(rng() * arr.length)] as T;

/* 關鍵詞比對：命中越多字（關鍵詞越長）越優先，避免「花」搶走「貓耳」 */
function matchKeywords(text: string, defs: KeywordDef[]): KeywordDef[] {
  const hits: { def: KeywordDef; len: number; at: number }[] = [];
  for (const def of defs) {
    let best = 0;
    let at = Number.MAX_SAFE_INTEGER;
    for (const w of def.words) {
      const idx = text.indexOf(w.toLowerCase());
      if (idx >= 0 && w.length > best) {
        best = w.length;
        at = idx;
      }
    }
    if (best > 0) hits.push({ def, len: best, at });
  }
  return hits
    .sort((a, b) => b.len - a.len || a.at - b.at)
    .map((h) => h.def);
}

/* 描述裡寫了部位就自動判斷（老闆／壽司／客人／店面） */
function detectGenSlot(prompt: string): GenSlot | null {
  const text = prompt.toLowerCase();
  const table: [GenSlot, string[]][] = [
    ["boss", ["老闆", "老板", "店主", "boss", "사장"]],
    ["sushi", ["壽司", "寿司", "sushi", "초밥"]],
    ["guest", ["客人", "guest", "customer", "客", "손님"]],
    ["decor", ["店面", "裝潢", "装潢", "燈籠", "灯笼", "櫃檯", "柜台", "decor", "店内", "가게"]],
  ];
  let found: GenSlot | null = null;
  let bestAt = Number.MAX_SAFE_INTEGER;
  for (const [slot, words] of table) {
    for (const w of words) {
      const at = text.indexOf(w);
      if (at >= 0 && at < bestAt) {
        bestAt = at;
        found = slot;
      }
    }
  }
  return found;
}

/* 程序化生成：關鍵詞決定主題／顏色／配件／圖案，缺的用種子補齊，
   任何輸入都有結果；第二主題的點綴色會混進來。 */
function parseLookPrompt(prompt: string, slot: GenSlot): GeneratedLook {
  const clean = prompt.trim().slice(0, 60);
  const text = clean.toLowerCase();
  const seed = hashSeed(`${slot}|${text}`);
  const rng = seededRng(seed);
  const themes = matchKeywords(text, THEME_KEYWORDS);
  const colors = matchKeywords(text, COLOR_KEYWORDS);
  const accessories = matchKeywords(text, ACCESSORY_KEYWORDS);
  const patterns = matchKeywords(text, PATTERN_KEYWORDS);
  const theme = themes[0];
  const paletteId =
    colors[0]?.palette ?? theme?.palette ?? pickSeeded(rng, LOOK_PALETTES).id;
  const base = paletteDef(paletteId).palette;
  const second = themes[1]?.palette
    ? paletteDef(themes[1].palette).palette
    : null;
  const palette: LookPalette = second
    ? { ...base, accent: second.accent }
    : { ...base };
  const accessory =
    accessories[0]?.accessory ?? theme?.accessory ?? pickSeeded(rng, ACCESSORY_IDS);
  const accessoryList = [...new Set(accessories.map((a) => a.accessory).filter(Boolean) as AccessoryId[])].slice(0, 3);
  if (!accessoryList.length) accessoryList.push(accessory);
  const glow = /發光|发光|閃亮|闪亮|霓虹|夢幻|梦幻|璀璨|亮晶晶|glow|neon/.test(text) || rng() < 0.25;
  const pattern =
    patterns[0]?.pattern ?? theme?.pattern ?? pickSeeded(rng, PATTERN_IDS);
  return {
    id: `gen-${slot}-${seed.toString(36)}`,
    name: "",
    prompt: clean,
    slot,
    seed,
    theme: paletteId,
    accessory,
    accessories: accessoryList,
    glow,
    pattern,
    palette,
    createdAt: 0,
  };
}
const autoLookName = (look: GeneratedLook): string => {
  const theme = lt(paletteDef(look.theme).names);
  const acc = lt(ACCESSORY_NAMES[look.accessory]);
  const slot = lt(GEN_SLOT_NAMES[look.slot]);
  return LANG === "en" ? `${theme} ${acc} ${slot}` : `${theme}${acc}${slot}`;
};
/* 目前裝備的生成外觀（SVG 造型讀它，跟 PLATE_SKIN 同模式） */
let GEN_LOOKS: Partial<Record<GenSlot, GeneratedLook>> = {};

/* ============================== 服務員（茶水間送餐） ==============================
   老闆定案：服務員只做一件事——客人點飲料/小菜時，從軌道內圈中央的
   茶水間拿一份，端著托盤走過去遞給那位客人，再走回茶水間待命。
   一人一次送一份；人數 = 同時送餐人數，升級 = 走更快。
   出餐與合成靠每日廣告自動、耐心靠茶水站，不再有第二套員工加成。 */
const WAITER_MAX = 5; // 對齊微信版：服務員最多 5 人
const GATE_MAX_LV = 20; // 對齊微信版：站點等級上限 20 // 站點等級上限（升級與存檔 normalize 共用）
const WAITER_MAX_LV = 5; // 對齊微信版：服務員速度等級上限 Lv.5
/* 走速（100x100 競技場單位/秒）：對齊微信版 0.11*(1+0.18*(Lv-1)) 的相對加速，
   Lv.1 慢慢走、Lv.5 快 72%。典型來回約 60 單位 + 取餐/交餐停頓。 */
const waiterSpeed = (lv: number) => 9 * (1 + 0.18 * (Math.min(WAITER_MAX_LV, Math.max(1, lv)) - 1));
const waiterCycleSec = (lv: number) => 60 / waiterSpeed(lv) + 1.1;
/* 茶水間在內圈中央；8 字型中央是軌道交會點，改放下圈中央。
   老闆在內圈左上（33,34），與茶水間和主要送餐路線不重疊。 */
const teaRoomPos = (shape: ShapeKind): Pt =>
  shape === "fig8" ? { x: 50, y: 63 } : { x: 50, y: 55 };
const WAITER_HOME_OFFSETS: Pt[] = [
  { x: -12, y: 6 }, { x: -6, y: 7.5 }, { x: 0, y: 8 }, { x: 6, y: 7.5 }, { x: 12, y: 6 },
];
const waiterHomePos = (shape: ShapeKind, idx: number): Pt => {
  const c = teaRoomPos(shape);
  const o = WAITER_HOME_OFFSETS[Math.min(WAITER_MAX - 1, Math.max(0, idx))] as Pt;
  return { x: c.x + o.x, y: c.y + o.y };
};
/* 舊員工雇用基價（只供舊存檔換算退費，不再販售） */
const OLD_STAFF_BASE_COST: Record<string, number> = {
  server: 800, merger: 1600, host: 1000,
};

/* 今日特餐：每天選 3 種主推，客人更常點、售價 +40% */
const SPECIAL_MAX = 3;
const SPECIAL_PRICE_MULT = 1.4;
const SPECIAL_ORDER_CHANCE = 0.55; // 對齊微信版
/* 稀有金盤：偶爾出現的金光壽司，限時點到拿大獎勵 */
const GOLD_LIFETIME = 60; // 金盤停留60秒，客人可直接吃，沒吃到收銀台補一半
const GOLD_REWARD_MULT = 3; // 對齊微信版：金盤獎勵 = 售價 x3（下限 1000）
const GOLD_TOKENS = 5;
/* 雙擊丟棄門檻（對齊微信版 DISCARD_FRESHNESS 0.65）：新鮮度低於 65 才可雙擊彈確認丟垃圾桶；
   新鮮壽司雙擊只提示還新鮮、不誤丟。丟棄不退金幣（餐品不回收既有規則）。 */
const DISCARD_FRESH = 65;
const canDiscardSushi = (s: Sushi) => !s.kind && !s.golden && s.fresh < DISCARD_FRESH;

/* 主要可調參數集中處（調平衡先看本地數據，再改這裡，不要散落各處）：
   批量大小與大額確認門檻、浮字上限、幀率、存檔間隔、增益幅度。 */
const CONFIG = {
  batchSize: 10, // 批量操作一次最多幾次
  batchConfirmCoins: 100_000, // 批量總價超過此值（或超過持有金幣一半）要二次確認
  popupCap: 24, // 浮字同時上限（低效能模式更少）
  popupCapLowPerf: 8,
  popupLifeSec: 1.3, // 浮字存活秒數，過期就從 DOM 移除
  fpsNormal: 30,
  fpsPanel: 12, // 面板開啟時降幀（遊戲照跑、少重繪）
  fpsLowPerf: 15,
  fpsIdle: 15, // 長時間無操作降幀
  idleAfterMs: 60_000,
  saveIntervalMs: 8_000, // 自動存檔間隔（內容沒變就跳過寫入）
  buffEveryStages: 5, // 每過幾關三選一增益
  buffEarn: 0.08, // 增益：收益 +8%/層
  buffPatience: 0.12, // 增益：耐心 +12%/層（對齊微信版）
  buffFresh: 0.25, // 增益：新鮮度衰減 -25%/層（對齊微信版）
  buffCrit: 0.03, // 增益：合成暴擊率 +3%/層
  buffTea: 0.3, // 增益：茶水站效果 +30%/層（對齊微信版）
  buffSpecial: 0.1, // 增益：主推菜售價 +10%/層（對齊微信版）
  buffAddon: 0.25, // 增益：飲料小菜收益 +25%/層（對齊微信版）
} as const;
/* 低效能模式（裝置設定，不進存檔）：引擎浮字上限讀它 */
let LOW_PERF = platform.storage.get("ao-noren-lowperf") === "1";

/* 軌道餐品上限：玩家在設定選 15/20/25/30/40，預設 30（擴建不再加容量）。
   餐品放太久/帶滿/升關都不回收，帶滿就擋下出餐（見 beltCap 與 tickGame）。 */
const BELT_LIMIT_OPTIONS = [15, 20, 25, 30, 40] as const;
const BELT_LIMIT_DEFAULT = 30;
const BELT_LIMIT_MAX = 40; // 合法選項最大值（存檔讀取截斷用）
/* 非法值夾回最接近的合法選項；不是數字就用預設 30 */
const normalizeBeltLimit = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) return BELT_LIMIT_DEFAULT;
  let best: number = BELT_LIMIT_DEFAULT;
  for (const opt of BELT_LIMIT_OPTIONS) {
    if (Math.abs(opt - v) < Math.abs(best - v)) best = opt;
  }
  return best;
};
/* 固定出餐口：所有新出餐（手動/批量/自動/緊急保底/圖鑑進貨）都從這裡出現。
   t 是軌道弧長比例（0~1，posAt 用）；各分店軌道形狀不同，頂邊中點的 t 不同，
   逐形狀寫死（rect 頂邊中點 (50,15)、oval (50,13)、u 右上邊中點 (63,22)、
   hex 頂點附近 (50,17.6)、fig8 上圈頂點 (50,14)）。合成產物留原位、金盤隨機、
   開局分布不變，都不走出餐口。 */
const SERVE_PROGRESS: Record<ShapeKind, number> = {
  rect: 0.091114,
  oval: 0.75,
  u: 0.524872,
  hex: 0.963565,
  fig8: 0.5,
};
const serveProgressOf = (g: Game) =>
  SERVE_PROGRESS[(BRANCHES[g.branch] as BranchDef).shape];
const BELT_SPEED = 23; // units / sec in the 100x100 arena

/* ============================== 介面文字（四種語言） ============================== */

const STR_ZH_TW = {
  shop: "壽司疊疊疊",
  menuBtn: "選單",
  soundTitle: "音效與音樂",
  musicLabel: "背景音樂",
  trackLabel: "曲目",
  trackJazz: "深夜爵士鋼琴",
  trackWa: "和風木吉他",
  trackLight: "輕快小調",
  trackFestival: "日式祭典",
  trackFestivalDesc: "太鼓＋篠笛＋三味線，熱鬧有精神",
  trackJazzbar: "深夜爵士吧",
  trackJazzbarDesc: "鋼琴＋低音提琴＋刷鼓，深夜小酌感",
  trackHealing: "療癒鋼琴",
  trackHealingDesc: "慢鋼琴＋弦樂墊，最安靜耐聽",
  trackUkulele: "輕快小店",
  trackUkuleleDesc: "烏克麗麗刷弦＋口哨，陽光輕快",
  trackKomachiA: "壽司疊疊疊・壽司小町 A（預設）",
  trackKomachiADesc: "新背景音樂 A 版，試聽選",
  trackKomachiB: "壽司疊疊疊・壽司小町 B",
  trackKomachiBDesc: "新背景音樂 B 版，試聽選",
  trackOldTag: "舊版",
  auditionLabel: "試聽",
  auditionStop: "停止",
  useThisLabel: "使用這個",
  auditionHint: "點「試聽」先聽聽看，喜歡再按「使用這個」，音樂和音效分開選、分開記住。",
  sfxPackLabel: "音效風格",
  packWood: "木質陶盤",
  packWoodDesc: "木頭與陶盤，溫暖圓潤（打磨版）",
  packKomachi: "壽司疊疊疊音效（預設）",
  packKomachiDesc: "出餐/拼盤/金幣等 9 種新音效",
  packBell: "鈴鐺玻璃",
  packBellDesc: "清脆鈴聲與玻璃輕碰",
  packBubble: "水滴泡泡",
  packBubbleDesc: "水滴與泡泡，柔和俏皮",
  packClassic: "舊版音效",
  packClassicDesc: "上一版的溫暖音效",
  creditsTitle: "素材出處",
  creditsIntro: "音樂與音效為本遊戲原創程序化演奏（太鼓、篠笛、鋼琴、烏克麗麗與音效即時合成），無第三方音檔；特效圖片使用 CC0 素材，謝謝原作者。",
  creditsMusic: "背景音樂",
  creditsSfx: "音效與特效",
  creditsSub: "原創音樂 · CC0 特效",
  creditsMusicLine: "「日式祭典」「深夜爵士吧」「療癒鋼琴」「輕快小店」與舊版三首 — 本遊戲原創作曲，即時演奏合成",
  creditsSfxLine: "音效 — 本遊戲原創合成（木質陶盤、鈴鐺玻璃、水滴泡泡與舊版四套）",
  creditsFxLine: "Kenney — Particle Pack（特效圖片）",
  spawnRare: (name: string) => `稀有食材！${name}`,
  spawnCrit: (name: string) => `出餐暴擊！${name}`,
  spawnFee: (fee: string) => `食材費 -${fee}`,
  buyTitle: "進貨",
  buyIntro: "圖鑑進貨只進菜單最低等級（基礎菜），高級菜一律靠合成；飲料小菜由服務員專送，圖鑑只看不進貨上帶。",
  buyBtn: (cost: string) => `進貨 ${cost}`,
  mergeCrit: (name: string) => `暴擊合成！${name}`,
  pathAltNote: "替代：出餐只出菜單最低等級{base}，高級菜靠兩兩合成往上疊（可經未上架中間等級，上限菜單最高級）。",
  autoTitle: "自動化",
  autoIntro: "自動出餐與自動拼盤都只靠廣告：服務滿 60 位客人後，每天看一次廣告，當天全天自動出餐（每 1.2 秒一次）與自動拼盤（約每 3.2 秒一次），兩邊都沒有站點可以買；底部左邊按鈕只管自動出餐、右邊只管自動拼盤，各自點一下暫停、再點恢復，互不影響，暫停只是先停手、今日廣告權益保留、不用重看廣告。軌道達上限就不出餐，自動合成沒東西合就暫停等待。成本照常扣金幣，手動增設/升級站點、擴建、特餐仍由你決定。自動合成有節制：留夠等該級客人的份數、富餘 2 貫才合；沒人等該級時同級 3 貫合 2 留 1 賣；剛出餐滿 3 秒即可合。自動出餐有客人等的菜沒被覆蓋就一定先出那份；需求夠了或占用太高就停，不浪費食材錢。",
  autoLocked: (n: number) => `尚未解鎖：再服務 ${n} 位客人`,
  autoSpawn: "自動出餐",
  autoMerge: "自動拼盤",
  autoAdRunning: "廣告自動中",
  autoAdPaused: "已暫停",
  autoAdPausedSub: "點一下恢復・免重看廣告",
  autoAdPauseBtn: "點一下暫停",
  autoAdResumeBtn: "點一下恢復",
  autoPausedToast: (name: string) => `${name}已暫停，今日廣告權益保留，點一下恢復不用重看廣告`,
  autoResumedToast: (name: string) => `${name}已恢復自動`,
  autoAdExplain: "廣告自動中：今天全天自動出餐與自動拼盤",
  autoAdBtn: "每天看一次廣告：今天全天自動",
  autoSpawnAdBtn: "看廣告開啟自動出餐",
  autoSpawnAdSub: (sec: string) => `今天全天自動・每 ${sec} 秒`,
  autoSpawnAdOnSub: (sec: string) => `每 ${sec} 秒・點一下暫停`,
  autoSpawnRefund: (coins: string) => `自動出餐已改為看廣告開啟，舊自動出餐站全額退回 ${coins} 金幣`,
  autoMergeAdBtn: "看廣告開啟自動拼盤",
  autoMergeRefund: (coins: string) => `自動拼盤已改為看廣告開啟，舊自動拼盤站全額退回 ${coins} 金幣`,
  autoAdLeft: (min: number, sec: number) => `廣告自動化 ${min}:${String(sec).padStart(2, "0")}`,
  autoAdDaily: (n: number) => `今天廣告自動化剩 ${n} 次`,
  autoUnlockedToast: "自動化解鎖！看廣告開啟今天全天自動出餐與自動拼盤",
  autoNoCoins: "金幣不足，自動化暫停",
  autoPopup: "自動",
  helpAuto: "自動出餐只補菜單最低等級基礎菜（需求不足才補、帶上夠就不亂出）；自動拼盤只合富餘（留夠等該級客人的份數、富餘 2 貫才合；沒人等時 3 貫合 2 留 1；剛出餐滿 3 秒即可合），上限菜單最高級。",
  expandTitle: "軌道擴建",
  expandIntro: "就一條軌道，簡單一個樂趣：擴建不開新頁面，全部升級都在軌道上。加寬軌道座位、飲料專送、小菜專送、軌道旁座位、裝飾升級、旗艦裝潢，逐階讓同一屏變豐富。飲料小菜是正式菜品：客人會點、服務員專送、不上軌道也不拼盤、進圖鑑。擴建與服務員開新店後保留。",
  expandStage: (lv: number) => `擴建 ${lv}/6`,
  expandNext: (name: string, cost: string) => `下一階：${name}・${cost} 金幣`,
  expandBuy: (cost: string) => `擴建 ${cost}`,
  expandMax: "已擴建到最豪華",
  expandNeed: (n: string) => `還差 ${n} 金幣`,
  expandNames: ["加寬軌道座位：軌道變寬、同時等候客人上限提高（最多 6 位）", "茶水間擴充：開放飲料，雇服務員專送副單，全店收益提升", "小菜櫃擴充：開放小菜，飲料小菜備料區加大、全店收益提升", "軌道旁座位：VIP/評論家更常來", "軌道裝飾升級：合成暴擊率 12% → 18%", "旗艦裝潢：整條軌道升級（全店收益 +15%）"],
  waiterTitle: "服務員",
  waiterDesc: (n: number, lv: number, sec: number) => `服務員 ${n}/5 位・Lv.${lv}：多位服務員同時各送一份飲料小菜，人越多同時送得越多。升級走更快，一趟約 ${sec} 秒。`,
  waiterHire: (cost: string) => `雇服務員 ${cost}`,
  waiterUpgrade: (cost: string) => `服務員升級 ${cost}`,
  teaRoom: "茶水間",
  staffConverted: (n: number, coins: string) => `舊員工已換算：+${n} 位服務員、退回 ${coins} 金幣`,
  addonPopup: (name: string, amt: string) => `${name} +${amt}`,
  expandDone: (name: string) => `擴建完成：${name}`,
  helpExpand: "軌道擴建：就一條軌道一屏，擴建全部在軌道上——加寬軌道座位、飲料專送、小菜專送、軌道旁座位、裝飾升級、旗艦裝潢。飲料小菜是正式菜品，客人會點、服務員專送不上軌道、不拼盤、進圖鑑；內圈中央有茶水間，服務員從茶水間把飲料小菜遞給客人，多位服務員會同時各送一份。沒雇服務員時客人暫時不會點飲料小菜，不會卡住。擴建與服務員開新店後保留。",
  stageTitle: "關卡",
  stageLevel: (n: number) => `第 ${n}/50 關`,
  stageCapDone: (amt: string) => `第 50 關完成！第一階段完成，後續關卡下個版本開放。先繼續賺金幣、集圖鑑吧 +${amt} 金幣`,
  stageGoalServe: (n: number) => `服務 ${n} 位客人`,
  stageGoalEarn: (n: string) => `賺 ${n} 金幣`,
  stageGoalAddon: (n: number) => `賣出 ${n} 份飲料/小菜`,
  stageGoalFive: (n: number) => `拿到 ${n} 則五星好評`,
  stageGoalMerge: (n: number, tier: number) => `做出 ${n} 貫 ${tier} 級以上菜品`,
  stageReward: (n: string) => `獎勵 ${n} 金幣`,
  stageDone: (n: number, amt: string, tier: number, name: string) => `第 ${n} 關完成！+${amt} 金幣，出餐基礎菜 ${tier} 級 ${name}`,
  stageIntro: "升關雙條件：服務人數達標＋付升關費。升關後跳出下一道菜解鎖彈窗（付開發費、自己決定）；客人只點菜單已上架已解鎖的菜，關卡不再限制點菜等級。",
  sfxLabel: "音效",
  volumeLabel: "音量",
  soundOn: "開",
  soundOff: "關",
  muteLabel: "靜音",
  unmuteLabel: "取消靜音",
  soundDesc: "第一次點畫面後開始播放，設定會記住。",
  saveTitle: "存檔備份",
  saveDesc: "進度會同時存在這台裝置上。換裝置或搬到網站版時，用備份碼帶走進度。",
  exportBtn: "產生備份碼",
  copyBtn: "複製",
  copiedToast: "備份碼已複製",
  copyFail: "複製失敗，請長按全選複製",
  importBtn: "匯入備份碼",
  importArm: "確定覆蓋目前進度？再按一次匯入",
  importDone: "進度已匯入",
  importInvalid: "備份碼無效",
  saveCodePlaceholder: "在這裡貼上備份碼",
  loading: "壽司疊疊疊準備中…",
  coinLabel: (n: string) => `金幣 ${n}`,
  coinSymbol: "幣",
  combo: (n: number, m: string) => `連擊 x${n}（收益 x${m}）`,
  collectionBtn: (n: number) => `圖鑑 ${n}/99`,
  branchBtn: "分店",

  langBtn: "語言",
  langTitle: "語言 / Language",
  langDesc: "選擇介面語言，進度不受影響。",
  achievementsBtn: (n: number, total: number) => `成就 ${n}/${total}`,
  income: (m: string) => `收益 x${m}`,
  served: (n: number) => `已服務 ${n} 位`,
  saved: "已存檔",
  saveFailed: "存檔失敗",
  saveLoadFail: "存檔讀取失敗，先開新店",
  branchProgress: (cost: string, name: string, coins: string) =>
    `存到 ${cost} 開${name}（目前 ${coins}）`,
  allBranches: "分店全開，可在分店面板聲望傳承再轉生",
  nextStep: "下一步",
  shortBy: (n: string) => `（還差 ${n} 金幣）`,
  earlyHint: "玩法：點出餐放壽司上帶，客人頭上是想吃的菜，轉到他面前就會吃，賺錢升關。",
  placing: (name: string, cost: string) => `點空位放置${name}（${cost} 金幣）`,
  cancel: "取消",
  cancelPlacingAria: "取消放置站點",
  recommended: "推薦",
  recPrefix: "推薦：",
  navLabel: "經營操作",
  addTitle: "出餐",
  addIcon: "出",
  addSub: (name: string, n: number, max: number) => `${name} ${n}/${max}`,
  addAria: (rec: string, cost: string, n: number) => `${rec}出餐，花 ${cost} 金幣，目前 ${n} 貫`,
  mergeTitle: "拼盤升級",
  mergeIcon: "拼",
  mergeSub: (from: string, to: string) => `${from}→${to}`,
  mergeNone: "無同級可拼",
  mergeAria: (rec: string, from: string, to: string, cost: string) =>
    `${rec}拼盤升級，兩貫${from}拼成${to}，花 ${cost} 金幣`,
  mergeNoneAria: "拼盤升級，目前沒有兩貫同級壽司",
  gateTitle: "增設站點",
  gateIcon: "站",
  gateSub: (n: number) => `${n}/8・五種可選`,
  gateSubRec: (n: number, name: string) => `${n}/8・推${name}`,
  addGateAria: (rec: string, cost: string) => `${rec}增設站點，花 ${cost} 金幣，可選收銀、急行、冷藏、主廚、茶水`,
  upgradeTitle: "強化站點",
  upgradeIcon: "強",
  upgradeSub: (name: string, lv: number) => `${name} Lv.${lv}→${lv + 1}`,
  upgradeNone: "尚無站點",
  upgradeAria: (rec: string, name: string, lv: number, cost: string) =>
    `${rec}強化站點，${name}升到等級 ${lv}，花 ${cost} 金幣`,
  upgradeNoneAria: "強化站點，目前沒有站點",
  beltFull: "輸送帶滿了，先拼盤、等客人吃掉，或到選單調高軌道餐品上限",
  notEnough: (cost: string) => `金幣不足，需要 ${cost}`,
  noPair: "沒有兩貫同級壽司可以拼盤",
  gateFull: "站點位置全滿了",
  noGateUpgrade: "還沒有站點可以強化",
  converted: (name: string) => `已改成${name}（等級保留）`,
  removed: (refund: string) => `已拆除，退回 ${refund} 金幣`,
  switched: (name: string) => `切換到${name}`,
  opened: (name: string) => `${name} 開幕！全店收益永久提升`,
  needPrev: "要先開前一間分店",
  resetDone: "所有紀錄已清除，重新開始！",
  placeHint: (name: string) => `點輸送帶上的空位，放置${name}`,
  gateDone: (name: string) => `${name} 完成`,
  tierBang: (name: string) => `${name}！`,
  comboEnd: (n: number) => `連擊 x${n} 結束`,
  chefRestock: "廚師補貨",
  waited: "等太久了…",
  waitedCombo: "等太久了…連擊減半",
  rush: (mult: string, sec: number) => `加速 x${mult}・${sec}秒`,
  freshTip: (n: string) => `新鮮小費 +${n}`,
  keepFresh: (n: number) => `新鮮度 +${n}`,
  teaServed: (sec: string) => `心情回復 +${sec}秒`,
  teaTip: (n: string) => `茶資 +${n}`,
  gateNow: (lv: number) => `目前 Lv.${lv}`,
  gateNext: (lv: number) => `下一級 Lv.${lv}`,
  gateMaxed: "已滿級，效果就是上面這樣",
  recTeaGate: "客人快等不住了，加一個茶水站奉茶顧耐心",
  mergedTo: (name: string, pct?: number) => (pct === undefined ? `拼成 ${name}！` : `拼成 ${name}！${pct}%`),
  mergePartner: "拼盤合成",
  needWaiterHint: "還沒雇服務員，客人暫不點飲料小菜・點茶水間雇人",
  needAddonHint: "飲料小菜還沒上架菜單，客人不會點、服務員沒單可送。點這裡去上架",
  dishWaiterOnly: "服務員專送・不上軌道",
  legacyDishRefund: (n: number, coins: string) => `舊飲料小菜清除 ${n} 份，退回食材費 ${coins} 金幣`,
  menuDelisted: (name: string) => `已下架 ${name}：客人不再點它，帶上已有的會繼續轉，不會被回收`,
  tipSuffix: " 小費",
  unlock: (name: string) => `圖鑑解鎖 ${name}！`,
  staleSoon: (name: string) => `${name}快不新鮮了`,
  discardTitle: "要不要丟垃圾桶？",
  discardBody: (name: string, tier: number, fresh: number) => `${name}（${tier}級）新鮮度只剩 ${fresh}%。丟棄後從軌道移除、騰出位置，不退金幣。取消就保留，還能賣或拼盤升級。`,
  discardConfirm: "確認丟棄",
  discardCancel: "取消保留",
  discardFresh: "這貫還新鮮，不用丟垃圾桶",
  discardHint: "快不新鮮了，再點一次可丟垃圾桶",
  discardTapHint: "雙擊丟垃圾桶",
  discardDone: (name: string) => `已把快不新鮮的${name}丟進垃圾桶（不退金幣）`,
  discardAria: (name: string, fresh: number) => `${name}，新鮮度 ${fresh}%，雙擊可丟垃圾桶`,
  eating: "好吃！",
  whoVip: "VIP",
  whoCat: "貓客人",
  whoGuest: "客人",
  recBranch: (name: string) => `金幣夠了，轉生開${name}：重置金幣與站點，換聲望星讓收益永久 x1.6`,
  recWaitMerge: (who: string, name: string) => `${who}在等${name}，拼一貫給他`,
  recWaitAdd: (who: string, name: string) => `${who}在等${name}，出餐一貫上帶`,
  recWaitMergeUp: (who: string, name: string) => `${who}在等${name}，先拼盤往上做`,
  recWaitAddMat: (who: string, name: string) => `${who}在等${name}，先出餐玉子燒湊拼盤材料`,
  recUnlock: (from: string, to: string) => `把兩貫${from}拼成${to}，解鎖圖鑑`,
  recLowBelt: (n: number) => `帶上只剩 ${n} 貫，出餐補貨`,
  recFreshGate: "壽司開始不新鮮了，加一個冷藏站顧售價",
  recDup: (name: string, n: number, to: string) => `${name}有 ${n} 貫，拼成${to}賣更貴`,
  recGate: (n: number, name: string) => `增設第 ${n} 個站點，試試${name}`,
  recGateSave: (n: string) => `再賺 ${n} 就能增設站點，先想好要哪一種`,
  recUpgrade: (name: string, lv: number) => `強化${name}到 Lv.${lv}，效果立刻變強`,
  recGateMore: (name: string) => `再增設一個站點吧，${name}還沒有`,
  recMergeValue: (to: string, from: string) => `拼成${to}，一貫賣得比兩貫${from}貴`,
  recSaveBranch: (name: string) => `快存到開${name}的錢了，先別亂花`,
  recAdd: "出餐一貫，讓輸送帶更熱鬧",
  recWait: "等客人吃壽司賺金幣，馬上就有下一步",
  offlineTitle: "歡迎回來！",
  offlineDesc: "你不在的時候，店裡照常營業，賺了",
  coinsUnit: (n: string) => `${n} 金幣`,
  claim: "領取",
  claimAria: "領取離線收益",
  closePanel: "關閉面板",
  collectionTitle: (n: number) => `壽司圖鑑 ${n}/99`,
  drinkDexTitle: (n: number) => `飲料圖鑑 ${n}/12`,
  unlockIntro: "高級菜花金幣逐級解鎖（依序、最高到本關+7級），解鎖後自己選要不要上架菜單；客人只點已上架且已解鎖的菜。升關時也會跳彈窗問要不要解鎖下一道。",
  unlockBtn: (cost: string) => `解鎖 ${cost}`,
  unlockFirst: (name: string) => `先去圖鑑解鎖 ${name}`,
  unlockSequential: "要逐級解鎖，先解鎖前一級",
  unlockStageCap: (n: number) => `最多解鎖到本關+7（第 ${n} 級），先升關再解鎖`,
  unlockDone: (name: string, tier: number) => `已解鎖 ${name} Lv.${tier}！`,
  buyBaseOnly: (name: string) => `圖鑑只能進貨基礎菜 ${name}，高級菜請靠合成`,
  buyMergeOnly: "合成取得",
  stageUnlockTitle: (level: number) => `升到第 ${level} 關！`,
  stageUnlockBody: (name: string, tier: number, cost: string) => `升級更高級菜品：${name}（Lv.${tier}）需花 ${cost} 金幣開發費，是否解鎖？`,
  stageUnlockHint: "解鎖後自己決定要不要上架菜單；自動菜單會自動跟換。",
  stageUnlockShort: (short: string) => `金幣還差 ${short}，先賺夠再解鎖`,
  stageUnlockYes: (cost: string) => `是 · 解鎖（${cost}）`,
  stageUnlockNo: "否 · 稍後再說",
  stageUnlockLater: (name: string) => `好，${name} 之後去圖鑑自行解鎖`,
  stageUpBtn: (next: number, cost: string) => `升到第 ${next} 關・${cost}`,
  stageUpShort: (short: string) => `升關還差 ${short}`,
  menuListBtn: "菜單上架",
  menuIntro: "菜單預設 3 個菜位，可花金幣買到 12 格。客人只點已上架且已解鎖的壽司，低級多、高級少、最高級也有人點；特餐／急單／熟客／第二道都只認菜單。出餐只出最低等級，合成可經未上架中間等級、上限最高等級。飲料小菜也占菜位，只點已上架的、服務員專送。",
  menuSlots: (x: number, y: number) => `上架 ${x}/${y} 格`,
  menuBuySlot: (cost: string) => `買一格 ${cost}`,
  menuSlotMax: "菜單格已滿（12 格）",
  menuOneClick: "一鍵上架：已解鎖最高幾道填滿菜位（回到自動菜單，之後解鎖／升關自動跟換）",
  menuOneClickDone: "已一鍵上架最高幾道，自動菜單跟換中",
  menuAutoNote: "目前是預設上架：升關、解鎖新菜時自動跟換",
  menuCustomNote: "目前是自選上架：升關保留你的選擇，不會自動換",
  menuFull: (n: number) => `菜單格滿了（${n} 格），先下架一種或買格`,
  menuLastSushi: "最後一貫上架壽司不能下架，客人會沒菜可點",
  menuMergeFirst: (name: string) => `${name}還沒上架，先到菜單上架拉高合成上限`,
  menuSpecialFirst: (name: string) => `特餐只能選上架菜，${name}先上架`,
  menuKeepHint: "沒改過的菜單會自動上架已解鎖最高壽司，飲料／小菜開放後優先佔位上架（服務員才有副單可送），解鎖／升關／擴建自動跟換；自己改過就保留你的選擇。",
  menuSlotDone: (n: number) => `菜單擴到 ${n} 格`,
  menuSushiSec: "壽司",
  menuDrinkSec: "飲料",
  menuSideSec: "小菜",
  menuOnTag: "上架中",
  stageServeLine: (have: number, need: number) => `①服務客人 ${have}/${need} 位`,
  stageSideLabel: "本關小任務（不擋升關）",
  stageSideDone: (amt: string) => `本關小任務完成 +${amt} 金幣`,
  autoMergeRule: "自動拼盤節制：留夠等該級客人的份數、富餘 2 貫才合；沒人等該級時同級 3 貫合 2 留 1 賣；剛出餐滿 3 秒即可合。可經未上架中間等級，上限菜單最高級。",
  spawnNoCoins: (short: string) => `錢不夠買食材，還差 ${short} 才能出餐`,
  spawnCostNote: "出餐只出菜單最低等級（基礎菜），食材費是售價 35%；高級菜靠合成。出餐暴擊不跳級：多一份基礎菜，帶上滿了改給金幣。",
  stageUpFee: (cost: string) => `②升關費用 ${cost}：服務達標後付費才升關，還差多少會顯示，錢不夠留在本關繼續賺`,
  recStageUp: (next: number, cost: string) => `服務達標！花 ${cost} 升到第 ${next} 關`,
  recStageSave: (short: string) => `服務達標！再賺 ${short} 就能付升關費`,
  recUnlockDish: (name: string, cost: string) => `去圖鑑花 ${cost} 解鎖 ${name}，就能拼盤了`,
  waiterIdle: "第 10 關開啟擴建，擴建 Lv2 開茶水間後在這裡雇服務員並行送餐",
  addonLocked: "飲料小菜要擴建後開放：飲料 Lv2、小菜 Lv3（擴建第 10 關開啟）",
  sideDexTitle: (n: number) => `小菜圖鑑 ${n}/12`,
  dishPrice: (lv: number, price: string) => `Lv.${lv}・售價 ${price}`,
  dishMade: (n: number) => `・做出 ${n} 份`,
  branchTitle: "分店與輸送帶",
  gateTypeTitle: "選一種站點",
  helpTitle: "遊戲說明",
  helpBtn: "遊戲說明",
  helpMenuSub: "從目標、按鈕到所有系統，一次看懂",
  helpIntro: "歡迎來到壽司疊疊疊！你經營一間深夜迴轉壽司店：把壽司放上輸送帶，滿足客人點的餐，賺金幣把店越做越大。這份說明照順序看完，就知道每個按鈕和系統在做什麼；也可以只看你想查的那一段。",
  helpClose: "關閉說明",
  helpSections: [
    ["先懂目標：怎麼賺錢", "客人坐在輸送帶旁，頭上泡泡是他想吃的壽司，下面是耐心條。壽司轉到他面前，他就會吃掉並付一大筆錢；連續滿足客人會累積連擊，收益越來越高。壽司在帶上每經過一個站點，也會入帳或得到效果。耐心條歸零客人就離開、連擊減半，所以優先做客人正在等的餐。同一道菜好幾位客人在點時，帶上的菜會按心情值預留給心情最低的那位（心情條低於一半會變色提醒），新客人心情滿排後面、不會搶吃，他吃到或離開後自動輪到下一位。壽司繞圈會慢慢不新鮮、售價下降，快不新鮮時畫面會先提醒你；雙擊快不新鮮的壽司會彈確認要不要丟垃圾桶（丟棄不退金幣、騰出軌道位置，取消保留；新鮮壽司雙擊不會誤丟）。客人只點菜單已上架且已解鎖的壽司，低級多、高級少、最高級也有人點（不會全點同一級）。Lv4 起花金幣逐級解鎖，解鎖後自己選上架（例如先上 2~4 級，之後換 10~15 級）。壽司新鮮度低於 65% 時，畫面會在最不新鮮的那貫旁邊顯示手指提示，跟著它移動，雙擊那貫就能丟垃圾桶。"],
    ["四個操作按鈕", "出餐：花金幣放一貫壽司上帶，只出菜單最低等級（基礎菜），絕不直接出高級；出餐暴擊不跳級，多一份基礎菜（帶上滿了改給金幣）。拼盤升級：把兩貫同級拼成一貫更高級，有 12% 機會暴擊直接跳兩級，可經未上架中間等級、上限菜單最高級。圖鑑進貨只能進基礎菜，高級菜靠合成。增設站點：在輸送帶內圈的空位放新站點。強化站點：把現有站點升級，效果更強。後期可以批次 ×10 一次做十次；金額很大時會先跳確認，不會誤花。"],
    ["點客人泡泡看合成路徑", "不知道客人點的壽司怎麼做，點他頭上的餐點泡泡：會顯示從菜單最低等級一路拼到目標的路徑、帶上還差多少材料、預估花費，還能直接出餐或拼盤。貓客人會給小費，VIP 點高級壽司付更多但耐心最短；美食評論家和熟客招待好，有額外好處。"],
    ["站點與自動化", "站點放在輸送帶內圈，壽司經過就觸發。收銀站：經過入帳約售價 5.4% 起、每級 +2.2 個百分點。急行站：加速 x2.4 起、持續秒數隨等級增加。冷藏站：新鮮度 +15 起，已很新鮮改給小費。主廚站：合成機率 28% 起、冷卻隨等級縮短。茶水站：每 6 秒奉茶回復等候客人心情（只補到一半），沒人需要改收茶資。點任一站點可看目前與下一級的實際數值，站點圖也會隨等級變大、光圈變亮。自動出餐與自動拼盤都沒有站點可買：服務滿 60 位後每天看一次廣告，當天全天自動出餐（每 1.2 秒一次）與自動拼盤（約每 3.2 秒一次），底部兩顆按鈕各自點一下暫停／恢復、不用重看廣告。出餐只出菜單最低等級基礎菜，高級菜全靠合成往上疊；出餐暴擊不跳級，多一份基礎菜或金幣。8 字型分店的中央交會點放站點，每圈觸發兩次。"],
    ["茶水間和服務員", "服務員只做一件事：客人點飲料或小菜時，空閒的服務員從軌道內圈中央的茶水間拿一份，端著托盤走過去遞給那位客人，送到付款、客人耐心回補，再走回茶水間待命。一個服務員一次送一份，人數就是同時送餐的人數，客人多就多雇幾位；升級讓他們走更快。飲料小菜一律由服務員專送、不上軌道。沒雇服務員也不會卡住：客人暫時不會點飲料小菜，雇了才開始點。出餐與合成靠每日廣告自動、客人耐心靠茶水站。老闆縮小站在內圈左上看店，不用點。"],
    ["今日特餐、稀有金盤、限時急單", "每天選 3 種今日特餐（從頂欄或選單進入）：客人更常點、售價 +40%，跟普通菜沒區別，客人吃普通的那貫就成交。輸送帶上偶爾出現金光閃閃的稀有金盤，點到拿一大筆金幣和 5 壽司幣，客人吃掉也三倍價，沒吃到收銀台補一半。限時急單出現時，在時間內讓客人吃到指定壽司有額外獎勵，點急單也能看合成路徑。"],
    ["任務、成就和領獎", "經營任務鏈有 12 步，照著做就懂遊戲節奏，完成領金幣。每日任務每天 3 個、午夜重置，全部領完再送一張加速券。成就達成里程碑領金幣，進度一直累積。選單頂部有「一鍵領取」，把所有能領的獎勵一次領完；紅點數字就是待領的數量。"],
    ["客人點評、口碑和熟客聊天", "客人吃完或等太久離開後會留下點評，星等看等待時間、新鮮度、特餐和服務；平均星等影響收益和客人耐心。選單「客人點評牆」可以接評語任務、回覆低星評語挽回星等、累積口碑點數換壽司幣、加速券和免費生成外觀；口碑等級越高，收益越高、VIP 和評論家越常來，星等掉太多會降級。好評多次提到的壽司會認證成招牌菜，售價和點餐率永久提升；好評偶爾爆紅，限時客流暴增、收益加倍。在「客人故事」點熟客聊天，推薦特餐或他的最愛能提升好感、拿到小費，還可能接到專屬訂單，他會記得你上次推薦什麼。"],
    ["軌道擴建、商城和外觀", "後期金幣可以花在軌道的六階擴建：就一條軌道一屏，不開新頁面——加寬軌道座位、飲料專送、小菜專送、軌道旁座位、裝飾升級、旗艦裝潢（全店收益 +15%）。飲料小菜是正式菜品、也占菜單菜位：只點已上架的，服務員專送不上軌道、不拼盤、圖鑑只看不進貨上帶。還能雇最多 5 位服務員，多位同時各送一份，從內圈中央的茶水間把飲料小菜遞給客人。選單「商店與裝潢」用金幣和活動壽司幣換老闆、壽司、客人、貓客人和店面外觀，也能取自己的店名，會顯示在頂欄和招牌上。「外觀工坊」輸入一句描述就能生成專屬外觀，同一句永遠同一款，預覽免費、保存才收費，裝備後畫面真的會變。外觀只賣可愛、不賣強度。"],
    ["圖鑑、關卡和增益", "食材共 99 級，從玉子燒一路拼到最高級；圖鑑集滿套裝（例如經典三貫、傳說三貫）有永久收益加成。關卡一關接一關、本版先封頂 50 關，升關雙條件：服務指定人數＋付升關費，沒有失敗倒計時；原輪換目標變成本關小任務，只給獎勵不擋升關。菜單上架位預設 3 格、花金幣買到 12 格，客人只點已上架且已解鎖的菜（低級多、高級少、最高級也有人點），出餐只出菜單最低等級，合成可經未上架中間等級、上限菜單最高級。升關後會跳彈窗問要不要付開發費解鎖下一道菜，選否就稍後去圖鑑自行解鎖。每過 5 關可以三選一本店增益（收益、耐心、新鮮度、暴擊率、茶水效果），開新店時重置、之後再重新選。"],
    ["廣告和付費說明", "目前版本不收真錢。每天看一次廣告，當天全天自動出餐加自動合成，第二天要重新看一次；自動出餐與自動拼盤都固定廣告速度，沒有站點可買；底部按鈕可各自暫停／恢復自動出餐與自動拼盤，暫停不用重看廣告。現在的廣告是遊戲內模擬短片，不用付錢。商店裡的新手禮包、店長月卡、去廣告也都是遊戲內模擬，用金幣或壽司幣運作，不會扣真錢。加速券讓 10 分鐘收益 x2，也能讓離線收益翻倍領。"],
    ["開新店重新挑戰（可選）", "存夠錢可以開分店，輸送帶形狀會變（橢圓、U 型、六邊形、8 字型）。開新店是自願的重新挑戰：金幣、站點、帶上壽司和連擊重新算，從小店做起；圖鑑、成就、已開分店、客人故事、外觀、擴建和服務員都保留，還多 1 顆聲望星，全店收益永久 x1.6。不想開也可以，繼續把這間店做大完全沒問題。切換已開的分店只是換輸送帶形狀，不會重置。"],
    ["離線收益、存檔和設定", "離線時店裡自動營業 15 分鐘就暫停，下次開啟時領收益；重新進入又啟動，一天可以進很多次。進度自動存檔；選單裡的存檔備份可以產生備份碼，換裝置或搬到網站版時貼上就能帶走進度。語言（五種）、音樂曲目、音效、音量、低效能模式都在選單裡調整，設定會記住。整條軌道固定一屏看完，不用拖曳縮放；直式橫式都能玩。"],
    ["新手小提示", "先跟著畫面上方的「下一步」提示走，發光的按鈕就是現在最值得按的。優先滿足客人正在等的餐，連擊不要斷。錢先花在出餐補貨和拼盤升級，帶上熱鬧起來再增設站點；站點放客人前面或長路段效果更好。今日主推每天自動選好，記得領每日任務和店長禮包。卡關時看經營任務鏈的下一步目標，通常就是最划算的投資。"],
  ],
  achievementsTitle: "成就",
  unknownTier: "？？？",
  tierPrice: (tier: number, price: string) => `Tier ${tier}・售價 ${price}`,
  madeCount: (n: number) => `・做出 ${n} 貫`,
  setBonus: (pct: number, active: boolean) => `收益 +${pct}%${active ? " 已生效" : ""}`,
  fullCollection: "全圖鑑收集",
  branchDesc: "開新分店是轉生：金幣、站點、壽司與連擊重算，保留圖鑑、成就、已開分店與外觀，獲得聲望星使全店收益永久 x1.6。",
  current: "營業中",
  switchTo: "切換",
  openShop: (cost: string) => `開店 ${cost}`,
  locked: "未解鎖",
  branchAriaCurrent: (name: string) => `${name} 營業中`,
  branchAriaSwitch: (name: string) => `切換到${name}`,
  branchAriaBuy: (name: string, cost: string) => `開${name}，花 ${cost} 金幣`,
  branchAriaLocked: (name: string) => `${name} 尚未解鎖`,
  gateTypeDesc: "每種站點效果不同，放的位置也有差：急行站放客人前、冷藏站放長路段、主廚站放壽司密集處、茶水站顧客人耐心。",
  fig8Note: "8 字型中央交會點每圈觸發兩次。",
  chooseGateAria: (rec: string, name: string, cost: string) => `${rec}選擇${name}，花 ${cost} 金幣`,
  centerNote: "（交會點：每圈觸發兩次）",
  upgradeGateBtn: (lv: number, cost: string) => `升級 Lv.${lv} → ${lv + 1}（${cost} 金幣）`,
  upgradeGateAria: (lv: number, cost: string) => `強化這個站點到等級 ${lv}，花 ${cost} 金幣`,
  convertTitle: (cost: string) => `改成別種站點（等級保留，${cost} 金幣）`,
  convertAria: (name: string) => `改成${name}`,
  removeGateBtn: "拆除站點（退回部分金幣）",
  gateAria: (name: string, lv: number, center: boolean) =>
    `${name} 等級 ${lv}${center ? "（交會點，每圈觸發兩次）" : ""}，點開看詳情`,
  emptySlotAria: "空位，點此設站點",
  emptyCenterAria: "交會點空位，每圈觸發兩次，點此設站點",
  branchRecAria: (rec: string) => `分店（推薦：${rec}）`,
  helpParas: [
    "客人坐在輸送帶旁，頭上是想吃的壽司。壽司轉到他面前就會被吃掉，賺一大筆；連續滿足客人有連擊加成，等太久客人會走掉、連擊減半。點到帶上沒有的壽司，客人會多等一陣子讓你現做。點客人頭上的餐點泡泡，可以看這貫的合成路徑和還差多少材料。",
    "貓客人給小費，VIP 點高級壽司、付雙倍多，但耐心最短。",
    "畫面上方的「下一步」會依客人點餐和帶上狀況，指出現在最值得按的按鈕（發光的那個）。四個按鈕回本速度接近：出餐補貨、拼盤升級拉高售價、增設站點多觸發點、強化站點效果變強。",
    "站點有五種：收銀、急行、冷藏、主廚、茶水。茶水站奉茶回復等候客人的耐心。壽司繞圈會慢慢不新鮮、售價跟著掉，快不新鮮時會先提醒你。餐放太久也不會被撤下回收，只會越來越不新鮮、賣價變低；前期分店掉得很慢，越後面的分店掉越快，冷藏站和急行站就越重要（壽司夠新鮮時，冷藏站還會帶來小費）。",
    "兩貫同級拼成更高級，解鎖圖鑑與套裝加成。存夠錢開分店，輸送帶形狀會變，8 字型的交會點放站點每圈觸發兩次。",
    "離線也會營業，下次打開領收益。進度自動存檔。",
  ],
  statServed: "已服務客人",
  statCombo: "最佳連擊",
  statEarned: "累計賺取",
  incomeBoardTitle: "收入榜",
  incomeBoardSub: (n: string) => `本局收入 ${n}`,
  incomeBoardIntro: "這是這台裝置的本機紀錄，不是全服排行。開新店（轉生）時，舊店的本局總收入會入榜；目前進行中的一局即時列入排名。",
  incomeBoardCurrent: "本局",
  incomeBoardEmpty: "還沒有入榜紀錄。開新店轉生後，舊店紀錄會出現在這裡；本局收入會即時排名。",
  incomeWeekTitle: "本週收入",
  incomeWeekNote: "每週一重置：只算本週（週一起）賺到的收入，退遊期間與舊紀錄不會灌進本週。",
  incomeHistoryTitle: "歷次紀錄",
  hideRank: "隱藏我的店鋪資訊",
  hideRankDesc: "開啟後收入榜不顯示你的店名、本週收入與本局紀錄，像微信步數一樣自己選要不要公開。預設關閉（公開）。",
  hideRankNote: "已隱藏我的店鋪資訊：榜上不顯示你的店名與收入。關掉隱藏才會重新顯示。",
  resetBtn: "清除所有紀錄，重新開始",
  resetConfirm: "金幣關卡圖鑑裝備全清，無法復原，確認清除？",
  resetAria: "重新開店",
  resetConfirmAria: "確認重新開店，清除所有進度",
  achIntro: "達成里程碑可以領金幣獎勵，進度會一直累積。",
  achClaim: "領取",
  achClaimed: "已領取",
  achReward: (n: string) => `獎勵 ${n} 金幣`,
  achProgress: (cur: string, target: string) => `${cur} / ${target}`,
  achToast: (name: string, n: string) => `成就「${name}」完成，+${n} 金幣`,
  orderAria: (who: string, name: string) => `${who}點了${name}，點開看合成路徑`,
  pathTitle: (name: string) => `${name}・合成路徑`,
  pathWho: (who: string, name: string) => `${who}想吃${name}`,
  pathOnBelt: "帶上已經有了，等它轉到客人面前就會被吃掉。",
  pathEating: "客人正在吃這貫了！",
  pathCanMerge: (from: string, to: string) => `現在就能拼：兩貫${from} → ${to}，照下面順序一路拼上去。`,
  pathNeedAdd: (n: number, name: string) => `材料還差 ${n} 貫${name}的份量，先出餐補貨再拼。`,
  pathChainNote: "兩貫同級拼成一貫上一級，一路拼到目標；主廚站經過時也會自動幫忙拼。",
  pathNeedHave: (need: number, have: number) => `需要 ${need} 貫・帶上有 ${have}`,
  pathMergeStep: (cost: string) => `兩貫拼成一貫・拼一次 ${cost} 金幣`,
  pathTargetBadge: "目標",
  pathEquiv: (have: number, need: number, name: string) =>
    `材料進度 ${have}/${need}（換算成${name}的份量）`,
  pathEstCost: (cost: string) => `預估還要花約 ${cost} 金幣（出餐＋拼盤）`,
  pathTier1Note: "基礎菜是菜單最低等級；出餐只出基礎菜，高級菜靠兩兩合成往上疊（可經未上架中間等級）。",
  pathMergeOther: (from: string, to: string) => `可拼${from}→${to}，與目標無關`,
  dailyBtn: "每日任務",
  guestsBtn: "客人故事",
  eventBtn: "季節活動",
  shopBtn: "商店與裝潢",
  dailyTitle: "每日任務",
  tasksTitle: "任務",
  dailyIntro: "每天三個任務，午夜重置。全部領完再送一張加速券。",
  dailyReward: (n: string) => `獎勵 ${n} 金幣`,
  dailyClaim: "領取",
  dailyClaimed: "已領取",
  dailyAllBonus: "今日任務全完成，送加速券 x1！",
  rushTitle: (name: string) => `限時急單：${name}`,
  rushDesc: (sec: number, reward: string) => `在 ${sec} 秒內讓客人吃到，額外獎勵 ${reward} 金幣`,
  rushDone: (n: string) => `急單完成 +${n}`,
  rushExpired: "急單逾時了",
  rushAria: (name: string) => `限時急單 ${name}，點開看合成路徑`,
  whoCritic: "美食評論家",
  whoRegular: "熟客",
  guestTitle: "客人故事",
  guestIntro: "稀有客人與熟客會偶爾來訪，招待他們解鎖故事，還有額外小費。",
  guestLocked: "尚未遇見",
  guestVisits: (n: number) => `來訪 ${n} 次`,
  guestFavorite: (name: string) => `最愛：${name}`,
  guestFirst: (name: string) => `新客人故事：${name}`,
  eventTitle: "季節活動",
  eventNow: (name: string) => `本月活動：${name}`,
  eventTokens: (n: number) => `活動壽司幣 ${n}`,
  eventTokenUnit: "壽司幣",
  eventEndsNote: "活動每月輪替。服務客人獲得活動壽司幣，可在商店換限定外觀。",
  eventGoShop: "去商店換外觀",
  shopTitle: "商店與裝潢",
  shopIntro: "外觀只賣可愛、不賣強度：用金幣與活動壽司幣換老闆、壽司、客人的造型與店面裝潢，還能幫店取自己的名字。",
  giftTitle: "每日店長禮包",
  giftDesc: (n: string) => `免費領 ${n} 金幣，每天一次`,
  giftClaim: "免費領取",
  giftClaimedToday: "今天已領過",
  boostTitle: "加速券",
  boostDesc: "使用後 10 分鐘全店收益 x2；也能讓離線收益翻倍領取。",
  boostUse: (n: number) => `使用加速券（持有 ${n}）`,
  boostActive: (min: number) => `收益 x2 剩 ${min} 分鐘`,
  boostBuy: (n: number) => `用 ${n} 壽司幣換一張`,
  boostStarted: "加速開始！10 分鐘收益 x2",
  tickets: (n: number) => `加速券 x${n}`,
  cosmeticTitle: "店面外觀",
  slotBoss: "老闆造型",
  slotSushi: "壽司風格",
  slotGuest: "客人風格",
  slotCat: "貓客人造型",
  slotDecor: "店面裝潢",
  freeLabel: "免費",
  shopNameTitle: "店名",
  shopNameDesc: "取一個自己的店名，會顯示在頂欄與老闆的招牌上；點骰子隨機換一個，之後也能再手動改；清空儲存就回到預設店名。",
  shopNamePlaceholder: "輸入店名（最多 12 字）",
  shopNameSave: "儲存店名",
  shopNameSaved: "店名已更新",
  shopNameRandom: "隨機店名",
  buyCoins: (n: string) => `${n} 金幣`,
  buyTokens: (n: number) => `${n} 壽司幣`,
  equip: "裝備",
  equipped: "使用中",
  owned: "已擁有",
  prestigeStars: (n: number) => `聲望 ★${n}`,
  prestigeDesc: "開新店是轉生：金幣、站點、帶上壽司與連擊全部重算，從小店重新做起；圖鑑、成就、已開分店、客人故事與外觀保留，並獲得 1 顆聲望星，全店收益永久 x1.6。",
  prestigeResetList: "重置：金幣、站點、壽司、連擊",
  prestigeKeepList: "保留：圖鑑、成就、分店、故事、外觀、擴建、服務員",
  prestigeConfirm: (name: string, cost: string) => `確定轉生開${name}？花 ${cost} 金幣，其餘金幣與站點重置`,
  prestigeConfirmShort: "確定開新店重新挑戰",
  prestigeAgain: "聲望傳承（再轉生）",
  prestigeAgainDesc: (cost: string) => `分店全開了。花 ${cost} 金幣回到本店重新經營，再得 1 顆聲望星，收益再 x1.6。`,
  prestigeFund: (n: string) => `開店基金 +${n}`,
  switchNote: "切換已開分店只是換輸送帶形狀，不會重置。",
  wipeTitle: "已全部清掉，重新開始",
  wipeDesc: "舊存檔已全部清除：金幣、站點、壽司、圖鑑、成就、已開分店、聲望星、壽司幣與外觀都歸零，只保留語言設定。從本店重新經營，開新分店時金幣與站點會照轉生制重算。",
  wipeOk: "知道了，開始經營",
  offlineDouble: (n: string) => `用加速券翻倍領 ${n}`,
  offlineNoTicket: "沒有加速券（每日任務可獲得）",
  tokenLabel: (n: number) => `活動壽司幣 ${n}`,
  statPrestige: "聲望星級",
  helpExtra: [
    "開新店是轉生制：金幣、站點與帶上壽司重算，保留圖鑑、成就與已開分店，並獲得聲望星讓全店收益永久 x1.6。分店全開後還能聲望傳承，回到本店再轉生一次。",
    "每日任務每天重置，限時急單會突然出現；美食評論家與熟客來訪時招待好他們，能解鎖客人故事與額外小費。",
    "季節活動每月輪替，服務客人賺活動壽司幣，在商店換裝潢、盤面與貓客人外觀；加速券讓 10 分鐘收益 x2，也能翻倍領離線收益。",
  ],
  packTitle: "禮包與月卡",
  starterPack: "新手禮包",
  starterDesc: (n: string) => `一次領 ${n} 金幣 + 加速券 x2（本版免費）`,
  starterClaim: "領取新手禮包",
  monthCard: "店長月卡",
  monthDesc: "啟用後 30 天，每天可再領一份月卡金幣。",
  monthBuy: (n: number) => `用 ${n} 壽司幣啟用月卡`,
  monthClaimDaily: (n: string) => `領今日月卡 ${n} 金幣`,
  monthActive: (days: number) => `月卡生效中，剩 ${days} 天`,
  monthClaimedToday: "今日月卡已領",
  adTitle: "獎勵廣告",
  adDesc: (n: string) => `看完一段贊助短片，領 ${n} 金幣（模擬廣告，正式上架再接廣告 SDK）`,
  adWatch: "看廣告領獎勵",
  adWaiting: (sec: number) => `贊助短片播放中… ${sec} 秒`,
  adCooldown: (min: number) => `廣告冷卻中，約 ${min} 分鐘後再來`,
  adFreeTitle: "去廣告",
  adFreeDesc: "買斷後獎勵廣告免等待、直接領獎。",
  adFreeBuy: (n: string) => `${n} 金幣買斷去廣告`,
  adFreeOwned: "已去廣告，獎勵直接領",
  specialBtn: "今日特餐",
  specialTitle: "今日特餐",
  specialIntro: "今日特餐從菜單已上架壽司裡選（預設自動選低／中／高），客人更常點、售價 +40%。",
  specialNone: "尚未選特餐",
  specialSelected: (n: number) => `已選 ${n}/3`,
  specialFull: "特餐最多選 3 種，先取消一種",
  specialClear: "清除特餐",
  specialAuto: "自動特餐：菜單低／中／高各一道",
  specialTag: "特",
  specialAria: (name: string, selected: boolean) =>
    selected ? `${name}（今日特餐，點了取消）` : `${name}（點了設為今日特餐）`,
  specialChipAria: "今日特餐，點開選擇",
  recSpecial: "還沒選今日特餐，選 3 種主推壽司讓客人更常點、賣更貴",
  goldAppear: "稀有金盤出現了！點它拿獎勵",
  goldCaught: (n: string) => `金盤獎勵 +${n}`,
  goldEaten: "金盤被客人吃掉了",
  goldGone: "金盤轉走了，收銀台補一半",
  goldAria: (name: string, sec: number) => `稀有金盤${name}，剩 ${sec} 秒，點了拿獎勵`,
  helpNew: "茶水間、今日特餐與稀有金盤：內圈中央的茶水間是服務員的待命處，客人點飲料小菜，他們就端托盤送過去（第 10 關擴建 Lv2 開茶水間後在「軌道擴建」雇服務員，可多雇幾位並行送）；每天選 3 種今日特餐，客人更常點、售價 +40%；輸送帶上偶爾會出現金光閃閃的稀有金盤，限時點到拿一大筆獎勵，沒點到可能被客人吃掉。",
  reviewsBtn: "客人點評牆",
  reviewsTitle: "客人點評牆",
  reviewsIntro: "客人吃完、或等太久離開後，會依等待、新鮮度、今日特餐與服務留下點評。評語能破任務、拿成就、升口碑等級、認證招牌菜，還能回覆挽回低星；好評累積的口碑點數可以換獎勵。",
  reviewsAvg: (avg: string, n: number) => `平均 ★${avg}・共 ${n} 則點評`,
  reviewsEmpty: "還沒有點評。好好招待下一位客人，第一則點評很快就來。",
  reviewsEffect: (pct: string) => `口碑效果：全店收益 ${pct}%`,
  reviewsPatience: (pct: string) => `客人耐心 ${pct}%`,
  reviewAte: (name: string) => `吃了${name}`,
  reviewLeft: (name: string) => `等${name}等到離開`,
  reviewNew: (n: number) => `${n} 則新點評`,
  chatBtn: "聊天",
  chatTitle: (name: string) => `和${name}聊天`,
  chatAffinity: (n: number) => `好感度 ${n}/100`,
  chatLastAte: (name: string) => `上次吃了${name}`,
  chatRecommended: (name: string) => `你推薦過${name}`,
  chatTip: (n: string) => `小費 +${n}`,
  chatAffinityUp: (n: number) => `好感度 +${n}`,
  chatOrder: (name: string) => `專屬訂單：已入座點了${name}`,
  chatOrderFull: "座位滿了，專屬訂單改成加倍小費",
  chatAgain: "再聊一次",
  chatBack: "回客人故事",
  chatLocked: "先招待他一次，混熟了再聊天",
  genBtn: "外觀工坊",
  genTitle: "外觀工坊",
  genIntro: "輸入一句描述，用關鍵詞解析與固定種子程序化生成外觀：同一句永遠同一款，換一句就換一款。預覽免費，保存到「我的生成」才收費。",
  genPromptLabel: "描述你想要的外觀",
  genPromptPlaceholder: "例如：櫻花祭貓耳老闆",
  genExamples: "試試這些",
  genExampleList: ["櫻花祭貓耳老闆", "深夜金色皇冠", "海洋波浪壽司", "星空派對客人", "抹茶蝴蝶結店面"],
  genPreview: "預覽",
  genDetected: "解析結果",
  genNameLabel: "幫它取名字",
  genNamePlaceholder: "外觀名稱（最多 16 字）",
  genSaveTokens: (n: number) => `用 ${n} 壽司幣保存並裝備`,
  genSaveCoins: (n: string) => `用 ${n} 金幣保存並裝備`,
  genAlreadyOwned: "已在收藏裡，直接裝備",
  genSaved: (name: string) => `「${name}」已保存並裝備`,
  genEquippedToast: (name: string) => `已裝備「${name}」`,
  genCollection: "我的生成",
  genCollectionEmpty: "還沒有生成的外觀，輸入一句描述試試。",
  genDelete: "刪除",
  genDeleteConfirm: "確定刪除？",
  genEquip: "裝備",
  genEquipped: "使用中",
  genPromptEmpty: "先輸入一句描述",
  genSlotHint: "先選部位；描述裡寫老闆／壽司／客人／店面，也會自動判斷。",
  genCount: (n: number) => `我的生成 ${n} 件`,
  genFull: "收藏滿了，先刪除一件再生成",
  helpSocial: "客人點評與熟客聊天：客人吃完或離開後會依等待、新鮮度、特餐與服務留下點評，平均星等影響收益與耐心（選單「客人點評牆」）。在「客人故事」點熟客聊天，推薦特餐或他的最愛能提升好感度，拿到小費與專屬訂單，他還會記得你上次推薦什麼。點評牆還能接評語任務、回覆評語挽回低星、累積口碑點數換獎勵；口碑等級越高收益與 VIP／評論家來訪越多，掉星會降級。好評偶爾爆紅，限時客流暴增收益加倍；被好評提多壽司會認證招牌菜，售價與點餐率永久提升。",
  helpAtelier: "外觀工坊：輸入一句描述（例如「櫻花祭貓耳老闆」），用關鍵詞與種子演算法生成老闆、壽司、客人或店面外觀，同一句永遠同一款。預覽免費，保存到「我的生成」用壽司幣或金幣收費，裝備後畫面真的會變。",
  repLevelTitle: "口碑等級",
  repNext: (count: number, avg: string, name: string) =>
    `下一級「${name}」：累計 ${count} 則・平均 ★${avg}`,
  repMaxLevel: "已是最高口碑等級，守住星等別掉下來",
  repVipCritic: (vip: string, critic: string) =>
    `VIP 來訪 +${vip}%・評論家來訪 +${critic}%`,
  repPoints: (n: number) => `口碑點數 ${n}`,
  repPointsDesc: "好評累積口碑點數：五星 +3、四星 +2、三星 +1，評論家好評雙倍。點數可換壽司幣、加速券與外觀工坊免費生成。",
  exchangeTokens: (pts: number, tok: number) => `${pts} 點換 ${tok} 壽司幣`,
  exchangeBoost: (pts: number) => `${pts} 點換加速券`,
  exchangeGen: (pts: number) => `${pts} 點換免費生成`,
  pointsNotEnough: (n: number) => `口碑點數不足，需要 ${n} 點`,
  exchangeDoneTokens: (n: number) => `兌換成功，壽司幣 +${n}`,
  exchangeDoneBoost: "兌換成功，加速券 +1",
  exchangeDoneGen: "兌換成功，外觀工坊免費生成 +1",
  reviewQuestsTitle: "評語任務",
  questDailyTag: "每日",
  questStandingTag: "常駐",
  todayReviewStats: (n: number, avg: string, five: number) =>
    `今日 ${n} 則・平均 ★${avg}・五星 ${five} 則`,
  questClaim: "領取",
  questClaimed: "已領取",
  questReward: (coins: string, tokens: number) =>
    tokens > 0 ? `獎勵 ${coins} 金幣 + ${tokens} 壽司幣` : `獎勵 ${coins} 金幣`,
  questFailed: "今日已出現差評，明天再挑戰",
  replyApology: "道歉補償",
  replyThanks: "感謝回覆",
  replyTea: "招待茶水",
  replyLeft: (n: number, max: number) => `今日還能回覆 ${n}/${max} 則`,
  replyRescued: (stars: number) => `挽回成功，星等升到 ★${stars}`,
  replyTip: (n: string) => `客人小費 +${n}`,
  replyReturn: "客人決定再回來吃一次",
  replyFlat: "客人收到回覆了",
  replyCost: (n: string) => `${n} 金幣`,
  replyFree: "免費",
  viralChip: (sec: number, served: number, need: number) =>
    `爆紅中 ${sec}s・已服務 ${served}/${need}`,
  viralTitle: "評語爆紅！",
  viralDesc: (sec: number, need: number) =>
    `一則好評爆紅了：${sec} 秒內客流暴增、收益 x2，但客人耐心變短。服務滿 ${need} 位且離開不超過 2 位拿大獎勵，沒撐住星等會下跌。`,
  viralStart: "評語爆紅！客流暴增，收益 x2",
  viralWin: (coins: string, tokens: number) =>
    `爆紅撐過去了！獎勵 ${coins} 金幣 + ${tokens} 壽司幣`,
  viralFail: "爆紅沒撐住，星等下跌了",
  viralBadge: "爆紅",
  signatureTitle: "招牌菜認證",
  signatureTag: "招",
  signatureDesc: "某種壽司被四星以上好評提到夠多次，就認證為招牌菜：售價 +8%、客人更常點，永久生效。",
  signatureProgress: (cur: number, need: number) => `好評提及 ${cur}/${need}`,
  signatureCertified: (name: string) => `${name} 認證為招牌菜！售價 +8%`,
  signatureNone: "還沒有壽司接近認證，先累積好評。",
  signatureBadge: "招牌菜",
  genFreeSave: (n: number) => `用免費生成保存（剩 ${n} 次）`,
  genFreeHint: "口碑點數可以在點評牆換外觀工坊免費生成次數。",
  recReviewQuest: "評語任務完成了，去點評牆領獎勵",
  guideTitle: "經營任務",
  guideClaim: (reward: string) => `領 ${reward}`,
  guideGo: "前往",
  guideReward: (reward: string) => `獎勵 ${reward} 金幣`,
  guideDoneAll: "經營任務全完成，繼續衝關卡與口碑！",
  guideServe: (n: number) => `服務 ${n} 位客人`,
  guideMerge: "拼盤升級做出新食材",
  guideGates: (n: number) => `同時擁有 ${n} 個站點`,
  guideSpecial: "賣出 1 貫今日主推菜",
  guideTea: "設置 1 個茶水站",
  guideDex: (n: number) => `圖鑑解鎖 ${n} 種壽司`,
  guideStage: (n: number) => `打到第 ${n} 關`,
  guideExpand: "完成 1 次軌道擴建",
  guideAuto: "看廣告開啟自動出餐與自動拼盤",
  guideWaiter: "雇用 1 位服務員",
  guideReview: (n: number) => `收到 ${n} 則評語`,
  claimAll: (n: number) => `一鍵領取 ${n} 項`,
  claimAllTitle: "一鍵領取結果",
  claimAllEmpty: "目前沒有可領的獎勵",
  claimTotal: (coins: string, tokens: number, tickets: number) =>
    `合計 +${coins} 金幣${tokens > 0 ? `・+${tokens} 壽司幣` : ""}${tickets > 0 ? `・+${tickets} 加速券` : ""}`,
  buffTitle: (stage: number) => `第 ${stage} 關獎勵：三選一增益`,
  buffDesc: "選一個本店永久增益（開新店重新挑戰時重置，之後每 5 關再選）。不用付費、不用抽。",
  buffEarn: "收益 +8%",
  buffPatience: "客人耐心 +12%",
  buffFresh: "新鮮度衰減 -25%",
  buffCrit: "合成暴擊率 +3%",
  buffTea: "茶水站效果 +30%",
  buffSpecial: "主推菜售價 +10%",
  buffCombo: "連擊收益提高",
  buffAddon: "飲料小菜收益 +25%",
  buffOwned: (list: string) => `本店增益：${list}`,
  buffNone: "本店增益：尚無，完成第 5 關後三選一",
  buffNext: (n: number) => `再過 ${n} 關可再選增益`,
  buffPicked: (name: string) => `增益生效：${name}`,
  buffPending: (n: number) => `有 ${n} 次增益待選`,
  batchTitle: "批次操作",
  batchAdd: (n: number) => `出餐 x${n}`,
  batchMerge: (n: number) => `拼盤升級 x${n}`,
  batchUpgrade: (n: number) => `強化站點 x${n}`,
  batchTotal: (cost: string) => `總價 ${cost} 金幣`,
  batchShort: (cost: string) => `金幣不足，還差 ${cost}`,
  batchConfirm: "確認執行",
  batchConfirmLarge: "金額較大，再按一次確認",
  batchResult: (n: number, cost: string) => `完成 ${n} 次・花 ${cost} 金幣`,
  batchNone: "目前沒有可批次執行的項目",
  batchPreviewAdd: (n: number, cap: number) => `帶上 ${n} → ${n + cap} 貫（每份食材費約售價 35%，總價為預估）`,
  batchPreviewMerge: (n: number) => `連續拼盤 ${n} 次（暴擊照常）`,
  batchPreviewUpgrade: (name: string, from: number, to: number) => `${name} Lv.${from} → Lv.${to}`,
  autoChipAd: "自動・今日廣告中",
  autoChipPaused: "自動・已暫停",
  autoChipPartialPaused: "自動・部分暫停",
  autoChipBuy: "自動・看廣告開啟",
  autoChipLocked: (n: number) => `自動・再服務 ${n} 位解鎖`,
  saveRecovered: "主存檔損壞，已用備份存檔恢復進度",
  saveSettingsNote: "語言、聲音、視角、低效能與本地資料存在這台裝置，不跟著備份碼走；備份碼帶遊戲進度與軌道餐品上限設定。主存檔損壞時會自動用備份槽恢復。",
  lowPerf: "低效能模式",
  lowPerfDesc: "減少粒子、浮字與動畫，降低幀率省電。畫面資訊不變。",
  serveHatch: "出餐口",
  beltLimitTitle: "軌道餐品上限",
  beltLimitDesc: "輸送帶上最多同時放幾份餐。調低不會拿掉已經在帶上的餐，只是滿了就先不能出餐。",
  beltStuckHint: "帶上滿了又沒錢出餐：先拼盤，或到選單設定調高軌道餐品上限。",
  jankHint: "有點卡？開啟低效能模式",
  analyticsTitle: "本地資料",
  analyticsDesc: "只記在這台裝置（不上傳）：首次出餐/合成/站點、關卡、廣告、擴建與回流次數，方便調平衡。",
  analyticsExport: "匯出 JSON",
  analyticsClear: "清除資料",
  analyticsClearArm: "再按一次清除",
  analyticsCleared: "本地資料已清除",
  analyticsStageMax: (n: number) => `最高關卡 ${n}`,
  analyticsOffline: (n: number) => `離線回來 ${n} 次`,
  analyticsEventNames: {
    first_add: "首次出餐", first_merge: "首次合成", first_gate: "首次增設站點",
    first_serve: "首次服務客人", stage_reached: "關卡到達", ad_click: "廣告入口點擊",
    ad_complete: "廣告看完（模擬）", expand_buy: "擴建購買", auto_buy: "自動拼盤站購買",
    offline_return: "離線回來", claim_all: "一鍵領取", batch: "批次操作",
    buff_pick: "增益選擇", guide_claim: "經營任務領取",
  },
  errorTitle: "畫面出錯了",
  errorDesc: "進度已存在這台裝置上，重新載入通常就好，不會清掉存檔。",
  errorReload: "重新載入",
  stageNextGoal: (label: string) => `下一關目標：${label}`,
  nextUnlock: (label: string) => `下一個解鎖：${label}`,
  shareBtn: "分享店鋪",
  shareText: (shop: string, stage: number, served: number) =>
    `我的「${shop}」打到第 ${stage} 關、服務 ${served} 位客人了，來玩壽司疊疊疊！`,
  shareDone: "已分享/複製",
  simNote: "目前是遊戲內模擬版：禮包、月卡與廣告都用遊戲貨幣運作，不收真錢。",
};
type Strings = typeof STR_ZH_TW;

const STR_ZH_CN: Strings = {
  ...STR_ZH_TW,
  shop: "寿司叠叠叠",
  menuBtn: "菜单",
  soundTitle: "音效与音乐",
  musicLabel: "背景音乐",
  trackLabel: "曲目",
  trackJazz: "深夜爵士钢琴",
  trackWa: "和风木吉他",
  trackLight: "轻快小调",
  trackFestival: "日式祭典",
  trackFestivalDesc: "太鼓＋篠笛＋三味线，热闹有精神",
  trackJazzbar: "深夜爵士吧",
  trackJazzbarDesc: "钢琴＋低音提琴＋刷鼓，深夜小酌感",
  trackHealing: "治愈钢琴",
  trackHealingDesc: "慢钢琴＋弦乐垫，最安静耐听",
  trackUkulele: "轻快小店",
  trackUkuleleDesc: "尤克里里扫弦＋口哨，阳光轻快",
  trackKomachiA: "寿司叠叠叠・寿司小町A（默认）",
  trackKomachiADesc: "新背景音乐A版，试听选",
  trackKomachiB: "寿司叠叠叠・寿司小町B",
  trackKomachiBDesc: "新背景音乐B版，试听选",
  trackOldTag: "旧版",
  auditionLabel: "试听",
  auditionStop: "停止",
  useThisLabel: "使用这个",
  auditionHint: "点“试听”先听听看，喜欢再点“使用这个”，音乐和音效分开选、分开记住。",
  sfxPackLabel: "音效风格",
  packWood: "木质陶盘",
  packWoodDesc: "木头与陶盘，温暖圆润（打磨版）",
  packKomachi: "寿司叠叠叠音效（默认）",
  packKomachiDesc: "出餐/拼盘/金币等9种新音效",
  packBell: "铃铛玻璃",
  packBellDesc: "清脆铃声与玻璃轻碰",
  packBubble: "水滴泡泡",
  packBubbleDesc: "水滴与泡泡，柔和俏皮",
  packClassic: "旧版音效",
  packClassicDesc: "上一版的温暖音效",
  creditsTitle: "素材出处",
  creditsIntro: "音乐与音效为本游戏原创程序化演奏（太鼓、篠笛、钢琴、尤克里里与音效实时合成），无第三方音频；特效图片使用 CC0 素材，谢谢原作者。",
  creditsMusic: "背景音乐",
  creditsSfx: "音效与特效",
  creditsSub: "原创音乐 · CC0 特效",
  creditsMusicLine: "「日式祭典」「深夜爵士吧」「治愈钢琴」「轻快小店」与旧版三首 — 本游戏原创作曲，实时演奏合成",
  creditsSfxLine: "音效 — 本游戏原创合成（木质陶盘、铃铛玻璃、水滴泡泡与旧版四套）",
  creditsFxLine: "Kenney — Particle Pack（特效图片）",
  spawnRare: (name) => `稀有食材！${name}`,
  spawnCrit: (name) => `出餐暴击！${name}`,
  spawnFee: (fee) => `食材费 -${fee}`,
  buyTitle: "进货",
  buyIntro: "图鉴进货只进菜单最低等级（基础菜），高级菜一律靠合成；饮料小菜由服务员专送，图鉴只看不进货上带。",
  buyBtn: (cost) => `进货 ${cost}`,
  mergeCrit: (name) => `暴击合成！${name}`,
  pathAltNote: "替代：出餐只出菜单最低等级{base}，高级菜靠两两合成往上叠（可经未上架中间等级，上限菜单最高级）。",
  autoTitle: "自动化",
  autoIntro: "自动出餐与自动拼盘都只靠广告：服务满 60 位客人后，每天看一次广告，当天全天自动出餐（每 1.2 秒一次）与自动拼盘（约每 3.2 秒一次），两边都没有站点可以买；底部左边按钮只管自动出餐、右边只管自动拼盘，各自点一下暂停、再点恢复，互不影响，暂停只是先停手、今日广告权益保留、不用重看广告。轨道达上限就不出餐，自动合成没东西合就暂停等待。成本照常扣金币，手动增设/升级站点、扩建、特餐仍由你决定。自动合成有节制：留够等该级客人的份数、富余 2 贯才合；没人等该级时同级 3 贯合 2 留 1 卖；刚出餐满 3 秒即可合。自动出餐有客人等的菜没被覆盖就一定先出那份；需求够了或占用太高就停，不浪费食材钱。",
  autoLocked: (n) => `尚未解锁：再服务 ${n} 位客人`,
  autoSpawn: "自动出餐",
  autoMerge: "自动拼盘",
  autoAdRunning: "广告自动中",
  autoAdPaused: "已暂停",
  autoAdPausedSub: "点一下恢复・不用重看广告",
  autoAdPauseBtn: "点一下暂停",
  autoAdResumeBtn: "点一下恢复",
  autoPausedToast: (name) => `${name}已暂停，今日广告权益保留，点一下恢复不用重看广告`,
  autoResumedToast: (name) => `${name}已恢复自动`,
  autoAdExplain: "广告自动中：今天全天自动出餐与自动拼盘",
  autoAdBtn: "每天看一次广告：今天全天自动",
  autoSpawnAdBtn: "看广告开启自动出餐",
  autoSpawnAdSub: (sec) => `今天全天自动・每 ${sec} 秒`,
  autoSpawnAdOnSub: (sec) => `每 ${sec} 秒・点一下暂停`,
  autoSpawnRefund: (coins) => `自动出餐已改为看广告开启，旧自动出餐站全额退回 ${coins} 金币`,
  autoMergeAdBtn: "看广告开启自动拼盘",
  autoMergeRefund: (coins) => `自动拼盘已改为看广告开启，旧自动拼盘站全额退回 ${coins} 金币`,
  autoAdLeft: (min, sec) => `广告自动化 ${min}:${String(sec).padStart(2, "0")}`,
  autoAdDaily: (n) => `今天广告自动化剩 ${n} 次`,
  autoUnlockedToast: "自动化解锁！看广告开启今天全天自动出餐与自动拼盘",
  autoNoCoins: "金币不足，自动化暂停",
  autoPopup: "自动",
  helpAuto: "自动出餐只补菜单最低等级基础菜（需求不足才补、带上够就不乱出）；自动拼盘只合富余（留够等该级客人的份数、富余 2 贯才合；没人等时 3 贯合 2 留 1；刚出餐满 3 秒即可合），上限菜单最高级。",
  expandTitle: "轨道扩建",
  expandIntro: "就一条轨道，简单一个乐趣：扩建不开新页面，全部升级都在轨道上。加宽轨道座位、饮料专送、小菜专送、轨道旁座位、装饰升级、旗舰店装潢，逐级让同一屏变丰富。饮料小菜是正式菜品：客人会点、服务员专送、不上轨道也不拼盘、进图鉴。扩建与服务员开新店后保留。",
  expandStage: (lv) => `扩建 ${lv}/6`,
  expandNext: (name, cost) => `下一阶：${name}・${cost} 金币`,
  expandBuy: (cost) => `扩建 ${cost}`,
  expandMax: "已扩建到最豪华",
  expandNeed: (n) => `还差 ${n} 金币`,
  expandNames: ["加宽轨道座位：轨道变宽、同时等候客人上限提高（最多 6 位）", "茶水间扩充：开放饮料，雇服务员专送副单，全店收益提升", "小菜柜扩充：开放小菜，饮料小菜备料区加大、全店收益提升", "轨道旁座位：VIP/评论家更常来", "轨道装饰升级：合成暴击率 12% → 18%", "旗舰店装潢：整条轨道升级（全店收益 +15%）"],
  waiterTitle: "服务员",
  waiterDesc: (n, lv, sec) => `服务员 ${n}/5 位・Lv.${lv}：多位服务员同时各送一份饮料小菜，人越多同时送得越多。升级走更快，一趟约 ${sec} 秒。`,
  waiterHire: (cost) => `雇服务员 ${cost}`,
  waiterUpgrade: (cost) => `服务员升级 ${cost}`,
  teaRoom: "茶水间",
  staffConverted: (n, coins) => `旧员工已换算：+${n} 位服务员、退回 ${coins} 金币`,
  addonPopup: (name, amt) => `${name} +${amt}`,
  expandDone: (name) => `扩建完成：${name}`,
  helpExpand: "轨道扩建：就一条轨道一屏，扩建全部在轨道上——加宽轨道座位、饮料专送、小菜专送、轨道旁座位、装饰升级、旗舰店装潢。饮料小菜是正式菜品，客人会点、服务员专送不上轨道、不拼盘、进图鉴；内圈中央有茶水间，服务员从茶水间把饮料小菜递给客人，多位服务员会同时各送一份。没雇服务员时客人暂时不会点饮料小菜，不会卡住。扩建与服务员开新店后保留。",
  stageTitle: "关卡",
  stageLevel: (n) => `第 ${n}/50 关`,
  stageCapDone: (amt) => `第 50 关完成！第一阶段完成，后续关卡下个版本开放。先继续赚钱、集图鉴吧 +${amt} 金币`,
  stageGoalServe: (n) => `服务 ${n} 位客人`,
  stageGoalEarn: (n) => `赚 ${n} 金币`,
  stageGoalAddon: (n) => `卖出 ${n} 份饮料/小菜`,
  stageGoalFive: (n) => `拿到 ${n} 则五星好评`,
  stageGoalMerge: (n, tier) => `做出 ${n} 贯 ${tier} 级以上菜品`,
  stageReward: (n) => `奖励 ${n} 金币`,
  stageDone: (n: number, amt: string, tier: number, name: string) => `第 ${n} 关完成！+${amt} 金币，出餐基础菜 ${tier} 级 ${name}`,
  stageIntro: "升关双条件：服务人数达标＋付升关费。升关后弹出下一道菜解锁弹窗（付开发费、自己决定）；客人只点菜单已上架已解锁的菜，关卡不再限制点菜等级。",
  sfxLabel: "音效",
  volumeLabel: "音量",
  soundOn: "开",
  soundOff: "关",
  muteLabel: "静音",
  unmuteLabel: "取消静音",
  soundDesc: "第一次点画面后开始播放，设置会记住。",
  saveTitle: "存档备份",
  saveDesc: "进度会同时存在这台设备上。换设备或搬到网站版时，用备份码带走进度。",
  exportBtn: "生成备份码",
  copyBtn: "复制",
  copiedToast: "备份码已复制",
  copyFail: "复制失败，请长按全选复制",
  importBtn: "导入备份码",
  importArm: "确定覆盖当前进度？再按一次导入",
  importDone: "进度已导入",
  importInvalid: "备份码无效",
  saveCodePlaceholder: "在这里粘贴备份码",
  loading: "寿司叠叠叠准备中…",
  coinLabel: (n) => `金币 ${n}`,
  coinSymbol: "币",
  combo: (n, m) => `连击 x${n}（收益 x${m}）`,
  collectionBtn: (n) => `图鉴 ${n}/99`,
  langBtn: "语言",
  langDesc: "选择界面语言，进度不受影响。",
  achievementsBtn: (n, total) => `成就 ${n}/${total}`,
  income: (m) => `收益 x${m}`,
  served: (n) => `已服务 ${n} 位`,
  saved: "已存档",
  saveFailed: "存档失败",
  saveLoadFail: "存档读取失败，先开新店",
  branchProgress: (cost, name, coins) => `存到 ${cost} 开${name}（目前 ${coins}）`,
  allBranches: "分店全开，还能继续扩建、冲店铺等级和口碑，或开新店重新挑战",
  nextStep: "下一步",
  shortBy: (n) => `（还差 ${n} 金币）`,
  earlyHint: "玩法：点出餐放寿司上带，客人头上是想吃的菜，转到他面前就会吃，赚钱升关。",
  placing: (name, cost) => `点空位放置${name}（${cost} 金币）`,
  cancelPlacingAria: "取消放置站点",
  recommended: "推荐",
  recPrefix: "推荐：",
  navLabel: "经营操作",
  addTitle: "出餐",
  addSub: (name, n, max) => `${name} ${n}/${max}`,
  addAria: (rec, cost, n) => `${rec}出餐，花 ${cost} 金币，目前 ${n} 贯`,
  mergeTitle: "拼盘升级",
  mergeNone: "无同级可拼",
  mergeAria: (rec, from, to, cost) => `${rec}拼盘升级，两贯${from}拼成${to}，花 ${cost} 金币`,
  mergeNoneAria: "拼盘升级，目前没有两贯同级寿司",
  gateTitle: "增设站点",
  gateSub: (n) => `${n}/8・五种可选`,
  addGateAria: (rec, cost) => `${rec}增设站点，花 ${cost} 金币，可选收银、急行、冷藏、主厨、茶水`,
  upgradeTitle: "强化站点",
  upgradeIcon: "强",
  upgradeNone: "尚无站点",
  upgradeAria: (rec, name, lv, cost) => `${rec}强化站点，${name}升到等级 ${lv}，花 ${cost} 金币`,
  upgradeNoneAria: "强化站点，目前没有站点",
  beltFull: "轨道满了，先拼盘、等客人吃掉，或到菜单调高轨道餐品上限",
  notEnough: (cost) => `金币不足，需要 ${cost}`,
  noPair: "没有两贯同级寿司可以拼盘",
  gateFull: "站点位置全满了",
  noGateUpgrade: "还没有站点可以强化",
  converted: (name) => `已改成${name}（等级保留）`,
  removed: (refund) => `已拆除，退回 ${refund} 金币`,
  switched: (name) => `切换到${name}`,
  opened: (name) => `${name} 开幕！全店收益永久提升`,
  needPrev: "要先开前一间分店",
  resetDone: "所有记录已清除，重新开始！",
  placeHint: (name) => `点输送带上的空位，放置${name}`,
  gateDone: (name) => `${name} 完成`,
  comboEnd: (n) => `连击 x${n} 结束`,
  chefRestock: "厨师补货",
  waited: "等太久了…",
  waitedCombo: "等太久了…连击减半",
  rush: (mult, sec) => `加速 x${mult}・${sec}秒`,
  freshTip: (n) => `新鲜小费 +${n}`,
  keepFresh: (n) => `新鲜度 +${n}`,
  teaServed: (sec) => `心情回复 +${sec}秒`,
  teaTip: (n) => `茶资 +${n}`,
  gateNow: (lv) => `目前 Lv.${lv}`,
  gateNext: (lv) => `下一级 Lv.${lv}`,
  gateMaxed: "已满级，效果就是上面这样",
  recTeaGate: "客人快等不住了，加一个茶水站奉茶顾耐心",
  mergedTo: (name, pct) => (pct === undefined ? `拼成 ${name}！` : `拼成 ${name}！${pct}%`),
  mergePartner: "拼盘合成",
  needWaiterHint: "还没雇服务员，客人暂不点饮料小菜・点茶水间雇人",
  needAddonHint: "饮料小菜还没上架菜单，客人不会点、服务员没单可送。点这里去上架",
  dishWaiterOnly: "服务员专送・不上轨道",
  legacyDishRefund: (n, coins) => `旧饮料小菜清除 ${n} 份，退回食材费 ${coins} 金币`,
  menuDelisted: (name) => `已下架 ${name}：客人不再点它，轨道上已有的会继续转，不会被回收`,
  tipSuffix: " 小费",
  unlock: (name) => `图鉴解锁 ${name}！`,
  staleSoon: (name) => `${name}快不新鲜了`,
  discardTitle: "要不要丢垃圾桶？",
  discardBody: (name, tier, fresh) => `${name}（${tier}级）新鲜度只剩 ${fresh}%。丢弃后从轨道移除、腾出位置，不退金币。取消就保留，还能卖或拼盘升级。`,
  discardConfirm: "确认丢弃",
  discardCancel: "取消保留",
  discardFresh: "这贯还新鲜，不用丢垃圾桶",
  discardHint: "快不新鲜了，再点一次可丢垃圾桶",
  discardTapHint: "双击丢垃圾桶",
  discardDone: (name) => `已把快不新鲜的${name}丢进垃圾桶（不退金币）`,
  discardAria: (name, fresh) => `${name}，新鲜度 ${fresh}%，双击可丢垃圾桶`,
  whoCat: "猫客人",
  recBranch: (name) => `金币够了，开新店：${name}：重置金币与站点，换声望星让收益永久 x1.6`,
  recWaitMerge: (who, name) => `${who}在等${name}，拼一贯给他`,
  recWaitAdd: (who, name) => `${who}在等${name}，出餐一贯上带`,
  recWaitMergeUp: (who, name) => `${who}在等${name}，先拼盘往上做`,
  recWaitAddMat: (who, name) => `${who}在等${name}，先出餐玉子烧凑拼盘材料`,
  recUnlock: (from, to) => `把两贯${from}拼成${to}，解锁图鉴`,
  recLowBelt: (n) => `带上只剩 ${n} 贯，出餐补货`,
  recFreshGate: "寿司开始不新鲜了，加一个冷藏站顾售价",
  recDup: (name, n, to) => `${name}有 ${n} 贯，拼成${to}卖更贵`,
  recGate: (n, name) => `增设第 ${n} 个站点，试试${name}`,
  recGateSave: (n) => `再赚 ${n} 就能增设站点，先想好要哪一种`,
  recUpgrade: (name, lv) => `强化${name}到 Lv.${lv}，效果立刻变强`,
  recGateMore: (name) => `再增设一个站点吧，${name}还没有`,
  recMergeValue: (to, from) => `拼成${to}，一贯卖得比两贯${from}贵`,
  recSaveBranch: (name) => `快存到开${name}的钱了，先别乱花`,
  recAdd: "出餐一贯，让输送带更热闹",
  recWait: "等客人吃寿司赚金币，马上就有下一步",
  offlineTitle: "欢迎回来！",
  offlineDesc: "你不在的时候，店里照常营业，赚了",
  coinsUnit: (n) => `${n} 金币`,
  claim: "领取",
  claimAria: "领取离线收益",
  closePanel: "关闭面板",
  helpTitle: "游戏说明",
  helpBtn: "游戏说明",
  helpMenuSub: "从目标、按钮到所有系统，一次看懂",
  helpIntro: "欢迎来到寿司叠叠叠！你经营一家深夜回转寿司店：把寿司放到输送带上，满足客人点的餐，赚金币把店越做越大。这份说明按顺序看完，就知道每个按钮和系统是干什么的；也可以只看你想查的那一段。",
  helpClose: "关闭说明",
  helpSections: [
    ["先懂目标：怎么赚钱", "客人坐在输送带旁，头上的气泡是他想吃的寿司，下面是耐心条。寿司转到他面前，他就会吃掉并付一大笔钱；连续满足客人会积累连击，收益越来越高。寿司在带上每经过一个站点，也会入账或得到效果。耐心条归零客人就离开、连击减半，所以优先做客人正在等的餐。同一道菜好几位客人在点时，带上的菜会按心情值预留给心情最低的那位（心情条低于一半会变色提醒），新客人心情满排后面、不会抢吃，他吃到或离开后自动轮到下一位。寿司绕圈会慢慢不新鲜、售价下降，快不新鲜时画面会先提醒你；双击快不新鲜的寿司会弹确认要不要丢垃圾桶（丢弃不退金币、腾出轨道位置，取消保留；新鲜寿司双击不会误丢）。客人只点菜单已上架且已解锁的寿司，低级多、高级少、最高级也有人点（不会全点同一级）。Lv4 起花金币逐级解锁，解锁后自己选上架（例如先上 2~4 级，之后换 10~15 级）。寿司新鲜度低于 65% 时，画面会在最不新鲜的那贯旁边显示手指提示，跟着它移动，双击那贯就能丢垃圾桶。"],
    ["四个操作按钮", "出餐：花金币放一贯寿司上带，只出菜单最低等级（基础菜），绝不直接出高级；出餐暴击不跳级，多一份基础菜（带上满了改给金币）。拼盘升级：把两贯同级拼成一贯更高级，有 12% 机会暴击直接跳两级，可经未上架中间等级、上限菜单最高级。图鉴进货只能进基础菜，高级菜靠合成。增设站点：在输送带内圈的空位放新站点。强化站点：把现有站点升级，效果更强。后期可以批量 ×10 一次做十次；金额很大时会先跳确认，不会误花。"],
    ["点客人气泡看合成路径", "不知道客人点的寿司怎么做，点他头上的餐点气泡：会显示从菜单最低等级一路拼到目标的路径、带上还差多少材料、预估花费，还能直接出餐或拼盘。猫客人会给小费，VIP 点高级寿司付更多但耐心最短；美食评论家和熟客招待好，有额外好处。"],
    ["站点与自动化", "站点放在输送带内圈，寿司经过就触发。收银站：经过入账约售价 5.4% 起、每级 +2.2 个百分点。急行站：加速 x2.4 起、持续秒数随等级增加。冷藏站：新鲜度 +15 起，已很新鲜改给小费。主厨站：合成机率 28% 起、冷却随等级缩短。茶水站：每 6 秒奉茶回复等候客人心情（只补到一半），没人需要改收茶资。点任一站点可看目前与下一级的实际数值，站点图也会随等级变大、光圈变亮。自动出餐与自动拼盘都没有站点可买：服务满 60 位后每天看一次广告，当天全天自动出餐（每 1.2 秒一次）与自动拼盘（约每 3.2 秒一次），底部两颗按钮各自点一下暂停／恢复、不用重看广告。出餐只出菜单最低等级基础菜，高级菜全靠合成往上叠；出餐暴击不跳级，多一份基础菜或金币。8 字型分店的中央交会点放站点，每圈触发两次。"],
    ["茶水间和服务员", "服务员只做一件事：客人点饮料或小菜时，空闲的服务员从轨道内圈中央的茶水间拿一份，端着托盘走过去递给那位客人，送到付款、客人耐心回补，再走回茶水间待命。一个服务员一次送一份，人数就是同时送餐的人数，客人多就多雇几位；升级让他们走更快。饮料小菜一律由服务员专送、不上轨道。没雇服务员也不会卡住：客人暂时不会点饮料小菜，雇了才开始点。出餐与合成靠每日广告自动、客人耐心靠茶水站。老板缩小站在内圈左上看店，不用点。"],
    ["今日特餐、稀有金盘、限时急单", "每天选 3 种今日特餐（从顶栏或菜单进入）：客人更常点、售价 +40%，跟普通菜没区别，客人吃普通的那贯就成交。输送带上偶尔出现金光闪闪的稀有金盘，点到拿一大笔金币和 5 寿司币，客人吃掉也三倍价，没吃到收银台补一半。限时急单出现时，在时间内让客人吃到指定寿司有额外奖励，点急单也能看合成路径。"],
    ["任务、成就和领奖", "经营任务链有 12 步，照着做就懂游戏节奏，完成领金币。每日任务每天 3 个、午夜重置，全部领完再送一张加速券。成就达成里程碑领金币，进度一直积累。菜单顶部有「一键领取」，把所有能领的奖励一次领完；红点数字就是待领的数量。"],
    ["客人点评、口碑和熟客聊天", "客人吃完或等太久离开后会留下点评，星等看等待时间、新鲜度、特餐和服务；平均星等影响收益和客人耐心。菜单「客人点评墙」可以接评语任务、回复低星评语挽回星等、积累口碑点数换寿司币、加速券和免费生成外观；口碑等级越高，收益越高、VIP 和评论家越常来，星等掉太多会降级。好评多次提到的寿司会认证成招牌菜，售价和点餐率永久提升；好评偶尔爆红，限时客流暴增、收益加倍。在「客人故事」点熟客聊天，推荐特餐或他的最爱能提升好感、拿到小费，还可能接到专属订单，他会记得你上次推荐什么。"],
    ["轨道扩建、商城和外观", "后期金币可以花在轨道的六阶扩建：就一条轨道一屏，不开新页面——加宽轨道座位、饮料专送、小菜专送、轨道旁座位、装饰升级、旗舰店装潢（全店收益 +15%）。饮料小菜是正式菜品、也占菜单菜位：只点已上架的，服务员专送不上轨道、不拼盘、图鉴只看不进货上带。还能雇最多 5 位服务员，多位同时各送一份，从内圈中央的茶水间把饮料小菜递给客人。菜单「商店与装潢」用金币和活动寿司币换老板、寿司、客人、猫客人和店面外观，也能取自己的店名，会显示在顶栏和招牌上。「外观工坊」输入一句话就能生成专属外观，同一句话永远同一款，预览免费、保存才收费，装备后画面真的会变。外观只卖可爱、不卖强度。"],
    ["图鉴、关卡和增益", "食材共 99 级，从玉子烧一路拼到最高级；图鉴集满套装（比如经典三贯、传说三贯）有永久收益加成。关卡一关接一关、本版先封顶 50 关，升关双条件：服务指定人数＋付升关费，没有失败倒计时；原轮换目标变成本关小任务，只给奖励不挡升关。菜单上架位默认 3 格、花金币买到 12 格，客人只点已上架且已解锁的菜（低级多、高级少、最高级也有人点），出餐只出菜单最低等级，合成可经未上架中间等级、上限菜单最高级。升关后会弹弹窗问要不要付开发费解锁下一道菜，选否就稍后去图鉴自行解锁。每过 5 关可以三选一本店增益（收益、耐心、新鲜度、暴击率、茶水效果），开新店时重置、之后再重新选。"],
    ["广告和付费说明", "目前版本不收真钱。每天看一次广告，当天全天自动出餐加自动合成，第二天要重新看一次；自动出餐与自动拼盘都固定广告速度，没有站点可买；底部按钮可各自暂停／恢复自动出餐与自动拼盘，暂停不用重看广告。现在的广告是游戏内模拟短片，不用付钱。商店里的新手礼包、店长月卡、去广告也都是游戏内模拟，用金币或寿司币运作，不会扣真钱。加速券让 10 分钟收益 x2，也能让离线收益翻倍领。"],
    ["开新店重新挑战（可选）", "存够钱可以开分店，输送带形状会变（椭圆、U 型、六边形、8 字型）。开新店是自愿的重新挑战：金币、站点、带上寿司和连击重新算，从小店做起；图鉴、成就、已开分店、客人故事、外观、扩建和服务员都保留，还多 1 颗声望星，全店收益永久 x1.6。不想开也可以，继续把这家店做大完全没问题。切换已开的分店只是换输送带形状，不会重置。"],
    ["离线收益、存档和设置", "离线时店里自动营业15分钟就暂停，下次打开就能领；重新进入又启动，一天可以进很多次。进度自动存档；菜单里的存档备份可以生成备份码，换设备或搬到网站版时粘贴就能带走进度。语言（五种）、音乐曲目、音效、音量、低性能模式都在菜单里调整，设置会记住。整条轨道固定一屏看完，不用拖动缩放；竖屏横屏都能玩。"],
    ["新手小提示", "先跟着画面上方的「下一步」提示走，发光的按钮就是现在最值得按的。优先满足客人正在等的餐，连击不要断。钱先花在出餐补货和拼盘升级，带上热闹起来再增设站点；站点放客人前面或长路段效果更好。今日主推每天自动选好，记得领每日任务和店长礼包。卡关时看经营任务链的下一步目标，通常就是最划算的投资。"],
  ],
  branchBtn: "分店",
  cancel: "取消",
  addIcon: "出",
  mergeIcon: "拼",
  mergeSub: (from, to) => `${from}→${to}`,
  gateIcon: "站",
  gateSubRec: (n, name) => `${n}/8・推${name}`,
  upgradeSub: (name, lv) => `${name} Lv.${lv}→${lv + 1}`,
  tierBang: (name) => `${name}！`,
  eating: "好吃！",
  whoVip: "VIP",
  whoGuest: "客人",
  unknownTier: "？？？",
  achProgress: (cur, target) => `${cur} / ${target}`,
  collectionTitle: (n) => `寿司图鉴 ${n}/99`,
  drinkDexTitle: (n) => `饮料图鉴 ${n}/12`,
  unlockIntro: "高级菜花金币逐级解锁（依序、最高到本关+7级），解锁后自己选要不要上架菜单；客人只点已上架且已解锁的菜。升关时也会弹弹窗问要不要解锁下一道。",
  unlockBtn: (cost) => `解锁 ${cost}`,
  unlockFirst: (name) => `先去图鉴解锁 ${name}`,
  unlockSequential: "要逐级解锁，先解锁前一级",
  unlockStageCap: (n) => `最多解锁到本关+7（第 ${n} 级），先升关再解锁`,
  unlockDone: (name, tier) => `已解锁 ${name} Lv.${tier}！`,
  buyBaseOnly: (name: string) => `图鉴只能进货基础菜 ${name}，高级菜请靠合成`,
  buyMergeOnly: "合成取得",
  stageUnlockTitle: (level: number) => `升到第 ${level} 关！`,
  stageUnlockBody: (name: string, tier: number, cost: string) => `升级更高级菜品：${name}（Lv.${tier}）需花 ${cost} 金币开发费，是否解锁？`,
  stageUnlockHint: "解锁后自己决定要不要上架菜单；自动菜单会自动跟换。",
  stageUnlockShort: (short: string) => `金币还差 ${short}，先赚够再解锁`,
  stageUnlockYes: (cost: string) => `是 · 解锁（${cost}）`,
  stageUnlockNo: "否 · 稍后再说",
  stageUnlockLater: (name: string) => `好，${name} 之后去图鉴自行解锁`,
  stageUpBtn: (next, cost) => `升到第 ${next} 关・${cost}`,
  stageUpShort: (short) => `升关还差 ${short}`,
  menuListBtn: "菜单上架",
  menuIntro: "菜单默认 3 个菜位，可花金币买到 12 格。客人只点已上架且已解锁的寿司，低级多、高级少、最高级也有人点；特餐／急单／熟客／第二道都只认菜单。出餐只出最低等级，合成可经未上架中间等级、上限最高等级。饮料小菜也占菜位，只点已上架的、服务员专送。",
  menuSlots: (x, y) => `上架 ${x}/${y} 格`,
  menuBuySlot: (cost) => `买一格 ${cost}`,
  menuSlotMax: "菜单格已满（12 格）",
  menuOneClick: "一键上架：已解锁最高几道填满菜位（回到自动菜单，之后解锁／升关自动跟换）",
  menuOneClickDone: "已一键上架最高几道，自动菜单跟换中",
  menuAutoNote: "目前是默认上架：升关、解锁新菜时自动跟换",
  menuCustomNote: "目前是自选上架：升关保留你的选择，不会自动换",
  menuFull: (n) => `菜单格满了（${n} 格），先下架一种或买格`,
  menuLastSushi: "最后一贯上架寿司不能下架，客人会没菜可点",
  menuMergeFirst: (name: string) => `${name}还没上架，先到菜单上架拉高合成上限`,
  menuSpecialFirst: (name) => `特餐只能选上架菜，${name}先上架`,
  menuKeepHint: "没改过的菜单会自动上架已解锁最高寿司，饮料／小菜开放后优先占位上架（服务员才有副单可送），解锁／升关／扩建自动跟换；自己改过就保留你的选择。",
  menuSlotDone: (n) => `菜单扩到 ${n} 格`,
  menuSushiSec: "寿司",
  menuDrinkSec: "饮料",
  menuSideSec: "小菜",
  menuOnTag: "上架中",
  stageServeLine: (have, need) => `①服务客人 ${have}/${need} 位`,
  stageSideLabel: "本关小任务（不挡升关）",
  stageSideDone: (amt) => `本关小任务完成 +${amt} 金币`,
  autoMergeRule: "自动拼盘节制：留够等该级客人的份数、富余 2 贯才合；没人等该级时同级 3 贯合 2 留 1 卖；刚出餐满 3 秒即可合。可经未上架中间等级，上限菜单最高级。",
  spawnNoCoins: (short) => `钱不够买食材，还差 ${short} 才能出餐`,
  spawnCostNote: "出餐只出菜单最低等级（基础菜），食材费是售价 35%；高级菜靠合成。出餐暴击不跳级：多一份基础菜，带上满了改给金币。",
  stageUpFee: (cost) => `②升关费用 ${cost}：服务达标后付费才升关，还差多少会显示，钱不够留在本关继续赚`,
  recStageUp: (next, cost) => `服务达标！花 ${cost} 升到第 ${next} 关`,
  recStageSave: (short) => `服务达标！再赚 ${short} 就能付升关费`,
  recUnlockDish: (name, cost) => `去图鉴花 ${cost} 解锁 ${name}，就能拼盘了`,
  waiterIdle: "第 10 关开启扩建，扩建 Lv2 开茶水间后在这里雇服务员并行送餐",
  addonLocked: "饮料小菜要扩建后开放：饮料 Lv2、小菜 Lv3（扩建第 10 关开启）",
  sideDexTitle: (n) => `小菜图鉴 ${n}/12`,
  dishPrice: (lv, price) => `Lv.${lv}・售价 ${price}`,
  dishMade: (n) => `・做出 ${n} 份`,
  branchTitle: "分店与输送带",
  gateTypeTitle: "选一种站点",
  achievementsTitle: "成就",
  tierPrice: (tier, price) => `Tier ${tier}・售价 ${price}`,
  madeCount: (n) => `・做出 ${n} 贯`,
  setBonus: (pct, active) => `收益 +${pct}%${active ? " 已生效" : ""}`,
  fullCollection: "全图鉴收集",
  branchDesc: "开新分店是重新挑战：金币、站点、寿司与连击重算，保留图鉴、成就、已开分店与外观，获得声望星使全店收益永久 x1.6。",
  current: "营业中",
  switchTo: "切换",
  openShop: (cost) => `开店 ${cost}`,
  locked: "未解锁",
  branchAriaCurrent: (name) => `${name} 营业中`,
  branchAriaSwitch: (name) => `切换到${name}`,
  branchAriaBuy: (name, cost) => `开${name}，花 ${cost} 金币`,
  branchAriaLocked: (name) => `${name} 尚未解锁`,
  gateTypeDesc: "每种站点效果不同，放的位置也有差：急行站放客人前、冷藏站放长路段、主厨站放寿司密集处、茶水站顾客人耐心。",
  fig8Note: "8 字型中央交会点每圈触发两次。",
  chooseGateAria: (rec, name, cost) => `${rec}选择${name}，花 ${cost} 金币`,
  centerNote: "（交会点：每圈触发两次）",
  upgradeGateBtn: (lv, cost) => `升级 Lv.${lv} → ${lv + 1}（${cost} 金币）`,
  upgradeGateAria: (lv, cost) => `强化这个站点到等级 ${lv}，花 ${cost} 金币`,
  convertTitle: (cost) => `改成别种站点（等级保留，${cost} 金币）`,
  convertAria: (name) => `改成${name}`,
  removeGateBtn: "拆除站点（退回部分金币）",
  gateAria: (name, lv, center) => `${name} 等级 ${lv}${center ? "（交会点，每圈触发两次）" : ""}，点开看详情`,
  emptySlotAria: "空位，点此设站点",
  emptyCenterAria: "交会点空位，每圈触发两次，点此设站点",
  branchRecAria: (rec) => `分店（推荐：${rec}）`,
  helpParas: [
    "客人坐在输送带旁，头上是想吃的寿司。寿司转到他面前就会被吃掉，赚一大笔；连续满足客人有连击加成，等太久客人会走掉、连击减半。点到带上没有的寿司，客人会多等一阵子让你现做。点客人头上的餐点泡泡，可以看这贯的合成路径和还差多少材料。",
    "猫客人给小费，VIP 点高级寿司、付双倍多，但耐心最短。",
    "画面上方的「下一步」会依客人点餐和带上状况，指出现在最值得按的按钮（发光的那个）。四个按钮回本速度接近：出餐补货、拼盘升级拉高售价、增设站点多触发点、强化站点效果变强。",
    "站点有五种：收银、急行、冷藏、主厨、茶水。茶水站奉茶回复等候客人的耐心。寿司绕圈会慢慢不新鲜、售价跟着掉，快不新鲜时会先提醒你。餐放太久也不会被撤下回收，只会越来越不新鲜、售价变低；前期分店掉得很慢，越后面的分店掉越快，冷藏站和急行站就越重要（寿司够新鲜时，冷藏站还会带来小费）。",
    "两贯同级拼成更高级，解锁图鉴与套装加成。存够钱开分店，输送带形状会变，8 字型的交会点放站点每圈触发两次。",
    "离线也会营业，下次打开领收益。进度自动存档。",
  ],
  statServed: "已服务客人",
  statCombo: "最佳连击",
  statEarned: "累计赚取",
  incomeBoardTitle: "收入榜",
  incomeBoardSub: (n) => `本局收入 ${n}`,
  incomeBoardIntro: "这是这台设备的本机记录，不是全服排行榜。开新店时，旧店的本局总收入会入榜；当前进行中的一局实时列入排名。",
  incomeBoardCurrent: "本局",
  incomeBoardEmpty: "还没有入榜记录。开新店后，旧店记录会出现在这里；本局收入会实时排名。",
  incomeWeekTitle: "本周收入",
  incomeWeekNote: "每周一重置：只算本周（周一起）赚到的收入，退游期间与旧记录不会灌进本周。",
  incomeHistoryTitle: "历次记录",
  hideRank: "隐藏我的店铺信息",
  hideRankDesc: "开启后收入榜不显示你的店名、本周收入与本局记录，像微信步数一样自己选要不要公开。默认关闭（公开）。",
  hideRankNote: "已隐藏我的店铺信息：榜上不显示你的店名与收入。关掉隐藏才会重新显示。",
  resetBtn: "清除所有记录，重新开始",
  resetConfirm: "金币关卡图鉴装备全清，无法恢复，确认清除？",
  resetAria: "重新开店",
  resetConfirmAria: "确认重新开店，清除所有进度",
  achIntro: "达成里程碑可以领金币奖励，进度会一直累积。",
  achClaim: "领取",
  achClaimed: "已领取",
  achReward: (n) => `奖励 ${n} 金币`,
  achToast: (name, n) => `成就「${name}」完成，+${n} 金币`,
  orderAria: (who, name) => `${who}点了${name}，点开看合成路径`,
  pathTitle: (name) => `${name}・合成路径`,
  pathWho: (who, name) => `${who}想吃${name}`,
  pathOnBelt: "带上已经有了，等它转到客人面前就会被吃掉。",
  pathEating: "客人正在吃这贯了！",
  pathCanMerge: (from, to) => `现在就能拼：两贯${from} → ${to}，照下面顺序一路拼上去。`,
  pathNeedAdd: (n, name) => `材料还差 ${n} 贯${name}的份量，先出餐补货再拼。`,
  pathChainNote: "两贯同级拼成一贯上一级，一路拼到目标；主厨站经过时也会自动帮忙拼。",
  pathNeedHave: (need, have) => `需要 ${need} 贯・带上有 ${have}`,
  pathMergeStep: (cost) => `两贯拼成一贯・拼一次 ${cost} 金币`,
  pathTargetBadge: "目标",
  pathEquiv: (have, need, name) => `材料进度 ${have}/${need}（换算成${name}的份量）`,
  pathEstCost: (cost) => `预估还要花约 ${cost} 金币（出餐＋拼盘）`,
  pathTier1Note: "基础菜是菜单最低等级；出餐只出基础菜，高级菜靠两两合成往上叠（可经未上架中间等级）。",
  pathMergeOther: (from, to) => `可拼${from}→${to}，与目标无关`,
  dailyBtn: "每日任务",
  guestsBtn: "客人故事",
  eventBtn: "季节活动",
  shopBtn: "商店与装潢",
  dailyTitle: "每日任务",
  tasksTitle: "任务",
  dailyIntro: "每天三个任务，午夜重置。全部领完再送一张加速券。",
  dailyReward: (n) => `奖励 ${n} 金币`,
  dailyClaim: "领取",
  dailyClaimed: "已领取",
  dailyAllBonus: "今日任务全完成，送加速券 x1！",
  rushTitle: (name) => `限时急单：${name}`,
  rushDesc: (sec, reward) => `在 ${sec} 秒内让客人吃到，额外奖励 ${reward} 金币`,
  rushDone: (n) => `急单完成 +${n}`,
  rushExpired: "急单超时了",
  rushAria: (name) => `限时急单 ${name}，点开看合成路径`,
  whoCritic: "美食评论家",
  whoRegular: "熟客",
  guestTitle: "客人故事",
  guestIntro: "稀有客人与熟客会偶尔来访，招待他们解锁故事，还有额外小费。",
  guestLocked: "尚未遇见",
  guestVisits: (n) => `来访 ${n} 次`,
  guestFavorite: (name) => `最爱：${name}`,
  guestFirst: (name) => `新客人故事：${name}`,
  eventTitle: "季节活动",
  eventNow: (name) => `本月活动：${name}`,
  eventTokens: (n) => `活动寿司币 ${n}`,
  eventTokenUnit: "寿司币",
  eventEndsNote: "活动每月轮替。服务客人获得活动寿司币，可在商店换限定外观。",
  eventGoShop: "去商店换外观",
  shopTitle: "商店与装潢",
  shopIntro: "外观只卖可爱、不卖强度：用金币与活动寿司币换老板、寿司、客人的造型与店面装潢，还能给店取自己的名字。",
  giftTitle: "每日店长礼包",
  giftDesc: (n) => `免费领 ${n} 金币，每天一次`,
  giftClaim: "免费领取",
  giftClaimedToday: "今天已领过",
  boostTitle: "加速券",
  boostDesc: "使用后 10 分钟全店收益 x2；也能让离线收益翻倍领取。",
  boostUse: (n) => `使用加速券（持有 ${n}）`,
  boostActive: (min) => `收益 x2 剩 ${min} 分钟`,
  boostBuy: (n) => `用 ${n} 寿司币换一张`,
  boostStarted: "加速开始！10 分钟收益 x2",
  tickets: (n) => `加速券 x${n}`,
  cosmeticTitle: "店面外观",
  slotBoss: "老板造型",
  slotSushi: "寿司风格",
  slotGuest: "客人风格",
  slotCat: "猫客人造型",
  slotDecor: "店面装潢",
  freeLabel: "免费",
  shopNameTitle: "店名",
  shopNameDesc: "取一个自己的店名，会显示在顶栏与老板的招牌上；点骰子随机换一个，之后也能再手动改；清空保存就回到预设店名。",
  shopNamePlaceholder: "输入店名（最多 12 字）",
  shopNameSave: "保存店名",
  shopNameSaved: "店名已更新",
  shopNameRandom: "随机店名",
  buyCoins: (n) => `${n} 金币`,
  buyTokens: (n) => `${n} 寿司币`,
  equip: "装备",
  equipped: "使用中",
  owned: "已拥有",
  prestigeStars: (n) => `声望 ★${n}`,
  prestigeDesc: "开新店重新挑战（完全自愿，不开也能继续把这间店做大）：金币、站点、带上寿司与连击重新算，从小店做起；图鉴、成就、已开分店、客人故事、外观、扩建和服务员都保留，并多 1 颗声望星，全店收益永久 x1.6。",
  prestigeResetList: "重置：金币、站点、寿司、连击",
  prestigeKeepList: "保留：图鉴、成就、分店、故事、外观、扩建、服务员",
  prestigeConfirm: (name, cost) => `确定开新店：${name}？花 ${cost} 金币，其余金币与站点重置`,
  prestigeConfirmShort: "确定开新店重新挑战",
  prestigeAgain: "声望传承（再开新店挑战）",
  prestigeAgainDesc: (cost) => `分店全开了。花 ${cost} 金币回到本店重新经营，再得 1 颗声望星，收益再 x1.6。`,
  prestigeFund: (n) => `开店基金 +${n}`,
  switchNote: "切换已开分店只是换输送带形状，不会重置。",
  wipeTitle: "已全部清掉，重新开始",
  wipeDesc: "旧存档已全部清除：金币、站点、寿司、图鉴、成就、已开分店、声望星、寿司币与外观都归零，只保留语言设置。从本店重新经营，开新分店时金币与站点会照开新店规则重算。",
  wipeOk: "知道了，开始经营",
  offlineDouble: (n) => `用加速券翻倍领 ${n}`,
  offlineNoTicket: "没有加速券（每日任务可获得）",
  tokenLabel: (n) => `活动寿司币 ${n}`,
  statPrestige: "声望星级",
  helpExtra: [
    "开新店重新挑战：金币、站点与带上寿司重算，保留图鉴、成就与已开分店，并获得声望星让全店收益永久 x1.6。分店全开后还能声望传承，回到本店再挑战一次。",
    "每日任务每天重置，限时急单会突然出现；美食评论家与熟客来访时招待好他们，能解锁客人故事与额外小费。",
    "季节活动每月轮替，服务客人赚活动寿司币，在商店换装潢、盘面与猫客人外观；加速券让 10 分钟收益 x2，也能翻倍领离线收益。",
  ],
  packTitle: "礼包与月卡",
  starterPack: "新手礼包",
  starterDesc: (n) => `一次领 ${n} 金币 + 加速券 x2（本版免费）`,
  starterClaim: "领取新手礼包",
  monthCard: "店长月卡",
  monthDesc: "启用后 30 天，每天可再领一份月卡金币。",
  monthBuy: (n) => `用 ${n} 寿司币启用月卡`,
  monthClaimDaily: (n) => `领今日月卡 ${n} 金币`,
  monthActive: (days) => `月卡生效中，剩 ${days} 天`,
  monthClaimedToday: "今日月卡已领",
  adTitle: "奖励广告",
  adDesc: (n) => `看完一段赞助短片，领 ${n} 金币（模拟广告，正式上架再接广告 SDK）`,
  adWatch: "看广告领奖励",
  adCooldown: (min) => `广告冷却中，约 ${min} 分钟后再来`,
  adWaiting: (sec) => `赞助短片播放中… ${sec} 秒`,
  adFreeTitle: "去广告",
  adFreeDesc: "买断后奖励广告免等待、直接领奖。",
  adFreeBuy: (n) => `${n} 金币买断去广告`,
  adFreeOwned: "已去广告，奖励直接领",
  specialBtn: "今日特餐",
  specialTitle: "今日特餐",
  specialIntro: "今日特餐从菜单已上架寿司里选（默认自动选低／中／高），客人更常点、售价 +40%。",
  specialNone: "尚未选特餐",
  specialSelected: (n: number) => `已选 ${n}/3`,
  specialFull: "特餐最多选 3 种，先取消一种",
  specialClear: "清除特餐",
  specialAuto: "自动特餐：菜单低／中／高各一道",
  specialTag: "特",
  specialAria: (name: string, selected: boolean) =>
    selected ? `${name}（今日特餐，点了取消）` : `${name}（点了设为今日特餐）`,
  specialChipAria: "今日特餐，点开选择",
  recSpecial: "还没选今日特餐，选 3 种主推寿司让客人更常点、卖更贵",
  goldAppear: "稀有金盘出现了！点它拿奖励",
  goldCaught: (n: string) => `金盘奖励 +${n}`,
  goldEaten: "金盘被客人吃掉了",
  goldGone: "金盘转走了，收银台补一半",
  goldAria: (name: string, sec: number) => `稀有金盘${name}，剩 ${sec} 秒，点了拿奖励`,
  helpNew: "茶水间、今日特餐与稀有金盘：内圈中央的茶水间是服务员的待命处，客人点饮料小菜，他们就端托盘送过去（扩建 Lv2 后在「轨道扩建」雇人）；每天选 3 种今日特餐，客人更常点、售价 +40%；输送带上偶尔会出现金光闪闪的稀有金盘，限时点到拿一大笔奖励，没点到可能被客人吃掉。",
  reviewsBtn: "客人点评墙",
  reviewsTitle: "客人点评墙",
  reviewsIntro: "客人吃完、或等太久离开后，会依等待、新鲜度、今日特餐与服务留下点评。评语能破任务、拿成就、升口碑等级、认证招牌菜，还能回复挽回低星；好评累积的口碑点数可以换奖励。",
  reviewsAvg: (avg: string, n: number) => `平均 ★${avg}・共 ${n} 则点评`,
  reviewsEmpty: "还没有点评。好好招待下一位客人，第一则点评很快就来。",
  reviewsEffect: (pct: string) => `口碑效果：全店收益 ${pct}%`,
  reviewsPatience: (pct: string) => `客人耐心 ${pct}%`,
  reviewAte: (name: string) => `吃了${name}`,
  reviewLeft: (name: string) => `等${name}等到离开`,
  reviewNew: (n: number) => `${n} 则新点评`,
  chatBtn: "聊天",
  chatTitle: (name: string) => `和${name}聊天`,
  chatAffinity: (n: number) => `好感度 ${n}/100`,
  chatLastAte: (name: string) => `上次吃了${name}`,
  chatRecommended: (name: string) => `你推荐过${name}`,
  chatTip: (n: string) => `小费 +${n}`,
  chatAffinityUp: (n: number) => `好感度 +${n}`,
  chatOrder: (name: string) => `专属订单：已入座点了${name}`,
  chatOrderFull: "座位满了，专属订单改成加倍小费",
  chatAgain: "再聊一次",
  chatBack: "回客人故事",
  chatLocked: "先招待他一次，混熟了再聊天",
  genBtn: "外观工坊",
  genTitle: "外观工坊",
  genIntro: "输入一句描述，用关键词解析与固定种子程序化生成外观：同一句永远同一款，换一句就换一款。预览免费，保存到「我的生成」才收费。",
  genPromptLabel: "描述你想要的外观",
  genPromptPlaceholder: "例如：樱花祭猫耳老板",
  genExamples: "试试这些",
  genExampleList: ["樱花祭猫耳老板", "深夜金色皇冠", "海洋波浪寿司", "星空派对客人", "抹茶蝴蝶结店面"],
  genPreview: "预览",
  genDetected: "解析结果",
  genNameLabel: "帮它取名字",
  genNamePlaceholder: "外观名称（最多 16 字）",
  genSaveTokens: (n: number) => `用 ${n} 寿司币保存并装备`,
  genSaveCoins: (n: string) => `用 ${n} 金币保存并装备`,
  genAlreadyOwned: "已在收藏里，直接装备",
  genSaved: (name: string) => `「${name}」已保存并装备`,
  genEquippedToast: (name: string) => `已装备「${name}」`,
  genCollection: "我的生成",
  genCollectionEmpty: "还没有生成的外观，输入一句描述试试。",
  genDelete: "删除",
  genDeleteConfirm: "确定删除？",
  genEquip: "装备",
  genEquipped: "使用中",
  genPromptEmpty: "先输入一句描述",
  genSlotHint: "先选部位；描述里写老板／寿司／客人／店面，也会自动判断。",
  genCount: (n: number) => `我的生成 ${n} 件`,
  genFull: "收藏满了，先删除一件再生成",
  helpSocial: "客人点评与熟客聊天：客人吃完或离开后会依等待、新鲜度、特餐与服务留下点评，平均星等影响收益与耐心（菜单「客人点评墙」）。在「客人故事」点熟客聊天，推荐特餐或他的最爱能提升好感度，拿到小费与专属订单，他还会记得你上次推荐什么。点评墙还能接评语任务、回复评语挽回低星、累积口碑点数换奖励；口碑等级越高收益与 VIP／评论家来访越多，掉星会降级。好评偶尔爆红，限时客流暴增收益加倍；被好评提多的寿司会认证招牌菜，售价与点餐率永久提升。",
  helpAtelier: "外观工坊：输入一句描述（例如「樱花祭猫耳老板」），用关键词与种子算法生成老板、寿司、客人或店面外观，同一句永远同一款。预览免费，保存到「我的生成」用寿司币或金币收费，装备后画面真的会变。",
  repLevelTitle: "口碑等级",
  repNext: (count, avg, name) => `下一级「${name}」：累计 ${count} 则・平均 ★${avg}`,
  repMaxLevel: "已是最高口碑等级，守住星等别掉下来",
  repVipCritic: (vip, critic) => `VIP 来访 +${vip}%・评论家来访 +${critic}%`,
  repPoints: (n) => `口碑点数 ${n}`,
  repPointsDesc: "好评累积口碑点数：五星 +3、四星 +2、三星 +1，评论家好评双倍。点数可换寿司币、加速券与外观工坊免费生成。",
  exchangeTokens: (pts, tok) => `${pts} 点换 ${tok} 寿司币`,
  exchangeBoost: (pts) => `${pts} 点换加速券`,
  exchangeGen: (pts) => `${pts} 点换免费生成`,
  pointsNotEnough: (n) => `口碑点数不足，需要 ${n} 点`,
  exchangeDoneTokens: (n) => `兑换成功，寿司币 +${n}`,
  exchangeDoneBoost: "兑换成功，加速券 +1",
  exchangeDoneGen: "兑换成功，外观工坊免费生成 +1",
  reviewQuestsTitle: "评语任务",
  questDailyTag: "每日",
  questStandingTag: "常驻",
  todayReviewStats: (n, avg, five) => `今日 ${n} 则・平均 ★${avg}・五星 ${five} 则`,
  questClaim: "领取",
  questClaimed: "已领取",
  questReward: (coins, tokens) =>
    tokens > 0 ? `奖励 ${coins} 金币 + ${tokens} 寿司币` : `奖励 ${coins} 金币`,
  questFailed: "今日已出现差评，明天再挑战",
  replyApology: "道歉补偿",
  replyThanks: "感谢回复",
  replyTea: "招待茶水",
  replyLeft: (n, max) => `今日还能回复 ${n}/${max} 则`,
  replyRescued: (stars) => `挽回成功，星等升到 ★${stars}`,
  replyTip: (n) => `客人小费 +${n}`,
  replyReturn: "客人决定再回来吃一次",
  replyFlat: "客人收到回复了",
  replyCost: (n) => `${n} 金币`,
  replyFree: "免费",
  viralChip: (sec, served, need) => `爆红中 ${sec}s・已服务 ${served}/${need}`,
  viralTitle: "评语爆红！",
  viralDesc: (sec, need) =>
    `一则好评爆红了：${sec} 秒内客流暴增、收益 x2，但客人耐心变短。服务满 ${need} 位且离开不超过 2 位拿大奖励，没撑住星等会下跌。`,
  viralStart: "评语爆红！客流暴增，收益 x2",
  viralWin: (coins, tokens) => `爆红撑过去了！奖励 ${coins} 金币 + ${tokens} 寿司币`,
  viralFail: "爆红没撑住，星等下跌了",
  viralBadge: "爆红",
  signatureTitle: "招牌菜认证",
  signatureTag: "招",
  signatureDesc: "某种寿司被四星以上好评提到够多次，就认证为招牌菜：售价 +8%、客人更常点，永久生效。",
  signatureProgress: (cur, need) => `好评提及 ${cur}/${need}`,
  signatureCertified: (name) => `${name} 认证为招牌菜！售价 +8%`,
  signatureNone: "还没有寿司接近认证，先累积好评。",
  signatureBadge: "招牌菜",
  genFreeSave: (n) => `用免费生成保存（剩 ${n} 次）`,
  genFreeHint: "口碑点数可以在点评墙换外观工坊免费生成次数。",
  recReviewQuest: "评语任务完成了，去点评墙领奖励",
  langTitle: "语言 / Language",
  guideTitle: "经营任务",
  guideClaim: (reward) => `领 ${reward}`,
  guideGo: "前往",
  guideReward: (reward) => `奖励 ${reward} 金币`,
  guideDoneAll: "经营任务全完成，继续冲关卡与口碑！",
  guideServe: (n) => `服务 ${n} 位客人`,
  guideMerge: "拼盘升级做出新食材",
  guideGates: (n) => `同时拥有 ${n} 个站点`,
  guideSpecial: "卖出 1 贯今日主推菜",
  guideTea: "设置 1 个茶水站",
  guideDex: (n) => `图鉴解锁 ${n} 种寿司`,
  guideStage: (n) => `打到第 ${n} 关`,
  guideExpand: "完成 1 次轨道扩建",
  guideAuto: "看广告开启自动出餐与自动拼盘",
  guideWaiter: "雇用 1 位服务员",
  guideReview: (n) => `收到 ${n} 则评语`,
  claimAll: (n) => `一键领取 ${n} 项`,
  claimAllTitle: "一键领取结果",
  claimAllEmpty: "目前没有可领的奖励",
  claimTotal: (coins, tokens, tickets) =>
    `合计 +${coins} 金币${tokens > 0 ? `・+${tokens} 寿司币` : ""}${tickets > 0 ? `・+${tickets} 加速券` : ""}`,
  buffTitle: (stage) => `第 ${stage} 关奖励：三选一增益`,
  buffDesc: "选一个本店永久增益（开新店重新挑战时重置，之后每 5 关再选）。不用付费、不用抽。",
  buffEarn: "收益 +8%",
  buffPatience: "客人耐心 +12%",
  buffFresh: "新鲜度衰减 -25%",
  buffCrit: "合成暴击率 +3%",
  buffTea: "茶水站效果 +30%",
  buffSpecial: "主推菜售价 +10%",
  buffCombo: "连击收益提高",
  buffAddon: "饮料小菜收益 +25%",
  buffOwned: (list) => `本店增益：${list}`,
  buffNone: "本店增益：尚无，完成第 5 关后三选一",
  buffNext: (n) => `再过 ${n} 关可再选增益`,
  buffPicked: (name) => `增益生效：${name}`,
  buffPending: (n) => `有 ${n} 次增益待选`,
  batchTitle: "批量操作",
  batchAdd: (n) => `出餐 x${n}`,
  batchMerge: (n) => `拼盘升级 x${n}`,
  batchUpgrade: (n) => `强化站点 x${n}`,
  batchTotal: (cost) => `总价 ${cost} 金币`,
  batchShort: (cost) => `金币不足，还差 ${cost}`,
  batchConfirm: "确认执行",
  batchConfirmLarge: "金额较大，再按一次确认",
  batchResult: (n, cost) => `完成 ${n} 次・花 ${cost} 金币`,
  batchNone: "目前没有可批量执行的项目",
  batchPreviewAdd: (n, cap) => `带上 ${n} → ${n + cap} 贯（每份食材费约售价 35%，总价为预估）`,
  batchPreviewMerge: (n) => `连续拼盘 ${n} 次（暴击照常）`,
  batchPreviewUpgrade: (name, from, to) => `${name} Lv.${from} → Lv.${to}`,
  autoChipAd: "自动・今日广告中",
  autoChipPaused: "自动・已暂停",
  autoChipPartialPaused: "自动・部分暂停",
  autoChipBuy: "自动・看广告开启",
  autoChipLocked: (n) => `自动・再服务 ${n} 位解锁`,
  saveRecovered: "主存档损坏，已用备份存档恢复进度",
  saveSettingsNote: "语言、声音、视角、低性能与本地数据存在这台设备，不跟着备份码走；备份码带游戏进度与轨道餐品上限设置。主存档损坏时会自动用备份槽恢复。",
  lowPerf: "低性能模式",
  lowPerfDesc: "减少粒子、浮字与动画，降低帧率省电。画面信息不变。",
  serveHatch: "出餐口",
  beltLimitTitle: "轨道餐品上限",
  beltLimitDesc: "轨道上最多同时放几份餐。调低不会拿掉已经在轨道上的餐，只是满了就先不能出餐。",
  beltStuckHint: "轨道满了又没钱出餐：先拼盘，或到菜单设置调高轨道餐品上限。",
  jankHint: "有点卡？打开低性能模式",
  analyticsTitle: "本地数据",
  analyticsDesc: "只记在这台装置（不上传）：首次出餐/合成/站点、关卡、广告、扩建与回流次数，方便调平衡。",
  analyticsExport: "导出 JSON",
  analyticsClear: "清除数据",
  analyticsClearArm: "再按一次清除",
  analyticsCleared: "本地数据已清除",
  analyticsStageMax: (n) => `最高关卡 ${n}`,
  analyticsOffline: (n) => `离线回来 ${n} 次`,
  analyticsEventNames: {
    first_add: "首次出餐", first_merge: "首次合成", first_gate: "首次增设站点",
    first_serve: "首次服务客人", stage_reached: "关卡到达", ad_click: "广告入口点击",
    ad_complete: "广告看完（模拟）", expand_buy: "扩建购买", auto_buy: "自动拼盘站购买",
    offline_return: "离线回来", claim_all: "一键领取", batch: "批量操作",
    buff_pick: "增益选择", guide_claim: "经营任务领取",
  },
  errorTitle: "画面出错了",
  errorDesc: "进度已存在这台装置上，重新载入通常就好，不会清掉存档。",
  errorReload: "重新载入",
  stageNextGoal: (label) => `下一关目标：${label}`,
  nextUnlock: (label) => `下一个解锁：${label}`,
  shareBtn: "分享店铺",
  shareText: (shop, stage, served) =>
    `我的「${shop}」打到第 ${stage} 关、服务 ${served} 位客人了，来玩寿司叠叠叠！`,
  shareDone: "已分享/复制",
  simNote: "目前是游戏内模拟版：礼包、月卡与广告都用游戏货币运作，不收真钱。",
};

const STR_EN: Strings = {
  shop: "Sushi Stack Stack Stack",
  menuBtn: "Menu",
  soundTitle: "Sound & Music",
  musicLabel: "Background music",
  trackLabel: "Track",
  trackJazz: "Late-night jazz piano",
  trackWa: "Japanese guitar",
  trackLight: "Breezy tune",
  trackFestival: "Matsuri Festival",
  trackFestivalDesc: "Taiko drums, shinobue flute and shamisen — lively",
  trackJazzbar: "Late-Night Jazz Bar",
  trackJazzbarDesc: "Piano, upright bass and brushes",
  trackHealing: "Healing Piano",
  trackHealingDesc: "Slow piano with strings — the quietest",
  trackUkulele: "Sunny Ukulele Shop",
  trackUkuleleDesc: "Ukulele strums and a whistled tune",
  trackKomachiA: "Sushi Komachi A (default)",
  trackKomachiADesc: "New BGM version A",
  trackKomachiB: "Sushi Komachi B",
  trackKomachiBDesc: "New BGM version B",
  trackOldTag: "old",
  auditionLabel: "Preview",
  auditionStop: "Stop",
  useThisLabel: "Use this",
  auditionHint: "Tap Preview to listen first, then Use this to keep it. Music and effects are chosen and remembered separately.",
  sfxPackLabel: "Sound style",
  packWood: "Wood & Ceramic",
  packWoodDesc: "Warm wood and ceramic plates (refined)",
  packKomachi: "Sushi Komachi SFX (default)",
  packKomachiDesc: "9 new sounds: serve, merge, coins and more",
  packBell: "Bell & Glass",
  packBellDesc: "Bright little bells and glass taps",
  packBubble: "Water Drops",
  packBubbleDesc: "Soft droplets and bubbles",
  packClassic: "Classic sounds",
  packClassicDesc: "The previous warm sound set",
  creditsTitle: "Asset credits",
  creditsIntro: "Music and sounds are original procedural performances for this game (taiko, shinobue, piano, ukulele and effects synthesized live) with no third-party audio; effect images use CC0 assets. Thanks to their authors.",
  creditsMusic: "Music",
  creditsSfx: "Sounds & effects",
  creditsSub: "Original music · CC0 effects",
  creditsMusicLine: "\"Matsuri Festival\" \"Late-Night Jazz Bar\" \"Healing Piano\" \"Sunny Ukulele Shop\" plus three older tracks — original compositions for this game, synthesized live",
  creditsSfxLine: "Sounds — original synthesis for this game (wood & ceramic, bell & glass, water drops, and the classic set)",
  creditsFxLine: "Kenney — Particle Pack (effect images)",
  spawnRare: (name) => `Rare catch! ${name}`,
  spawnCrit: (name) => `Serve crit! ${name}`,
  spawnFee: (fee) => `Ingredient fee -${fee}`,
  buyTitle: "Buy ingredients",
  buyIntro: "The dex only stocks your menu\u2019s lowest tier (the base dish); higher dishes come from merging. Drinks and sides are waiter-delivered; the dex is view-only for them.",
  buyBtn: (cost) => `Buy ${cost}`,
  mergeCrit: (name) => `Crit merge! ${name}`,
  pathAltNote: "Alternative: serving only makes your menu\u2019s lowest tier ({base}); higher dishes come from merging pairs upward (through unlisted tiers, capped at your menu top).",
  autoTitle: "Automation",
  autoIntro: "Auto-serve and auto-merge are both ad-only: after serving 60 guests, watch one ad a day for all-day auto-serve (every 1.2s) and auto-merge (about every 3.2s) — neither has a station to buy; the bottom-left button controls only auto-serve and the bottom-right only auto-merge — tap either to pause it, tap again to resume, independently. Pausing just holds it: today's ad pass is kept and no new ad is needed. Serving stops at the belt limit, and auto-merge waits when there is nothing to merge. Costs still apply. Auto-merge is restrained: it keeps enough plates for guests waiting on that tier and merges only a surplus pair; with nobody waiting on a tier it merges 2 of 3 and keeps 1 to sell; fresh plates can merge after 3s. Auto-serve always fills uncovered guest demand first, and stops when demand is covered or the belt is crowded, so ingredient money is not wasted.",
  autoLocked: (n) => `Locked: serve ${n} more guests`,
  autoSpawn: "Auto-serve",
  autoMerge: "Auto-merge",
  autoAdRunning: "Ad auto on",
  autoAdPaused: "Paused",
  autoAdPausedSub: "Tap to resume · no new ad",
  autoAdPauseBtn: "Tap to pause",
  autoAdResumeBtn: "Tap to resume",
  autoPausedToast: (name) => `${name} paused — today's ad pass is kept, tap to resume with no new ad`,
  autoResumedToast: (name) => `${name} resumed`,
  autoAdExplain: "Ad automation on: auto-serve and auto-merge run all day today",
  autoAdBtn: "One ad a day: all-day automation",
  autoSpawnAdBtn: "Watch an ad for auto-serve",
  autoSpawnAdSub: (sec) => `All day today · every ${sec}s`,
  autoSpawnAdOnSub: (sec) => `Every ${sec}s · tap to pause`,
  autoSpawnRefund: (coins) => `Auto-serve is now ad-only; your old auto-serve station was fully refunded: ${coins} coins`,
  autoMergeAdBtn: "Watch an ad for auto-merge",
  autoMergeRefund: (coins) => `Auto-merge is now ad-only; your old auto-merge station was fully refunded: ${coins} coins`,
  autoAdLeft: (min, sec) => `Ad automation ${min}:${String(sec).padStart(2, "0")}`,
  autoAdDaily: (n) => `${n} ad automation uses left today`,
  autoUnlockedToast: "Automation unlocked! Watch an ad for all-day auto-serve and auto-merge",
  autoNoCoins: "Not enough coins — automation paused",
  autoPopup: "Auto",
  helpAuto: "Auto-serve only restocks your menu\u2019s lowest tier when demand is unmet; auto-merge only merges surplus pairs (keeps enough for guests waiting on that tier; with nobody waiting it merges 2 of 3 and keeps 1; fresh plates can merge after 3s), capped at your menu top.",
  expandTitle: "Belt expansion",
  expandIntro: "One belt, one screen, simple fun: expansion adds no new pages — every upgrade happens on the belt. Wider belt and seats, drink delivery, side delivery, seats beside the belt, decor upgrades, flagship decor. Drinks and sides are real dishes: guests order them, waiters deliver them (never on the belt, no merging), and they enter the dex. Expansion and waiters are kept after prestige.",
  expandStage: (lv) => `Expansion ${lv}/6`,
  expandNext: (name, cost) => `Next: ${name} · ${cost} coins`,
  expandBuy: (cost) => `Expand ${cost}`,
  expandMax: "Fully expanded",
  expandNeed: (n) => `${n} more coins needed`,
  expandNames: ["Wider belt & seats: belt widens, more guests can wait at once (up to 6)", "Tea room expansion: opens drinks; hire waiters to deliver side orders, earnings boost", "Side counter expansion: opens sides; bigger drink/side prep area, earnings boost", "Seats beside the belt: more VIPs/critics", "Belt decor upgrade: merge crit chance 12% → 18%", "Flagship decor: whole belt upgraded (+15% earnings)"],
  waiterTitle: "Waiters",
  waiterDesc: (n, lv, sec) => `${n}/5 waiters · Lv.${lv}: Waiters carry drinks and sides from the tea room to guests in parallel, one order each — more waiters, more simultaneous deliveries. Upgrades walk faster; a round trip takes about ${sec}s.`,
  waiterHire: (cost) => `Hire waiter ${cost}`,
  waiterUpgrade: (cost) => `Waiter upgrade ${cost}`,
  teaRoom: "Tea Room",
  staffConverted: (n, coins) => `Old staff converted: +${n} waiters and ${coins} coins refunded`,
  addonPopup: (name, amt) => `${name} +${amt}`,
  expandDone: (name) => `Expansion complete: ${name}`,
  helpExpand: "Belt expansion: one belt, one screen — wider belt and seats, drink delivery, side delivery, seats beside the belt, decor upgrades, flagship decor. Drinks and sides are real dishes that guests order and waiters deliver — never on the belt, no merging — and they enter the dex. The tea room sits in the middle of the belt: waiters carry drinks and sides from there to guests, several at once, one order each. With no waiters, guests simply do not order drinks or sides yet, so nothing gets stuck. Expansion and waiters are kept after prestige.",
  stageTitle: "Stages",
  stageLevel: (n) => `Stage ${n}/50`,
  stageCapDone: (amt) => `Stage 50 clear! Phase 1 complete — later stages open in the next version. Keep earning and collecting +${amt} coins`,
  stageGoalServe: (n) => `Serve ${n} guests`,
  stageGoalEarn: (n) => `Earn ${n} coins`,
  stageGoalAddon: (n) => `Sell ${n} drinks/sides`,
  stageGoalFive: (n) => `Get ${n} five-star reviews`,
  stageGoalMerge: (n, tier) => `Make ${n} tier-${tier}+ sushi`,
  stageReward: (n) => `Reward ${n} coins`,
  stageDone: (n: number, amt: string, tier: number, name: string) => `Stage ${n} clear! +${amt} coins; base dish is tier ${tier} ${name}`,
  stageIntro: "Two conditions to stage up: serve enough guests and pay the fee. Then a popup offers the next dish to unlock (development fee, your choice). Guests only order listed, unlocked menu dishes — stages no longer limit order tiers.",
  sfxLabel: "Sound effects",
  volumeLabel: "Volume",
  soundOn: "On",
  soundOff: "Off",
  muteLabel: "Mute",
  unmuteLabel: "Unmute",
  soundDesc: "Starts after your first tap. Your settings are remembered.",
  saveTitle: "Save backup",
  saveDesc: "Progress is also kept on this device. Use a backup code to move it to another device or the web version.",
  exportBtn: "Create backup code",
  copyBtn: "Copy",
  copiedToast: "Backup code copied",
  copyFail: "Copy failed — select all and copy manually",
  importBtn: "Import backup code",
  importArm: "Overwrite current progress? Tap import again",
  importDone: "Progress imported",
  importInvalid: "Invalid backup code",
  saveCodePlaceholder: "Paste your backup code here",
  loading: "Sushi Stack Stack Stack is getting ready…",
  coinLabel: (n) => `${n} coins`,
  coinSymbol: "$",
  combo: (n, m) => `Combo x${n} (earnings x${m})`,
  collectionBtn: (n) => `Dex ${n}/99`,
  branchBtn: "Shops",

  langBtn: "Language",
  langTitle: "Language / 語言",
  langDesc: "Choose the interface language. Your progress is unaffected.",
  achievementsBtn: (n, total) => `Goals ${n}/${total}`,
  income: (m) => `Earnings x${m}`,
  served: (n) => `${n} guests served`,
  saved: "Saved",
  saveFailed: "Save failed",
  saveLoadFail: "Couldn't load your save, starting a new shop",
  branchProgress: (cost, name, coins) => `Save ${cost} to open ${name} (now ${coins})`,
  allBranches: "All shops open — chase the dex and combos",
  nextStep: "Next",
  shortBy: (n) => ` (${n} coins short)`,
  earlyHint: "The bubble shows what each guest wants. When it reaches them, they eat it and pay big; stations pay as plates pass, too.",
  placing: (name, cost) => `Tap an empty slot to place ${name} (${cost} coins)`,
  cancel: "Cancel",
  cancelPlacingAria: "Cancel placing station",
  recommended: "Pick",
  recPrefix: "Recommended: ",
  navLabel: "Shop actions",
  addTitle: "Serve",
  addIcon: "+",
  addSub: (name, n, max) => `${name} ${n}/${max}`,
  addAria: (rec, cost, n) => `${rec}Serve a plate for ${cost} coins, ${n} on the belt`,
  mergeTitle: "Merge up",
  mergeIcon: "⇪",
  mergeSub: (from, to) => `${from}→${to}`,
  mergeNone: "No pair to merge",
  mergeAria: (rec, from, to, cost) => `${rec}Merge two ${from} into ${to} for ${cost} coins`,
  mergeNoneAria: "Merge up, no same-tier pair right now",
  gateTitle: "Add station",
  gateIcon: "✦",
  gateSub: (n) => `${n}/8 · 5 types`,
  gateSubRec: (n, name) => `${n}/8 · try ${name}`,
  addGateAria: (rec, cost) => `${rec}Add a station for ${cost} coins: Cashier, Express, Chiller, Chef or Tea House`,
  upgradeTitle: "Upgrade",
  upgradeIcon: "⬆",
  upgradeSub: (name, lv) => `${name} Lv.${lv}→${lv + 1}`,
  upgradeNone: "No station yet",
  upgradeAria: (rec, name, lv, cost) => `${rec}Upgrade ${name} to level ${lv} for ${cost} coins`,
  upgradeNoneAria: "Upgrade station, none yet",
  beltFull: "The belt is full — merge, wait for guests to eat, or raise the belt plate limit in the menu",
  notEnough: (cost) => `Not enough coins, need ${cost}`,
  noPair: "No two same-tier plates to merge",
  gateFull: "All station slots are full",
  noGateUpgrade: "No station to upgrade yet",
  converted: (name) => `Changed to ${name} (level kept)`,
  removed: (refund) => `Removed, refunded ${refund} coins`,
  switched: (name) => `Switched to ${name}`,
  opened: (name) => `${name} is open! Earnings permanently up`,
  needPrev: "Open the previous shop first",
  resetDone: "New shop, fresh start!",
  placeHint: (name) => `Tap an empty slot on the belt to place ${name}`,
  gateDone: (name) => `${name} ready`,
  tierBang: (name) => `${name}!`,
  comboEnd: (n) => `Combo x${n} ended`,
  chefRestock: "Chef restocked",
  waited: "Waited too long…",
  waitedCombo: "Waited too long… combo halved",
  rush: (mult, sec) => `Boost x${mult} · ${sec}s`,
  freshTip: (n) => `Fresh tip +${n}`,
  keepFresh: (n) => `Freshness +${n}`,
  teaServed: (sec) => `Mood +${sec}s`,
  teaTip: (n) => `Tea tip +${n}`,
  gateNow: (lv) => `Now Lv.${lv}`,
  gateNext: (lv) => `Next Lv.${lv}`,
  gateMaxed: "Max level — the effect above is final",
  recTeaGate: "Guests are running out of patience — add a Tea House",
  mergedTo: (name, pct) => (pct === undefined ? `Merged into ${name}!` : `Merged into ${name}! ${pct}%`),
  mergePartner: "Merged",
  needWaiterHint: "No waiter yet — no drink/side orders. Tap the tea room to hire",
  needAddonHint: "No drink/side on the menu yet — guests won\u2019t order them and waiters have nothing to deliver. Tap to list some",
  dishWaiterOnly: "Waiter delivery only · never on the belt",
  legacyDishRefund: (n, coins) => `Cleared ${n} old drink/side plates, refunded ${coins} coins of ingredient cost`,
  menuDelisted: (name) => `${name} unlisted: guests stop ordering it; plates on the belt keep riding and are never recycled`,
  tipSuffix: " tip",
  unlock: (name) => `Dex unlocked: ${name}!`,
  staleSoon: (name) => `${name} is going stale`,
  discardTitle: "Throw it in the trash?",
  discardBody: (name, tier, fresh) => `${name} (tier ${tier}) is down to ${fresh}% freshness. Discarding removes it from the belt and frees space, with no coin refund. Cancel to keep it — it can still sell or merge.`,
  discardConfirm: "Discard it",
  discardCancel: "Keep it",
  discardFresh: "This plate is still fresh — no need to trash it",
  discardHint: "Going stale — tap again to trash it",
  discardTapHint: "Double-tap to trash",
  discardDone: (name) => `Trashed the stale ${name} (no refund)`,
  discardAria: (name, fresh) => `${name}, ${fresh}% fresh, double-tap to trash`,
  eating: "Yum!",
  whoVip: "The VIP",
  whoCat: "The cat guest",
  whoGuest: "A guest",
  recBranch: (name) => `You can prestige into ${name}: coins and stations reset for a permanent x1.6 star`,
  recWaitMerge: (who, name) => `${who} wants ${name} — merge one for them`,
  recWaitAdd: (who, name) => `${who} wants ${name} — serve one onto the belt`,
  recWaitMergeUp: (who, name) => `${who} wants ${name} — start merging upward`,
  recWaitAddMat: (who, name) => `${who} wants ${name} — serve Tamago as merge material`,
  recUnlock: (from, to) => `Merge two ${from} into ${to} to unlock the dex`,
  recLowBelt: (n) => `Only ${n} plates on the belt — serve more`,
  recFreshGate: "Plates are going stale — add a Chiller to protect prices",
  recDup: (name, n, to) => `${n} ${name} plates — merge into ${to} for a higher price`,
  recGate: (n, name) => `Add station #${n} — try ${name}`,
  recGateSave: (n) => `Earn ${n} more to add a station; pick its type now`,
  recUpgrade: (name, lv) => `Upgrade ${name} to Lv.${lv} for an instant boost`,
  recGateMore: (name) => `Add another station — you have no ${name} yet`,
  recMergeValue: (to, from) => `Merge into ${to}; one sells for more than two ${from}`,
  recSaveBranch: (name) => `Almost enough for ${name} — hold off spending`,
  recAdd: "Serve a plate to liven up the belt",
  recWait: "Let guests eat and earn; the next step is coming",
  offlineTitle: "Welcome back!",
  offlineDesc: "While you were away, the shop kept serving and earned",
  coinsUnit: (n) => `${n} coins`,
  claim: "Claim",
  claimAria: "Claim offline earnings",
  closePanel: "Close panel",
  collectionTitle: (n) => `Sushi Dex ${n}/99`,
  drinkDexTitle: (n) => `Drink Dex ${n}/12`,
  unlockIntro: "Unlock higher dishes one by one with coins (in order, up to stage+7), then choose what to list. Guests only order listed, unlocked dishes. Staging up also pops up the next unlock offer.",
  unlockBtn: (cost) => `Unlock ${cost}`,
  unlockFirst: (name) => `Unlock ${name} in the dex first`,
  unlockSequential: "Unlock in order — unlock the previous tier first",
  unlockStageCap: (n) => `Unlock up to stage+7 only (tier ${n}) — clear more stages first`,
  unlockDone: (name, tier) => `Unlocked ${name} Lv.${tier}!`,
  buyBaseOnly: (name: string) => `The dex only stocks the base dish ${name}; merge for higher dishes`,
  buyMergeOnly: "Merge only",
  stageUnlockTitle: (level: number) => `Stage ${level} reached!`,
  stageUnlockBody: (name: string, tier: number, cost: string) => `Upgrade to a higher dish: ${name} (Lv.${tier}) costs ${cost} coins in development fees. Unlock it?`,
  stageUnlockHint: "After unlocking, you choose whether to list it; the auto menu follows automatically.",
  stageUnlockShort: (short: string) => `You are ${short} coins short — earn a bit more first`,
  stageUnlockYes: (cost: string) => `Yes · Unlock (${cost})`,
  stageUnlockNo: "No · Later",
  stageUnlockLater: (name: string) => `OK — unlock ${name} yourself later in the dex`,
  stageUpBtn: (next, cost) => `Stage ${next} · ${cost}`,
  stageUpShort: (short) => `${short} more to level up`,
  menuListBtn: "Menu",
  menuIntro: "Your menu starts with 3 slots; buy up to 12 with coins. Guests only order listed, unlocked sushi — more low tiers, fewer high ones, but the top tier still gets orders. Specials, rush orders, regulars and second dishes all follow the menu. Serving only makes the lowest tier; merging may pass through unlisted tiers up to your menu top. Drinks and sides take slots too, are ordered only when listed, and are waiter-delivered.",
  menuSlots: (x, y) => `Listed ${x}/${y} slots`,
  menuBuySlot: (cost) => `Buy a slot ${cost}`,
  menuSlotMax: "Menu full (12 slots)",
  menuOneClick: "One-tap listing: fill slots with your highest unlocked dishes (back to auto menu; follows future unlocks/stage-ups)",
  menuOneClickDone: "Listed your highest dishes; auto menu will keep following",
  menuAutoNote: "Default listing: follows stage-ups and new unlocks",
  menuCustomNote: "Custom listing: kept across stage-ups",
  menuFull: (n) => `Menu slots full (${n}) — unlist something or buy a slot`,
  menuLastSushi: "Your last listed sushi must stay, or guests have nothing to order",
  menuMergeFirst: (name: string) => `${name} is not listed yet — list it to raise the merge cap`,
  menuSpecialFirst: (name) => `Specials must be listed dishes — list ${name} first`,
  menuKeepHint: "An untouched menu auto-lists your highest unlocked sushi, with drinks/sides taking priority slots once open (so waiters have orders to deliver), following unlocks/stage-ups/expansion. Once you customize it, your choices are kept.",
  menuSlotDone: (n) => `Menu expanded to ${n} slots`,
  menuSushiSec: "Sushi",
  menuDrinkSec: "Drinks",
  menuSideSec: "Sides",
  menuOnTag: "Listed",
  stageServeLine: (have, need) => `1) Serve guests ${have}/${need}`,
  stageSideLabel: "Stage side quest (does not block stage-up)",
  stageSideDone: (amt) => `Side quest done +${amt} coins`,
  autoMergeRule: "Auto-merge restraint: keeps enough plates for guests waiting on that tier and merges only a surplus pair; with nobody waiting on a tier it merges 2 of 3 and keeps 1 to sell, or a pair right away when higher-tier guest demand is unmet; fresh plates can merge after 3s. Through unlisted tiers, capped at your menu top.",
  spawnNoCoins: (short) => `Not enough for ingredients — ${short} more to serve`,
  spawnCostNote: "Serving only makes your menu\u2019s lowest tier (the base dish); ingredients cost 35% of its price. Higher dishes come from merging. Serve crits never jump tiers: one extra base dish, or coins if the belt is full.",
  stageUpFee: (cost) => `2) Stage-up fee ${cost}: pay after serving enough guests; shortfall is shown, stay and keep earning if short`,
  recStageUp: (next, cost) => `Guests served! Pay ${cost} to reach stage ${next}`,
  recStageSave: (short) => `Guests served! Earn ${short} more for the stage-up fee`,
  recUnlockDish: (name, cost) => `Unlock ${name} for ${cost} in the dex to merge up`,
  waiterIdle: "Expansion opens at stage 10; after expansion Lv2 opens the tea room, hire waiters here to deliver in parallel",
  addonLocked: "Drinks and sides open with expansion: drinks Lv2, sides Lv3 (expansion opens at stage 10)",
  sideDexTitle: (n) => `Side Dex ${n}/12`,
  dishPrice: (lv, price) => `Lv.${lv} · sells for ${price}`,
  dishMade: (n) => ` · made ${n}`,
  branchTitle: "Shops & Belts",
  gateTypeTitle: "Choose a station",
  helpTitle: "Game Guide",
  helpBtn: "Game Guide",
  helpMenuSub: "Every system explained, start to finish",
  helpIntro: "Welcome to Sushi Stack Stack Stack! You run a late-night conveyor-belt sushi shop: put sushi on the belt, serve what guests order, and earn coins to grow the shop. Read this guide in order to learn every button and system, or jump to the part you need.",
  helpClose: "Close guide",
  helpSections: [
    ["The goal: how you earn", "Guests sit by the belt with the sushi they want in a bubble overhead and a patience bar below it. When that plate reaches them, they eat it and pay a lot; serving guests in a row builds a combo that raises earnings. Plates also earn coins or effects each time they pass a station. If patience runs out, the guest leaves and your combo is halved, so make what guests are waiting for first. When several guests order the same dish, belt plates are reserved by mood for the guest whose mood bar is lowest (the bar changes color below half), so newcomers at full mood queue behind and cannot snatch it; once they eat or leave, the next guest in line gets it. Plates slowly go stale as they loop and their price drops; the game warns you before that happens. Guests only order listed, unlocked menu sushi — more low tiers, fewer high ones, but the top tier still gets orders (never all the same tier). Tier 4+ unlock with coins one by one; then you choose what to list (e.g. tiers 2-4 now, 10-15 later). When a plate drops below 65% freshness, a finger hint appears beside the stalest plate and follows it — double-tap that plate to trash it."],
    ["The four action buttons", "Serve: spend coins to put a plate on the belt — always your menu\u2019s lowest tier (the base dish), never a high tier directly; serve crits never jump tiers, they add an extra base dish (or coins if the belt is full). Merge: combine two same-tier plates into one higher tier, with a 12% crit chance to jump two tiers, through unlisted tiers up to your menu top. The dex only stocks the base dish; higher dishes come from merging. Add Station: place a new station on an empty slot inside the belt. Upgrade Station: level up a station to strengthen its effect. Later you can batch ×10 to do ten at once; large amounts ask for confirmation first, so you won't overspend by accident."],
    ["Tap a guest bubble for the merge path", "Not sure how to make what a guest ordered? Tap the dish bubble over their head to see the full merge path from your menu\u2019s lowest tier to the target, how much material is still missing, and the estimated cost — you can serve or merge right from there. Cat guests leave tips, VIPs order premium sushi and pay more but have the shortest patience, and food critics and regulars reward good service."],
    ["Stations and automation", "Stations sit inside the belt and trigger when a plate passes. Cashier: pays about 5.4% of the plate price, +2.2 points per level. Express: boosts plates from x2.4, longer at higher levels. Chiller: freshness +15 and up, or a tip if already fresh. Chef: merge chance from 28%, cooldown shrinks per level. Tea House: tea every 6s restores waiting guests' mood (up to half), or earns a tea tip. Tap any station to see its current and next-level numbers; stations also grow and glow as they level up. Auto-serve and auto-merge have no station to buy: after serving 60 guests, watch one ad a day for all-day auto-serve (every 1.2s) and auto-merge (about every 3.2s); tap each bottom button to pause/resume it independently, no new ad needed. Serving only makes your menu\u2019s lowest tier; higher dishes are merged upward, and serve crits add an extra base dish or coins instead of jumping tiers. On the figure-8 shop, a station on the center crossing triggers twice per loop."],
    ["Tea room and waiters", "Waiters do one job only: when a guest orders a drink or a side, a free waiter picks one up at the tea room in the middle of the belt, carries it over on a tray, hands it to that guest (they pay and regain patience), then walks back to wait. One waiter carries one item at a time, so headcount is how many deliveries happen at once — hire more when guests pile up. Upgrades make them walk faster. Drinks and sides are always waiter-delivered, never on the belt. With no waiters you are not stuck: guests simply do not order them until you hire one. Daily ads handle auto-serving and auto-merging, and the tea station looks after patience. The boss stands small at the inner upper-left — no tapping needed."],
    ["Daily specials, golden plates, rush orders", "Pick 3 daily specials each day (from the top bar or the menu): guests order them more often and they sell for +40%, marked with a special tag. A glittering golden plate sometimes rides the belt — tap it within 30 seconds for a big coin reward and 5 sushi coins. Guests can't eat it in the first 15 seconds; after that, a guest may eat it first at triple price. Rush orders appear without warning: get the named sushi eaten in time for a bonus, and tap the order to see its merge path."],
    ["Quests, achievements and claiming", "The 12-step management quest chain teaches the game's rhythm and pays coins as you go. Daily tasks give 3 goals a day, reset at midnight, and award a boost ticket when all are claimed. Achievements pay coins at milestones and keep accumulating. The Claim All button at the top of the menu collects every ready reward at once; the red badge shows how many are waiting."],
    ["Reviews, reputation and regulars", "Guests leave reviews after eating or leaving, based on wait time, freshness, specials and service; your average stars affect earnings and guest patience. On the Review Wall you can take review quests, reply to low-star reviews to win stars back, and spend reputation points on sushi coins, boost tickets and free atelier looks. Higher reputation levels raise earnings and bring more VIPs and critics; dropping stars demotes you. Sushi praised again and again becomes a signature dish with permanently higher price and order rate, and a glowing review may go viral for a timed crowd rush at double earnings. In Guest Stories, chat with regulars: recommending a special or their favorite raises affinity, earns tips and may bring an exclusive order — and they remember what you recommended last time."],
    ["Belt expansion, the store and looks", "Late-game coins go into six stages of belt expansion: one belt, one screen, no new pages — wider belt and seats, drink delivery, side delivery, seats beside the belt, decor upgrades, flagship decor (+15% earnings). Drinks and sides are real dishes that take menu slots: ordered only when listed, waiter-delivered, never on the belt, no merging, and the dex is for viewing, not stocking. Plus up to 5 waiters delivering drinks and sides in parallel from the tea room in the middle of the belt. In Menu → Shop & Decor, spend coins and event sushi coins on boss, sushi, guest, cat and shop looks, and set your own shop name, shown in the top bar and on the sign. The Look Atelier generates a custom look from one sentence you type — the same sentence always makes the same look, preview is free, saving costs coins or sushi coins, and equipping really changes the scene. Looks are cosmetic only, never power."],
    ["Collection, stages and buffs", "There are 99 ingredient tiers, from Tamago all the way to the top. Completing collection sets (such as the Classic Trio or Legendary Trio) grants permanent earnings bonuses. Stages run one after another for hundreds of levels, two stage-up conditions: serve the required guests and pay the fee, with no failing or timer; the old rotating goals are now a side quest that only pays a reward. Your menu has 3 slots by default (buy up to 12): guests only order listed, unlocked dishes (more low tiers, fewer high, top tier included), serving only makes the lowest tier, and merging may pass through unlisted tiers up to your menu top. Staging up pops up an offer to unlock the next dish for its development fee; choose No and unlock it later in the dex. Every 5 stages you pick 1 of 3 shop buffs (earnings, patience, freshness, crit rate, tea effect); they reset when you open a new shop and can be picked again."],
    ["Ads and payments", "This version charges no real money. Watch one ad a day for all-day auto-serve plus auto-merge; the next day you watch again. Auto-serve and auto-merge always run at ad speed; there is no station to buy; tap each bottom button to pause/resume auto-serve or auto-merge independently, with no new ad needed to resume. The current ads are simulated clips inside the game and cost nothing. The starter pack, monthly card and ad-free option in the shop are also in-game simulations that run on coins or sushi coins — no real money is ever charged. A boost ticket doubles earnings for 10 minutes and can double your offline earnings when you claim them."],
    ["Opening a new shop (optional)", "Save enough to open branch shops with different belt shapes (oval, U shape, hexagon, figure-8). Opening a new shop is a voluntary fresh challenge: coins, stations, belt sushi and combo start over from a small shop, while your collection, achievements, opened shops, guest stories, looks, expansion and waiters all stay — plus a prestige star that permanently multiplies earnings by 1.6. You never have to: growing this shop instead is completely fine. Switching between opened shops only changes the belt shape and resets nothing."],
    ["Offline earnings, saves and settings", "The shop keeps running while you're away; claim the earnings next time you open the game; the shop auto-runs for 15 minutes then pauses, and re-entering restarts it, as many times a day as you like. Progress saves automatically, and the save backup in the menu creates a backup code you can paste on another device or the web version to carry your progress over. Language (five options), music track, sound effects, volume and low-performance mode are all in the menu and are remembered. The whole belt fits on one fixed screen — no dragging or zooming needed. Portrait and landscape both work."],
    ["Tips for new players", "Follow the Next hint at the top of the screen — the glowing button is the best move right now. Serve what guests are waiting for first and keep the combo alive. Spend early coins on serving and merging; add stations once the belt is busy, and place them in front of guests or on long stretches for the best effect. Each day, pick your specials and claim daily tasks and the manager's gift. When stuck, check the next management quest goal — it is usually the best investment."],
  ],
  achievementsTitle: "Goals",
  unknownTier: "???",
  tierPrice: (tier, price) => `Tier ${tier} · sells for ${price}`,
  madeCount: (n) => ` · made ${n}`,
  setBonus: (pct, active) => `Earnings +${pct}%${active ? " active" : ""}`,
  fullCollection: "Complete dex",
  branchDesc: "A new shop is a prestige reset: coins, stations, sushi and combo start over; dex, achievements, open shops and decor stay, and a prestige star permanently multiplies earnings by 1.6.",
  current: "Open now",
  switchTo: "Switch",
  openShop: (cost) => `Open ${cost}`,
  locked: "Locked",
  branchAriaCurrent: (name) => `${name}, currently open`,
  branchAriaSwitch: (name) => `Switch to ${name}`,
  branchAriaBuy: (name, cost) => `Open ${name} for ${cost} coins`,
  branchAriaLocked: (name) => `${name}, not unlocked yet`,
  gateTypeDesc: "Each station works differently, and placement matters: Express before guests, Chiller on long stretches, Chef where plates cluster, Tea House to keep guests patient.",
  fig8Note: "The figure-8 center crossing triggers twice per lap.",
  chooseGateAria: (rec, name, cost) => `${rec}Choose ${name} for ${cost} coins`,
  centerNote: " (crossing: triggers twice per lap)",
  upgradeGateBtn: (lv, cost) => `Upgrade Lv.${lv} → ${lv + 1} (${cost} coins)`,
  upgradeGateAria: (lv, cost) => `Upgrade this station to level ${lv} for ${cost} coins`,
  convertTitle: (cost) => `Convert to another station (level kept, ${cost} coins)`,
  convertAria: (name) => `Convert to ${name}`,
  removeGateBtn: "Remove station (partial refund)",
  gateAria: (name, lv, center) => `${name} level ${lv}${center ? " (crossing, triggers twice per lap)" : ""}, tap for details`,
  emptySlotAria: "Empty slot, tap to add a station",
  emptyCenterAria: "Crossing slot, triggers twice per lap, tap to add a station",
  branchRecAria: (rec) => `Shops (recommended: ${rec})`,
  helpParas: [
    "Guests sit by the belt with the sushi they want overhead. When it reaches them they eat it and pay a lot; serving guests in a row builds a combo, but making one wait too long halves it. Guests ordering something not on the belt wait longer so you can make it. Tap the dish bubble over a guest's head to see its merge path and how much material is still missing.",
    "Cat guests tip, and VIPs order premium sushi and pay over double — but they are the least patient.",
    "The Next hint at the top reads guest orders and the belt to point at the best button (the glowing one). All four pay back at a similar pace: Serve restocks, Merge raises prices, Add station adds triggers, Upgrade strengthens effects.",
    "There are five stations: Cashier, Express, Chiller, Chef and Tea House. The Tea House restores waiting guests' patience. Plates slowly go stale as they loop and their price drops; you get a warning first. Plates are never removed for going stale; they just lose freshness and value. Early shops decay slowly; later shops decay faster, making Chiller and Express matter more (a Chiller also earns tips from already-fresh plates).",
    "Merge two same-tier plates into the next tier to unlock the dex and set bonuses. Save up to open shops with new belt shapes; a station on the figure-8 crossing triggers twice per lap.",
    "The shop earns while you're away — claim it when you return. Progress saves automatically.",
  ],
  statServed: "Guests served",
  statCombo: "Best combo",
  statEarned: "Total earned",
  incomeBoardTitle: "Income board",
  incomeBoardSub: (n) => `This run: ${n}`,
  incomeBoardIntro: "Local records on this device only — not a global leaderboard. When you open a new shop (prestige), the old shop's run income is recorded here; your current run is ranked live.",
  incomeBoardCurrent: "Current run",
  incomeBoardEmpty: "No past records yet. Prestige into a new shop and the old shop's record will appear here; your current run is ranked live.",
  incomeWeekTitle: "This week",
  incomeWeekNote: "Resets every Monday: only income earned this week (from Monday) counts — time away and past records don't inflate it.",
  incomeHistoryTitle: "Past records",
  hideRank: "Hide my shop info",
  hideRankDesc: "When on, the income board hides your shop name, weekly income and current run — like WeChat steps, you choose whether to be visible. Off (visible) by default.",
  hideRankNote: "Your shop info is hidden: your name and income are not shown on the board. Turn hiding off to show them again.",
  resetBtn: "Erase all records and start over",
  resetConfirm: "Coins, stages, dex and gear all erased, cannot undo. Confirm?",
  resetAria: "Start over",
  resetConfirmAria: "Confirm erasing all progress",
  achIntro: "Hit milestones to claim coin rewards. Progress keeps accumulating.",
  achClaim: "Claim",
  achClaimed: "Claimed",
  achReward: (n) => `Reward ${n} coins`,
  achProgress: (cur, target) => `${cur} / ${target}`,
  achToast: (name, n) => `Goal "${name}" complete, +${n} coins`,
  orderAria: (who, name) => `${who} ordered ${name}, tap to see the merge path`,
  pathTitle: (name) => `${name} · Merge path`,
  pathWho: (who, name) => `${who} wants ${name}`,
  pathOnBelt: "It's already on the belt — it will be eaten when it reaches the guest.",
  pathEating: "The guest is eating it now!",
  pathCanMerge: (from, to) => `You can merge now: two ${from} → ${to}. Keep following the steps below.`,
  pathNeedAdd: (n, name) => `Still short by ${n} ${name} worth of material — serve more, then merge.`,
  pathChainNote: "Two same-tier plates merge into the next tier, all the way to the target. Chef stations also merge plates as they pass.",
  pathNeedHave: (need, have) => `Need ${need} · on belt ${have}`,
  pathMergeStep: (cost) => `Two merge into one · ${cost} coins per merge`,
  pathTargetBadge: "Target",
  pathEquiv: (have, need, name) => `Material progress ${have}/${need} (in ${name} equivalents)`,
  pathEstCost: (cost) => `About ${cost} more coins to make it (serving + merging)`,
  pathTier1Note: "The base dish is your menu\u2019s lowest tier; serving only makes base dishes, higher ones come from merging pairs upward (through unlisted tiers).",
  pathMergeOther: (from, to) => `Can merge ${from}→${to}, unrelated to this target`,
  dailyBtn: "Daily Tasks",
  guestsBtn: "Guest Stories",
  eventBtn: "Seasonal Event",
  shopBtn: "Shop & Decor",
  dailyTitle: "Daily Tasks",
  tasksTitle: "Tasks",
  dailyIntro: "Three tasks a day, reset at midnight. Claim all three for a boost ticket.",
  dailyReward: (n) => `Reward ${n} coins`,
  dailyClaim: "Claim",
  dailyClaimed: "Claimed",
  dailyAllBonus: "All daily tasks done — boost ticket x1!",
  rushTitle: (name) => `Rush order: ${name}`,
  rushDesc: (sec, reward) => `Serve it within ${sec}s for a ${reward} coin bonus`,
  rushDone: (n) => `Rush order done +${n}`,
  rushExpired: "Rush order expired",
  rushAria: (name) => `Rush order ${name}, tap for the merge path`,
  whoCritic: "Food critic",
  whoRegular: "Regular",
  guestTitle: "Guest Stories",
  guestIntro: "Rare guests and regulars drop by now and then. Serve them to unlock their stories and earn extra tips.",
  guestLocked: "Not met yet",
  guestVisits: (n) => `${n} visits`,
  guestFavorite: (name) => `Favorite: ${name}`,
  guestFirst: (name) => `New guest story: ${name}`,
  eventTitle: "Seasonal Event",
  eventNow: (name) => `This month: ${name}`,
  eventTokens: (n) => `Event sushi coins ${n}`,
  eventTokenUnit: "sushi coins",
  eventEndsNote: "Events rotate monthly. Serving guests earns event sushi coins for limited decor in the shop.",
  eventGoShop: "Trade sushi coins in the shop",
  shopTitle: "Shop & Decor",
  shopIntro: "Cosmetics sell cute, not power: trade coins and event sushi coins for boss, sushi and guest looks, shop decor, and your own shop name.",
  giftTitle: "Daily manager gift",
  giftDesc: (n) => `Free ${n} coins, once a day`,
  giftClaim: "Claim free",
  giftClaimedToday: "Claimed today",
  boostTitle: "Boost ticket",
  boostDesc: "Use for 10 minutes of x2 earnings, or double your offline earnings.",
  boostUse: (n) => `Use a boost ticket (${n} held)`,
  boostActive: (min) => `x2 earnings, ${min} min left`,
  boostBuy: (n) => `Trade ${n} sushi coins for one`,
  boostStarted: "Boost on! x2 earnings for 10 minutes",
  tickets: (n) => `Boost tickets x${n}`,
  cosmeticTitle: "Shop decor",
  slotBoss: "Boss looks",
  slotSushi: "Sushi styles",
  slotGuest: "Guest styles",
  slotCat: "Cat guest looks",
  slotDecor: "Shop decor",
  freeLabel: "Free",
  shopNameTitle: "Shop name",
  shopNameDesc: "Name your shop — it shows in the top bar and on the boss's sign. Tap the dice for a random name, then edit it by hand if you like. Save an empty name to restore the default.",
  shopNamePlaceholder: "Shop name (up to 12 characters)",
  shopNameSave: "Save name",
  shopNameSaved: "Shop name updated",
  shopNameRandom: "Random shop name",
  buyCoins: (n) => `${n} coins`,
  buyTokens: (n) => `${n} sushi coins`,
  equip: "Equip",
  equipped: "Equipped",
  owned: "Owned",
  prestigeStars: (n) => `Prestige ★${n}`,
  prestigeDesc: "Opening a new shop is a prestige reset: coins, stations, belt sushi and combo start over, while your dex, achievements, opened shops, guest stories and decor stay — plus a prestige star for permanent x1.6 earnings.",
  prestigeResetList: "Resets: coins, stations, sushi, combo",
  prestigeKeepList: "Keeps: dex, achievements, shops, stories, decor, expansion, waiters",
  prestigeConfirm: (name, cost) => `Prestige into ${name} for ${cost} coins? Other coins and stations reset`,
  prestigeConfirmShort: "Confirm prestige",
  prestigeAgain: "Prestige again",
  prestigeAgainDesc: (cost) => `All shops are open. Pay ${cost} coins to restart at the main shop for another prestige star (x1.6 again).`,
  prestigeFund: (n) => `Opening fund +${n}`,
  switchNote: "Switching between open shops only changes the belt shape — no reset.",
  wipeTitle: "Everything cleared — fresh start",
  wipeDesc: "The old save has been wiped completely: coins, stations, sushi, dex, achievements, opened shops, prestige stars, sushi coins and decor are all back to zero. Only your language setting was kept. Rebuild from the main shop — opening a new shop will reset coins and stations under the prestige rules.",
  wipeOk: "Got it, start serving",
  offlineDouble: (n) => `Use a ticket to claim ${n} (x2)`,
  offlineNoTicket: "No boost ticket (earn one from daily tasks)",
  tokenLabel: (n) => `Event sushi coins ${n}`,
  statPrestige: "Prestige stars",
  helpExtra: [
    "Opening a new shop prestiges you: coins, stations and belt sushi reset, your dex, achievements and opened shops stay, and a prestige star permanently multiplies earnings by 1.6. With all shops open you can prestige again from the main shop.",
    "Daily tasks reset each day and rush orders appear without warning. Serve the food critic and regulars well to unlock guest stories and extra tips.",
    "Seasonal events rotate monthly; serving guests earns event sushi coins for decor, plates and cat looks in the shop. Boost tickets give 10 minutes of x2 earnings or double offline earnings.",
  ],
  packTitle: "Packs & Monthly Card",
  starterPack: "Starter Pack",
  starterDesc: (n) => `${n} coins + 2 boost tickets, once (free in this version)`,
  starterClaim: "Claim starter pack",
  monthCard: "Manager Monthly Card",
  monthDesc: "30 days of an extra daily coin claim.",
  monthBuy: (n) => `Activate for ${n} sushi coins`,
  monthClaimDaily: (n) => `Claim today's ${n} coins`,
  monthActive: (days) => `Monthly card active, ${days} days left`,
  monthClaimedToday: "Claimed today",
  adTitle: "Rewarded Ad",
  adDesc: (n) => `Watch a sponsor clip for ${n} coins (simulated ad; a real ad SDK comes with store release)`,
  adWatch: "Watch ad for reward",
  adWaiting: (sec) => `Sponsor clip playing… ${sec}s`,
  adCooldown: (min) => `Ad cooling down, back in about ${min} min`,
  adFreeTitle: "Remove Ads",
  adFreeDesc: "Buy once: rewarded ads pay out instantly, no waiting.",
  adFreeBuy: (n) => `Remove ads for ${n} coins`,
  adFreeOwned: "Ads removed — instant rewards",
  specialBtn: "Today's Specials",
  specialTitle: "Today's Specials",
  specialIntro: "Daily specials are picked from listed menu sushi (auto-picked low/mid/high by default): ordered more often, +40% price.",
  specialNone: "No specials picked",
  specialSelected: (n: number) => `${n}/3 picked`,
  specialFull: "At most 3 specials — remove one first",
  specialClear: "Clear specials",
  specialAuto: "Auto specials: menu low / mid / high",
  specialTag: "★",
  specialAria: (name: string, selected: boolean) =>
    selected ? `${name} (today's special, tap to remove)` : `${name} (tap to make it a special)`,
  specialChipAria: "Today's specials, tap to choose",
  recSpecial: "No specials picked yet — choose 3 to get ordered more and sell for more",
  goldAppear: "A rare golden plate appeared! Tap it for a reward",
  goldCaught: (n: string) => `Golden plate +${n}`,
  goldEaten: "A guest ate the golden plate",
  goldGone: "Golden plate left — till paid half",
  goldAria: (name: string, sec: number) => `Rare golden plate ${name}, ${sec}s left, tap for the reward`,
  helpNew: "Tea room, specials and golden plates: waiters wait at the tea room in the middle of the belt and carry drinks and sides to guests who order them (hire them under Belt Expansion after expansion Lv2). Pick 3 daily specials that guests order more often at +40% price. A glittering golden plate sometimes rides the belt — tap it in time for a big reward, or a guest may eat it first.",
  reviewsBtn: "Review Wall",
  reviewsTitle: "Guest Review Wall",
  reviewsIntro: "After eating — or giving up and leaving — guests review you based on the wait, freshness, today's specials and service. Reviews clear quests, earn achievements, raise your reputation level, certify signature dishes, and replies can rescue low stars; praise also banks points you can spend.",
  reviewsAvg: (avg: string, n: number) => `Average ★${avg} · ${n} reviews`,
  reviewsEmpty: "No reviews yet. Serve the next guest well and the first one will arrive soon.",
  reviewsEffect: (pct: string) => `Reputation: earnings ${pct}%`,
  reviewsPatience: (pct: string) => `Guest patience ${pct}%`,
  reviewAte: (name: string) => `Ate ${name}`,
  reviewLeft: (name: string) => `Left waiting for ${name}`,
  reviewNew: (n: number) => `${n} new reviews`,
  chatBtn: "Chat",
  chatTitle: (name: string) => `Chat with ${name}`,
  chatAffinity: (n: number) => `Affinity ${n}/100`,
  chatLastAte: (name: string) => `Last ate ${name}`,
  chatRecommended: (name: string) => `You recommended ${name}`,
  chatTip: (n: string) => `Tip +${n}`,
  chatAffinityUp: (n: number) => `Affinity +${n}`,
  chatOrder: (name: string) => `Exclusive order: seated and ordered ${name}`,
  chatOrderFull: "Seats are full — the exclusive order became a double tip",
  chatAgain: "Chat again",
  chatBack: "Back to guest stories",
  chatLocked: "Serve them once first, then chat",
  genBtn: "Look Atelier",
  genTitle: "Look Atelier",
  genIntro: "Type one description and a keyword parser plus fixed seed procedurally generates a look: the same sentence always makes the same look. Preview is free; saving to My Looks costs coins or sushi coins.",
  genPromptLabel: "Describe the look you want",
  genPromptPlaceholder: "e.g. sakura festival cat-ear boss",
  genExamples: "Try these",
  genExampleList: ["sakura festival cat-ear boss", "midnight golden crown", "ocean waves sushi", "starry party guest", "matcha bow decor"],
  genPreview: "Preview",
  genDetected: "Parsed as",
  genNameLabel: "Name it",
  genNamePlaceholder: "Look name (up to 16 characters)",
  genSaveTokens: (n: number) => `Save & equip for ${n} sushi coins`,
  genSaveCoins: (n: string) => `Save & equip for ${n} coins`,
  genAlreadyOwned: "Already in your collection — equip it",
  genSaved: (name: string) => `"${name}" saved and equipped`,
  genEquippedToast: (name: string) => `Equipped "${name}"`,
  genCollection: "My Looks",
  genCollectionEmpty: "No generated looks yet. Type a description to try.",
  genDelete: "Delete",
  genDeleteConfirm: "Delete it?",
  genEquip: "Equip",
  genEquipped: "Equipped",
  genPromptEmpty: "Type a description first",
  genSlotHint: "Pick a slot, or mention boss / sushi / guest / decor in the description.",
  genCount: (n: number) => `${n} generated looks`,
  genFull: "Collection is full — delete one first",
  helpSocial: "Reviews & regulars: guests leave reviews based on wait, freshness, specials and service, and your average stars affect earnings and patience (Menu → Review Wall). In Guest Stories, chat with regulars: recommending a special or their favorite raises affinity for tips and exclusive orders — and they remember what you recommended last time. The Review Wall also has review quests, replies that rescue low stars, and points to spend; higher reputation levels boost earnings and VIP/critic visits, and dropping stars demotes you. A glowing review may go viral for a timed crowd rush at double earnings, and much-praised sushi becomes a signature dish with permanently higher price and order rate.",
  helpAtelier: "Look Atelier: type a description like \"sakura festival cat-ear boss\" and keywords plus a seed generate a boss, sushi, guest or decor look — the same sentence always makes the same look. Preview is free; saving costs sushi coins or coins, and equipping really changes the scene.",
  repLevelTitle: "Reputation Level",
  repNext: (count, avg, name) => `Next: ${name} — ${count} reviews · ★${avg} average`,
  repMaxLevel: "Top reputation level — hold your stars to keep it",
  repVipCritic: (vip, critic) => `VIP visits +${vip}% · Critic visits +${critic}%`,
  repPoints: (n) => `Reputation points ${n}`,
  repPointsDesc: "Good reviews earn points: 5★ +3, 4★ +2, 3★ +1, critic praise counts double. Spend them on sushi coins, boost tickets and free atelier looks.",
  exchangeTokens: (pts, tok) => `${pts} pts → ${tok} sushi coins`,
  exchangeBoost: (pts) => `${pts} pts → boost ticket`,
  exchangeGen: (pts) => `${pts} pts → free look`,
  pointsNotEnough: (n) => `Not enough points — need ${n}`,
  exchangeDoneTokens: (n) => `Exchanged: +${n} sushi coins`,
  exchangeDoneBoost: "Exchanged: +1 boost ticket",
  exchangeDoneGen: "Exchanged: +1 free atelier look",
  reviewQuestsTitle: "Review Quests",
  questDailyTag: "Daily",
  questStandingTag: "Standing",
  todayReviewStats: (n, avg, five) => `Today: ${n} reviews · ★${avg} avg · ${five} five-star`,
  questClaim: "Claim",
  questClaimed: "Claimed",
  questReward: (coins, tokens) =>
    tokens > 0 ? `Reward ${coins} coins + ${tokens} sushi coins` : `Reward ${coins} coins`,
  questFailed: "A low review landed today — try again tomorrow",
  replyApology: "Apologize & compensate",
  replyThanks: "Thank them",
  replyTea: "Offer tea",
  replyLeft: (n, max) => `Replies left today: ${n}/${max}`,
  replyRescued: (stars) => `Recovered — now ★${stars}`,
  replyTip: (n) => `Guest tip +${n}`,
  replyReturn: "The guest is coming back for another plate",
  replyFlat: "The guest read your reply",
  replyCost: (n) => `${n} coins`,
  replyFree: "Free",
  viralChip: (sec, served, need) => `Viral ${sec}s · served ${served}/${need}`,
  viralTitle: "A review went viral!",
  viralDesc: (sec, need) =>
    `A glowing review blew up: for ${sec}s guests flood in and earnings double, but patience runs short. Serve ${need} guests with at most 2 walkouts for a big reward — fail and your stars drop.`,
  viralStart: "A review went viral! Crowds incoming, earnings x2",
  viralWin: (coins, tokens) => `You survived the rush! +${coins} coins + ${tokens} sushi coins`,
  viralFail: "The rush overwhelmed you — stars dropped",
  viralBadge: "Viral",
  signatureTitle: "Signature Dish",
  signatureTag: "Sig",
  signatureDesc: "When a sushi is praised in enough 4★+ reviews it becomes a signature dish: +8% price and guests order it more, forever.",
  signatureProgress: (cur, need) => `Praised ${cur}/${need}`,
  signatureCertified: (name) => `${name} is now a signature dish! +8% price`,
  signatureNone: "No sushi is close to certification yet — stack up praise.",
  signatureBadge: "Signature",
  genFreeSave: (n) => `Save with free look (${n} left)`,
  genFreeHint: "Reputation points on the Review Wall can buy free atelier looks.",
  recReviewQuest: "A review quest is done — claim it on the Review Wall",
  guideTitle: "Shop Goals",
  guideClaim: (reward) => `Claim ${reward}`,
  guideGo: "Go",
  guideReward: (reward) => `Reward ${reward} coins`,
  guideDoneAll: "All shop goals done — keep pushing stages and reviews!",
  guideServe: (n) => `Serve ${n} guests`,
  guideMerge: "Merge up to a new ingredient",
  guideGates: (n) => `Own ${n} stations at once`,
  guideSpecial: "Sell 1 daily special",
  guideTea: "Place 1 Tea House station",
  guideDex: (n) => `Unlock ${n} dex entries`,
  guideStage: (n) => `Reach stage ${n}`,
  guideExpand: "Expand the belt once",
  guideAuto: "Watch an ad for auto-serve and auto-merge",
  guideWaiter: "Hire 1 waiter",
  guideReview: (n) => `Receive ${n} reviews`,
  claimAll: (n) => `Claim all (${n})`,
  claimAllTitle: "Claim-all results",
  claimAllEmpty: "Nothing to claim right now",
  claimTotal: (coins, tokens, tickets) =>
    `Total +${coins} coins${tokens > 0 ? ` · +${tokens} sushi coins` : ""}${tickets > 0 ? ` · +${tickets} boost tickets` : ""}`,
  buffTitle: (stage) => `Stage ${stage} reward: pick 1 of 3 boosts`,
  buffDesc: "Pick a permanent boost for this shop (resets when you open a new shop; pick again every 5 stages). No payment, no gacha.",
  buffEarn: "Earnings +8%",
  buffPatience: "Guest patience +12%",
  buffFresh: "Freshness decay -25%",
  buffCrit: "Merge crit rate +3%",
  buffTea: "Tea station effect +30%",
  buffSpecial: "Special dish price +10%",
  buffCombo: "Combo earnings up",
  buffAddon: "Drink & side earnings +25%",
  buffOwned: (list) => `Shop boosts: ${list}`,
  buffNone: "Shop boosts: none yet — clear stage 5 to pick one",
  buffNext: (n) => `Next boost pick in ${n} stages`,
  buffPicked: (name) => `Boost active: ${name}`,
  buffPending: (n) => `${n} boost pick(s) waiting`,
  batchTitle: "Batch actions",
  batchAdd: (n) => `Serve x${n}`,
  batchMerge: (n) => `Merge x${n}`,
  batchUpgrade: (n) => `Upgrade station x${n}`,
  batchTotal: (cost) => `Total ${cost} coins`,
  batchShort: (cost) => `Not enough coins — short ${cost}`,
  batchConfirm: "Confirm",
  batchConfirmLarge: "Large amount — tap again to confirm",
  batchResult: (n, cost) => `Done x${n} · spent ${cost} coins`,
  batchNone: "Nothing can be batched right now",
  batchPreviewAdd: (n, cap) => `Belt ${n} → ${n + cap} plates (ingredients ~35% of sale price each; total is an estimate)`,
  batchPreviewMerge: (n) => `Merge ${n} times in a row (crits still apply)`,
  batchPreviewUpgrade: (name, from, to) => `${name} Lv.${from} → Lv.${to}`,
  autoChipAd: "Auto · ad day active",
  autoChipPaused: "Auto · paused",
  autoChipPartialPaused: "Auto · partly paused",
  autoChipBuy: "Auto · watch an ad",
  autoChipLocked: (n) => `Auto · serve ${n} more to unlock`,
  saveRecovered: "Main save was damaged — progress restored from the backup slot",
  saveSettingsNote: "Language, sound, view, low-performance mode and local data stay on this device and do not travel with the backup code; the code carries game progress and your belt plate limit. A damaged main save auto-restores from the backup slot.",
  lowPerf: "Low-performance mode",
  lowPerfDesc: "Fewer particles, popups and animations, lower frame rate to save battery. Same information on screen.",
  serveHatch: "Serve Hatch",
  beltLimitTitle: "Belt plate limit",
  beltLimitDesc: "Max plates riding the belt at once. Lowering it never removes plates already on the belt; serving just pauses while full.",
  beltStuckHint: "Belt full and no coins to serve: merge plates, or raise the belt plate limit in Menu settings.",
  jankHint: "Feeling laggy? Turn on low-performance mode",
  analyticsTitle: "Local data",
  analyticsDesc: "Stored only on this device (never uploaded): first serve/merge/station, stages, ads, expansions and return visits, for balance tuning.",
  analyticsExport: "Export JSON",
  analyticsClear: "Clear data",
  analyticsClearArm: "Tap again to clear",
  analyticsCleared: "Local data cleared",
  analyticsStageMax: (n) => `Highest stage ${n}`,
  analyticsOffline: (n) => `Offline returns ${n}`,
  analyticsEventNames: {
    first_add: "First serve", first_merge: "First merge", first_gate: "First station",
    first_serve: "First guest served", stage_reached: "Stage reached", ad_click: "Ad entry tapped",
    ad_complete: "Ad finished (simulated)", expand_buy: "Expansion bought", auto_buy: "Auto-merge station bought",
    offline_return: "Offline return", claim_all: "Claim all", batch: "Batch action",
    buff_pick: "Boost picked", guide_claim: "Shop goal claimed",
  },
  errorTitle: "Something broke on screen",
  errorDesc: "Your progress is saved on this device. Reloading usually fixes it and will not wipe your save.",
  errorReload: "Reload",
  stageNextGoal: (label) => `Next stage goal: ${label}`,
  nextUnlock: (label) => `Next unlock: ${label}`,
  shareBtn: "Share shop",
  shareText: (shop, stage, served) =>
    `My shop "${shop}" reached stage ${stage} and served ${served} guests. Come play Sushi Stack Stack Stack!`,
  shareDone: "Shared / copied",
  simNote: "In-game simulation for now: packs, the monthly card and ads run on game currency, no real money.",
};

const STR_JA: Strings = {
  shop: "寿司畳畳畳",
  menuBtn: "メニュー",
  soundTitle: "サウンドと音楽",
  musicLabel: "BGM",
  trackLabel: "曲",
  trackJazz: "深夜ジャズピアノ",
  trackWa: "和風ギター",
  trackLight: "軽やかな小調",
  trackFestival: "祭囃子",
  trackFestivalDesc: "太鼓・篠笛・三味線でにぎやかに",
  trackJazzbar: "深夜ジャズバー",
  trackJazzbarDesc: "ピアノ・ウッドベース・ブラシ",
  trackHealing: "癒しのピアノ",
  trackHealingDesc: "ゆったりピアノと弦楽器、いちばん静か",
  trackUkulele: "陽気なウクレレ",
  trackUkuleleDesc: "ウクレレと口笛で軽やかに",
  trackKomachiA: "寿司小町A（デフォルト）",
  trackKomachiADesc: "新しいBGM A版",
  trackKomachiB: "寿司叠叠叠・寿司小町B",
  trackKomachiBDesc: "新しいBGM B版",
  trackOldTag: "旧",
  auditionLabel: "試聴",
  auditionStop: "停止",
  useThisLabel: "これにする",
  auditionHint: "「試聴」で聞いて、気に入ったら「これにする」。音楽と効果音は別々に選んで保存されます。",
  sfxPackLabel: "効果音スタイル",
  packWood: "木と陶器",
  packWoodDesc: "木と陶器の温かい音（調整版）",
  packKomachi: "寿司小町効果音（デフォルト）",
  packKomachiDesc: "提供・合成・コインなど9種",
  packBell: "鈴とガラス",
  packBellDesc: "澄んだ鈴とガラスの音",
  packBubble: "水滴と泡",
  packBubbleDesc: "柔らかい水滴と泡の音",
  packClassic: "旧バージョン",
  packClassicDesc: "前バージョンの温かい効果音",
  creditsTitle: "素材クレジット",
  creditsIntro: "音楽と効果音は本ゲームのオリジナル演奏（太鼓・篠笛・ピアノ・ウクレレと効果音のリアルタイム合成）で、第三者の音声素材は使っていません。エフェクト画像は CC0 素材です。作者の皆さまに感謝します。",
  creditsMusic: "BGM",
  creditsSfx: "効果音とエフェクト",
  creditsSub: "オリジナル音楽 · CC0 エフェクト",
  creditsMusicLine: "「祭囃子」「深夜ジャズバー」「癒しのピアノ」「陽気なウクレレ」と旧3曲 — 本ゲームのオリジナル曲、リアルタイム合成演奏",
  creditsSfxLine: "効果音 — 本ゲームのオリジナル合成（木と陶器・鈴とガラス・水滴と泡・旧バージョン）",
  creditsFxLine: "Kenney — Particle Pack（エフェクト画像）",
  spawnRare: (name) => `レア食材！${name}`,
  spawnCrit: (name) => `配膳クリティカル！${name}`,
  spawnFee: (fee) => `食材費 -${fee}`,
  buyTitle: "仕入れ",
  buyIntro: "図鑑で仕入れられるのはメニュー最低ランク（基礎皿）だけ。高ランクは合体で作ります。飲み物・小鉢は店員配達で、図鑑は閲覧のみです。",
  buyBtn: (cost) => `仕入れ ${cost}`,
  mergeCrit: (name) => `クリティカル合成！${name}`,
  pathAltNote: "代替：配膳はメニュー最低ランク{base}だけ。高ランクは2枚合体で積み上げます（未掲載の中間ランク経由可、上限はメニュー最高ランク）。",
  autoTitle: "自動化",
  autoIntro: "自動配膳も自動合成も広告のみ：客60人接客後、1日1回広告を見るとその日ずっと自動配膳（1.2秒ごと）と自動合成（約3.2秒ごと）が動きます。どちらも買えるステーションはなく、下部左ボタンは自動配膳だけ、右ボタンは自動合成だけを担当し、それぞれタップで一時停止・再タップで再開でき、互いに影響しません。一時停止しても今日の広告特典は残り、広告の見直しは不要です。ベルト上限に達したら配膳せず、合体できるものがなければ自動合成は待機します。自動合体は控えめ：そのランクを待つ客の分を残し、余った2貫だけ合体。待つ客がいなければ同ランク3貫で2貫合体し1貫販売用に残し。出したてでも3秒後から合体できます。自動配膳は客が待つ不足分を必ず先に補い、需要が足りているかベルトが混んでいれば止まります。",
  autoLocked: (n) => `未解放：あと${n}人接客`,
  autoSpawn: "自動配膳",
  autoMerge: "自動合成",
  autoAdRunning: "広告自動中",
  autoAdPaused: "一時停止中",
  autoAdPausedSub: "タップで再開・広告不要",
  autoAdPauseBtn: "タップで一時停止",
  autoAdResumeBtn: "タップで再開",
  autoPausedToast: (name) => `${name}を一時停止しました。今日の広告特典はそのまま、タップで再開でき広告は不要です`,
  autoResumedToast: (name) => `${name}を再開しました`,
  autoAdExplain: "広告自動中：今日ずっと自動配膳と自動合成",
  autoAdBtn: "1日1回広告：今日ずっと自動",
  autoSpawnAdBtn: "広告で自動配膳をオン",
  autoSpawnAdSub: (sec) => `今日ずっと自動・${sec}秒ごと`,
  autoSpawnAdOnSub: (sec) => `${sec}秒ごと・タップで一時停止`,
  autoSpawnRefund: (coins) => `自動配膳は広告のみになりました。旧自動配膳ステーションの費用 ${coins} コインを全額返金しました`,
  autoMergeAdBtn: "広告で自動合成をオン",
  autoMergeRefund: (coins) => `自動合成は広告のみになりました。旧自動合成ステーションの費用 ${coins} コインを全額返金しました`,
  autoAdLeft: (min, sec) => `広告自動化 ${min}:${String(sec).padStart(2, "0")}`,
  autoAdDaily: (n) => `今日の広告自動化 残り${n}回`,
  autoUnlockedToast: "自動化解放！広告で今日ずっと自動配膳と自動合成をオンに",
  autoNoCoins: "コイン不足で自動化停止",
  autoPopup: "自動",
  helpAuto: "自動配膳はメニュー最低ランクだけを不足時に補充。自動合体は余った同ランクだけ（待つ客の分を残して余った2貫を合体。待つ客がいなければ3貫で2貫合体し1貫残し。新皿は3秒後から）、上限はメニュー最高ランクです。",
  expandTitle: "ベルト拡張",
  expandIntro: "ベルトは一本、一画面でシンプルに。拡張で新しいページは増えず、全部ベルトの上でアップグレード：ベルトと席を広く、飲み物配達、小鉢配達、ベルト脇の席、内装アップグレード、旗艦店の内装。飲み物と小鉢は正式な料理で、客が注文し店員が配達します（ベルトに乗らず合体もなし）、図鑑に入ります。拡張と店員は転生後も保持。",
  expandStage: (lv) => `拡張 ${lv}/6`,
  expandNext: (name, cost) => `次：${name}・${cost}コイン`,
  expandBuy: (cost) => `拡張 ${cost}`,
  expandMax: "最大まで拡張済み",
  expandNeed: (n) => `あと${n}コイン`,
  expandNames: ["ベルトと席を広く：ベルトが広がり、待てる客の上限が増える（最大6人）", "お茶処拡張：飲み物を開放。店員を雇って追加注文を配達、収益アップ", "小鉢カウンター拡張：小鉢を開放。仕込み場を広げて収益アップ", "ベルト脇の席：VIP/評論家増加", "ベルト内装アップグレード：合成クリ率 12% → 18%", "旗艦店の内装：ベルト全体アップグレード（収益+15%）"],
  waiterTitle: "ホール店員",
  waiterDesc: (n, lv, sec) => `店員 ${n}/5人・Lv.${lv}：ホール店員がお茶処から飲み物と小鉢を客へ並行して運びます。一人一つ、人数が多いほど同時に運べます。強化で歩く速度が上がり、往復約${sec}秒です。`,
  waiterHire: (cost) => `店員を雇う ${cost}`,
  waiterUpgrade: (cost) => `店員強化 ${cost}`,
  teaRoom: "お茶処",
  staffConverted: (n, coins) => `旧スタッフを換算：店員+${n}人、${coins}コイン返金`,
  addonPopup: (name, amt) => `${name} +${amt}`,
  expandDone: (name) => `拡張完了：${name}`,
  helpExpand: "ベルト拡張：ベルト一本一画面、拡張は全部ベルトの上。ベルトと席を広く、飲み物配達、小鉢配達、ベルト脇の席、内装アップグレード、旗艦店の内装。飲み物と小鉢は正式な料理で、客が注文し店員が配達します（ベルトに乗らず合体もなし）、図鑑に入ります。ベルト中央にお茶処があり、複数の店員が同時に一つずつ運びます。店員がいない間は客は飲み物・小鉢を注文しないので詰みません。転生後も保持。",
  stageTitle: "ステージ",
  stageLevel: (n) => `第${n}/50ステージ`,
  stageCapDone: (amt) => `第50ステージ完了！第1区切り完了、続きは次バージョンで開放。稼いで図鑑を集めよう +${amt}コイン`,
  stageGoalServe: (n) => `客${n}人接客`,
  stageGoalEarn: (n) => `${n}コイン稼ぐ`,
  stageGoalAddon: (n) => `飲み物/小鉢を${n}個売る`,
  stageGoalFive: (n) => `星5口コミ${n}件`,
  stageGoalMerge: (n, tier) => `${tier}ランク以上の寿司を${n}貫作る`,
  stageReward: (n) => `報酬 ${n}コイン`,
  stageDone: (n: number, amt: string, tier: number, name: string) => `第${n}ステージ完了！+${amt}、基礎皿は${tier}ランク ${name}`,
  stageIntro: "ステージアップは接客人数＋費用の2条件。次の料理を開発費で解放できるポップアップが出ます。客は掲載済み・解放済みの料理だけ注文し、ステージで注文ランクは制限されません。",
  sfxLabel: "効果音",
  volumeLabel: "音量",
  soundOn: "オン",
  soundOff: "オフ",
  muteLabel: "ミュート",
  unmuteLabel: "ミュート解除",
  soundDesc: "最初のタップで再生が始まります。設定は保存されます。",
  saveTitle: "セーブバックアップ",
  saveDesc: "進捗はこの端末にも保存されます。別の端末やWeb版へはバックアップコードで移せます。",
  exportBtn: "バックアップコードを作成",
  copyBtn: "コピー",
  copiedToast: "コピーしました",
  copyFail: "コピーできませんでした。手動で選択してコピーしてください",
  importBtn: "インポート",
  importArm: "現在の進捗を上書きしますか？もう一度押してください",
  importDone: "進捗をインポートしました",
  importInvalid: "コードが無効です",
  saveCodePlaceholder: "ここにコードを貼り付け",
  loading: "寿司畳畳畳を準備中…",
  coinLabel: (n) => `コイン ${n}`,
  coinSymbol: "円",
  combo: (n, m) => `コンボ x${n}（収益 x${m}）`,
  collectionBtn: (n) => `図鑑 ${n}/99`,
  branchBtn: "店舗",

  langBtn: "言語",
  langTitle: "言語 / Language",
  langDesc: "表示言語を選んでください。進行状況は変わりません。",
  achievementsBtn: (n, total) => `実績 ${n}/${total}`,
  income: (m) => `収益 x${m}`,
  served: (n) => `${n} 人接客`,
  saved: "保存済み",
  saveFailed: "保存失敗",
  saveLoadFail: "セーブを読み込めませんでした。新規開店します",
  branchProgress: (cost, name, coins) => `${cost} 貯めて${name}を開店（現在 ${coins}）`,
  allBranches: "全店舗オープン。図鑑とコンボを狙おう",
  nextStep: "次の一手",
  shortBy: (n) => `（あと ${n} コイン）`,
  earlyHint: "客の頭上が食べたい寿司。目の前に来ると食べて大金を払います。駅を通っても入金されます。",
  placing: (name, cost) => `空きマスをタップして${name}を設置（${cost} コイン）`,
  cancel: "キャンセル",
  cancelPlacingAria: "駅の設置をキャンセル",
  recommended: "おすすめ",
  recPrefix: "おすすめ：",
  navLabel: "経営アクション",
  addTitle: "提供",
  addIcon: "出",
  addSub: (name, n, max) => `${name} ${n}/${max}`,
  addAria: (rec, cost, n) => `${rec}提供、${cost} コイン、現在 ${n} 貫`,
  mergeTitle: "合体昇級",
  mergeIcon: "合",
  mergeSub: (from, to) => `${from}→${to}`,
  mergeNone: "合体できる組なし",
  mergeAria: (rec, from, to, cost) => `${rec}合体昇級、${from}2貫を${to}に、${cost} コイン`,
  mergeNoneAria: "合体昇級、同じ級の組がありません",
  gateTitle: "駅を追加",
  gateIcon: "駅",
  gateSub: (n) => `${n}/8・5種類`,
  gateSubRec: (n, name) => `${n}/8・${name}推し`,
  addGateAria: (rec, cost) => `${rec}駅を追加、${cost} コイン、レジ・急行・冷蔵・職人・お茶処から選択`,
  upgradeTitle: "駅を強化",
  upgradeIcon: "強",
  upgradeSub: (name, lv) => `${name} Lv.${lv}→${lv + 1}`,
  upgradeNone: "駅なし",
  upgradeAria: (rec, name, lv, cost) => `${rec}駅を強化、${name}をレベル ${lv} に、${cost} コイン`,
  upgradeNoneAria: "駅を強化、まだ駅がありません",
  beltFull: "ベルトが満杯。合体するか客が食べるのを待つか、メニューでベルトの皿上限を上げよう",
  notEnough: (cost) => `コイン不足、${cost} 必要`,
  noPair: "合体できる同じ級の寿司がありません",
  gateFull: "駅のマスが全部埋まっています",
  noGateUpgrade: "強化できる駅がまだありません",
  converted: (name) => `${name}に変更しました（レベル維持）`,
  removed: (refund) => `撤去して ${refund} コイン返金`,
  switched: (name) => `${name}に切り替え`,
  opened: (name) => `${name} 開店！全店の収益が永久アップ`,
  needPrev: "先に前の店舗を開いてください",
  resetDone: "新店オープン！",
  placeHint: (name) => `ベルトの空きマスをタップして${name}を設置`,
  gateDone: (name) => `${name} 完成`,
  tierBang: (name) => `${name}！`,
  comboEnd: (n) => `コンボ x${n} 終了`,
  chefRestock: "職人が補充",
  waited: "待ちすぎた…",
  waitedCombo: "待ちすぎた…コンボ半減",
  rush: (mult, sec) => `加速 x${mult}・${sec}秒`,
  freshTip: (n) => `鮮度チップ +${n}`,
  keepFresh: (n) => `鮮度 +${n}`,
  teaServed: (sec) => `気分回復 +${sec}秒`,
  teaTip: (n) => `茶代 +${n}`,
  gateNow: (lv) => `現在 Lv.${lv}`,
  gateNext: (lv) => `次 Lv.${lv}`,
  gateMaxed: "最大レベル。効果は上の通りです",
  recTeaGate: "客の忍耐が限界です。お茶処を追加しましょう",
  mergedTo: (name, pct) => (pct === undefined ? `${name}に合体！` : `${name}に合体！${pct}%`),
  mergePartner: "合体",
  needWaiterHint: "店員がいない間は飲み物・小鉢の注文なし。お茶処をタップして雇いましょう",
  needAddonHint: "飲み物・小鉢が未掲載です。客は注文せず店員も運べません。タップして掲載",
  dishWaiterOnly: "店員専用配達・ベルトに乗りません",
  legacyDishRefund: (n, coins) => `古い飲み物・小鉢を${n}個片付け、材料費${coins}コイン返金`,
  menuDelisted: (name) => `${name} を掲載終了：客は注文せず、ベルト上の皿は回収されず回り続けます`,
  tipSuffix: " チップ",
  unlock: (name) => `図鑑解放 ${name}！`,
  staleSoon: (name) => `${name}の鮮度が落ちてきた`,
  discardTitle: "ゴミ箱に捨てますか？",
  discardBody: (name, tier, fresh) => `${name}（${tier}級）の鮮度は残り${fresh}%です。捨てるとベルトから消えて場所が空きますが、コインは戻りません。キャンセルすれば残って、販売や合体もできます。`,
  discardConfirm: "捨てる",
  discardCancel: "残す",
  discardFresh: "まだ新鮮なので捨てる必要はありません",
  discardHint: "鮮度が落ちてきました。もう一度タップで捨てられます",
  discardTapHint: "ダブルタップで捨てる",
  discardDone: (name) => `鮮度の落ちた${name}を捨てました（返金なし）`,
  discardAria: (name, fresh) => `${name}、鮮度${fresh}%、ダブルタップで捨てる`,
  eating: "うまい！",
  whoVip: "VIP",
  whoCat: "猫の客",
  whoGuest: "客",
  recBranch: (name) => `コインが貯まった。${name}へ転生：コインと駅をリセットして収益永久 x1.6`,
  recWaitMerge: (who, name) => `${who}が${name}を待っている。合体して作ろう`,
  recWaitAdd: (who, name) => `${who}が${name}を待っている。提供しよう`,
  recWaitMergeUp: (who, name) => `${who}が${name}を待っている。合体で上を目指そう`,
  recWaitAddMat: (who, name) => `${who}が${name}を待っている。玉子を提供して合体素材に`,
  recUnlock: (from, to) => `${from}2貫を${to}に合体して図鑑解放`,
  recLowBelt: (n) => `ベルトにあと ${n} 貫。提供して補充`,
  recFreshGate: "鮮度が落ちてきた。冷蔵駅で売値を守ろう",
  recDup: (name, n, to) => `${name}が ${n} 貫。${to}に合体して高く売ろう`,
  recGate: (n, name) => `${n} つ目の駅を追加。${name}はどう？`,
  recGateSave: (n) => `あと ${n} 稼げば駅を追加できる。種類を考えておこう`,
  recUpgrade: (name, lv) => `${name}を Lv.${lv} に強化、効果がすぐ上がる`,
  recGateMore: (name) => `駅をもう一つ。${name}がまだない`,
  recMergeValue: (to, from) => `${to}に合体。1貫で${from}2貫より高く売れる`,
  recSaveBranch: (name) => `${name}の開店資金がもうすぐ。無駄遣いは控えよう`,
  recAdd: "1貫提供してベルトをにぎやかに",
  recWait: "客が食べて稼ぐのを待とう。次の一手はすぐ来る",
  offlineTitle: "おかえりなさい！",
  offlineDesc: "不在の間も営業して、稼いだのは",
  coinsUnit: (n) => `${n} コイン`,
  claim: "受け取る",
  claimAria: "オフライン収益を受け取る",
  closePanel: "パネルを閉じる",
  collectionTitle: (n) => `寿司図鑑 ${n}/99`,
  drinkDexTitle: (n) => `飲み物図鑑 ${n}/12`,
  unlockIntro: "高ランクはコインで順に解放（上限は今ステージ+7）。解放後は掲載するか自由に選べます。客は掲載済み・解放済みだけ注文。ステージアップ時も解放ポップアップが出ます。",
  unlockBtn: (cost) => `解放 ${cost}`,
  unlockFirst: (name) => `先に図鑑で ${name} を解放`,
  unlockSequential: "順番に解放してください",
  unlockStageCap: (n) => `解放はステージ+7（${n}級）まで。先に進んでください`,
  unlockDone: (name, tier) => `${name} Lv.${tier} を解放！`,
  buyBaseOnly: (name: string) => `図鑑で仕入れられるのは基礎皿 ${name} だけ。高ランクは合体で`,
  buyMergeOnly: "合体で入手",
  stageUnlockTitle: (level: number) => `ステージ${level}到達！`,
  stageUnlockBody: (name: string, tier: number, cost: string) => `もっと高級な料理へ：${name}（Lv.${tier}）は開発費 ${cost} コイン。解放しますか？`,
  stageUnlockHint: "解放後は掲載するか自由に選べます。自動メニューは自動で追従します。",
  stageUnlockShort: (short: string) => `コインがあと ${short} 足りません。先に稼ぎましょう`,
  stageUnlockYes: (cost: string) => `はい · 解放（${cost}）`,
  stageUnlockNo: "いいえ · 後で",
  stageUnlockLater: (name: string) => `${name} は後で図鑑から自分で解放してください`,
  stageUpBtn: (next, cost) => `ステージ${next}へ・${cost}`,
  stageUpShort: (short) => `あと ${short} でステージアップ`,
  menuListBtn: "メニュー掲載",
  menuIntro: "メニューは初期3枠、コインで12枠まで購入できます。客は掲載済み・解放済み寿司だけ注文し、低ランクが多く高ランクは少ないものの最高ランクにも注文が入ります。おすすめ・急ぎ・常連・2皿目もメニュー通り。配膳は最低ランクだけ、合体は未掲載の中間ランクを経由して最高ランクまで。飲み物・小鉢も枠を使い、掲載時のみ注文され店員が配達します。",
  menuSlots: (x, y) => `掲載 ${x}/${y} 枠`,
  menuBuySlot: (cost) => `枠を買う ${cost}`,
  menuSlotMax: "メニュー満枠（12枠）",
  menuOneClick: "一括掲載：解放済み最高ランクで枠を埋める（自動メニューに戻り、解放／ステージアップに追従）",
  menuOneClickDone: "最高ランクを掲載しました。自動メニューが追従します",
  menuAutoNote: "自動掲載中：ステージアップと新規解放に追従",
  menuCustomNote: "自分で選んだ掲載：ステージアップでも保持",
  menuFull: (n) => `メニュー満枠（${n}枠）。外すか枠を買ってください`,
  menuLastSushi: "最後の掲載寿司は外せません（客の注文がなくなります）",
  menuMergeFirst: (name: string) => `${name}は未掲載です。掲載して合体上限を上げてください`,
  menuSpecialFirst: (name) => `おすすめは掲載料理だけ。${name}を先に載せてください`,
  menuKeepHint: "未変更のメニューは解放済み最高寿司を自動掲載し、飲み物・小鉢が開いたら優先して枠に入ります（店員が運べるように）。解放／ステージアップ／拡張に追従し、自分で変えたら選択が保持されます。",
  menuSlotDone: (n) => `メニューが${n}枠になりました`,
  menuSushiSec: "寿司",
  menuDrinkSec: "飲み物",
  menuSideSec: "小鉢",
  menuOnTag: "掲載中",
  stageServeLine: (have, need) => `①接客 ${have}/${need} 人`,
  stageSideLabel: "ステージ小任務（進行を止めません）",
  stageSideDone: (amt) => `小任務達成 +${amt} コイン`,
  autoMergeRule: "自動合体は、そのランクを待つ客の分を残し、余った2貫だけ合体。待つ客がいなければ同ランク3貫で2貫合体し1貫販売用に残し、上位ランクの注文が不足していれば2貫ですぐ合体。新皿は3秒後から合体できます。未掲載の中間ランク経由可、上限はメニュー最高ランクです。",
  spawnNoCoins: (short) => `食材費が足りません。あと ${short} で配膳できます`,
  spawnCostNote: "配膳はメニュー最低ランク（基礎皿）だけ。食材費は売値の35%。高ランクは合体で。配膳クリティカルはランクを跳ばず、基礎皿もう1枚、ベルト満杯ならコインになります。",
  stageUpFee: (cost) => `②ステージアップ費用 ${cost}：接客達成後に支払い。不足分を表示、足りなければ稼ぎ続けましょう`,
  recStageUp: (next, cost) => `接客達成！${cost} でステージ${next}へ`,
  recStageSave: (short) => `接客達成！あと ${short} 稼げば支払えます`,
  recUnlockDish: (name, cost) => `図鑑で ${cost} で ${name} を解放すれば合体できます`,
  waiterIdle: "拡張はステージ10から。拡張Lv2でお茶処が開いたら、ここで店員を雇って並行配達できます",
  addonLocked: "飲み物・小鉢は拡張で開放：飲み物Lv2、小鉢Lv3（拡張はステージ10から）",
  sideDexTitle: (n) => `小鉢図鑑 ${n}/12`,
  dishPrice: (lv, price) => `Lv.${lv}・売値 ${price}`,
  dishMade: (n) => `・${n} 個作成`,
  branchTitle: "店舗とベルト",
  gateTypeTitle: "駅の種類を選択",
  helpTitle: "ゲーム説明",
  helpBtn: "ゲーム説明",
  helpMenuSub: "目標から全システムまでまとめて解説",
  helpIntro: "寿司畳畳畳へようこそ！深夜の回転寿司店を経営し、寿司をベルトに乗せて客の注文に応え、コインを稼いで店を大きくしていくゲームです。順番に読めば全てのボタンとシステムが分かります。知りたい部分だけ読んでも大丈夫です。",
  helpClose: "説明を閉じる",
  helpSections: [
    ["目標：どう稼ぐか", "客はベルトの横に座り、頭上の吹き出しに食べたい寿司、下に忍耐バーが表示されます。その皿が客の前に来ると食べて大金を払います。連続で客を満足させるとコンボが伸びて収益が上がります。皿はステーションを通るたびにも入金や効果があります。忍耐が尽きると客は帰り、コンボは半分になるので、待っている客の注文を優先しましょう。皿は周回で少しずつ鮮度が落ちて売値も下がりますが、事前に警告が出ます。客はメニューに掲載された解放済み寿司だけ注文し、低ランクほど多く、高ランクほど少なく、最高ランクにも注文が入ります。4ランク以上はコインで順に解放し、掲載は自由に選べます（例：Lv2〜4、のちにLv10〜15）。鮮度が65%を切ると、一番鮮度の落ちた皿の横に指のヒントが付いて一緒に動き、その皿をダブルタップで捨てられます。"],
    ["4つの操作ボタン", "配膳：コインを使って、メニュー最低ランクの皿だけをベルトに乗せます。高ランクは直接出ません。配膳クリティカルでもランクは跳ばず、基礎皿がもう1枚かコインになります。合体：同じ級の皿2枚を1級上に合体し、12%の確率でクリティカルして2級跳びます。未掲載の中間ランクを経由でき、上限はメニュー最高ランクです。図鑑で仕入れられるのは基礎皿だけです。ステーション追加：ベルト内側の空きに新しいステーションを置きます。ステーション強化：既存のステーションを上げて効果を強くします。後半は×10の一括操作もでき、大きな金額では確認が出るので誤って使いすぎる心配はありません。"],
    ["客の吹き出しで合体ルートを見る", "客の注文の作り方が分からないときは、頭上の料理吹き出しをタップしてください。メニュー最低ランクから目標までの合体ルート、不足している材料、予想費用が表示され、その場で配膳や合体もできます。猫の客はチップをくれ、VIPは高級寿司を注文して多く払いますが忍耐は最短です。美食評論家と常連を大切にすると特典があります。"],
    ["ステーションと自動化", "ステーションはベルトの内側に置き、皿が通るたびに発動します。レジ：売値の約5.4%から入金し、1レベルごとに+2.2ポイント。急行：x2.4から加速し、時間も延びます。冷蔵：鮮度+15から、新鮮ならチップ。職人：合体確率28%から、クールダウンも短縮。お茶処：6秒ごとにお茶で待つ客の気分を回復（半分まで）、不要なら茶代。駅をタップすると現在と次のレベルの数値が見え、駅もレベルで大きく光ります。自動配膳にも自動合成にも買えるステーションはなく、客60人接客後に1日1回広告を見ると、その日ずっと自動配膳（1.2秒ごと）と自動合成（約3.2秒ごと）が動き、下部の2つのボタンでそれぞれ一時停止／再開でき、広告の見直しは不要です。8字型店舗の中央交差点に置くと1周で2回発動します。"],
    ["お茶処とホール店員", "店員の仕事は一つだけ。客が飲み物や小鉢を注文すると、手の空いた店員がベルト中央のお茶処で一つ受け取り、トレイで運んでその客へ渡します。渡すと支払いと忍耐回復があり、店員はお茶処へ戻って待機します。一人が一度に運べるのは一つだけなので、人数が同時配達数です。客が多いときは増やしましょう。強化で歩く速度が上がります。飲み物と小鉢はすべて店員配達で、ベルトには乗りません。店員がいなくても詰みません。雇うまで客は飲み物・小鉢を注文しません。配膳と合体は毎日の広告自動、忍耐はお茶処ステーションが担当します。店主は内側左上に小さく立っています。タップ不要です。"],
    ["今日のおすすめ、金皿、急ぎ注文", "毎日3種の今日のおすすめを選べます（上部バーかメニューから）。客が注文しやすくなり売値+40%で、目印が付きます。ベルトには時々金色のレア皿が現れます。30秒以内にタップすると大量のコインと寿司コイン5個がもらえます。最初の15秒は客が食べられず、それを過ぎると客に食べられてしまうことがあります（売値は3倍）。急ぎ注文が出たら、時間内に指定の寿司を食べてもらうとボーナスがあり、注文をタップすると合体ルートも見られます。"],
    ["任務、実績、受け取り", "経営任務は12ステップあり、順に進めるとゲームのリズムが分かり、コインももらえます。デイリー任務は毎日3つで深夜にリセットされ、全て受け取ると加速券がもらえます。実績はマイルストーンごとにコインがもらえ、進捗は累積します。メニュー上部の「一括受け取り」で受け取れる報酬をまとめて回収でき、赤い数字が待機中の数です。"],
    ["口コミ、評判、常連トーク", "客は食べた後や待ちきれず帰った後に口コミを残します。星は待ち時間、鮮度、おすすめ、接客で決まり、平均星が収益と客の忍耐に影響します。メニュー「口コミ掲示板」では口コミ任務、低い星への返信での挽回、評判ポイントと寿司コイン・加速券・無料の見た目生成との交換ができます。評判レベルが上がると収益が増え、VIPと評論家が来やすくなり、星が下がりすぎると降格します。何度も褒められた寿司は看板メニューに認定され、売値と注文率が永久に上がります。高評価がバズると限時で客が殺到し収益が2倍になります。「客の物語」で常連と話し、おすすめや好物を勧めると好感度が上がり、チップや特別注文がもらえます。前回のおすすめも覚えています。"],
    ["ベルト拡張、ショップ、見た目", "後半のコインはベルトの6段階拡張に使えます。ベルト一本一画面、新しいページは増えません：ベルトと席を広く、飲み物配達、小鉢配達、ベルト脇の席、内装アップグレード、旗艦店の内装（収益+15%）。飲み物と小鉢は正式な料理で、メニュー枠を使い、掲載したものだけ客が注文し、店員が配達します（ベルトには乗りません）。ベルト中央のお茶処から飲み物と小鉢を運ぶ店員も最大3人雇えます。メニュー「ショップと内装」ではコインとイベント寿司コインで店主・寿司・客・猫客・店内の見た目を交換でき、自分の店名も付けられます（上部バーと看板に表示）。「見た目工房」では一文入力するだけで専用の見た目を生成でき、同じ文はいつも同じ見た目、プレビュー無料、保存は有料、装備すると画面が本当に変わります。見た目は可愛さだけで、強さは売りません。"],
    ["図鑑、ステージ、バフ", "食材は全99ランクで、玉子から最高ランクまで合体していきます。図鑑のセット（定番三貫、伝説三貫など）を揃えると永久の収益ボーナスがあります。ステージは何百も続き、目標は客の接客、コイン稼ぎ、飲み物・小鉢の販売、星5口コミ、新食材作りと入れ替わります。5ステージごとに店のバフを3つから1つ選べます（収益、忍耐、鮮度、クリティカル率、お茶効果）。新店舗ではリセットされ、また選び直せます。ステージアップは接客人数と費用の2条件で、失敗も制限時間もありません。旧目標は小任務になり報酬のみ。メニューは初期3枠から12枠まで購入でき、客は掲載された解放済み料理だけ注文します。配膳は最低ランクだけ、高ランクは合体で作ります。ステージアップ時は次の料理をその場で解放できるポップアップが出ます。"],
    ["広告と課金について", "現在のバージョンでは本物のお金はかかりません。広告を1日1回見ると、その日ずっと自動配膳と自動合成が有効になり、翌日また見る必要があります。自動配膳も自動合成も広告速度固定で、買えるステーションはなく、下部ボタンで自動配膳と自動合成をそれぞれ一時停止／再開でき、再開に広告は不要です。現在の広告はゲーム内の模擬短編で無料です。ショップのスターターパック、月額カード、広告なしもゲーム内の模擬で、コインや寿司コインで動くため本物のお金が引かれることはありません。加速券は10分間収益2倍で、オフライン収益の受け取りも2倍にできます。"],
    ["新店舗で再挑戦（任意）", "お金が貯まるとベルトの形が違う分店（楕円、U字、六角形、8字型）を開けます。新店舗は任意の再挑戦で、コイン、ステーション、ベルトの寿司、コンボは小さな店からやり直しになりますが、図鑑、実績、開いた店舗、客の物語、見た目、拡張、店員は保持され、名声の星で収益が永久にx1.6になります。開かずにこの店を大きくし続けても全く問題ありません。開いた店舗同士の切り替えはベルトの形が変わるだけで、何もリセットされません。"],
    ["オフライン収益、セーブ、設定", "離れている間も店は営業し、次に開いたときに自動営業は15分で止まり、再入店で再開します（1日に何度でも）。進捗は自動保存され、メニューのセーブバックアップでバックアップコードを作れば、別の端末やWeb版に貼って進捗を持ち運べます。言語（5種類）、音楽の曲、効果音、音量、低パフォーマンスモードはメニューで変更でき、設定は記憶されます。ベルト全体が固定の一画面に収まるので、ドラッグや拡大は不要です。縦でも横でも遊べます。"],
    ["初心者へのヒント", "まずは画面上部の「次の一手」に従いましょう。光っているボタンが今いちばん価値のある操作です。待っている客の注文を優先し、コンボを切らさないようにしましょう。序盤のコインは配膳と合体に使い、ベルトが賑わってきたらステーションを追加します。ステーションは客の前や長い区間に置くと効果的です。毎日おすすめを選び、デイリー任務と店長ギフトを受け取りましょう。行き詰まったら経営任務の次の目標を見てください。たいていそれが一番割のいい投資です。"],
  ],
  achievementsTitle: "実績",
  unknownTier: "？？？",
  tierPrice: (tier, price) => `Tier ${tier}・売値 ${price}`,
  madeCount: (n) => `・${n} 貫作成`,
  setBonus: (pct, active) => `収益 +${pct}%${active ? " 発動中" : ""}`,
  fullCollection: "図鑑コンプリート",
  branchDesc: "新店舗は転生です。コイン・駅・寿司・コンボはリセット、図鑑・実績・開いた店舗・装飾は保持され、名声の星で収益が永久 x1.6 になります。",
  current: "営業中",
  switchTo: "切替",
  openShop: (cost) => `開店 ${cost}`,
  locked: "未解放",
  branchAriaCurrent: (name) => `${name} 営業中`,
  branchAriaSwitch: (name) => `${name}に切り替え`,
  branchAriaBuy: (name, cost) => `${name}を開店、${cost} コイン`,
  branchAriaLocked: (name) => `${name} 未解放`,
  gateTypeDesc: "駅ごとに効果が違い、置き場所も大事：急行は客の前、冷蔵は長い区間、職人は皿が集まる場所、お茶処は客の忍耐を守ります。",
  fig8Note: "8の字の中央交差点は1周で2回発動します。",
  chooseGateAria: (rec, name, cost) => `${rec}${name}を選択、${cost} コイン`,
  centerNote: "（交差点：1周で2回発動）",
  upgradeGateBtn: (lv, cost) => `強化 Lv.${lv} → ${lv + 1}（${cost} コイン）`,
  upgradeGateAria: (lv, cost) => `この駅をレベル ${lv} に強化、${cost} コイン`,
  convertTitle: (cost) => `別の駅に変更（レベル維持、${cost} コイン）`,
  convertAria: (name) => `${name}に変更`,
  removeGateBtn: "駅を撤去（一部返金）",
  gateAria: (name, lv, center) => `${name} レベル ${lv}${center ? "（交差点、1周で2回発動）" : ""}、タップで詳細`,
  emptySlotAria: "空きマス、タップで駅を設置",
  emptyCenterAria: "交差点の空きマス、1周で2回発動、タップで駅を設置",
  branchRecAria: (rec) => `店舗（おすすめ：${rec}）`,
  helpParas: [
    "客はベルトのそばに座り、頭上に食べたい寿司が出ます。目の前に来ると食べて大金を払います。連続で満足させるとコンボボーナス、待ちすぎると客が帰ってコンボ半減。ベルトにない寿司を注文した客は、作る時間を待ってくれます。客の頭上の注文バブルをタップすると、合体ルートと不足材料が見られます。",
    "猫の客はチップをくれ、VIPは高級寿司を注文して2倍以上払いますが、我慢は一番短いです。",
    "上部の「次の一手」は注文とベルトの状況から、今一番押すべきボタン（光っているもの）を指します。4つのボタンは回収速度が近く、提供は補充、合体は売値アップ、駅追加は発動点増加、強化は効果アップです。",
    "駅はレジ・急行・冷蔵・職人・お茶処の5種類。お茶処は待っている客の忍耐を回復します。寿司は回るほど鮮度が落ちて売値も下がり、落ちる前に警告が出ます。皿は鮮度が落ちても撤去・回収されず、価値が下がるだけです。序盤の店舗はゆっくりですが、後の店舗ほど速く落ちるので冷蔵と急行が重要になります（鮮度が高い皿では冷蔵駅がチップも生みます）。",
    "同じ級2貫を合体して上位級にし、図鑑とセットボーナスを解放。貯金して新店舗を開くとベルトの形が変わり、8の字の交差点の駅は1周で2回発動します。",
    "オフラインでも営業します。次に開いたときに収益を受け取ってください。進行は自動保存されます。",
  ],
  statServed: "接客数",
  statCombo: "最高コンボ",
  statEarned: "累計収益",
  incomeBoardTitle: "収益ランキング",
  incomeBoardSub: (n) => `今回の収益 ${n}`,
  incomeBoardIntro: "これはこの端末だけのローカル記録で、全プレイヤーのランキングではありません。新店舗（転生）時に旧店舗の今回収益が記録され、進行中の店舗もリアルタイムで順位に入ります。",
  incomeBoardCurrent: "進行中",
  incomeBoardEmpty: "過去の記録はまだありません。新店舗へ転生すると旧店舗の記録がここに表示されます。進行中の収益はリアルタイムで順位に入ります。",
  incomeWeekTitle: "今週の収益",
  incomeWeekNote: "毎週月曜日にリセット：今週（月曜から）稼いだ分だけを数え、離れていた期間や過去の記録は含みません。",
  incomeHistoryTitle: "過去の記録",
  hideRank: "店舗情報を隠す",
  hideRankDesc: "オンにすると収益ランキングに店名・今週の収益・進行中の記録を表示しません。公開するかどうか自分で選べます。デフォルトはオフ（公開）。",
  hideRankNote: "店舗情報を隠しています：店名と収益はランキングに表示されません。オフにすると再び表示されます。",
  resetBtn: "全記録を消去して最初から",
  resetConfirm: "コイン・ステージ・図鑑・装備を全消去、復元不可。確認？",
  resetAria: "最初から始める",
  resetConfirmAria: "進行の消去を確認",
  achIntro: "節目を達成するとコイン報酬を受け取れます。進行は蓄積されます。",
  achClaim: "受け取る",
  achClaimed: "受取済み",
  achReward: (n) => `報酬 ${n} コイン`,
  achProgress: (cur, target) => `${cur} / ${target}`,
  achToast: (name, n) => `実績「${name}」達成、+${n} コイン`,
  orderAria: (who, name) => `${who}が${name}を注文。タップで合体ルートを見る`,
  pathTitle: (name) => `${name}・合体ルート`,
  pathWho: (who, name) => `${who}が${name}を食べたい`,
  pathOnBelt: "もうベルトにあります。客の前に来れば食べられます。",
  pathEating: "客が今食べています！",
  pathCanMerge: (from, to) => `今すぐ合体できます：${from}2貫 → ${to}。下の順に進めましょう。`,
  pathNeedAdd: (n, name) => `材料が${name}${n}貫分足りません。まず提供して補充しましょう。`,
  pathChainNote: "同じ級2貫で上の級1貫に。目標まで繰り返します。職人駅を通ると自動でも合体します。",
  pathNeedHave: (need, have) => `必要 ${need} 貫・ベルトに ${have}`,
  pathMergeStep: (cost) => `2貫で1貫に・合体1回 ${cost} コイン`,
  pathTargetBadge: "目標",
  pathEquiv: (have, need, name) => `材料の進み具合 ${have}/${need}（${name}換算）`,
  pathEstCost: (cost) => `あと約 ${cost} コインかかります（提供＋合体）`,
  pathTier1Note: "基礎皿はメニュー最低ランクです。配膳は基礎皿だけ、高ランクは2枚合体で積み上げます（未掲載の中間ランク経由可）。",
  pathMergeOther: (from, to) => `${from}→${to}に合体可能。目標とは無関係`,
  dailyBtn: "デイリー任務",
  guestsBtn: "お客さんの物語",
  eventBtn: "季節イベント",
  shopBtn: "ショップと装飾",
  dailyTitle: "デイリー任務",
  tasksTitle: "任務",
  dailyIntro: "1日3つの任務、深夜にリセット。全部受け取ると加速券がもらえます。",
  dailyReward: (n) => `報酬 ${n} コイン`,
  dailyClaim: "受け取る",
  dailyClaimed: "受取済み",
  dailyAllBonus: "今日の任務完了、加速券 x1！",
  rushTitle: (name) => `急ぎ注文：${name}`,
  rushDesc: (sec, reward) => `${sec}秒以内に提供すると追加で ${reward} コイン`,
  rushDone: (n) => `急ぎ注文完了 +${n}`,
  rushExpired: "急ぎ注文は時間切れ",
  rushAria: (name) => `急ぎ注文 ${name}、合体ルートを見る`,
  whoCritic: "美食評論家",
  whoRegular: "常連さん",
  guestTitle: "お客さんの物語",
  guestIntro: "レア客と常連さんが時々来ます。接客すると物語が解放され、チップも増えます。",
  guestLocked: "まだ会っていない",
  guestVisits: (n) => `来店 ${n} 回`,
  guestFavorite: (name) => `好物：${name}`,
  guestFirst: (name) => `新しい物語：${name}`,
  eventTitle: "季節イベント",
  eventNow: (name) => `今月：${name}`,
  eventTokens: (n) => `イベント寿司コイン ${n}`,
  eventTokenUnit: "寿司コイン",
  eventEndsNote: "イベントは月替わり。接客でイベント寿司コインを集め、ショップで限定装飾と交換できます。",
  eventGoShop: "ショップで交換する",
  shopTitle: "ショップと装飾",
  shopIntro: "見た目は可愛さだけ、強さは売りません。コインとイベント寿司コインで店主・寿司・客の見た目や装飾を交換し、店名も付けられます。",
  giftTitle: "毎日の店長ギフト",
  giftDesc: (n) => `${n} コインを無料で、1日1回`,
  giftClaim: "無料で受け取る",
  giftClaimedToday: "今日は受取済み",
  boostTitle: "加速券",
  boostDesc: "使うと10分間収益 x2。オフライン収益の倍受け取りにも使えます。",
  boostUse: (n) => `加速券を使う（所持 ${n}）`,
  boostActive: (min) => `収益 x2 残り ${min} 分`,
  boostBuy: (n) => `${n} コインと交換`,
  boostStarted: "加速開始！10分間収益 x2",
  tickets: (n) => `加速券 x${n}`,
  cosmeticTitle: "店の装飾",
  slotBoss: "店主の見た目",
  slotSushi: "寿司スタイル",
  slotGuest: "客の見た目",
  slotCat: "猫客の見た目",
  slotDecor: "店の装飾",
  freeLabel: "無料",
  shopNameTitle: "店名",
  shopNameDesc: "自分の店名を付けられます。上部と店主の看板に表示されます。サイコロでランダムに変えて、あとから手で直すこともできます。空で保存すると既定に戻ります。",
  shopNamePlaceholder: "店名を入力（12文字まで）",
  shopNameSave: "店名を保存",
  shopNameSaved: "店名を更新しました",
  shopNameRandom: "ランダムな店名",
  buyCoins: (n) => `${n} コイン`,
  buyTokens: (n) => `${n} コイン`,
  equip: "装備",
  equipped: "使用中",
  owned: "所持済み",
  prestigeStars: (n) => `名声 ★${n}`,
  prestigeDesc: "新店舗は転生です。コイン・駅・ベルトの寿司・コンボはリセットされ、図鑑・実績・開いた店舗・物語・装飾は残り、名声の星で収益が永久 x1.6 になります。",
  prestigeResetList: "リセット：コイン、駅、寿司、コンボ",
  prestigeKeepList: "保持：図鑑、実績、店舗、物語、装飾、拡張、店員",
  prestigeConfirm: (name, cost) => `${cost} コインで${name}へ転生しますか？他のコインと駅はリセットされます`,
  prestigeConfirmShort: "転生を確定する",
  prestigeAgain: "名声を継ぐ（再転生）",
  prestigeAgainDesc: (cost) => `全店舗が開きました。${cost} コインで本店から再スタートし、名声の星をもう1つ（再び x1.6）。`,
  prestigeFund: (n) => `開店資金 +${n}`,
  switchNote: "開いた店舗の切り替えはベルトの形が変わるだけ。リセットされません。",
  wipeTitle: "全部消去して最初から",
  wipeDesc: "旧セーブはすべて消去されました：コイン・駅・寿司・図鑑・実績・開いた店舗・名声の星・寿司コイン・装飾はすべてゼロに戻り、言語設定だけ保持されています。本店から再スタートし、新店舗を開くときは転生ルールでコインと駅がリセットされます。",
  wipeOk: "了解、営業開始",
  offlineDouble: (n) => `加速券で ${n} を倍受け取り`,
  offlineNoTicket: "加速券がありません（デイリー任務で入手）",
  tokenLabel: (n) => `イベント寿司コイン ${n}`,
  statPrestige: "名声の星",
  helpExtra: [
    "新店舗は転生制です。コイン・駅・ベルトの寿司はリセット、図鑑・実績・開いた店舗は保持され、名声の星で収益が永久 x1.6。全店舗が開いたら本店から再転生できます。",
    "デイリー任務は毎日リセット、急ぎ注文は突然現れます。美食評論家と常連さんをもてなすと物語と追加チップが解放されます。",
    "季節イベントは月替わり。接客でイベント寿司コインを集めて装飾・皿・猫の見た目と交換。加速券は10分間収益 x2、オフライン収益の倍受け取りにも使えます。",
  ],
  packTitle: "パックと月額カード",
  starterPack: "スターターパック",
  starterDesc: (n) => `${n} コイン + 加速券 x2 を1回（この版は無料）`,
  starterClaim: "スターターパックを受け取る",
  monthCard: "店長月額カード",
  monthDesc: "30日間、毎日追加でコインを受け取れます。",
  monthBuy: (n) => `${n} コインで有効化`,
  monthClaimDaily: (n) => `今日の ${n} コインを受け取る`,
  monthActive: (days) => `月額カード有効中、残り ${days} 日`,
  monthClaimedToday: "今日は受取済み",
  adTitle: "リワード広告",
  adDesc: (n) => `スポンサー動画を見て ${n} コイン（模擬広告。正式版で広告SDK接続）`,
  adWatch: "広告を見て報酬",
  adWaiting: (sec) => `スポンサー動画再生中… ${sec} 秒`,
  adCooldown: (min) => `広告クールダウン中、あと約 ${min} 分`,
  adFreeTitle: "広告除去",
  adFreeDesc: "買い切りでリワード広告の待ち時間がなくなります。",
  adFreeBuy: (n) => `${n} コインで広告除去`,
  adFreeOwned: "広告除去済み、即受け取り",
  specialBtn: "今日のおすすめ",
  specialTitle: "今日のおすすめ",
  specialIntro: "今日のおすすめは掲載中の寿司から選びます（初期は低・中・高を自動選択）。注文が増え、売値+40%です。",
  specialNone: "まだ選んでいません",
  specialSelected: (n: number) => `${n}/3 選択中`,
  specialFull: "おすすめは最大3種です。先に1種外してください",
  specialClear: "おすすめを消す",
  specialAuto: "自動おすすめ：メニューの低・中・高",
  specialTag: "推",
  specialAria: (name: string, selected: boolean) =>
    selected ? `${name}（今日のおすすめ、タップで解除）` : `${name}（タップでおすすめにする）`,
  specialChipAria: "今日のおすすめ、タップで選ぶ",
  recSpecial: "今日のおすすめが未選択です。3種選ぶと注文されやすく高く売れます",
  goldAppear: "レアな金皿が登場！タップで報酬",
  goldCaught: (n: string) => `金皿ボーナス +${n}`,
  goldEaten: "金皿を客に食べられました",
  goldGone: "金皿は流れていきました…",
  goldAria: (name: string, sec: number) => `レア金皿${name}、残り${sec}秒、タップで報酬`,
  helpNew: "お茶処・今日のおすすめ・金皿：ベルト中央のお茶処で店員が待機し、客が飲み物や小鉢を注文するとトレイで運びます（拡張Lv2後に「ベルト拡張」で雇用）。毎日3種のおすすめを選ぶと注文されやすく売値 +40%。ベルトに金色のレア皿が現れたら、時間内にタップして大きな報酬を。客に食べられることもあります。",
  reviewsBtn: "口コミ掲示板",
  reviewsTitle: "客の口コミ掲示板",
  reviewsIntro: "客は食べ終わった後、または待ちきれず帰った後に、待ち時間・鮮度・おすすめ・接客をもとに口コミを残します。口コミで任務・実績・評判レベル・看板メニュー認定が進み、返信で低評価も挽回できます。高評価ポイントは報酬と交換可能です。",
  reviewsAvg: (avg: string, n: number) => `平均 ★${avg}・口コミ ${n} 件`,
  reviewsEmpty: "まだ口コミがありません。次の客をもてなせば、すぐに届きます。",
  reviewsEffect: (pct: string) => `評判効果：売上 ${pct}%`,
  reviewsPatience: (pct: string) => `客の忍耐 ${pct}%`,
  reviewAte: (name: string) => `${name}を食べた`,
  reviewLeft: (name: string) => `${name}を待てずに帰った`,
  reviewNew: (n: number) => `新しい口コミ ${n} 件`,
  chatBtn: "おしゃべり",
  chatTitle: (name: string) => `${name}とおしゃべり`,
  chatAffinity: (n: number) => `好感度 ${n}/100`,
  chatLastAte: (name: string) => `前回は${name}`,
  chatRecommended: (name: string) => `あなたのおすすめは${name}`,
  chatTip: (n: string) => `チップ +${n}`,
  chatAffinityUp: (n: number) => `好感度 +${n}`,
  chatOrder: (name: string) => `特別注文：着席して${name}を注文`,
  chatOrderFull: "席が満員のため、特別注文はチップ2倍になりました",
  chatAgain: "もう一度話す",
  chatBack: "客の物語へ戻る",
  chatLocked: "まず1回接客してから話しましょう",
  genBtn: "見た目工房",
  genTitle: "見た目工房",
  genIntro: "一文を入力すると、キーワード解析と固定シードで見た目を生成します。同じ文はいつも同じ見た目。プレビューは無料、保存でコインか寿司コインがかかります。",
  genPromptLabel: "欲しい見た目を一文で",
  genPromptPlaceholder: "例：桜祭りの猫耳店主",
  genExamples: "試してみる",
  genExampleList: ["桜祭りの猫耳店主", "深夜の金色王冠", "海の波の寿司", "星空パーティーの客", "抹茶リボンの店内"],
  genPreview: "プレビュー",
  genDetected: "解析結果",
  genNameLabel: "名前をつける",
  genNamePlaceholder: "名前（16文字まで）",
  genSaveTokens: (n: number) => `${n} 寿司コインで保存して装備`,
  genSaveCoins: (n: string) => `${n} コインで保存して装備`,
  genAlreadyOwned: "すでにコレクションにあります。装備する",
  genSaved: (name: string) => `「${name}」を保存して装備しました`,
  genEquippedToast: (name: string) => `「${name}」を装備しました`,
  genCollection: "マイ生成",
  genCollectionEmpty: "まだ生成した見た目がありません。一文入力してみましょう。",
  genDelete: "削除",
  genDeleteConfirm: "削除しますか？",
  genEquip: "装備",
  genEquipped: "使用中",
  genPromptEmpty: "まず一文入力してください",
  genSlotHint: "部位を選ぶか、文に店主／寿司／客／店内と書くと自動判定します。",
  genCount: (n: number) => `マイ生成 ${n} 件`,
  genFull: "コレクションが満杯です。先に1件削除してください",
  helpSocial: "口コミと常連トーク：客は待ち時間・鮮度・おすすめ・接客をもとに口コミを残し、平均星が売上と忍耐に影響します（メニュー「口コミ掲示板」）。「客の物語」で常連と話し、おすすめや好物を勧めると好感度が上がり、チップや特別注文がもらえます。前回のおすすめも覚えています。掲示板では口コミ任務、返信での低評価挽回、ポイント交換も可能。評判レベルが上がると売上とVIP・評論家の来訪が増え、星が下がると降格します。高評価がバズると限時で客殺到・売上2倍、褒められた寿司は看板メニューとして売値と注文率が永久に上がります。",
  helpAtelier: "見た目工房：「桜祭りの猫耳店主」のような一文で、キーワードとシードから店主・寿司・客・店内の見た目を生成します。同じ文はいつも同じ見た目。プレビュー無料、保存は寿司コインかコイン、装備すると画面が本当に変わります。",
  repLevelTitle: "評判レベル",
  repNext: (count, avg, name) => `次は「${name}」：累計 ${count} 件・平均 ★${avg}`,
  repMaxLevel: "最高の評判レベルです。星を守りましょう",
  repVipCritic: (vip, critic) => `VIP 来訪 +${vip}%・評論家来訪 +${critic}%`,
  repPoints: (n) => `評判ポイント ${n}`,
  repPointsDesc: "高評価でポイント獲得：★5 +3、★4 +2、★3 +1、評論家の高評価は2倍。寿司コイン・加速券・工房の無料生成と交換できます。",
  exchangeTokens: (pts, tok) => `${pts} pt → 寿司コイン ${tok}`,
  exchangeBoost: (pts) => `${pts} pt → 加速券`,
  exchangeGen: (pts) => `${pts} pt → 無料生成`,
  pointsNotEnough: (n) => `ポイント不足です（${n} pt 必要）`,
  exchangeDoneTokens: (n) => `交換成功：寿司コイン +${n}`,
  exchangeDoneBoost: "交換成功：加速券 +1",
  exchangeDoneGen: "交換成功：工房の無料生成 +1",
  reviewQuestsTitle: "口コミ任務",
  questDailyTag: "毎日",
  questStandingTag: "常設",
  todayReviewStats: (n, avg, five) => `今日 ${n} 件・平均 ★${avg}・★5 ${five} 件`,
  questClaim: "受け取る",
  questClaimed: "受取済み",
  questReward: (coins, tokens) =>
    tokens > 0 ? `報酬 ${coins} コイン + 寿司コイン ${tokens}` : `報酬 ${coins} コイン`,
  questFailed: "今日は低評価が出ました。また明日挑戦を",
  replyApology: "謝罪と補償",
  replyThanks: "感謝の返信",
  replyTea: "お茶をごちそう",
  replyLeft: (n, max) => `今日の返信残り ${n}/${max} 件`,
  replyRescued: (stars) => `挽回成功、★${stars} に上がりました`,
  replyTip: (n) => `チップ +${n}`,
  replyReturn: "客がまた来てくれることになりました",
  replyFlat: "客は返信を受け取りました",
  replyCost: (n) => `${n} コイン`,
  replyFree: "無料",
  viralChip: (sec, served, need) => `バズり中 ${sec}s・接客 ${served}/${need}`,
  viralTitle: "口コミがバズった！",
  viralDesc: (sec, need) =>
    `高評価口コミが拡散中：${sec} 秒間、客が殺到し売上 x2、ただし忍耐は短め。${need} 人接客し、帰る客を2人以下に抑えれば大報酬。失敗すると星が下がります。`,
  viralStart: "口コミがバズった！客殺到、売上 x2",
  viralWin: (coins, tokens) => `バズりを乗り切った！報酬 ${coins} コイン + 寿司コイン ${tokens}`,
  viralFail: "バズりに耐えきれず、星が下がりました",
  viralBadge: "バズり",
  signatureTitle: "看板メニュー認定",
  signatureTag: "看",
  signatureDesc: "★4以上の口コミで何度も褒められた寿司は看板メニューに認定：売値 +8%、注文されやすくなり、永久に有効です。",
  signatureProgress: (cur, need) => `高評価で言及 ${cur}/${need}`,
  signatureCertified: (name) => `${name} が看板メニューに認定！売値 +8%`,
  signatureNone: "認定に近い寿司はまだありません。高評価を集めましょう。",
  signatureBadge: "看板メニュー",
  genFreeSave: (n) => `無料生成で保存（残り ${n} 回）`,
  genFreeHint: "評判ポイントは口コミ掲示板で工房の無料生成と交換できます。",
  recReviewQuest: "口コミ任務完了。掲示板で報酬を受け取りましょう",
  guideTitle: "経営任務",
  guideClaim: (reward) => `${reward} 受け取る`,
  guideGo: "行く",
  guideReward: (reward) => `報酬 ${reward} コイン`,
  guideDoneAll: "経営任務を全て完了！ステージと口コミを進めよう",
  guideServe: (n) => `客を${n}人接客`,
  guideMerge: "合体で新しい食材を作る",
  guideGates: (n) => `駅を同時に${n}個保有`,
  guideSpecial: "今日のおすすめを1貫売る",
  guideTea: "お茶処を1つ設置",
  guideDex: (n) => `図鑑を${n}種解放`,
  guideStage: (n) => `第${n}ステージに到達`,
  guideExpand: "ベルトを1回拡張する",
  guideAuto: "広告で自動配膳と自動合成をオンにする",
  guideWaiter: "店員を1人雇う",
  guideReview: (n) => `口コミを${n}件もらう`,
  claimAll: (n) => `一括受取（${n}件）`,
  claimAllTitle: "一括受取の結果",
  claimAllEmpty: "今受け取れる報酬はありません",
  claimTotal: (coins, tokens, tickets) =>
    `合計 +${coins} コイン${tokens > 0 ? `・+${tokens} 寿司コイン` : ""}${tickets > 0 ? `・+${tickets} 加速券` : ""}`,
  buffTitle: (stage) => `第${stage}ステージ報酬：3択ブースト`,
  buffDesc: "この店の永続ブーストを1つ選ぼう（新店舗でリセット、5ステージごとに再選択）。課金・ガチャなし。",
  buffEarn: "収益 +8%",
  buffPatience: "客の忍耐 +12%",
  buffFresh: "鮮度低下 -25%",
  buffCrit: "合体クリティカル率 +3%",
  buffTea: "お茶処の効果 +30%",
  buffSpecial: "おすすめ価格 +10%",
  buffCombo: "コンボ収益アップ",
  buffAddon: "飲み物・小鉢収益 +25%",
  buffOwned: (list) => `店のブースト：${list}`,
  buffNone: "店のブースト：まだなし。第5ステージ完了で選択",
  buffNext: (n) => `あと${n}ステージで次のブースト選択`,
  buffPicked: (name) => `ブースト発動：${name}`,
  buffPending: (n) => `ブースト選択が${n}回分待っています`,
  batchTitle: "一括操作",
  batchAdd: (n) => `出餐 x${n}`,
  batchMerge: (n) => `合体 x${n}`,
  batchUpgrade: (n) => `駅強化 x${n}`,
  batchTotal: (cost) => `合計 ${cost} コイン`,
  batchShort: (cost) => `コイン不足、あと ${cost}`,
  batchConfirm: "実行する",
  batchConfirmLarge: "金額が大きいです。もう一度押して確定",
  batchResult: (n, cost) => `${n}回完了・${cost} コイン使用`,
  batchNone: "今一括実行できるものはありません",
  batchPreviewAdd: (n, cap) => `ベルト ${n} → ${n + cap} 貫（食材費は売値の約35%、合計は目安）`,
  batchPreviewMerge: (n) => `${n}回連続で合体（クリティカルあり）`,
  batchPreviewUpgrade: (name, from, to) => `${name} Lv.${from} → Lv.${to}`,
  autoChipAd: "自動・今日の広告中",
  autoChipPaused: "自動・一時停止中",
  autoChipPartialPaused: "自動・一部停止中",
  autoChipBuy: "自動・広告でオン",
  autoChipLocked: (n) => `自動・あと${n}人接客で解放`,
  saveRecovered: "メインセーブが壊れていたため、バックアップから復旧しました",
  saveSettingsNote: "言語・サウンド・視点・低パフォーマンス・ローカルデータはこの端末に残り、バックアップコードには含まれません。コードはゲーム進行とベルトの皿上限設定を含みます。メインセーブ破損時はバックアップから自動復旧します。",
  lowPerf: "低パフォーマンスモード",
  lowPerfDesc: "粒子・ポップアップ・アニメーションを減らし、フレームレートを下げて省電力。表示情報は同じです。",
  serveHatch: "配膳口",
  beltLimitTitle: "ベルトの皿上限",
  beltLimitDesc: "ベルトに同時に乗せられる皿の最大数。下げても乗っている皿は消えず、満杯の間は配膳が止まるだけです。",
  beltStuckHint: "ベルトが満杯でお金も不足：合体するか、メニュー設定でベルトの皿上限を上げてください。",
  jankHint: "重いですか？低パフォーマンスモードをオンに",
  analyticsTitle: "ローカルデータ",
  analyticsDesc: "この端末だけに記録（アップロードなし）：初回の出餐/合体/駅、ステージ、広告、拡張、復帰回数。バランス調整用。",
  analyticsExport: "JSONを書き出す",
  analyticsClear: "データを消す",
  analyticsClearArm: "もう一度押して消去",
  analyticsCleared: "ローカルデータを消しました",
  analyticsStageMax: (n) => `最高ステージ ${n}`,
  analyticsOffline: (n) => `オフライン復帰 ${n}回`,
  analyticsEventNames: {
    first_add: "初回出餐", first_merge: "初回合体", first_gate: "初回駅設置",
    first_serve: "初回接客", stage_reached: "ステージ到達", ad_click: "広告入口タップ",
    ad_complete: "広告完了（シミュレーション）", expand_buy: "拡張購入", auto_buy: "自動合成ステーション購入",
    offline_return: "オフライン復帰", claim_all: "一括受取", batch: "一括操作",
    buff_pick: "ブースト選択", guide_claim: "経営任務受取",
  },
  errorTitle: "画面でエラーが起きました",
  errorDesc: "進行はこの端末に保存されています。再読み込みで直ることが多く、セーブは消えません。",
  errorReload: "再読み込み",
  stageNextGoal: (label) => `次ステージの目標：${label}`,
  nextUnlock: (label) => `次の解放：${label}`,
  shareBtn: "店をシェア",
  shareText: (shop, stage, served) =>
    `私の「${shop}」は第${stage}ステージ到達、客${served}人接客！寿司畳畳畳で遊ぼう`,
  shareDone: "シェア/コピーしました",
  simNote: "現在はゲーム内シミュレーション版。パック・月額・広告はゲーム内通貨で動き、実費はかかりません。",
};

const STR_KO: Strings = {
  shop: "초밥첩첩첩",
  menuBtn: "메뉴",
  soundTitle: "효과음과 음악",
  musicLabel: "배경 음악",
  trackLabel: "곡",
  trackJazz: "심야 재즈 피아노",
  trackWa: "일본풍 기타",
  trackLight: "경쾌한 소조",
  trackFestival: "일본 축제",
  trackFestivalDesc: "타이코·시노부에·샤미센, 신나는 분위기",
  trackJazzbar: "심야 재즈바",
  trackJazzbarDesc: "피아노·콘트라베이스·브러시",
  trackHealing: "힐링 피아노",
  trackHealingDesc: "느린 피아노와 현악, 가장 조용해요",
  trackUkulele: "경쾌한 우쿨렐레",
  trackUkuleleDesc: "우쿨렐레 스트럼과 휘파람",
  trackKomachiA: "스시 코마치 A(기본)",
  trackKomachiADesc: "새 BGM A버전",
  trackKomachiB: "스시 코마치 B",
  trackKomachiBDesc: "새 BGM B버전",
  trackOldTag: "구버전",
  auditionLabel: "미리 듣기",
  auditionStop: "정지",
  useThisLabel: "이걸로 하기",
  auditionHint: "‘미리 듣기’로 먼저 들어 보고 마음에 들면 ‘이걸로 하기’를 누르세요. 음악과 효과음은 따로 선택·저장됩니다.",
  sfxPackLabel: "효과음 스타일",
  packWood: "나무와 도자기",
  packWoodDesc: "따뜻하고 둥근 나무·도자기 소리(다듬은 버전)",
  packKomachi: "스시 코마치 효과음(기본)",
  packKomachiDesc: "서빙/합치기/코인 등 9종",
  packBell: "방울과 유리",
  packBellDesc: "맑은 방울과 유리 소리",
  packBubble: "물방울과 거품",
  packBubbleDesc: "부드러운 물방울과 거품 소리",
  packClassic: "구버전 효과음",
  packClassicDesc: "이전 버전의 따뜻한 효과음",
  creditsTitle: "소재 출처",
  creditsIntro: "음악과 효과음은 이 게임의 오리지널 연주(타이코·시노부에·피아노·우쿨렐레와 효과음 실시간 합성)이며 제3자 오디오는 없습니다. 이펙트 이미지는 CC0 소재입니다. 작가분들께 감사드립니다.",
  creditsMusic: "배경 음악",
  creditsSfx: "효과음과 이펙트",
  creditsSub: "오리지널 음악 · CC0 이펙트",
  creditsMusicLine: "「일본 축제」「심야 재즈바」「힐링 피아노」「경쾌한 우쿨렐레」와 구버전 3곡 — 이 게임의 오리지널 곡, 실시간 합성 연주",
  creditsSfxLine: "효과음 — 이 게임의 오리지널 합성(나무와 도자기·방울과 유리·물방울과 거품·구버전)",
  creditsFxLine: "Kenney — Particle Pack(이펙트 이미지)",
  spawnRare: (name) => `희귀 재료! ${name}`,
  spawnCrit: (name) => `서빙 크리티컬! ${name}`,
  spawnFee: (fee) => `재료비 -${fee}`,
  buyTitle: "재료 구매",
  buyIntro: "도감에서는 메뉴 최저 등급(기본 접시)만 살 수 있어요. 높은 등급은 합체로 만듭니다. 음료·사이드는 직원 배달이라 도감은 보기만 해요.",
  buyBtn: (cost) => `구매 ${cost}`,
  mergeCrit: (name) => `크리티컬 합성! ${name}`,
  pathAltNote: "대안: 서빙은 메뉴 최저 등급 {base}만 나와요. 높은 등급은 두 개씩 합쳐 쌓아요(미등록 중간 등급 경유 가능, 상한은 메뉴 최고 등급).",
  autoTitle: "자동화",
  autoIntro: "자동 서빙과 자동 합성은 모두 광고로만 켜져요: 손님 60명 서빙 후 하루에 한 번 광고를 보면 그날 하루 자동 서빙(1.2초마다)과 자동 합성(약 3.2초마다)이 켜지고, 둘 다 살 수 있는 스테이션은 없고, 아래 왼쪽 버튼은 자동 서빙만, 오른쪽 버튼은 자동 합성만 맡아 각각 눌러서 일시정지하고 다시 눌러 재개할 수 있으며 서로 영향을 주지 않아요. 일시정지해도 오늘 광고 혜택은 유지되고 광고를 다시 보지 않아도 돼요. 벨트 상한에 닿으면 서빙하지 않고, 합칠 것이 없으면 자동 합성은 기다려요. 자동 합치기는 절제돼요: 그 등급을 기다리는 손님 몫을 남기고 남는 2개만 합쳐요. 기다리는 손님이 없으면 같은 등급 3개 중 2개를 합치고 1개를 판매용으로 남기며. 갓 나온 접시도 3초 뒤부터 합칠 수 있어요. 자동 서빙은 손님이 기다리는 부족한 메뉴를 꼭 먼저 채우고, 수요가 충분하거나 벨트가 붐비면 멈춰 재료비를 낭비하지 않아요.",
  autoLocked: (n) => `잠김: 손님 ${n}명 더 서빙`,
  autoSpawn: "자동 서빙",
  autoMerge: "자동 합성",
  autoAdRunning: "광고 자동 중",
  autoAdPaused: "일시정지",
  autoAdPausedSub: "눌러서 재개 · 광고 불필요",
  autoAdPauseBtn: "눌러서 일시정지",
  autoAdResumeBtn: "눌러서 재개",
  autoPausedToast: (name) => `${name} 일시정지했어요. 오늘 광고 혜택은 그대로이고, 눌러서 재개하면 광고를 다시 보지 않아도 돼요`,
  autoResumedToast: (name) => `${name} 다시 시작했어요`,
  autoAdExplain: "광고 자동 중: 오늘 하루 자동 서빙과 자동 합성이 작동해요",
  autoAdBtn: "하루 1번 광고: 오늘 하루 자동",
  autoSpawnAdBtn: "광고 보고 자동 서빙 켜기",
  autoSpawnAdSub: (sec) => `오늘 하루 자동 · ${sec}초마다`,
  autoSpawnAdOnSub: (sec) => `${sec}초마다 · 눌러서 일시정지`,
  autoSpawnRefund: (coins) => `자동 서빙은 이제 광고로만 켜져요. 기존 자동 서빙 스테이션 비용 ${coins}코인을 전액 환급했어요`,
  autoMergeAdBtn: "광고 보고 자동 합성 켜기",
  autoMergeRefund: (coins) => `자동 합성은 이제 광고로만 켜져요. 기존 자동 합성 스테이션 비용 ${coins}코인을 전액 환급했어요`,
  autoAdLeft: (min, sec) => `광고 자동화 ${min}:${String(sec).padStart(2, "0")}`,
  autoAdDaily: (n) => `오늘 광고 자동화 ${n}회 남음`,
  autoUnlockedToast: "자동화 해제! 광고 보고 오늘 하루 자동 서빙과 자동 합성을 켜세요",
  autoNoCoins: "코인 부족으로 자동화 일시정지",
  autoPopup: "자동",
  helpAuto: "자동 서빙은 메뉴 최저 등급만 부족할 때 채워요. 자동 합성은 남은 같은 등급만 합쳐요(기다리는 손님 몫을 남기고 남는 2개를 합쳐요. 기다리는 손님이 없으면 3개 중 2개를 합치고 1개를 남기며. 새 접시는 3초 뒤부터), 상한은 메뉴 최고 등급이에요.",
  expandTitle: "벨트 확장",
  expandIntro: "벨트는 하나, 한 화면으로 간단하게. 확장해도 새 페이지는 없고 전부 벨트 위에서 업그레이드: 벨트와 좌석 넓히기, 음료 배달, 사이드 배달, 벨트 옆 좌석, 인테리어 업그레이드, 플래그십 인테리어. 음료와 사이드는 정식 메뉴로 손님이 주문하고 직원이 배달해요(벨트에 올리지 않고 합성도 없음), 도감에 들어갑니다. 확장과 직원은 전생 후에도 유지됩니다.",
  expandStage: (lv) => `확장 ${lv}/6`,
  expandNext: (name, cost) => `다음: ${name} · ${cost}코인`,
  expandBuy: (cost) => `확장 ${cost}`,
  expandMax: "최대 확장 완료",
  expandNeed: (n) => `${n}코인 더 필요`,
  expandNames: ["벨트와 좌석 넓히기: 벨트가 넓어지고 대기 손님 상한 증가(최대 6명)", "찻집 확장: 음료를 열어요. 직원을 고용해 추가 주문을 배달, 수익 업", "사이드 카운터 확장: 사이드를 열어요. 준비 공간을 넓혀 수익 업", "벨트 옆 좌석: VIP/평론가 증가", "벨트 인테리어 업그레이드: 합성 크리 확률 12% → 18%", "플래그십 인테리어: 벨트 전체 업그레이드(수익 +15%)"],
  waiterTitle: "서빙 직원",
  waiterDesc: (n, lv, sec) => `직원 ${n}/5명 · Lv.${lv}: 서빙 직원들이 찻집에서 음료와 사이드를 동시에 하나씩 배달해요. 인원이 많을수록 동시 배달이 늘어요. 업그레이드하면 더 빨리 걷고, 왕복 약 ${sec}초 걸려요.`,
  waiterHire: (cost) => `직원 고용 ${cost}`,
  waiterUpgrade: (cost) => `직원 업그레이드 ${cost}`,
  teaRoom: "찻집",
  staffConverted: (n, coins) => `기존 직원 환산: 직원 +${n}명, ${coins}코인 환급`,
  addonPopup: (name, amt) => `${name} +${amt}`,
  expandDone: (name) => `확장 완료: ${name}`,
  helpExpand: "벨트 확장: 벨트 하나 한 화면, 확장은 전부 벨트 위에서. 벨트와 좌석 넓히기, 음료 배달, 사이드 배달, 벨트 옆 좌석, 인테리어 업그레이드, 플래그십 인테리어. 음료와 사이드는 정식 메뉴로 손님이 주문하고 직원이 배달해요(벨트에 올리지 않고 합성도 없음), 도감에 등록돼요. 벨트 중앙에 찻집이 있고 여러 직원이 동시에 하나씩 배달해요. 직원이 없는 동안에는 손님이 음료·사이드를 주문하지 않아 막히지 않아요. 전생 후 유지.",
  stageTitle: "스테이지",
  stageLevel: (n) => `${n}/50단계`,
  stageCapDone: (amt) => `50단계 완료! 1구간 완료, 이후 단계는 다음 버전에서 열려요. 계속 벌고 도감을 모아보세요 +${amt}코인`,
  stageGoalServe: (n) => `손님 ${n}명 서빙`,
  stageGoalEarn: (n) => `${n}코인 벌기`,
  stageGoalAddon: (n) => `음료/사이드 ${n}개 판매`,
  stageGoalFive: (n) => `별5 리뷰 ${n}개`,
  stageGoalMerge: (n, tier) => `${tier}등급 이상 초밥 ${n}개 만들기`,
  stageReward: (n) => `보상 ${n}코인`,
  stageDone: (n: number, amt: string, tier: number, name: string) => `${n}단계 완료! +${amt}, 기본 접시는 ${tier}등급 ${name}`,
  stageIntro: "단계 상승 조건은 접대 인원＋비용 두 가지예요. 다음 요리를 개발비로 해금하는 팝업이 떠요. 손님은 등록·해금된 메뉴만 주문하고, 단계가 주문 등급을 제한하지 않아요.",
  sfxLabel: "효과음",
  volumeLabel: "음량",
  soundOn: "켜기",
  soundOff: "끄기",
  muteLabel: "음소거",
  unmuteLabel: "음소거 해제",
  soundDesc: "처음 화면을 누르면 재생이 시작되고, 설정이 저장됩니다.",
  saveTitle: "저장 백업",
  saveDesc: "진행 상황은 이 기기에도 저장됩니다. 다른 기기나 웹 버전으로는 백업 코드로 옮길 수 있습니다.",
  exportBtn: "백업 코드 만들기",
  copyBtn: "복사",
  copiedToast: "백업 코드가 복사되었습니다",
  copyFail: "복사에 실패했습니다. 직접 선택해 복사하세요",
  importBtn: "백업 코드 가져오기",
  importArm: "현재 진행 상황을 덮어쓸까요? 다시 눌러주세요",
  importDone: "진행 상황을 가져왔습니다",
  importInvalid: "유효하지 않은 백업 코드입니다",
  saveCodePlaceholder: "여기에 백업 코드를 붙여넣으세요",
  loading: "초밥첩첩첩 준비 중…",
  coinLabel: (n) => `코인 ${n}`,
  coinSymbol: "원",
  combo: (n, m) => `콤보 x${n} (수익 x${m})`,
  collectionBtn: (n) => `도감 ${n}/99`,
  branchBtn: "지점",

  langBtn: "언어",
  langTitle: "언어 / Language",
  langDesc: "화면 언어를 선택하세요. 진행 상황은 그대로입니다.",
  achievementsBtn: (n, total) => `업적 ${n}/${total}`,
  income: (m) => `수익 x${m}`,
  served: (n) => `${n}명 접대`,
  saved: "저장됨",
  saveFailed: "저장 실패",
  saveLoadFail: "저장 데이터를 불러오지 못해 새 가게로 시작합니다",
  branchProgress: (cost, name, coins) => `${cost} 모아 ${name} 열기 (현재 ${coins})`,
  allBranches: "모든 지점 오픈! 도감과 콤보에 도전하세요",
  nextStep: "다음 수",
  shortBy: (n) => ` (${n}코인 부족)`,
  earlyHint: "손님 머리 위가 먹고 싶은 초밥입니다. 앞까지 오면 먹고 큰돈을 냅니다. 스테이션을 지나도 입금됩니다.",
  placing: (name, cost) => `빈 칸을 눌러 ${name} 설치 (${cost}코인)`,
  cancel: "취소",
  cancelPlacingAria: "스테이션 설치 취소",
  recommended: "추천",
  recPrefix: "추천: ",
  navLabel: "경영 액션",
  addTitle: "서빙",
  addIcon: "서",
  addSub: (name, n, max) => `${name} ${n}/${max}`,
  addAria: (rec, cost, n) => `${rec}서빙, ${cost}코인, 현재 ${n}개`,
  mergeTitle: "합쳐 승급",
  mergeIcon: "합",
  mergeSub: (from, to) => `${from}→${to}`,
  mergeNone: "합칠 쌍 없음",
  mergeAria: (rec, from, to, cost) => `${rec}합쳐 승급, ${from} 2개를 ${to}로, ${cost}코인`,
  mergeNoneAria: "합쳐 승급, 같은 등급 쌍이 없습니다",
  gateTitle: "스테이션 추가",
  gateIcon: "역",
  gateSub: (n) => `${n}/8 · 5종류`,
  gateSubRec: (n, name) => `${n}/8 · ${name} 추천`,
  addGateAria: (rec, cost) => `${rec}스테이션 추가, ${cost}코인, 계산대·급행·냉장·셰프·찻집 중 선택`,
  upgradeTitle: "스테이션 강화",
  upgradeIcon: "강",
  upgradeSub: (name, lv) => `${name} Lv.${lv}→${lv + 1}`,
  upgradeNone: "스테이션 없음",
  upgradeAria: (rec, name, lv, cost) => `${rec}스테이션 강화, ${name} 레벨 ${lv}, ${cost}코인`,
  upgradeNoneAria: "스테이션 강화, 아직 없습니다",
  beltFull: "벨트가 가득 찼어요. 합치거나 손님이 먹기를 기다리거나, 메뉴에서 벨트 접시 상한을 올려 보세요",
  notEnough: (cost) => `코인 부족, ${cost} 필요`,
  noPair: "합칠 같은 등급 초밥이 없습니다",
  gateFull: "스테이션 칸이 모두 찼습니다",
  noGateUpgrade: "강화할 스테이션이 아직 없습니다",
  converted: (name) => `${name}(으)로 바꿨습니다 (레벨 유지)`,
  removed: (refund) => `철거하고 ${refund}코인 환불`,
  switched: (name) => `${name}(으)로 전환`,
  opened: (name) => `${name} 오픈! 전체 수익 영구 상승`,
  needPrev: "이전 지점을 먼저 여세요",
  resetDone: "새 가게 오픈!",
  placeHint: (name) => `벨트의 빈 칸을 눌러 ${name} 설치`,
  gateDone: (name) => `${name} 완성`,
  tierBang: (name) => `${name}!`,
  comboEnd: (n) => `콤보 x${n} 종료`,
  chefRestock: "셰프 보충",
  waited: "너무 오래 기다렸어요…",
  waitedCombo: "너무 오래 기다렸어요… 콤보 절반",
  rush: (mult, sec) => `가속 x${mult}・${sec}초`,
  freshTip: (n) => `신선 팁 +${n}`,
  keepFresh: (n) => `신선도 +${n}`,
  teaServed: (sec) => `기분 회복 +${sec}초`,
  teaTip: (n) => `찻값 +${n}`,
  gateNow: (lv) => `현재 Lv.${lv}`,
  gateNext: (lv) => `다음 Lv.${lv}`,
  gateMaxed: "최대 레벨. 효과는 위와 같습니다",
  recTeaGate: "손님 인내심이 한계입니다. 찻집을 추가하세요",
  mergedTo: (name, pct) => (pct === undefined ? `${name}(으)로 합체!` : `${name}(으)로 합체! ${pct}%`),
  mergePartner: "합체",
  needWaiterHint: "직원이 없어 음료·사이드 주문이 없어요. 찻집을 눌러 고용하세요",
  needAddonHint: "음료·사이드가 아직 메뉴에 없어요. 손님이 주문하지 않아 직원도 배달할 게 없어요. 눌러서 등록하세요",
  dishWaiterOnly: "직원 전용 배달 · 벨트에 올리지 않음",
  legacyDishRefund: (n, coins) => `오래된 음료·사이드 ${n}개 정리, 재료비 ${coins}코인 환급`,
  menuDelisted: (name) => `${name} 등록 해제: 손님이 주문하지 않고, 벨트 위 접시는 회수되지 않고 계속 돌아요`,
  tipSuffix: " 팁",
  unlock: (name) => `도감 해금 ${name}!`,
  staleSoon: (name) => `${name} 신선도가 떨어지고 있어요`,
  discardTitle: "쓰레기통에 버릴까요?",
  discardBody: (name, tier, fresh) => `${name}(${tier}등급) 신선도가 ${fresh}%만 남았어요. 버리면 벨트에서 사라져 자리가 비지만 코인은 돌려받지 못해요. 취소하면 그대로 남아 팔거나 합칠 수 있어요.`,
  discardConfirm: "버리기",
  discardCancel: "그대로 두기",
  discardFresh: "아직 신선해서 버릴 필요 없어요",
  discardHint: "신선도가 떨어졌어요. 한 번 더 누르면 버릴 수 있어요",
  discardTapHint: "두 번 눌러 버리기",
  discardDone: (name) => `신선도가 떨어진 ${name}을(를) 버렸어요(환불 없음)`,
  discardAria: (name, fresh) => `${name}, 신선도 ${fresh}%, 두 번 눌러 버리기`,
  eating: "맛있다!",
  whoVip: "VIP",
  whoCat: "고양이 손님",
  whoGuest: "손님",
  recBranch: (name) => `코인이 모였습니다. ${name}으로 환생: 코인과 스테이션 초기화, 수익 영구 x1.6`,
  recWaitMerge: (who, name) => `${who}이(가) ${name}을 기다립니다. 합쳐서 만드세요`,
  recWaitAdd: (who, name) => `${who}이(가) ${name}을 기다립니다. 서빙하세요`,
  recWaitMergeUp: (who, name) => `${who}이(가) ${name}을 기다립니다. 합쳐서 올라가세요`,
  recWaitAddMat: (who, name) => `${who}이(가) ${name}을 기다립니다. 계란말이를 서빙해 합체 재료로`,
  recUnlock: (from, to) => `${from} 2개를 ${to}(으)로 합쳐 도감 해금`,
  recLowBelt: (n) => `벨트에 ${n}개만 남았습니다. 서빙해 채우세요`,
  recFreshGate: "신선도가 떨어지고 있습니다. 냉장 스테이션으로 가격을 지키세요",
  recDup: (name, n, to) => `${name}이(가) ${n}개. ${to}(으)로 합쳐 비싸게 파세요`,
  recGate: (n, name) => `${n}번째 스테이션 추가. ${name}은 어떠세요?`,
  recGateSave: (n) => `${n}만 더 벌면 스테이션 추가 가능. 종류를 정해 두세요`,
  recUpgrade: (name, lv) => `${name}을 Lv.${lv}로 강화, 효과가 바로 강해집니다`,
  recGateMore: (name) => `스테이션을 하나 더. ${name}이(가) 아직 없습니다`,
  recMergeValue: (to, from) => `${to}(으)로 합치세요. 1개가 ${from} 2개보다 비쌉니다`,
  recSaveBranch: (name) => `${name} 개점 자금이 거의 모였습니다. 낭비는 참으세요`,
  recAdd: "한 개 서빙해 벨트를 북적이게",
  recWait: "손님이 먹고 버는 것을 기다리세요. 다음 수는 곧 옵니다",
  offlineTitle: "돌아오셨네요!",
  offlineDesc: "없는 동안에도 가게가 영업해 벌어들인 금액은",
  coinsUnit: (n) => `${n}코인`,
  claim: "받기",
  claimAria: "오프라인 수익 받기",
  closePanel: "패널 닫기",
  collectionTitle: (n) => `초밥 도감 ${n}/99`,
  drinkDexTitle: (n) => `음료 도감 ${n}/12`,
  unlockIntro: "높은 등급은 코인으로 차례로 해금해요(상한은 이번 단계+7). 해금 후 등록 여부는 자유롭게 골라요. 손님은 등록·해금된 메뉴만 주문하고, 단계 상승 때도 해금 팝업이 떠요.",
  unlockBtn: (cost) => `해금 ${cost}`,
  unlockFirst: (name) => `먼저 도감에서 ${name} 해금`,
  unlockSequential: "차례로 해금해 주세요",
  unlockStageCap: (n) => `해금은 스테이지+7(${n}등급)까지예요. 먼저 진행해 주세요`,
  unlockDone: (name, tier) => `${name} Lv.${tier} 해금!`,
  buyBaseOnly: (name: string) => `도감에서는 기본 접시 ${name}만 살 수 있어요. 높은 등급은 합성으로`,
  buyMergeOnly: "합성으로 획득",
  stageUnlockTitle: (level: number) => `${level}단계 도달!`,
  stageUnlockBody: (name: string, tier: number, cost: string) => `더 고급 요리로 업그레이드: ${name}(Lv.${tier}) 개발비 ${cost} 코인이 필요해요. 해금할까요?`,
  stageUnlockHint: "해금 후 등록 여부는 자유롭게 골라요. 자동 메뉴는 자동으로 따라 교체돼요.",
  stageUnlockShort: (short: string) => `코인이 ${short} 부족해요. 먼저 더 벌어 오세요`,
  stageUnlockYes: (cost: string) => `예 · 해금 (${cost})`,
  stageUnlockNo: "아니요 · 나중에",
  stageUnlockLater: (name: string) => `좋아요, ${name}은(는) 나중에 도감에서 직접 해금하세요`,
  stageUpBtn: (next, cost) => `${next}단계로・${cost}`,
  stageUpShort: (short) => `단계 업까지 ${short} 부족`,
  menuListBtn: "메뉴 등록",
  menuIntro: "메뉴는 기본 3칸, 코인으로 12칸까지 살 수 있어요. 손님은 등록·해금된 초밥만 주문하고, 낮은 등급이 많고 높은 등급은 적지만 최고 등급도 주문받아요. 특선·긴급·단골·두 번째 접시도 메뉴를 따라요. 서빙은 최저 등급만, 합성은 미등록 중간 등급을 거쳐 최고 등급까지 가능해요. 음료·사이드도 칸을 차지하고 등록했을 때만 주문되며 직원이 배달해요.",
  menuSlots: (x, y) => `등록 ${x}/${y}칸`,
  menuBuySlot: (cost) => `칸 구매 ${cost}`,
  menuSlotMax: "메뉴 칸 가득 참(12칸)",
  menuOneClick: "한 번에 등록: 해금한 최고 등급으로 칸 채우기(자동 메뉴로 복귀, 이후 해금/단계 상승에 따라 교체)",
  menuOneClickDone: "최고 등급을 등록했어요. 자동 메뉴가 따라 교체돼요",
  menuAutoNote: "기본 등록 중: 단계 상승·새 해금 시 자동 교체",
  menuCustomNote: "직접 고른 등록: 단계가 올라도 유지",
  menuFull: (n) => `메뉴 칸이 가득 찼어요(${n}칸). 내리거나 칸을 사세요`,
  menuLastSushi: "마지막 등록 초밥은 내릴 수 없어요(손님이 주문할 게 없어요)",
  menuMergeFirst: (name: string) => `${name}은(는) 아직 미등록이에요. 등록해서 합성 상한을 올리세요`,
  menuSpecialFirst: (name) => `특선은 등록 메뉴만 가능해요. ${name} 먼저 올리세요`,
  menuKeepHint: "바꾸지 않은 메뉴는 해금한 최고 초밥을 자동 등록하고, 음료·사이드가 열리면 우선 칸을 차지해요(직원이 배달할 수 있게). 해금/단계 상승/확장에 따라 교체되고, 직접 바꾸면 선택이 유지돼요.",
  menuSlotDone: (n) => `메뉴가 ${n}칸으로 늘었어요`,
  menuSushiSec: "초밥",
  menuDrinkSec: "음료",
  menuSideSec: "사이드",
  menuOnTag: "등록 중",
  stageServeLine: (have, need) => `①손님 접대 ${have}/${need}명`,
  stageSideLabel: "단계 작은 임무(단계 상승을 막지 않아요)",
  stageSideDone: (amt) => `작은 임무 완료 +${amt}코인`,
  autoMergeRule: "자동 합성은 그 등급을 기다리는 손님 몫을 남기고 남는 2개만 합쳐요. 기다리는 손님이 없으면 같은 등급 3개 중 2개를 합치고 1개를 판매용으로 남기며. 새 접시는 3초 뒤부터 합칠 수 있어요. 미등록 중간 등급 경유 가능, 상한은 메뉴 최고 등급이에요.",
  spawnNoCoins: (short) => `재료비가 부족해요. ${short} 더 있어야 서빙할 수 있어요`,
  spawnCostNote: "서빙은 메뉴 최저 등급(기본 접시)만 나와요. 재료비는 가격의 35%예요. 높은 등급은 합성으로 만들어요. 서빙 치명타는 등급을 뛰지 않고 기본 접시 하나 더, 벨트가 가득하면 코인이 돼요.",
  stageUpFee: (cost) => `②단계 업 비용 ${cost}: 접대 달성 후 지불, 부족분 표시, 부족하면 계속 벌어요`,
  recStageUp: (next, cost) => `접대 달성! ${cost} 내고 ${next}단계로`,
  recStageSave: (short) => `접대 달성! ${short} 더 벌면 단계 업 비용을 낼 수 있어요`,
  recUnlockDish: (name, cost) => `도감에서 ${cost}로 ${name} 해금하면 합체할 수 있어요`,
  waiterIdle: "확장은 10단계부터 열려요. 확장 Lv2로 찻집이 열리면 여기서 직원을 고용해 병행 배달하세요",
  addonLocked: "음료·사이드는 확장으로 열려요: 음료 Lv2, 사이드 Lv3(확장은 10단계부터)",
  sideDexTitle: (n) => `사이드 도감 ${n}/12`,
  dishPrice: (lv, price) => `Lv.${lv} · 판매가 ${price}`,
  dishMade: (n) => ` · ${n}개 제작`,
  branchTitle: "지점과 벨트",
  gateTypeTitle: "스테이션 종류 선택",
  helpTitle: "게임 설명",
  helpBtn: "게임 설명",
  helpMenuSub: "목표부터 모든 시스템까지 한 번에 정리",
  helpIntro: "블루 노렌 스시에 오신 것을 환영합니다! 심야 회전초밥집을 운영하며 초밥을 벨트에 올리고 손님 주문을 만족시켜 코인을 벌고 가게를 키워 나가는 게임입니다. 순서대로 읽으면 모든 버튼과 시스템을 알 수 있고, 필요한 부분만 봐도 됩니다.",
  helpClose: "설명 닫기",
  helpSections: [
    ["목표: 어떻게 버나요", "손님은 벨트 옆에 앉아 있고, 머리 위 말풍선에는 먹고 싶은 초밥, 아래에는 인내심 바가 표시됩니다. 그 접시가 손님 앞에 오면 먹고 큰돈을 냅니다. 손님을 연속으로 만족시키면 콤보가 쌓여 수익이 오릅니다. 접시는 스테이션을 지날 때마다 입금이나 효과를 받습니다. 인내심이 다하면 손님이 떠나고 콤보가 절반이 되니, 기다리는 손님의 주문을 먼저 만드세요. 접시는 돌수록 조금씩 신선도가 떨어지고 가격도 내려가지만, 미리 경고가 나옵니다. 손님은 메뉴에 등록된 해금 초밥만 주문하고, 낮은 등급일수록 많고 높은 등급일수록 적지만 최고 등급도 주문받아요. 4등급부터 코인으로 차례로 해금하고, 등록은 자유롭게 골라요(예: 2~4등급, 나중에 10~15등급). 신선도가 65% 아래로 떨어지면 가장 덜 신선한 접시 옆에 손가락 힌트가 따라다니고, 그 접시를 두 번 눌러 버릴 수 있어요."],
    ["네 가지 조작 버튼", "서빙: 코인을 써서 메뉴 최저 등급 접시만 벨트에 올립니다. 높은 등급은 바로 나오지 않아요. 서빙 치명타도 등급을 뛰지 않고 기본 접시 한 개 더 또는 코인이 됩니다. 합체: 같은 등급 접시 두 개를 한 등급 위로 합치고, 12% 확률로 치명타가 터져 두 등급을 뜁니다. 미등록 중간 등급을 거쳐도 되고, 상한은 메뉴 최고 등록 등급입니다. 도감에서는 기본 접시만 살 수 있어요. 스테이션 추가: 벨트 안쪽 빈자리에 새 스테이션을 놓습니다. 스테이션 강화: 기존 스테이션을 올려 효과를 강하게 합니다. 후반에는 ×10 일괄 작업도 가능하고, 큰 금액은 먼저 확인 창이 떠서 실수로 많이 쓰는 일이 없습니다."],
    ["손님 말풍선으로 합체 경로 보기", "손님이 주문한 초밥을 어떻게 만드는지 모르겠다면 머리 위 음식 말풍선을 누르세요. 메뉴 최저 등급부터 목표까지의 합체 경로, 부족한 재료, 예상 비용이 표시되고 그 자리에서 서빙이나 합체도 할 수 있습니다. 고양이 손님은 팁을 주고, VIP는 고급 초밥을 주문하며 더 많이 내지만 인내심이 가장 짧습니다. 음식 평론가와 단골을 잘 대접하면 추가 혜택이 있습니다."],
    ["스테이션과 자동화", "스테이션은 벨트 안쪽에 놓고 접시가 지날 때마다 발동합니다. 계산대: 판매가의 약 5.4%부터 입금, 레벨마다 +2.2포인트. 급행: x2.4부터 가속, 시간도 늘어납니다. 냉장: 신선도 +15부터, 이미 신선하면 팁. 셰프: 합체 확률 28%부터, 쿨다운도 짧아집니다. 찻집: 6초마다 차로 기다리는 손님 기분 회복(절반까지), 필요 없으면 찻값. 스테이션을 누르면 현재와 다음 레벨 수치를 볼 수 있고, 레벨이 오르면 스테이션도 커지고 빛납니다. 자동 서빙과 자동 합성은 살 수 있는 스테이션이 없고, 손님 60명 서빙 후 하루에 한 번 광고를 보면 그날 하루 자동 서빙(1.2초마다)과 자동 합성(약 3.2초마다)이 켜지며, 아래 두 버튼으로 각각 일시정지／재개할 수 있고 광고를 다시 보지 않아도 돼요. 8자형 가게의 중앙 교차점에 놓으면 한 바퀴에 두 번 발동합니다."],
    ["찻집과 서빙 직원", "직원은 한 가지 일만 해요. 손님이 음료나 사이드를 주문하면 한가한 직원이 벨트 중앙 찻집에서 하나를 받아 트레이로 그 손님에게 가져다줍니다. 건네면 손님이 돈을 내고 인내심이 회복되며, 직원은 찻집으로 돌아가 대기해요. 한 명이 한 번에 하나만 나르므로 인원수가 동시 배달 수예요. 손님이 많으면 더 고용하세요. 업그레이드하면 더 빨리 걸어요. 음료와 사이드는 모두 직원 배달이며 벨트에 올리지 않아요. 직원이 없어도 막히지 않아요. 고용하기 전에는 손님이 음료·사이드를 주문하지 않아요. 서빙과 합성은 매일 광고 자동, 인내심은 찻집 스테이션이 맡아요. 사장님은 안쪽 왼쪽 위에 작게 서 있어요. 누를 필요 없어요."],
    ["오늘의 특선, 황금 접시, 긴급 주문", "매일 오늘의 특선 3종을 고를 수 있습니다(상단 바나 메뉴에서). 손님이 더 자주 주문하고 가격이 +40%이며 표시가 붙습니다. 벨트에는 가끔 반짝이는 황금 접시가 나타납니다. 30초 안에 누르면 큰 코인과 스시 코인 5개를 받습니다. 처음 15초는 손님이 먹을 수 없고, 그 뒤에는 손님이 먼저 먹어 버릴 수 있습니다(가격은 3배). 긴급 주문이 나타나면 시간 안에 지정 초밥을 먹이면 보너스를 받고, 주문을 누르면 합체 경로도 볼 수 있습니다."],
    ["임무, 업적, 보상 받기", "경영 임무는 12단계로, 순서대로 하면 게임 흐름을 익히고 코인도 받습니다. 일일 임무는 매일 3개, 자정에 초기화되며 모두 받으면 가속권을 줍니다. 업적은 이정표마다 코인을 주고 진행도가 계속 쌓입니다. 메뉴 상단의 '한 번에 받기'로 받을 수 있는 보상을 한꺼번에 회수할 수 있고, 빨간 숫자가 대기 중인 개수입니다."],
    ["손님 리뷰, 입소문, 단골 대화", "손님은 먹은 뒤나 너무 기다려 떠난 뒤 리뷰를 남깁니다. 별점은 대기 시간, 신선도, 특선, 서비스로 정해지고 평균 별점이 수익과 손님 인내심에 영향을 줍니다. 메뉴 '손님 리뷰 벽'에서는 리뷰 임무, 낮은 별점에 답글로 만회하기, 입소문 포인트를 스시 코인·가속권·무료 외관 생성으로 바꾸기가 가능합니다. 입소문 등급이 오르면 수익이 늘고 VIP와 평론가가 자주 오며, 별점이 너무 떨어지면 강등됩니다. 여러 번 칭찬받은 초밥은 대표 메뉴로 인증되어 가격과 주문률이 영구히 오릅니다. 호평이 폭발하면 한동안 손님이 몰리고 수익이 두 배가 됩니다. '손님 이야기'에서 단골과 대화해 특선이나 좋아하는 메뉴를 추천하면 호감도가 오르고 팁과 전용 주문을 받을 수 있으며, 지난 추천도 기억합니다."],
    ["벨트 확장, 상점, 외관", "후반 코인은 벨트 6단계 확장에 쓸 수 있습니다. 벨트 하나 한 화면, 새 페이지는 없습니다: 벨트와 좌석 넓히기, 음료 배달, 사이드 배달, 벨트 옆 좌석, 인테리어 업그레이드, 플래그십 인테리어(수익 +15%). 음료와 사이드는 정식 메뉴라 메뉴 칸을 차지하고, 등록한 것만 손님이 주문하며 직원이 배달합니다(벨트에는 올리지 않아요). 벨트 중앙 찻집에서 음료와 사이드를 배달하는 직원도 최대 3명 고용할 수 있습니다. 메뉴 '상점과 인테리어'에서는 코인과 이벤트 스시 코인으로 사장님·초밥·손님·고양이 손님·가게 외관을 바꾸고, 자기 가게 이름도 지을 수 있습니다(상단 바와 간판에 표시). '외관 공방'에서는 한 문장만 입력하면 전용 외관을 생성하는데, 같은 문장은 언제나 같은 외관이고 미리보기는 무료, 저장은 유료이며 장착하면 화면이 실제로 바뀝니다. 외관은 귀여움만 팔고 강함은 팔지 않습니다."],
    ["도감, 스테이지, 부스트", "재료는 총 99등급으로 계란말이부터 최고 등급까지 합쳐 나갑니다. 도감 세트(클래식 3종, 전설 3종 등)를 모으면 영구 수익 보너스가 있습니다. 스테이지는 수백 개가 이어지고 목표는 손님 서빙, 코인 벌기, 음료·사이드 판매, 별 5개 리뷰, 새 재료 만들기로 바뀝니다. 5스테이지마다 가게 부스트를 3개 중 1개 고를 수 있습니다(수익, 인내심, 신선도, 치명타율, 차 효과). 새 가게를 열면 초기화되고 다시 고를 수 있습니다.단계 상승은 접대 인원과 비용 두 가지 조건이며 실패도 제한 시간도 없어요. 옛 목표는 작은 임무가 되어 보상만 줘요. 메뉴는 기본 3칸에서 12칸까지 살 수 있고 손님은 등록된 해금 메뉴만 주문해요. 서빙은 최저 등급만, 높은 등급은 합체로 만들어요. 단계 상승 때 다음 요리를 바로 해금하는 팝업이 떠요."],
    ["광고와 결제 안내", "현재 버전은 실제 돈을 받지 않습니다. 하루에 한 번 광고를 보면 그날 하루 자동 서빙과 자동 합성이 켜지고, 다음 날 다시 봐야 합니다. 자동 서빙과 자동 합성은 광고 속도 고정이며 살 수 있는 스테이션은 없고, 아래 버튼으로 자동 서빙과 자동 합성을 각각 일시정지／재개할 수 있으며 재개할 때 광고를 다시 보지 않아도 돼요. 현재 광고는 게임 안의 모의 영상으로 무료입니다. 상점의 스타터 팩, 월정액 카드, 광고 제거도 게임 안 모의로 코인이나 스시 코인으로 작동해 실제 돈이 빠져나가지 않습니다. 가속권은 10분 동안 수익을 두 배로 하고, 오프라인 수익을 받을 때도 두 배로 만들 수 있습니다."],
    ["새 가게로 다시 도전(선택)", "돈이 모이면 벨트 모양이 다른 지점(타원형, U자형, 육각형, 8자형)을 열 수 있습니다. 새 가게는 자발적인 재도전으로, 코인·스테이션·벨트 위 초밥·콤보는 작은 가게부터 다시 시작하지만 도감, 업적, 연 지점, 손님 이야기, 외관, 확장, 서빙 직원은 유지되고 명성 별로 수익이 영구히 x1.6 됩니다. 열지 않고 이 가게를 계속 키워도 전혀 문제없습니다. 연 지점끼리 전환하면 벨트 모양만 바뀌고 아무것도 초기화되지 않습니다."],
    ["오프라인 수익, 저장, 설정", "자리를 비운 동안에도 가게는 영업하고, 다음에 열 때 자동 영업은 15분 뒤 멈추고, 다시 들어오면 재시작됩니다(하루에 몇 번이든). 진행도는 자동 저장되며, 메뉴의 저장 백업으로 백업 코드를 만들면 다른 기기나 웹 버전에 붙여 넣어 진행도를 옮길 수 있습니다. 언어(다섯 가지), 음악 곡, 효과음, 음량, 저성능 모드는 메뉴에서 바꿀 수 있고 설정은 기억됩니다. 벨트 전체가 고정된 한 화면에 들어와 드래그나 확대가 필요 없습니다. 세로와 가로 모두 플레이할 수 있습니다."],
    ["초보자 팁", "먼저 화면 상단의 '다음 수' 안내를 따르세요. 빛나는 버튼이 지금 가장 가치 있는 조작입니다. 기다리는 손님의 주문을 먼저 만족시키고 콤보를 끊지 마세요. 초반 코인은 서빙과 합체에 쓰고, 벨트가 붐비기 시작하면 스테이션을 추가하세요. 스테이션은 손님 앞이나 긴 구간에 놓으면 효과적입니다. 매일 특선을 고르고 일일 임무와 점장 선물을 받으세요. 막히면 경영 임무의 다음 목표를 보세요. 보통 그게 가장 가성비 좋은 투자입니다."],
  ],
  achievementsTitle: "업적",
  unknownTier: "???",
  tierPrice: (tier, price) => `Tier ${tier} · 판매가 ${price}`,
  madeCount: (n) => ` · ${n}개 제작`,
  setBonus: (pct, active) => `수익 +${pct}%${active ? " 적용 중" : ""}`,
  fullCollection: "도감 완성",
  branchDesc: "새 지점은 환생입니다. 코인·스테이션·초밥·콤보는 초기화되고 도감·업적·연 지점·장식은 남으며, 명성 별로 수익이 영구 x1.6 됩니다.",
  current: "영업 중",
  switchTo: "전환",
  openShop: (cost) => `열기 ${cost}`,
  locked: "잠김",
  branchAriaCurrent: (name) => `${name} 영업 중`,
  branchAriaSwitch: (name) => `${name}(으)로 전환`,
  branchAriaBuy: (name, cost) => `${name} 열기, ${cost}코인`,
  branchAriaLocked: (name) => `${name} 아직 잠김`,
  gateTypeDesc: "스테이션마다 효과가 다르고 위치도 중요합니다: 급행은 손님 앞, 냉장은 긴 구간, 셰프는 접시가 모이는 곳, 찻집은 손님 인내심을 지켜줍니다.",
  fig8Note: "8자형 중앙 교차점은 한 바퀴에 두 번 발동합니다.",
  chooseGateAria: (rec, name, cost) => `${rec}${name} 선택, ${cost}코인`,
  centerNote: " (교차점: 한 바퀴에 두 번 발동)",
  upgradeGateBtn: (lv, cost) => `강화 Lv.${lv} → ${lv + 1} (${cost}코인)`,
  upgradeGateAria: (lv, cost) => `이 스테이션을 레벨 ${lv}로 강화, ${cost}코인`,
  convertTitle: (cost) => `다른 스테이션으로 변경 (레벨 유지, ${cost}코인)`,
  convertAria: (name) => `${name}(으)로 변경`,
  removeGateBtn: "스테이션 철거 (일부 환불)",
  gateAria: (name, lv, center) => `${name} 레벨 ${lv}${center ? " (교차점, 한 바퀴에 두 번 발동)" : ""}, 눌러서 상세 보기`,
  emptySlotAria: "빈 칸, 눌러서 스테이션 설치",
  emptyCenterAria: "교차점 빈 칸, 한 바퀴에 두 번 발동, 눌러서 설치",
  branchRecAria: (rec) => `지점 (추천: ${rec})`,
  helpParas: [
    "손님은 벨트 옆에 앉고 머리 위에 먹고 싶은 초밥이 뜹니다. 앞까지 오면 먹고 큰돈을 냅니다. 연속으로 만족시키면 콤보 보너스, 너무 오래 기다리게 하면 손님이 떠나고 콤보가 절반이 됩니다. 벨트에 없는 초밥을 주문한 손님은 만들 시간을 기다려 줍니다. 손님 머리 위 주문 버블을 누르면 합체 경로와 부족한 재료를 볼 수 있습니다.",
    "고양이 손님은 팁을 주고, VIP는 고급 초밥을 주문해 두 배 넘게 내지만 인내심이 가장 짧습니다.",
    "위쪽 '다음 수'는 주문과 벨트 상황을 보고 지금 가장 누를 가치가 있는 버튼(빛나는 버튼)을 가리킵니다. 네 버튼의 회수 속도는 비슷합니다: 서빙은 보충, 합체는 가격 상승, 스테이션 추가는 발동 지점 증가, 강화는 효과 상승입니다.",
    "스테이션은 계산대·급행·냉장·셰프·찻집 다섯 종류입니다. 찻집은 기다리는 손님의 인내심을 회복시켜 줍니다. 초밥은 돌수록 신선도가 떨어져 가격도 내려가며, 떨어지기 전에 경고가 뜹니다. 접시는 신선도가 떨어져도 회수되지 않고 가치만 내려갑니다. 초반 지점은 느리지만 뒤 지점일수록 빨리 떨어져 냉장과 급행이 중요해집니다 (이미 신선한 접시에서는 냉장이 팁도 만듭니다).",
    "같은 등급 2개를 합쳐 상위 등급으로 만들고 도감과 세트 보너스를 해금하세요. 돈을 모아 지점을 열면 벨트 모양이 바뀌고, 8자형 교차점 스테이션은 한 바퀴에 두 번 발동합니다.",
    "오프라인에서도 영업합니다. 다음에 열 때 수익을 받으세요. 진행 상황은 자동 저장됩니다.",
  ],
  statServed: "접대한 손님",
  statCombo: "최고 콤보",
  statEarned: "누적 수익",
  incomeBoardTitle: "수익 순위",
  incomeBoardSub: (n) => `이번 판 수익 ${n}`,
  incomeBoardIntro: "이 기기에만 저장되는 로컬 기록이며 전체 서버 순위가 아닙니다. 새 지점을 열면(환생) 이전 가게의 이번 판 수익이 기록되고, 진행 중인 판도 실시간으로 순위에 들어갑니다.",
  incomeBoardCurrent: "진행 중",
  incomeBoardEmpty: "아직 지난 기록이 없어요. 새 지점을 열면 이전 가게 기록이 여기에 표시되고, 진행 중인 수익은 실시간으로 순위에 들어갑니다.",
  incomeWeekTitle: "이번 주 수익",
  incomeWeekNote: "매주 월요일 초기화: 이번 주(월요일부터) 번 수익만 세며, 쉬는 동안의 기간과 지난 기록은 포함되지 않아요.",
  incomeHistoryTitle: "지난 기록",
  hideRank: "내 가게 정보 숨기기",
  hideRankDesc: "켜면 수익 순위에 가게 이름·이번 주 수익·진행 중인 기록이 표시되지 않아요. 공개 여부는 직접 선택하세요. 기본값은 꺼짐(공개).",
  hideRankNote: "가게 정보를 숨겼어요: 이름과 수익이 순위에 표시되지 않아요. 숨기기를 끄면 다시 표시돼요.",
  resetBtn: "모든 기록 삭제하고 처음부터",
  resetConfirm: "코인·스테이지·도감·장비 전부 삭제, 복구 불가. 확인?",
  resetAria: "처음부터 시작",
  resetConfirmAria: "진행 삭제 확인",
  achIntro: "이정표를 달성하면 코인 보상을 받을 수 있습니다. 진행은 계속 쌓입니다.",
  achClaim: "받기",
  achClaimed: "받음",
  achReward: (n) => `보상 ${n}코인`,
  achProgress: (cur, target) => `${cur} / ${target}`,
  achToast: (name, n) => `업적 "${name}" 달성, +${n}코인`,
  orderAria: (who, name) => `${who}이(가) ${name}을 주문했습니다. 눌러서 합체 경로 보기`,
  pathTitle: (name) => `${name}・합체 경로`,
  pathWho: (who, name) => `${who}이(가) ${name}을 먹고 싶어 합니다`,
  pathOnBelt: "이미 벨트에 있습니다. 손님 앞까지 오면 먹습니다.",
  pathEating: "손님이 지금 먹고 있습니다!",
  pathCanMerge: (from, to) => `지금 합칠 수 있습니다: ${from} 2개 → ${to}. 아래 순서대로 진행하세요.`,
  pathNeedAdd: (n, name) => `재료가 ${name} ${n}개분 부족합니다. 먼저 서빙해 보충하세요.`,
  pathChainNote: "같은 등급 2개가 상위 등급 1개가 됩니다. 목표까지 반복하세요. 셰프 스테이션을 지나면 자동으로 합쳐지기도 합니다.",
  pathNeedHave: (need, have) => `필요 ${need}개・벨트에 ${have}개`,
  pathMergeStep: (cost) => `2개가 1개로・합체 1회 ${cost}코인`,
  pathTargetBadge: "목표",
  pathEquiv: (have, need, name) => `재료 진행도 ${have}/${need} (${name} 환산)`,
  pathEstCost: (cost) => `약 ${cost}코인이 더 듭니다 (서빙＋합체)`,
  pathTier1Note: "기본 접시는 메뉴 최저 등급이에요. 서빙은 기본 접시만, 높은 등급은 두 개씩 합쳐 쌓아요(미등록 중간 등급 경유 가능).",
  pathMergeOther: (from, to) => `${from}→${to} 합체 가능, 목표와 무관`,
  dailyBtn: "일일 임무",
  guestsBtn: "손님 이야기",
  eventBtn: "시즌 이벤트",
  shopBtn: "상점과 장식",
  dailyTitle: "일일 임무",
  tasksTitle: "임무",
  dailyIntro: "하루 세 가지 임무, 자정에 초기화. 모두 받으면 가속권 1장을 드립니다.",
  dailyReward: (n) => `보상 ${n} 코인`,
  dailyClaim: "받기",
  dailyClaimed: "받음",
  dailyAllBonus: "오늘 임무 완료, 가속권 x1!",
  rushTitle: (name) => `긴급 주문: ${name}`,
  rushDesc: (sec, reward) => `${sec}초 안에 제공하면 추가 ${reward} 코인`,
  rushDone: (n) => `긴급 주문 완료 +${n}`,
  rushExpired: "긴급 주문 시간 초과",
  rushAria: (name) => `긴급 주문 ${name}, 합체 경로 보기`,
  whoCritic: "미식 평론가",
  whoRegular: "단골 손님",
  guestTitle: "손님 이야기",
  guestIntro: "희귀 손님과 단골이 가끔 찾아옵니다. 접대하면 이야기가 열리고 팁도 늘어납니다.",
  guestLocked: "아직 만나지 못함",
  guestVisits: (n) => `${n}회 방문`,
  guestFavorite: (name) => `최애: ${name}`,
  guestFirst: (name) => `새 손님 이야기: ${name}`,
  eventTitle: "시즌 이벤트",
  eventNow: (name) => `이번 달: ${name}`,
  eventTokens: (n) => `이벤트 스시 코인 ${n}`,
  eventTokenUnit: "스시 코인",
  eventEndsNote: "이벤트는 매달 바뀝니다. 손님을 접대해 스시 코인을 모아 상점에서 한정 장식과 교환하세요.",
  eventGoShop: "상점에서 교환하기",
  shopTitle: "상점과 장식",
  shopIntro: "외형은 귀여움만, 강함은 팔지 않습니다. 코인과 이벤트 스시 코인으로 사장님·초밥·손님 스타일과 장식을 교환하고 가게 이름도 지을 수 있어요.",
  giftTitle: "매일 점장 선물",
  giftDesc: (n) => `${n} 코인 무료, 하루 한 번`,
  giftClaim: "무료로 받기",
  giftClaimedToday: "오늘 이미 받음",
  boostTitle: "가속권",
  boostDesc: "사용하면 10분간 전체 수익 x2. 오프라인 수익을 두 배로 받을 때도 쓸 수 있습니다.",
  boostUse: (n) => `가속권 사용 (보유 ${n})`,
  boostActive: (min) => `수익 x2, ${min}분 남음`,
  boostBuy: (n) => `스시 코인 ${n}개와 교환`,
  boostStarted: "가속 시작! 10분간 수익 x2",
  tickets: (n) => `가속권 x${n}`,
  cosmeticTitle: "가게 장식",
  slotBoss: "사장님 스타일",
  slotSushi: "초밥 스타일",
  slotGuest: "손님 스타일",
  slotCat: "고양이 손님 스타일",
  slotDecor: "가게 장식",
  freeLabel: "무료",
  shopNameTitle: "가게 이름",
  shopNameDesc: "가게 이름을 지어보세요. 상단과 사장님 간판에 표시됩니다. 주사위를 눌러 무작위로 바꾸고 나중에 직접 고칠 수도 있어요. 비워서 저장하면 기본 이름으로 돌아갑니다.",
  shopNamePlaceholder: "가게 이름 입력 (최대 12자)",
  shopNameSave: "이름 저장",
  shopNameSaved: "가게 이름이 바뀌었어요",
  shopNameRandom: "무작위 가게 이름",
  buyCoins: (n) => `${n} 코인`,
  buyTokens: (n) => `스시 코인 ${n}개`,
  equip: "장착",
  equipped: "사용 중",
  owned: "보유 중",
  prestigeStars: (n) => `명성 ★${n}`,
  prestigeDesc: "새 지점은 환생입니다. 코인·스테이션·벨트 초밥·콤보가 초기화되고, 도감·업적·연 지점·손님 이야기·장식은 남으며, 명성 별로 수익이 영구 x1.6 됩니다.",
  prestigeResetList: "초기화: 코인, 스테이션, 초밥, 콤보",
  prestigeKeepList: "유지: 도감, 업적, 지점, 이야기, 장식, 확장, 직원",
  prestigeConfirm: (name, cost) => `${cost} 코인으로 ${name}에 환생할까요? 나머지 코인과 스테이션은 초기화됩니다`,
  prestigeConfirmShort: "환생 확정하기",
  prestigeAgain: "명성 계승 (재환생)",
  prestigeAgainDesc: (cost) => `모든 지점이 열렸습니다. ${cost} 코인으로 본점에서 다시 시작해 명성 별을 하나 더 얻으세요 (다시 x1.6).`,
  prestigeFund: (n) => `개점 자금 +${n}`,
  switchNote: "연 지점 사이 전환은 벨트 모양만 바뀌고 초기화되지 않습니다.",
  wipeTitle: "전부 지우고 처음부터",
  wipeDesc: "기존 세이브가 모두 삭제되었습니다: 코인·스테이션·초밥·도감·업적·연 지점·명성 별·스시 코인·장식이 모두 0으로 돌아가고, 언어 설정만 유지됩니다. 본점에서 다시 시작하며, 새 지점을 열 때는 환생 규칙으로 코인과 스테이션이 초기화됩니다.",
  wipeOk: "알겠어요, 영업 시작",
  offlineDouble: (n) => `가속권으로 ${n} 두 배 받기`,
  offlineNoTicket: "가속권이 없습니다 (일일 임무로 획득)",
  tokenLabel: (n) => `이벤트 스시 코인 ${n}`,
  statPrestige: "명성 별",
  helpExtra: [
    "새 지점은 환생제입니다. 코인·스테이션·벨트 초밥은 초기화되고 도감·업적·연 지점은 남으며, 명성 별로 수익이 영구 x1.6 됩니다. 모든 지점이 열리면 본점에서 재환생할 수 있습니다.",
    "일일 임무는 매일 초기화되고 긴급 주문은 갑자기 나타납니다. 미식 평론가와 단골을 잘 접대하면 손님 이야기와 추가 팁이 열립니다.",
    "시즌 이벤트는 매달 바뀝니다. 접대로 스시 코인을 모아 장식·접시·고양이 모습과 교환하세요. 가속권은 10분간 수익 x2, 오프라인 수익 두 배 받기에도 씁니다.",
  ],
  packTitle: "패키지와 월정액 카드",
  starterPack: "스타터 패키지",
  starterDesc: (n) => `${n} 코인 + 가속권 x2, 한 번만 (이 버전은 무료)`,
  starterClaim: "스타터 패키지 받기",
  monthCard: "점장 월정액 카드",
  monthDesc: "30일간 매일 추가 코인을 받을 수 있습니다.",
  monthBuy: (n) => `스시 코인 ${n}개로 활성화`,
  monthClaimDaily: (n) => `오늘의 ${n} 코인 받기`,
  monthActive: (days) => `월정액 카드 적용 중, ${days}일 남음`,
  monthClaimedToday: "오늘 이미 받음",
  adTitle: "보상 광고",
  adDesc: (n) => `스폰서 영상을 보고 ${n} 코인 받기 (모의 광고, 정식 출시 시 광고 SDK 연동)`,
  adWatch: "광고 보고 보상 받기",
  adWaiting: (sec) => `스폰서 영상 재생 중… ${sec}초`,
  adCooldown: (min) => `광고 쿨다운 중, 약 ${min}분 후 다시`,
  adFreeTitle: "광고 제거",
  adFreeDesc: "한 번 사면 보상 광고 대기 없이 바로 받습니다.",
  adFreeBuy: (n) => `${n} 코인으로 광고 제거`,
  adFreeOwned: "광고 제거됨, 바로 받기",
  specialBtn: "오늘의 특선",
  specialTitle: "오늘의 특선",
  specialIntro: "오늘의 특선은 등록된 초밥 중에서 골라요(기본은 낮음/중간/높음 자동 선택). 주문이 늘고 가격이 +40%예요.",
  specialNone: "아직 특선 없음",
  specialSelected: (n: number) => `${n}/3 선택`,
  specialFull: "특선은 최대 3종입니다. 먼저 하나를 빼세요",
  specialClear: "특선 지우기",
  specialAuto: "자동 특선: 메뉴 낮음/중간/높음",
  specialTag: "특",
  specialAria: (name: string, selected: boolean) =>
    selected ? `${name} (오늘의 특선, 눌러서 해제)` : `${name} (눌러서 특선으로)`,
  specialChipAria: "오늘의 특선, 눌러서 고르기",
  recSpecial: "오늘의 특선을 아직 안 골랐습니다. 3종을 고르면 주문이 늘고 더 비싸게 팔립니다",
  goldAppear: "희귀 황금 접시 등장! 눌러서 보상 받기",
  goldCaught: (n: string) => `황금 접시 보상 +${n}`,
  goldEaten: "손님이 황금 접시를 먹었습니다",
  goldGone: "황금 접시가 지나갔습니다…",
  goldAria: (name: string, sec: number) => `희귀 황금 접시 ${name}, ${sec}초 남음, 눌러서 보상`,
  helpNew: "찻집·오늘의 특선·황금 접시: 벨트 중앙 찻집에서 직원이 대기하다가 손님이 음료나 사이드를 주문하면 트레이로 가져다줍니다(확장 Lv2 후 「벨트 확장」에서 고용). 매일 특선 3종을 고르면 주문이 늘고 가격 +40%. 벨트에 반짝이는 황금 접시가 나타나면 시간 안에 눌러 큰 보상을 받으세요. 손님이 먼저 먹을 수도 있습니다.",
  reviewsBtn: "손님 리뷰 벽",
  reviewsTitle: "손님 리뷰 벽",
  reviewsIntro: "손님은 먹고 난 뒤, 또는 오래 기다리다 떠난 뒤 대기·신선도·특선·서비스를 바탕으로 리뷰를 남깁니다. 리뷰로 임무·업적·입소문 등급·대표 메뉴 인증이 진행되고, 답글로 낮은 별점도 만회할 수 있어요. 호평 포인트는 보상으로 교환됩니다.",
  reviewsAvg: (avg: string, n: number) => `평균 ★${avg} · 리뷰 ${n}개`,
  reviewsEmpty: "아직 리뷰가 없습니다. 다음 손님을 잘 대접하면 첫 리뷰가 곧 옵니다.",
  reviewsEffect: (pct: string) => `입소문 효과: 수익 ${pct}%`,
  reviewsPatience: (pct: string) => `손님 인내심 ${pct}%`,
  reviewAte: (name: string) => `${name} 먹음`,
  reviewLeft: (name: string) => `${name} 기다리다 떠남`,
  reviewNew: (n: number) => `새 리뷰 ${n}개`,
  chatBtn: "대화",
  chatTitle: (name: string) => `${name}와 대화`,
  chatAffinity: (n: number) => `호감도 ${n}/100`,
  chatLastAte: (name: string) => `지난번엔 ${name}`,
  chatRecommended: (name: string) => `추천했던 메뉴 ${name}`,
  chatTip: (n: string) => `팁 +${n}`,
  chatAffinityUp: (n: number) => `호감도 +${n}`,
  chatOrder: (name: string) => `전용 주문: 자리에 앉아 ${name} 주문`,
  chatOrderFull: "자리가 가득 차서 전용 주문이 두 배 팁으로 바뀌었습니다",
  chatAgain: "다시 대화",
  chatBack: "손님 이야기로 돌아가기",
  chatLocked: "먼저 한 번 대접한 뒤 대화하세요",
  genBtn: "외관 공방",
  genTitle: "외관 공방",
  genIntro: "한 문장을 입력하면 키워드 분석과 고정 시드로 외관을 생성합니다. 같은 문장은 언제나 같은 외관. 미리보기는 무료, 저장할 때 코인이나 스시 코인이 듭니다.",
  genPromptLabel: "원하는 외관을 한 문장으로",
  genPromptPlaceholder: "예: 벚꽃 축제 고양이귀 사장님",
  genExamples: "이렇게 해보기",
  genExampleList: ["벚꽃 축제 고양이귀 사장님", "한밤중 황금 왕관", "바다 파도 초밥", "별빛 파티 손님", "말차 리본 가게"],
  genPreview: "미리보기",
  genDetected: "분석 결과",
  genNameLabel: "이름 짓기",
  genNamePlaceholder: "외관 이름 (최대 16자)",
  genSaveTokens: (n: number) => `스시 코인 ${n}개로 저장하고 장착`,
  genSaveCoins: (n: string) => `코인 ${n}개로 저장하고 장착`,
  genAlreadyOwned: "이미 컬렉션에 있어요. 바로 장착",
  genSaved: (name: string) => `"${name}" 저장하고 장착했습니다`,
  genEquippedToast: (name: string) => `"${name}" 장착했습니다`,
  genCollection: "내 생성",
  genCollectionEmpty: "아직 생성한 외관이 없습니다. 한 문장 입력해 보세요.",
  genDelete: "삭제",
  genDeleteConfirm: "삭제할까요?",
  genEquip: "장착",
  genEquipped: "사용 중",
  genPromptEmpty: "먼저 한 문장을 입력하세요",
  genSlotHint: "부위를 고르거나, 문장에 사장님/초밥/손님/가게를 쓰면 자동 판단합니다.",
  genCount: (n: number) => `내 생성 ${n}개`,
  genFull: "컬렉션이 가득 찼습니다. 먼저 하나 삭제하세요",
  helpSocial: "리뷰와 단골 대화: 손님은 대기·신선도·특선·서비스를 바탕으로 리뷰를 남기고, 평균 별점이 수익과 인내심에 영향을 줍니다(메뉴 '손님 리뷰 벽'). '손님 이야기'에서 단골과 대화해 특선이나 좋아하는 메뉴를 추천하면 호감도가 오르고 팁과 전용 주문을 받습니다. 지난 추천도 기억합니다. 리뷰 벽에서는 리뷰 임무, 답글로 낮은 별점 만회, 포인트 교환도 가능해요. 입소문 등급이 오르면 수익과 VIP·평론가 방문이 늘고, 별점이 떨어지면 강등돼요. 호평이 폭발하면 한동안 손님이 몰리고 수익이 두 배가 되며, 칭찬받은 초밥은 대표 메뉴로 가격과 주문률이 영구히 올라요.",
  helpAtelier: "외관 공방: '벚꽃 축제 고양이귀 사장님' 같은 한 문장으로 키워드와 시드를 이용해 사장님·초밥·손님·가게 외관을 생성합니다. 같은 문장은 언제나 같은 외관. 미리보기 무료, 저장은 스시 코인이나 코인, 장착하면 화면이 실제로 바뀝니다.",
  repLevelTitle: "입소문 등급",
  repNext: (count, avg, name) => `다음 등급 「${name}」: 누적 ${count}개・평균 ★${avg}`,
  repMaxLevel: "최고 입소문 등급입니다. 별점을 지켜내세요",
  repVipCritic: (vip, critic) => `VIP 방문 +${vip}%・평론가 방문 +${critic}%`,
  repPoints: (n) => `입소문 포인트 ${n}`,
  repPointsDesc: "좋은 리뷰로 포인트 획득: 별5 +3, 별4 +2, 별3 +1, 평론가 호평은 두 배. 스시 코인·가속권·공방 무료 생성으로 바꿀 수 있어요.",
  exchangeTokens: (pts, tok) => `${pts}점 → 스시 코인 ${tok}개`,
  exchangeBoost: (pts) => `${pts}점 → 가속권`,
  exchangeGen: (pts) => `${pts}점 → 무료 생성`,
  pointsNotEnough: (n) => `포인트가 부족해요 (${n}점 필요)`,
  exchangeDoneTokens: (n) => `교환 성공: 스시 코인 +${n}`,
  exchangeDoneBoost: "교환 성공: 가속권 +1",
  exchangeDoneGen: "교환 성공: 공방 무료 생성 +1",
  reviewQuestsTitle: "리뷰 임무",
  questDailyTag: "일일",
  questStandingTag: "상시",
  todayReviewStats: (n, avg, five) => `오늘 ${n}개・평균 ★${avg}・별5 ${five}개`,
  questClaim: "받기",
  questClaimed: "받음",
  questReward: (coins, tokens) =>
    tokens > 0 ? `보상 ${coins}코인 + 스시 코인 ${tokens}개` : `보상 ${coins}코인`,
  questFailed: "오늘 낮은 리뷰가 나왔어요. 내일 다시 도전하세요",
  replyApology: "사과와 보상",
  replyThanks: "감사 답글",
  replyTea: "차 대접하기",
  replyLeft: (n, max) => `오늘 답글 가능 ${n}/${max}개`,
  replyRescued: (stars) => `만회 성공, ★${stars}로 올랐어요`,
  replyTip: (n) => `손님 팁 +${n}`,
  replyReturn: "손님이 다시 오기로 했어요",
  replyFlat: "손님이 답글을 확인했어요",
  replyCost: (n) => `${n}코인`,
  replyFree: "무료",
  viralChip: (sec, served, need) => `입소문 폭발 ${sec}s・접대 ${served}/${need}`,
  viralTitle: "리뷰가 폭발했어요!",
  viralDesc: (sec, need) =>
    `호평 리뷰가 퍼졌어요: ${sec}초 동안 손님이 몰리고 수익 x2, 대신 인내심은 짧아져요. ${need}명을 접대하고 떠나는 손님을 2명 이하로 막으면 큰 보상, 실패하면 별점이 떨어져요.`,
  viralStart: "리뷰 폭발! 손님 몰림, 수익 x2",
  viralWin: (coins, tokens) => `폭발을 버텨냈어요! 보상 ${coins}코인 + 스시 코인 ${tokens}개`,
  viralFail: "폭발을 버티지 못해 별점이 떨어졌어요",
  viralBadge: "폭발",
  signatureTitle: "대표 메뉴 인증",
  signatureTag: "명",
  signatureDesc: "별 4개 이상 호평에서 여러 번 언급된 초밥은 대표 메뉴로 인증돼요: 가격 +8%, 손님이 더 자주 주문하고 영구 적용돼요.",
  signatureProgress: (cur, need) => `호평 언급 ${cur}/${need}`,
  signatureCertified: (name) => `${name} 대표 메뉴 인증! 가격 +8%`,
  signatureNone: "아직 인증에 가까운 초밥이 없어요. 호평을 모아보세요.",
  signatureBadge: "대표 메뉴",
  genFreeSave: (n) => `무료 생성으로 저장 (${n}회 남음)`,
  genFreeHint: "입소문 포인트는 리뷰 벽에서 공방 무료 생성으로 바꿀 수 있어요.",
  recReviewQuest: "리뷰 임무 완료! 리뷰 벽에서 보상을 받으세요",
  guideTitle: "경영 임무",
  guideClaim: (reward) => `${reward} 받기`,
  guideGo: "이동",
  guideReward: (reward) => `보상 ${reward}코인`,
  guideDoneAll: "경영 임무 전부 완료! 스테이지와 리뷰를 계속 올려보세요",
  guideServe: (n) => `손님 ${n}명 서빙`,
  guideMerge: "합쳐서 새 재료 만들기",
  guideGates: (n) => `스테이션 ${n}개 동시 보유`,
  guideSpecial: "오늘의 특선 1개 판매",
  guideTea: "찻집 스테이션 1개 설치",
  guideDex: (n) => `도감 ${n}종 해금`,
  guideStage: (n) => `${n}스테이지 도달`,
  guideExpand: "벨트 1회 확장",
  guideAuto: "광고 보고 자동 서빙과 자동 합성 켜기",
  guideWaiter: "직원 1명 고용",
  guideReview: (n) => `리뷰 ${n}개 받기`,
  claimAll: (n) => `한 번에 받기 (${n}개)`,
  claimAllTitle: "한 번에 받기 결과",
  claimAllEmpty: "지금 받을 보상이 없어요",
  claimTotal: (coins, tokens, tickets) =>
    `합계 +${coins}코인${tokens > 0 ? ` · +${tokens} 스시 코인` : ""}${tickets > 0 ? ` · +${tickets} 가속권` : ""}`,
  buffTitle: (stage) => `${stage}스테이지 보상: 3개 중 1개 부스트`,
  buffDesc: "이 가게의 영구 부스트를 고르세요(새 가게를 열면 초기화, 5스테이지마다 다시 선택). 결제·뽑기 없음.",
  buffEarn: "수익 +8%",
  buffPatience: "손님 인내심 +12%",
  buffFresh: "신선도 감소 -25%",
  buffCrit: "합치기 치명타율 +3%",
  buffTea: "찻집 효과 +30%",
  buffSpecial: "특선 가격 +10%",
  buffCombo: "콤보 수익 증가",
  buffAddon: "음료·사이드 수익 +25%",
  buffOwned: (list) => `가게 부스트: ${list}`,
  buffNone: "가게 부스트: 아직 없음. 5스테이지 완료 시 선택",
  buffNext: (n) => `${n}스테이지 뒤 다음 부스트 선택`,
  buffPicked: (name) => `부스트 적용: ${name}`,
  buffPending: (n) => `부스트 선택 ${n}회 대기 중`,
  batchTitle: "일괄 작업",
  batchAdd: (n) => `서빙 x${n}`,
  batchMerge: (n) => `합치기 x${n}`,
  batchUpgrade: (n) => `스테이션 강화 x${n}`,
  batchTotal: (cost) => `총 ${cost}코인`,
  batchShort: (cost) => `코인 부족, ${cost} 더 필요`,
  batchConfirm: "실행하기",
  batchConfirmLarge: "금액이 커요. 한 번 더 눌러 확정",
  batchResult: (n, cost) => `${n}회 완료 · ${cost}코인 사용`,
  batchNone: "지금 일괄 실행할 항목이 없어요",
  batchPreviewAdd: (n, cap) => `벨트 ${n} → ${n + cap}개(재료비 판매가의 약 35%, 합계는 예상치)`,
  batchPreviewMerge: (n) => `${n}회 연속 합치기 (치명타 적용)`,
  batchPreviewUpgrade: (name, from, to) => `${name} Lv.${from} → Lv.${to}`,
  autoChipAd: "자동 · 오늘 광고 중",
  autoChipPaused: "자동 · 일시정지",
  autoChipPartialPaused: "자동 · 일부 정지",
  autoChipBuy: "자동 · 광고 보고 켜기",
  autoChipLocked: (n) => `자동 · ${n}명 더 서빙하면 해금`,
  saveRecovered: "메인 저장이 손상돼 백업 슬롯에서 진행을 복구했어요",
  saveSettingsNote: "언어·소리·시점·저성능 모드·로컬 데이터는 이 기기에 남고 백업 코드에는 포함되지 않아요. 코드는 게임 진행과 벨트 접시 상한 설정을 담아요. 메인 저장 손상 시 백업 슬롯에서 자동 복구해요.",
  lowPerf: "저성능 모드",
  lowPerfDesc: "입자·팝업·애니메이션을 줄이고 프레임률을 낮춰 배터리를 아껴요. 화면 정보는 같아요.",
  serveHatch: "서빙구",
  beltLimitTitle: "벨트 접시 상한",
  beltLimitDesc: "벨트에 동시에 올릴 수 있는 접시의 최대 개수예요. 낮춰도 이미 올라간 접시는 사라지지 않고, 가득 찬 동안 서빙만 멈춰요.",
  beltStuckHint: "벨트가 가득하고 코인도 부족해요: 합치거나 메뉴 설정에서 벨트 접시 상한을 올려 보세요.",
  jankHint: "버벅이나요? 저성능 모드를 켜보세요",
  analyticsTitle: "로컬 데이터",
  analyticsDesc: "이 기기에만 기록해요(업로드 없음): 첫 서빙/합치기/스테이션, 스테이지, 광고, 확장, 복귀 횟수. 밸런스 조정용.",
  analyticsExport: "JSON 내보내기",
  analyticsClear: "데이터 지우기",
  analyticsClearArm: "한 번 더 눌러 지우기",
  analyticsCleared: "로컬 데이터를 지웠어요",
  analyticsStageMax: (n) => `최고 스테이지 ${n}`,
  analyticsOffline: (n) => `오프라인 복귀 ${n}회`,
  analyticsEventNames: {
    first_add: "첫 서빙", first_merge: "첫 합치기", first_gate: "첫 스테이션",
    first_serve: "첫 손님 서빙", stage_reached: "스테이지 도달", ad_click: "광고 입구 클릭",
    ad_complete: "광고 완료(시뮬레이션)", expand_buy: "확장 구매", auto_buy: "자동 합성 스테이션 구매",
    offline_return: "오프라인 복귀", claim_all: "한 번에 받기", batch: "일괄 작업",
    buff_pick: "부스트 선택", guide_claim: "경영 임무 받기",
  },
  errorTitle: "화면에 오류가 생겼어요",
  errorDesc: "진행은 이 기기에 저장돼 있어요. 새로고침하면 보통 고쳐지고 저장은 지워지지 않아요.",
  errorReload: "새로고침",
  stageNextGoal: (label) => `다음 스테이지 목표: ${label}`,
  nextUnlock: (label) => `다음 해금: ${label}`,
  shareBtn: "가게 공유",
  shareText: (shop, stage, served) =>
    `제 가게 "${shop}"는 ${stage}스테이지 도달, 손님 ${served}명 서빙! 초밥첩첩첩 놀러 오세요`,
  shareDone: "공유/복사했어요",
  simNote: "현재는 게임 내 시뮬레이션 버전입니다. 패키지·월정액·광고 모두 게임 화폐로 동작하며 실제 돈은 들지 않습니다.",
};

const STR: Record<Lang, Strings> = {
  "zh-TW": STR_ZH_TW,
  "zh-CN": STR_ZH_CN,
  en: STR_EN,
  ja: STR_JA,
  ko: STR_KO,
};
const S = () => STR[LANG];

/* 隨機店名：前綴 + 後綴組合，各語系用各自慣用詞；點骰子換名，之後可再手動改 */
const SHOP_NAME_PARTS: Record<Lang, { pre: string[]; post: string[] }> = {
  "zh-TW": {
    pre: ["月光", "深夜", "櫻花", "海風", "星空", "暖簾", "貓咪", "雪花", "燈籠", "潮汐", "山茶", "柚子", "抹茶", "黑糖", "白浪", "晚風"],
    post: ["壽司", "食堂", "小館", "壽司屋", "壽司舖", "飯糰屋"],
  },
  "zh-CN": {
    pre: ["月光", "深夜", "樱花", "海风", "星空", "暖帘", "猫咪", "雪花", "灯笼", "潮汐", "山茶", "柚子", "抹茶", "黑糖", "白浪", "晚风"],
    post: ["寿司", "食堂", "小馆", "寿司屋", "寿司铺", "饭团屋"],
  },
  en: {
    pre: ["Moon", "Sakura", "Star", "Snow", "Cozy", "Gold", "Wave", "Cat", "Yuzu", "Miso", "Pine", "Reef"],
    post: ["Sushi", "Diner", "Sushi Bar"],
  },
  ja: {
    pre: ["さくら", "ゆき", "ほし", "うみ", "よる", "ねこ", "ゆず", "まっちゃ", "つき", "かぜ"],
    post: ["寿司", "食堂", "寿司屋"],
  },
  ko: {
    pre: ["달빛", "벚꽃", "바다", "별빛", "고양이", "눈꽃", "유자", "말차", "바람", "소나무"],
    post: ["초밥", "식당", "초밥집"],
  },
};

function randomShopName(current: string): string {
  const parts = SHOP_NAME_PARTS[LANG];
  const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)] as string;
  let name = current;
  for (let i = 0; i < 12 && name === current; i++) {
    const joined = LANG === "en" ? `${pick(parts.pre)} ${pick(parts.post)}` : `${pick(parts.pre)}${pick(parts.post)}`;
    name = joined.slice(0, 12);
  }
  return name;
}

/* ============================== 客人點評與熟客聊天（本地演算法版） ==============================
   不接真 AI：點評由經營數據算星等，再從 JSON 模板庫依星等與客人類型組合文字；
   熟客對話是 JSON 對話樹 + 好感度／記憶。架構預留：之後換真 AI 時，
   只要讓後端回傳同樣的 Review／對話文字即可，存檔與 UI 不用改。 */

interface Review {
  id: number;
  at: number; // epoch ms
  kind: CustomerKind;
  guestId?: string;
  nameIdx: number; // 名字池索引（依語言顯示）
  stars: number; // 1..5
  tier: number; // 吃到（或等不到）的壽司
  outcome: "ate" | "left";
  patienceFrac: number; // 吃到時耐心剩餘比例（離開 = 0）
  fresh: number; // 吃到時新鮮度
  combo: number;
  special: boolean;
  golden: boolean;
  tea: boolean; // 店裡有茶水站
  waiterLv: number; // 服務員等級（0 = 沒雇）
  waiterCount: number; // 服務員人數
  branch: number;
  prestige: number;
  shopName: string;
  specials: number[]; // 當天特餐
  seed: number; // 模板選擇種子（同則點評文字固定）
  replyKind?: ReviewReplyKind; // 玩家回覆方式（回覆過就不能再回）
  replyDelta?: number; // 回覆挽回的星等（0 = 沒升星）
  viral?: boolean; // 這則好評曾經爆紅
}

interface RegularMemory {
  affinity: number; // 0..100
  chats: number;
  lastTier: number; // 上次吃到的壽司（0 = 還沒）
  recommendedTier: number; // 玩家上次推薦的（0 = 還沒）
  lastChatAt: number; // epoch ms（冷卻用）
  tips: number; // 累計聊天小費
}
const freshRegular = (): RegularMemory => ({
  affinity: 0, chats: 0, lastTier: 0, recommendedTier: 0, lastChatAt: 0, tips: 0,
});

/* ============================== 評語系統：口碑 / 任務 / 回覆 / 爆紅 / 招牌菜 ==============================
   評語不只是看：破每日與常駐任務、拿成就、升口碑等級（收益/VIP/評論家/耐心）、
   回覆挽回低星、好評爆紅限時客流、好評提多認證招牌菜、口碑點數換獎勵。
   全部本地數據與演算法，不接真 AI。 */

type ReviewReplyKind = "apology" | "thanks" | "tea";

interface ReviewDay {
  date: string;
  total: number; // 今日點評數
  stars: number; // 今日星等總和（回覆同日評語升星也算）
  five: number; // 今日五星數
  low: number; // 今日差評數（<=2 星）
  criticGood: number; // 今日評論家四星以上
  catGood: number; // 今日貓客人四星以上
  rescued: number; // 今日挽回低星數
  replies: number; // 今日已回覆數（每日上限）
  claimed: string[]; // 今日已領的評語任務 id
}

interface ReviewMeta {
  points: number; // 口碑點數餘額
  pointsEarned: number;
  fiveStar: number; // 累計五星
  criticFive: number; // 累計評論家五星
  criticBest: number; // 評論家給過的最高星
  catGood: number; // 累計貓客人好評（四星以上）
  streak: number; // 目前連續好評（四星以上）
  bestStreak: number;
  rescued: number; // 累計挽回低星
  replies: number; // 累計回覆
  leftTotal: number; // 累計等到離開的客人（爆紅結算用）
  viralCount: number; // 累計爆紅次數
  viralWins: number; // 爆紅撐過去次數
  praiseByTier: Record<number, number>; // 每種壽司被好評提及次數（招牌菜認證）
  signature: number[]; // 已認證招牌菜 tier
  freeGen: number; // 外觀工坊免費生成次數（口碑點數換）
  zeroLowDays: number; // 零差評一天達成次數（當日至少 5 則）
  bestRepLevel: number; // 歷史最高口碑等級（成就用；目前等級會隨星等升降）
  questClaimed: string[]; // 已領的常駐評語任務 id
  daily: ReviewDay;
  viralUntilTs: number; // 爆紅到期（epoch ms，0 = 沒爆紅）
  viralServedStart: number; // 爆紅開始時的累計服務數
  viralLeftStart: number; // 爆紅開始時的累計離開數
  viralReviewId: number;
  viralCooldownUntilTs: number; // 爆紅冷卻到期
}

const freshReviewDay = (): ReviewDay => ({
  date: todayKey(), total: 0, stars: 0, five: 0, low: 0,
  criticGood: 0, catGood: 0, rescued: 0, replies: 0, claimed: [],
});

function freshRep(): ReviewMeta {
  return {
    points: 0, pointsEarned: 0,
    fiveStar: 0, criticFive: 0, criticBest: 0, catGood: 0,
    streak: 0, bestStreak: 0,
    rescued: 0, replies: 0, leftTotal: 0,
    viralCount: 0, viralWins: 0,
    praiseByTier: {}, signature: [],
    freeGen: 0, zeroLowDays: 0, bestRepLevel: 0,
    questClaimed: [],
    daily: freshReviewDay(),
    viralUntilTs: 0, viralServedStart: 0, viralLeftStart: 0,
    viralReviewId: 0, viralCooldownUntilTs: 0,
  };
}

const REPLY_DAILY_MAX = 5; // 每天最多回覆 5 則，不能無限刷
const VIRAL_SECONDS = 90; // 爆紅持續秒數
const VIRAL_NEED_SERVED = 8; // 爆紅期間要服務滿的人數
const VIRAL_MAX_LEFT = 2; // 爆紅期間最多容忍離開人數
const VIRAL_COOLDOWN_MS = 10 * 60 * 1000;
/* 口碑點數兌換：壽司幣 / 加速券 / 工坊免費生成 */
const POINT_COST_TOKENS = 10;
const POINT_GAIN_TOKENS = 5;
const POINT_COST_BOOST = 15;
const POINT_COST_GEN = 20;
/* 招牌菜認證門檻：越高級的壽司越少被點，門檻跟著 tier 拉高 */
const signatureNeed = (_tier: number) => 8; // 對齊微信版：好評提及 8 次認證招牌菜
const SIGNATURE_PRICE_MULT = 1.08; // 招牌菜售價 +8%
const SIGNATURE_ORDER_CHANCE = 0.2; // 特餐沒抽中時，再抽招牌菜的機率

/* 口碑等級：累計評語數 + 平均星等雙門檻。等級越高收益/VIP/評論家/耐心加成越多，
   平均星等掉下來就降級（目前等級即時計算，bestRepLevel 只記歷史最高給成就）。 */
interface RepLevelDef {
  minCount: number;
  minAvg: number;
  earn: number; // 收益加成（比例）
  patience: number; // 客人耐心加成
  vip: number; // VIP 來訪率加成
  critic: number; // 評論家來訪率加成
  names: LText;
}
const REP_LEVELS: RepLevelDef[] = [
  { minCount: 0, minAvg: 0, earn: 0, patience: 0, vip: 0, critic: 0,
    names: { "zh-TW": "無名小店", "zh-CN": "无名小店", en: "Unknown Diner", ja: "無名の店", ko: "이름 없는 가게" } },
  { minCount: 5, minAvg: 3.5, earn: 0.04, patience: 0.03, vip: 0.01, critic: 0.005,
    names: { "zh-TW": "巷口名店", "zh-CN": "巷口名店", en: "Alley Favorite", ja: "路地の名店", ko: "골목 명가" } },
  { minCount: 15, minAvg: 4.0, earn: 0.08, patience: 0.06, vip: 0.015, critic: 0.01,
    names: { "zh-TW": "排隊名店", "zh-CN": "排队名店", en: "Worth the Queue", ja: "行列の名店", ko: "줄 서는 명가" } },
  { minCount: 40, minAvg: 4.4, earn: 0.12, patience: 0.09, vip: 0.02, critic: 0.015,
    names: { "zh-TW": "美食指南推薦", "zh-CN": "美食指南推荐", en: "Guide Recommended", ja: "グルメガイド推薦", ko: "맛집 가이드 추천" } },
  { minCount: 80, minAvg: 4.7, earn: 0.16, patience: 0.12, vip: 0.03, critic: 0.02,
    names: { "zh-TW": "傳說名店", "zh-CN": "传说名店", en: "Legendary Shop", ja: "伝説の名店", ko: "전설의 명가" } },
];
const repLevelName = (lv: number) =>
  lt((REP_LEVELS[Math.min(REP_LEVELS.length - 1, Math.max(0, lv))] as RepLevelDef).names);

type ReviewBand = "high" | "mid" | "low" | "left";
interface ReviewTemplates {
  openers: Record<ReviewBand, string[]>;
  food: { great: string[]; ok: string[]; stale: string[]; special: string[]; left: string[] };
  service: { fast: string[]; slow: string[]; tea: string[]; waiter: string[]; combo: string[]; waiters: string[] };
  kind: { cat: string[]; vip: string[]; critic: string[]; regular: string[] };
  kindLow: { cat: string[]; vip: string[]; critic: string[]; regular: string[] };
  closers: Record<ReviewBand, string[]>;
  names: { normal: string[]; cat: string[]; vip: string[] };
}

/* 點評模板庫：開頭／餐點感受／服務感受／客人類型語氣／結尾，
   佔位符 {shop} 店名 {sushi} 壽司 {branch} 分店 {special} 特餐 {combo} 連擊 */
const REVIEW_TEMPLATES: Record<Lang, ReviewTemplates> = {
  "zh-TW": {
    openers: {
      high: ["{shop}這次真的有驚喜。", "路過{shop}本來只想吃一貫，結果坐下來就不想走了。", "{branch}的{shop}，今天狀態很好。", "朋友推薦{shop}，果然沒來錯。", "下班直奔{shop}，就是想吃這一口。", "{shop}又進步了，師傅今天手很穩。", "深夜來{shop}，整個人都被治癒了。", "{shop}的{sushi}我惦記好幾天了。", "在{shop}吃出了幸福感。"],
      mid: ["{shop}中規中矩，是一間可以放心坐下的店。", "在{shop}吃了一頓安穩的壽司。", "路過{shop}坐下簡單吃一口。", "{shop}還是老樣子，穩定發揮。", "來{shop}解決晚餐，不踩雷。", "{shop}不算驚艷，但靠譜。"],
      low: ["{shop}今天有點不在狀態。", "老實說，{shop}這次讓我有點失望。", "本來很期待{shop}，結果不如預期。", "{shop}今天翻車了。", "{shop}的水準掉下來了。"],
      left: ["在{shop}等了很久，最後還是先走了。", "{shop}的{sushi}一直沒轉到我面前。", "在{shop}坐了半天沒吃上。", "等{shop}的{sushi}等到肚子叫。"],
    },
    food: {
      great: ["{sushi}新鮮得發亮，入口那一下就知道師傅有在顧品質。", "{sushi}的鮮度與溫度都剛好，是會讓人閉眼點頭的那種。", "{sushi}的油脂香在嘴裡化開，太滿足了。", "{sushi}切得厚實，醋飯鬆緊剛剛好。", "{sushi}一上桌就聞到香氣，吃完還想再來一貫。", "{sushi}入口即化，餘味很乾淨。", "{sushi}吃得出食材本身的好，不靠調味堆。"],
      ok: ["{sushi}味道不錯，份量也對得起價格。", "{sushi}表現穩定，沒有驚喜也沒有失誤。", "{sushi}中規中矩，醋飯再鬆一點更好。", "{sushi}新鮮度可以，調味偏淡。", "{sushi}賣相普通，味道比看起來好。"],
      stale: ["{sushi}在帶上轉太久了，鮮度明顯掉下來。", "{sushi}吃起來有點放久了，保鮮要再加強。", "{sushi}醋飯太緊，口感打折。", "{sushi}份量縮水了，性價比不行。"],
      special: ["今日特餐的{sushi}果然是主打，難怪客人都在點。", "特餐{sushi}賣相與味道都比平常更用心。"],
      left: ["本來很期待{sushi}，可惜沒等到。", "想吃的{sushi}一直沒出現，肚子先投降了。"],
    },
    service: {
      fast: ["上餐很快，幾乎不用等，節奏很舒服。", "壽司很快就轉到面前，等待感很低。", "老闆招呼得很熱情，像回自己家。", "店員眼裡有活，剛想招手就來了。", "座位收拾得乾淨，坐著舒服。"],
      slow: ["等得有點久，耐心快磨完才吃到。", "出餐節奏偏慢，尖峰時段要再加強。", "招呼半天沒人理。", "催了兩次才上餐。"],
      tea: ["茶水站一直奉茶，等的時候也不會乾等。", "有茶水站顧耐心，這點很加分。"],
      waiter: ["服務員從茶水間把飲料送到我面前，感覺被放在心上。", "服務員端著托盤過來，等待也不無聊。"],
      combo: ["店裡連擊 x{combo}，整間店的節奏熱得發燙。", "看得出店裡正忙得順，連擊 x{combo} 不是運氣。"],
      waiters: ["服務員送餐配合得很好，老闆不用事事自己來。"],
    },
    kind: {
      cat: ["喵。翻譯：還會再來。", "尾巴搖成這樣，應該是滿意的意思。"],
      vip: ["以我的標準來看，這間店值得專程來。", "服務與品質都配得上我的行程表。"],
      critic: ["以專欄的標準衡量，這一貫站得住腳。", "我很少給高分，這次是例外。"],
      regular: ["老地方了，味道還是我記得的那樣。", "熟客的座位永遠留著，這點最暖。"],
    },
    kindLow: {
      cat: ["喵嗚……（不太滿意）", "耳朵垂下來了，你懂的。"],
      vip: ["這個水準，配不上我特地排開的行程。", "我期待的是更好的招待。"],
      critic: ["專欄裡我會如實寫：還有很大的進步空間。", "這一貫，過不了我的稿子。"],
      regular: ["老朋友了才直說：今天真的不行。", "希望下次能回到我熟悉的水準。"],
    },
    closers: {
      high: ["會推薦給朋友，下次帶人來。", "已經想好下次要點什麼了。", "五星給得心甘情願。", "收藏了，以後是我的深夜食堂。", "值得專程跑一趟。", "吃完心情都變好了。"],
      mid: ["路過會再進來坐坐。", "整體不錯，期待下次更穩。", "適合日常解決一餐。", "下次試試別的菜。"],
      low: ["希望下次來能看到改善。", "暫時不會特地回訪。", "老顧客了才直說，加油吧。", "希望只是今天狀態不好。"],
      left: ["下次希望能真的吃到。", "先去別家填肚子了。"],
    },
    names: {
      normal: ["巷口的上班族", "夜班護理師", "大學生小宇", "計程車司機", "附近的住戶", "觀光客阿哲", "下班的工程師", "市場攤販"],
      cat: ["橘貓客人", "三花貓", "黑貓客人", "虎斑貓"],
      vip: ["VIP・林董", "VIP・收藏家", "VIP・美食家"],
    },
  },
  "zh-CN": {
    openers: {
      high: ["{shop}这次真的有惊喜。", "路过{shop}本来只想吃一贯，结果坐下来就不想走了。", "{branch}的{shop}，今天状态很好。", "朋友推荐{shop}，果然没来错。", "下班直奔{shop}，就是想吃这一口。", "{shop}又进步了，师傅今天手很稳。", "深夜来{shop}，整个人都被治愈了。", "{shop}的{sushi}我惦记好几天了。", "在{shop}吃出了幸福感。"],
      mid: ["{shop}中规中矩，是一间可以放心坐下的店。", "在{shop}吃了一顿安稳的寿司。"],
      low: ["{shop}今天有点不在状态。", "老实说，{shop}这次让我有点失望。"],
      left: ["在{shop}等了很久，最后还是先走了。", "{shop}的{sushi}一直没转到我面前。"],
    },
    food: {
      great: ["{sushi}新鲜得发亮，入口那一下就知道师傅有在顾品质。", "{sushi}的鲜度与温度都刚好，是会让人闭眼点头的那种。", "{sushi}的油脂香在嘴里化开，太满足了。", "{sushi}切得厚实，醋饭松紧正好。", "{sushi}一上桌就闻到香气，吃完还想再来一贯。", "{sushi}入口即化，余味很干净。"],
      ok: ["{sushi}味道不错，分量也对得起价格。", "{sushi}表现稳定，没有惊喜也没有失误。"],
      stale: ["{sushi}在带上转太久了，鲜度明显掉下来。", "{sushi}吃起来有点放久了，保鲜要再加强。"],
      special: ["今日特餐的{sushi}果然是主打，难怪客人都在点。", "特餐{sushi}卖相与味道都比平常更用心。"],
      left: ["本来很期待{sushi}，可惜没等到。", "想吃的{sushi}一直没出现，肚子先投降了。"],
    },
    service: {
      fast: ["上餐很快，几乎不用等，节奏很舒服。", "寿司很快就转到面前，等待感很低。", "老板招呼得很热情，像回自己家。", "服务员眼里有活，刚想招手就来了。"],
      slow: ["等得有点久，耐心快磨完才吃到。", "出餐节奏偏慢，尖峰时段要再加强。"],
      tea: ["茶水站一直奉茶，等的时候也不会干等。", "有茶水站顾耐心，这点很加分。"],
      waiter: ["服务员从茶水间把饮料送到我面前，感觉被放在心上。", "服务员端着托盘过来，等待也不无聊。"],
      combo: ["店里连击 x{combo}，整间店的节奏热得发烫。", "看得出店里正忙得顺，连击 x{combo} 不是运气。"],
      waiters: ["服务员送餐配合得很好，老板不用事事自己来。"],
    },
    kind: {
      cat: ["喵。翻译：还会再来。", "尾巴摇成这样，应该是满意的意思。"],
      vip: ["以我的标准来看，这间店值得专程来。", "服务与品质都配得上我的行程表。"],
      critic: ["以专栏的标准衡量，这一贯站得住脚。", "我很少给高分，这次是例外。"],
      regular: ["老地方了，味道还是我记得的那样。", "熟客的座位永远留着，这点最暖。"],
    },
    kindLow: {
      cat: ["喵呜……（不太满意）", "耳朵垂下来了，你懂的。"],
      vip: ["这个水准，配不上我特地排开的行程。", "我期待的是更好的招待。"],
      critic: ["专栏里我会如实写：还有很大的进步空间。", "这一贯，过不了我的稿子。"],
      regular: ["老朋友了才直说：今天真的不行。", "希望下次能回到我熟悉的水准。"],
    },
    closers: {
      high: ["会推荐给朋友，下次带人来。", "已经想好下次要点什么了。", "五星给得心甘情愿。", "收藏了，以后是我的深夜食堂。", "值得专程跑一趟。", "吃完心情都变好了。"],
      mid: ["路过会再进来坐坐。", "整体不错，期待下次更稳。"],
      low: ["希望下次来能看到改善。", "暂时不会特地回访。"],
      left: ["下次希望能真的吃到。", "先去别家填肚子了。"],
    },
    names: {
      normal: ["巷口的上班族", "夜班护士", "大学生小宇", "出租车司机", "附近的住户", "游客阿哲", "下班的工程师", "市场摊贩"],
      cat: ["橘猫客人", "三花猫", "黑猫客人", "虎斑猫"],
      vip: ["VIP・林董", "VIP・收藏家", "VIP・美食家"],
    },
  },
  en: {
    openers: {
      high: ["{shop} genuinely surprised me this time.", "I stopped at {shop} for one plate and ended up staying.", "The {branch} branch of {shop} is in great form today."],
      mid: ["{shop} is solid — an easy place to sit down at.", "A calm, steady sushi meal at {shop}."],
      low: ["{shop} felt off its game today.", "Honestly, {shop} let me down a bit this time."],
      left: ["Waited a long time at {shop} and finally gave up.", "The {sushi} at {shop} never made it around to me."],
    },
    food: {
      great: ["The {sushi} was shining fresh — you can tell the chef guards quality.", "Freshness and temperature on the {sushi} were spot on."],
      ok: ["The {sushi} tasted good and the portion matched the price.", "The {sushi} was steady: no surprises, no mistakes."],
      stale: ["The {sushi} had been circling too long; freshness had clearly dropped.", "The {sushi} tasted like it sat around. Freshness needs work."],
      special: ["Today's special {sushi} really is the headline — no wonder everyone orders it.", "The special {sushi} looked and tasted extra cared for."],
      left: ["I was looking forward to the {sushi}. Never got it.", "The {sushi} I wanted never appeared. My stomach surrendered first."],
    },
    service: {
      fast: ["Plates came around fast; barely any waiting.", "My sushi arrived quickly — almost no wait at all."],
      slow: ["The wait was long; my patience nearly ran out.", "Service pace is slow, especially at peak hours."],
      tea: ["The tea station kept pouring, so waiting never felt empty.", "Having a tea station look after patience is a real plus."],
      waiter: ["The waiter brought my drink from the tea room right to me.", "Staff checked in often; waiting never felt boring."],
      combo: ["A x{combo} combo — the whole shop was humming.", "You can tell the shop is in rhythm; x{combo} is not luck."],
      waiters: ["The waiters deliver so smoothly the boss need not do everything."],
    },
    kind: {
      cat: ["Meow. Translation: will come again.", "That tail wag means satisfied, surely."],
      vip: ["By my standards, this shop is worth a special trip.", "Service and quality worthy of my schedule."],
      critic: ["By column standards, this plate holds up.", "I rarely score high. This is an exception."],
      regular: ["My usual place, and it tastes just as I remember.", "They always keep a seat for regulars. That warmth matters."],
    },
    kindLow: {
      cat: ["Mrrrow... (not pleased)", "Ears are down. You know what that means."],
      vip: ["This level does not match the schedule I cleared.", "I expected better hospitality."],
      critic: ["My column will say it plainly: much room to improve.", "This plate would not survive my draft."],
      regular: ["Only an old friend would say it straight: today was not it.", "I hope next time it is back to the standard I know."],
    },
    closers: {
      high: ["Recommending it to friends; bringing people next time.", "Already know what I am ordering next visit."],
      mid: ["Will stop by again when passing.", "Decent overall; hoping for steadier next time."],
      low: ["Hoping to see improvement next visit.", "Won't make a special trip back for now."],
      left: ["Hope I actually get to eat next time.", "Off to fill my stomach elsewhere."],
    },
    names: {
      normal: ["Office worker nearby", "Night-shift nurse", "Student Yu", "Taxi driver", "Neighborhood resident", "Tourist Zhe", "Engineer after work", "Market vendor"],
      cat: ["Orange cat guest", "Calico cat", "Black cat guest", "Tabby cat"],
      vip: ["VIP Director Lin", "VIP Collector", "VIP Gourmet"],
    },
  },
  ja: {
    openers: {
      high: ["{shop}、今回は本当に驚きました。", "{shop}で一貫だけのつもりが、座ったら帰れなくなりました。", "{branch}の{shop}、今日は調子がいいです。"],
      mid: ["{shop}は安定していて、安心して座れる店です。", "{shop}で穏やかな寿司の時間を過ごしました。"],
      low: ["{shop}、今日は少し調子が悪そうでした。", "正直、{shop}には少しがっかりしました。"],
      left: ["{shop}で長く待ちましたが、結局帰りました。", "{shop}の{sushi}がなかなか回ってきませんでした。"],
    },
    food: {
      great: ["{sushi}が輝くほど新鮮で、職人のこだわりが伝わります。", "{sushi}の鮮度も温度もちょうどよく、思わずうなずきました。"],
      ok: ["{sushi}は味も量も価格に見合っていました。", "{sushi}は安定。驚きも失敗もありません。"],
      stale: ["{sushi}は回りすぎて鮮度が落ちていました。", "{sushi}は少し置きすぎた味。鮮度管理を頑張ってほしい。"],
      special: ["今日のおすすめ{sushi}はさすが看板。みんな頼むわけです。", "おすすめの{sushi}は見た目も味もいつもより丁寧でした。"],
      left: ["{sushi}を楽しみにしていたのに、食べられませんでした。", "食べたい{sushi}が出てこず、お腹が先に降参しました。"],
    },
    service: {
      fast: ["提供が速く、ほとんど待ちませんでした。", "寿司がすぐ回ってきて、待ち時間が短かったです。"],
      slow: ["待ち時間が長く、忍耐が尽きかけました。", "提供ペースが遅め。ピーク時は改善を。"],
      tea: ["お茶処がずっとお茶を出してくれて、待ち時間も苦になりません。", "忍耐を気遣うお茶処があるのは高評価です。"],
      waiter: ["店員がお茶処から飲み物を運んできてくれました。", "店員がよく声をかけてくれて、待つのも苦じゃなかった。"],
      combo: ["コンボ x{combo}、店全体のリズムが熱いです。", "店が順調なのが分かります。x{combo}は運ではありません。"],
      waiters: ["店員の配達の連携がよく、店主が全部やらなくて済んでいます。"],
    },
    kind: {
      cat: ["にゃー。訳：また来ます。", "しっぽの振り方からして満足のようです。"],
      vip: ["私の基準でも、わざわざ来る価値のある店です。", "接客も品質も私の予定表にふさわしい。"],
      critic: ["コラムの基準でも、この一貫は通用します。", "高得点は滅多につけません。今回は例外です。"],
      regular: ["いつもの店。味は覚えている通りでした。", "常連の席をいつも空けてくれる温かさが好きです。"],
    },
    kindLow: {
      cat: ["にゃう……（不満そう）", "耳が垂れています。分かりますよね。"],
      vip: ["空けた予定に見合う水準ではありませんでした。", "もっと良いおもてなしを期待していました。"],
      critic: ["コラムには正直に書きます。改善の余地が大きい。", "この一貫では原稿を通せません。"],
      regular: ["旧友だから言います。今日は本当にダメでした。", "次は知っている水準に戻ってほしい。"],
    },
    closers: {
      high: ["友達に勧めます。次は人を連れてきます。", "次に頼むものはもう決めました。"],
      mid: ["通りかかったらまた寄ります。", "全体的に悪くない。次はもっと安定を。"],
      low: ["次に来たとき改善が見えるといいな。", "しばらくはわざわざ来ません。"],
      left: ["次こそ食べられますように。", "他でお腹を満たしてきます。"],
    },
    names: {
      normal: ["近くの会社員", "夜勤の看護師", "大学生のユウ", "タクシー運転手", "近所の住人", "観光客の哲さん", "仕事帰りのエンジニア", "市場の店主"],
      cat: ["茶トラの客", "三毛猫", "黒猫の客", "キジトラ猫"],
      vip: ["VIP・林会長", "VIP・コレクター", "VIP・美食家"],
    },
  },
  ko: {
    openers: {
      high: ["{shop}, 이번엔 정말 놀랐어요.", "{shop}에서 한 접시만 먹으려다 앉아서 못 일어났어요.", "{branch}의 {shop}, 오늘 컨디션이 좋아요."],
      mid: ["{shop}은 무난해서 편하게 앉을 수 있는 가게예요.", "{shop}에서 차분한 초밥 한 끼를 먹었어요."],
      low: ["{shop}, 오늘은 좀 컨디션이 안 좋아 보였어요.", "솔직히 {shop}에 조금 실망했어요."],
      left: ["{shop}에서 오래 기다리다 결국 그냥 갔어요.", "{shop}의 {sushi}가 제 앞까지 오질 않았어요."],
    },
    food: {
      great: ["{sushi}가 반짝일 만큼 신선해서 장인의 고집이 느껴져요.", "{sushi}의 신선도와 온도 모두 딱 좋아서 절로 고개가 끄덕여졌어요."],
      ok: ["{sushi} 맛도 양도 가격에 맞았어요.", "{sushi}는 안정적이에요. 놀라움도 실수도 없어요."],
      stale: ["{sushi}가 너무 오래 돌아 신선도가 떨어졌어요.", "{sushi}가 좀 오래 둔 맛이에요. 신선도 관리를 더 해주세요."],
      special: ["오늘의 특선 {sushi}는 역시 간판 메뉴예요. 다들 시키는 이유가 있어요.", "특선 {sushi}는 모양도 맛도 평소보다 정성스러웠어요."],
      left: ["{sushi}를 기대했는데 결국 못 먹었어요.", "먹고 싶은 {sushi}가 안 나와서 배가 먼저 항복했어요."],
    },
    service: {
      fast: ["제공이 빨라서 거의 기다리지 않았어요.", "초밥이 금방 돌아와 대기감이 적었어요."],
      slow: ["대기가 길어서 인내심이 바닥날 뻔했어요.", "제공 속도가 느린 편이에요. 피크 시간엔 개선이 필요해요."],
      tea: ["찻집이 계속 차를 내줘서 기다리는 시간이 지루하지 않아요.", "인내심을 챙기는 찻집이 있는 건 큰 장점이에요."],
      waiter: ["직원이 찻집에서 음료를 바로 가져다줬어요.", "직원이 자주 챙겨줘서 기다리는 것도 지루하지 않았어요."],
      combo: ["콤보 x{combo}, 가게 전체 리듬이 뜨거워요.", "가게가 순조로운 게 보여요. x{combo}는 운이 아니에요."],
      waiters: ["직원들 배달 호흡이 좋아서 사장님이 다 하지 않아도 돼요."],
    },
    kind: {
      cat: ["냐옹. 번역: 또 올게요.", "꼬리 흔드는 걸 보니 만족한 것 같아요."],
      vip: ["제 기준에서도 일부러 올 가치가 있는 가게예요.", "서비스와 품질 모두 제 일정표에 어울려요."],
      critic: ["칼럼 기준으로도 이 한 접시는 통합니다.", "높은 점수는 잘 안 주는데 이번은 예외예요."],
      regular: ["늘 오는 가게, 맛은 기억하던 그대로예요.", "단골 자리를 늘 비워두는 따뜻함이 좋아요."],
    },
    kindLow: {
      cat: ["냐우……(불만족)", "귀가 처졌어요. 무슨 뜻인지 아시죠."],
      vip: ["비워둔 일정에 맞는 수준은 아니었어요.", "더 좋은 대접을 기대했어요."],
      critic: ["칼럼에 솔직히 쓰겠습니다. 개선할 점이 많아요.", "이 한 접시로는 원고를 통과시킬 수 없어요."],
      regular: ["오랜 단골이라 솔직히 말해요. 오늘은 정말 아니었어요.", "다음엔 제가 아는 수준으로 돌아오길 바라요."],
    },
    closers: {
      high: ["친구에게 추천할게요. 다음엔 사람 데려올게요.", "다음에 시킬 메뉴는 이미 정했어요."],
      mid: ["지나가다 또 들를게요.", "전체적으로 괜찮아요. 다음엔 더 안정적이길."],
      low: ["다음에 왔을 때 개선이 보이면 좋겠어요.", "당분간 일부러 오진 않을 것 같아요."],
      left: ["다음엔 꼭 먹을 수 있길 바라요.", "다른 데서 배 채우고 올게요."],
    },
    names: {
      normal: ["동네 직장인", "야간 근무 간호사", "대학생 샤오위", "택시 기사", "근처 주민", "관광객 아저", "퇴근한 엔지니어", "시장 상인"],
      cat: ["치즈 고양이 손님", "삼색 고양이", "검은 고양이 손님", "고등어 고양이"],
      vip: ["VIP 린 회장", "VIP 수집가", "VIP 미식가"],
    },
  },
};

/* 熟客對話庫 JSON：問候依好感度／記憶分流，選項與回應依推薦內容分流。
   佔位符 {name} 熟客名 {sushi} 推薦壽司 {fav} 最愛 {last} 上次吃的
   {visits} 來訪次數 {shop} 店名 {avg} 平均星等 */
interface ChatTemplates {
  greetFirst: string[];
  greetReturn: string[];
  greetMemory: string[];
  greetClose: string[];
  greetCooldown: string[];
  choiceSpecial: string;
  choiceFavorite: string;
  choiceSmall: string;
  choiceReview: string;
  replySpecialFav: string[];
  replySpecial: string[];
  replyFavorite: string[];
  replySmall: string[];
  replyReviewGood: string[];
  replyReviewBad: string[];
}
const CHAT_TEMPLATES: Record<Lang, ChatTemplates> = {
  "zh-TW": {
    greetFirst: ["第一次被老闆親自招呼，有點受寵若驚。今天有什麼推薦？", "喔，老闆親自來聊天？那我得認真點餐了。"],
    greetReturn: ["又見面了，這是我第 {visits} 次來{shop}了。", "老闆，今天店裡看起來很熱鬧啊。"],
    greetMemory: ["上次吃的{last}我還記得，今天有什麼新花樣？", "上次你推薦的，味道我到現在還記得。"],
    greetClose: ["老闆，我現在來{shop}就跟回家一樣。", "不用看菜單了，你推薦什麼我吃什麼。"],
    greetCooldown: ["剛聊過啦，先讓我慢慢吃這一貫。", "哈哈，老闆太熱情了，讓我先吃完。"],
    choiceSpecial: "推薦今日主推{sushi}",
    choiceFavorite: "推薦他的最愛{sushi}",
    choiceSmall: "閒聊近況",
    choiceReview: "問他對店的看法",
    replySpecialFav: ["特餐剛好是我的最愛{sushi}！老闆你太懂我了。", "就是這個！{sushi}還是特餐，今天賺到了。"],
    replySpecial: ["今日特餐{sushi}啊，好，就信老闆一次。", "特餐{sushi}聽起來不錯，來一貫。"],
    replyFavorite: ["{sushi}！你記得我的最愛，這比什麼都重要。", "果然還是{sushi}最對味，謝謝老闆。"],
    replySmall: ["最近工作忙，但來{shop}坐一下就充電了。", "日子照常過，能吃到好壽司就是好日子。", "跟你聊天比看手機有意思多了。"],
    replyReviewGood: ["點評牆平均 ★{avg}，名不虛傳，我可是看著它漲上來的。", "口碑這麼好不是沒原因的，繼續保持。"],
    replyReviewBad: ["平均 ★{avg}……老闆，等待和新鮮度再顧一下，會回來的。", "點評牆我看了，別灰心，熟客都還在。"],
  },
  "zh-CN": {
    greetFirst: ["第一次被老板亲自招呼，有点受宠若惊。今天有什么推荐？", "喔，老板亲自来聊天？那我得认真点餐了。"],
    greetReturn: ["又见面了，这是我第 {visits} 次来{shop}了。", "老板，今天店里看起来很热闹啊。"],
    greetMemory: ["上次吃的{last}我还记得，今天有什么新花样？", "上次你推荐的，味道我到现在还记得。"],
    greetClose: ["老板，我现在来{shop}就跟回家一样。", "不用看菜单了，你推荐什么我吃什么。"],
    greetCooldown: ["刚聊过啦，先让我慢慢吃这一贯。", "哈哈，老板太热情了，让我先吃完。"],
    choiceSpecial: "推荐今日主推{sushi}",
    choiceFavorite: "推荐他的最爱{sushi}",
    choiceSmall: "闲聊近况",
    choiceReview: "问他对店的看法",
    replySpecialFav: ["特餐刚好是我的最爱{sushi}！老板你太懂我了。", "就是这个！{sushi}还是特餐，今天赚到了。"],
    replySpecial: ["今日特餐{sushi}啊，好，就信老板一次。", "特餐{sushi}听起来不错，来一贯。"],
    replyFavorite: ["{sushi}！你记得我的最爱，这比什么都重要。", "果然还是{sushi}最对味，谢谢老板。"],
    replySmall: ["最近工作忙，但来{shop}坐一下就充电了。", "日子照常过，能吃到好寿司就是好日子。", "跟你聊天比看手机有意思多了。"],
    replyReviewGood: ["点评墙平均 ★{avg}，名不虚传，我可是看着它涨上来的。", "口碑这么好不是没原因的，继续保持。"],
    replyReviewBad: ["平均 ★{avg}……老板，等待和新鲜度再顾一下，会回来的。", "点评墙我看了，别灰心，熟客都还在。"],
  },
  en: {
    greetFirst: ["The boss greeting me personally? I'm honored. What do you recommend today?", "Oh, the boss came to chat? Then I'd better order seriously."],
    greetReturn: ["Good to see you again — this is visit {visits} to {shop}.", "Boss, the shop looks lively today."],
    greetMemory: ["I still remember the {last} from last time. Anything new today?", "Your last recommendation — I still remember that taste."],
    greetClose: ["Boss, coming to {shop} feels like coming home now.", "No menu needed. Whatever you recommend, I'll eat."],
    greetCooldown: ["We just chatted — let me savor this plate first.", "Ha, so enthusiastic. Let me finish eating first."],
    choiceSpecial: "Recommend today's special {sushi}",
    choiceFavorite: "Recommend their favorite {sushi}",
    choiceSmall: "Small talk",
    choiceReview: "Ask what they think of the shop",
    replySpecialFav: ["The special is my favorite {sushi}! You know me too well, boss.", "That's the one! {sushi} as today's special — lucky day."],
    replySpecial: ["Today's special {sushi}, huh? Alright, trusting the boss.", "The special {sushi} sounds good. One plate, please."],
    replyFavorite: ["{sushi}! You remembered my favorite. That matters most.", "{sushi} is still the taste for me. Thank you, boss."],
    replySmall: ["Work's been busy, but sitting at {shop} recharges me.", "Life goes on; good sushi makes it a good day.", "Chatting with you beats staring at my phone."],
    replyReviewGood: ["Average ★{avg} on the review wall — well earned. I watched it climb.", "That reputation is no accident. Keep it up."],
    replyReviewBad: ["Average ★{avg}... boss, watch the wait and freshness and it will recover.", "I saw the review wall. Don't lose heart — your regulars are still here."],
  },
  ja: {
    greetFirst: ["店主に直接声をかけてもらえるなんて光栄です。今日のおすすめは？", "おや、店主自らおしゃべり？では真剣に注文します。"],
    greetReturn: ["また会えましたね。{shop}はこれで{visits}回目です。", "店主、今日は店が賑わってますね。"],
    greetMemory: ["前回の{last}、まだ覚えています。今日は何か新しいものは？", "前回のおすすめの味、今でも覚えています。"],
    greetClose: ["店主、今では{shop}に来ると家に帰った気分です。", "メニューは要りません。おすすめをそのまま食べます。"],
    greetCooldown: ["さっき話したばかり。まずこの一貫を味わわせて。", "はは、店主は熱心ですね。食べ終わってからにしましょう。"],
    choiceSpecial: "今日のおすすめ{sushi}を勧める",
    choiceFavorite: "好物の{sushi}を勧める",
    choiceSmall: "近況を聞く",
    choiceReview: "店の評判を聞く",
    replySpecialFav: ["おすすめが好物の{sushi}！店主、分かってますね。", "これです！{sushi}がおすすめなんて、今日は得しました。"],
    replySpecial: ["今日のおすすめ{sushi}ですね。店主を信じます。", "おすすめの{sushi}、良さそう。一貫ください。"],
    replyFavorite: ["{sushi}！好物を覚えてくれているのが一番嬉しい。", "やっぱり{sushi}が一番合います。ありがとう、店主。"],
    replySmall: ["最近仕事が忙しいけど、{shop}に座ると充電できます。", "日々は続きます。良い寿司があれば良い日です。", "店主と話す方がスマホよりずっと楽しい。"],
    replyReviewGood: ["口コミ平均 ★{avg}、評判通り。上がっていくのを見てきました。", "この評判には理由があります。この調子で。"],
    replyReviewBad: ["平均 ★{avg}……店主、待ち時間と鮮度を見直せば戻りますよ。", "口コミ見ました。落ち込まないで、常連はまだいます。"],
  },
  ko: {
    greetFirst: ["사장님이 직접 인사해 주시다니 영광이에요. 오늘 추천 메뉴는요?", "어, 사장님이 직접 대화하러 오셨어요? 그럼 진지하게 주문해야겠네요."],
    greetReturn: ["또 뵙네요. {shop}에 {visits}번째 방문이에요.", "사장님, 오늘 가게가 활기차 보이네요."],
    greetMemory: ["지난번 {last} 아직 기억해요. 오늘은 새로운 게 있나요?", "지난번 추천해 주신 맛, 아직도 기억해요."],
    greetClose: ["사장님, 이제 {shop}에 오면 집에 온 것 같아요.", "메뉴판 필요 없어요. 추천해 주시는 대로 먹을게요."],
    greetCooldown: ["방금 얘기했잖아요. 이 한 접시 천천히 먹게 해주세요.", "하하, 사장님이 너무 열정적이세요. 다 먹고 얘기해요."],
    choiceSpecial: "오늘의 특선 {sushi} 추천",
    choiceFavorite: "좋아하는 {sushi} 추천",
    choiceSmall: "근황 이야기",
    choiceReview: "가게에 대한 생각 묻기",
    replySpecialFav: ["특선이 제 최애 {sushi}예요! 사장님, 저를 너무 잘 아세요.", "바로 이거예요! {sushi}가 특선이라니 오늘 운이 좋네요."],
    replySpecial: ["오늘의 특선 {sushi}요? 좋아요, 사장님을 믿을게요.", "특선 {sushi} 괜찮아 보여요. 한 접시 주세요."],
    replyFavorite: ["{sushi}! 제 최애를 기억해 주시는 게 제일 중요해요.", "역시 {sushi}가 제일 입에 맞아요. 감사해요, 사장님."],
    replySmall: ["요즘 일이 바쁘지만 {shop}에 앉으면 충전돼요.", "날들은 계속되죠. 좋은 초밥이 있으면 좋은 날이에요.", "사장님과 얘기하는 게 휴대폰 보는 것보다 훨씬 재밌어요."],
    replyReviewGood: ["리뷰 벽 평균 ★{avg}, 명성 그대로예요. 올라가는 걸 지켜봤어요.", "입소문이 좋은 데는 이유가 있어요. 계속 유지하세요."],
    replyReviewBad: ["평균 ★{avg}……사장님, 대기와 신선도를 챙기면 회복될 거예요.", "리뷰 벽 봤어요. 실망하지 마세요, 단골들은 아직 있어요."],
  },
};

/* 每位熟客的專屬開場白（個性台詞，問候時接在通用問候後面） */
const CHAT_FLAVOR: Record<string, LText> = {
  critic: {
    "zh-TW": "先說好，我的專欄不會因為聊天就手下留情。",
    "zh-CN": "先说好，我的专栏不会因为聊天就手下留情。",
    en: "Fair warning: my column won't go easy on you for chatting.",
    ja: "言っておきますが、おしゃべりでコラムが甘くなることはありません。",
    ko: "미리 말해둘게요. 대화했다고 칼럼이 봐주진 않아요.",
  },
  grandma: {
    "zh-TW": "散步經過就想坐一下，這裡的鮭魚顏色最像我年輕時的圍巾。",
    "zh-CN": "散步经过就想坐一下，这里的三文鱼颜色最像我年轻时的围巾。",
    en: "I always stop on my walk. Your salmon has the color of my old scarf.",
    ja: "散歩の途中でつい座ってしまうの。ここのサーモンは若い頃のスカーフの色なのよ。",
    ko: "산책하다가 꼭 앉게 돼요. 여기 연어 색이 젊을 때 스카프 같거든요.",
  },
  student: {
    "zh-TW": "考試前夜我都坐這個位置，吃完就覺得能過。",
    "zh-CN": "考试前夜我都坐这个位置，吃完就觉得能过。",
    en: "This is my pre-exam seat. After eating here, I feel I'll pass.",
    ja: "試験前夜はいつもこの席。食べると受かる気がするんです。",
    ko: "시험 전날엔 늘 이 자리예요. 먹고 나면 붙을 것 같거든요.",
  },
  fisherman: {
    "zh-TW": "我在海上討了大半輩子，魚新不新鮮，一眼就看得出來。",
    "zh-CN": "我在海上讨了大半辈子，鱼新不新鲜，一眼就看得出来。",
    en: "Half my life at sea — I can tell fresh fish at a glance.",
    ja: "人生の半分は海の上。魚の鮮度は一目で分かります。",
    ko: "인생 절반을 바다에서 보냈어요. 생선 신선도는 한눈에 알아봐요.",
  },
  catboss: {
    "zh-TW": "喵。（翻譯：這個座位今天歸我，招財的。）",
    "zh-CN": "喵。（翻译：这个座位今天归我，招财的。）",
    en: "Meow. (Translation: this seat is mine today. Lucky seat.)",
    ja: "にゃー。（訳：この席は今日私のもの。福を呼ぶ席です。）",
    ko: "냐옹. (번역: 이 자리는 오늘 제 거예요. 복을 부르는 자리죠.)",
  },
};

/* 回覆評語模板：老闆回覆句 + 客人反應句，依回覆方式與結果分流（種子固定，同則不變） */
interface ReplyTemplates {
  boss: Record<ReviewReplyKind, string[]>;
  guestUp: string[]; // 升星了
  guestFlat: string[]; // 沒升星
  guestHappy: string[]; // 本來就是好評
}
const REPLY_TEMPLATES: Record<Lang, ReplyTemplates> = {
  "zh-TW": {
    boss: {
      apology: ["非常抱歉讓您等這麼久，我們會改進，下次招待您一貫。", "對不起這次體驗不好，補償已經準備好，拜託再給我們一次機會。"],
      thanks: ["謝謝您的好評！您的支持是我們最大的動力。", "感謝您喜歡，我們會繼續保持這個水準。"],
      tea: ["下次來先招待您一杯熱茶，慢慢吃。", "茶水已經備好，歡迎再來坐坐。"],
    },
    guestUp: ["老闆這麼有誠意，我改主意了，星等調高一點。", "好啦，態度這麼好，我再回來吃一次看看。"],
    guestFlat: ["收到回覆了，先看看之後有沒有改進。", "嗯，希望下次真的不一樣。"],
    guestHappy: ["老闆親自回覆，太有心了，下次還來！", "這間店的態度跟壽司一樣好，推！"],
  },
  "zh-CN": {
    boss: {
      apology: ["非常抱歉让您等这么久，我们会改进，下次招待您一贯。", "对不起这次体验不好，补偿已经准备好，拜托再给我们一次机会。"],
      thanks: ["谢谢您的好评！您的支持是我们最大的动力。", "感谢您喜欢，我们会继续保持这个水准。"],
      tea: ["下次来先招待您一杯热茶，慢慢吃。", "茶水已经备好，欢迎再来坐坐。"],
    },
    guestUp: ["老板这么有诚意，我改主意了，星等调高一点。", "好啦，态度这么好，我再回来吃一次看看。"],
    guestFlat: ["收到回复了，先看看之后有没有改进。", "嗯，希望下次真的不一样。"],
    guestHappy: ["老板亲自回复，太有心了，下次还来！", "这间店的态度跟寿司一样好，推！"],
  },
  en: {
    boss: {
      apology: ["So sorry for the wait — we'll do better, and your next plate is on us.", "Sorry this visit fell short. Compensation is ready; please give us one more chance."],
      thanks: ["Thank you for the kind review! Your support keeps us going.", "Glad you enjoyed it — we'll keep this standard up."],
      tea: ["Next visit, a hot tea on the house while you take your time.", "Tea is ready whenever you are — come sit with us again."],
    },
    guestUp: ["With that attitude, I'll raise my stars a bit.", "Alright, boss. I'll come back and try once more."],
    guestFlat: ["Reply received. Let's see if things actually improve.", "Hmm. Hoping next time is really different."],
    guestHappy: ["The boss replied personally — coming back for sure!", "Great sushi, great attitude. Recommended!"],
  },
  ja: {
    boss: {
      apology: ["長くお待たせして申し訳ありません。改善しますので、次回一貫ごちそうさせてください。", "今回はご期待に添えずすみません。補償を用意しました、もう一度だけ機会をください。"],
      thanks: ["高評価ありがとうございます！皆さんの応援が力です。", "気に入っていただけて嬉しいです。この水準を守ります。"],
      tea: ["次回はまず温かいお茶をごちそうします。ゆっくりどうぞ。", "お茶を用意しています。また座りに来てください。"],
    },
    guestUp: ["店主の誠意に免じて、星を少し上げます。", "分かりました。もう一度食べに来てみます。"],
    guestFlat: ["返信は受け取りました。改善するか見てみます。", "うーん、次は本当に違うといいですね。"],
    guestHappy: ["店主自ら返信なんて、また来ます！", "寿司も態度も最高。おすすめです！"],
  },
  ko: {
    boss: {
      apology: ["오래 기다리게 해서 죄송합니다. 개선할 테니 다음엔 한 접시 대접할게요.", "이번 경험이 좋지 못해 죄송합니다. 보상을 준비했으니 한 번만 더 기회를 주세요."],
      thanks: ["좋은 리뷰 감사합니다! 여러분의 응원이 가장 큰 힘이에요.", "좋아해 주셔서 감사합니다. 이 수준을 유지할게요."],
      tea: ["다음에 오시면 따뜻한 차부터 대접할게요. 천천히 드세요.", "차를 준비해 뒀어요. 또 앉으러 오세요."],
    },
    guestUp: ["사장님 성의가 이 정도면 별점을 조금 올릴게요.", "좋아요, 다시 와서 한 번 더 먹어볼게요."],
    guestFlat: ["답글은 확인했어요. 나아지는지 지켜볼게요.", "음, 다음엔 정말 다르길 바라요."],
    guestHappy: ["사장님이 직접 답글까지, 또 올게요!", "초밥도 태도도 최고예요. 추천합니다!"],
  },
};

function replyBossText(r: Review): string {
  if (!r.replyKind) return "";
  const pool = REPLY_TEMPLATES[LANG].boss[r.replyKind];
  return pool[hashSeed(`reply-boss|${r.id}|${r.replyKind}`) % pool.length] as string;
}
function replyGuestText(r: Review): string {
  const tpl = REPLY_TEMPLATES[LANG];
  const pool =
    (r.replyDelta ?? 0) > 0 ? tpl.guestUp
    : r.stars >= 4 ? tpl.guestHappy
    : tpl.guestFlat;
  return pool[hashSeed(`reply-guest|${r.id}|${r.replyKind ?? ""}`) % pool.length] as string;
}

/* ============================== 幾何：輸送帶形狀 ============================== */

interface Pt {
  x: number;
  y: number;
}

function chaikin(points: Pt[], iterations: number): Pt[] {
  let pts = points;
  for (let it = 0; it < iterations; it++) {
    const next: Pt[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i] as Pt;
      const b = pts[(i + 1) % pts.length] as Pt;
      next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
      next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    pts = next;
  }
  return pts;
}

function shapePoints(kind: ShapeKind): Pt[] {
  switch (kind) {
    case "rect": {
      // 直邊 + 小圓角的長方形（不能用 chaikin，會磨成橢圓）
      const x0 = 18, x1 = 82, y0 = 15, y1 = 85, r = 9;
      const pts: Pt[] = [];
      // 從上邊左端開始順時針：直邊取樣 + 轉角弧
      const edge = (ax: number, ay: number, bx: number, by: number) => {
        const n = 14;
        for (let i = 0; i < n; i++) pts.push({ x: ax + ((bx - ax) * i) / n, y: ay + ((by - ay) * i) / n });
      };
      const arc = (cx: number, cy: number, start: number) => {
        const n = 7;
        for (let i = 0; i < n; i++) {
          const a = start + ((Math.PI / 2) * i) / n;
          pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
        }
      };
      edge(x0 + r, y0, x1 - r, y0);
      arc(x1 - r, y0 + r, -Math.PI / 2);
      edge(x1, y0 + r, x1, y1 - r);
      arc(x1 - r, y1 - r, 0);
      edge(x1 - r, y1, x0 + r, y1);
      arc(x0 + r, y1 - r, Math.PI / 2);
      edge(x0, y1 - r, x0, y0 + r);
      arc(x0 + r, y0 + r, Math.PI);
      return pts;
    }
    case "oval": {
      const pts: Pt[] = [];
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        pts.push({ x: 50 + 30 * Math.cos(a), y: 50 + 37 * Math.sin(a) });
      }
      return pts;
    }
    case "u":
      return chaikin(
        [
          { x: 25, y: 84 }, { x: 25, y: 22 }, { x: 41, y: 22 }, { x: 41, y: 60 },
          { x: 57, y: 60 }, { x: 57, y: 22 }, { x: 73, y: 22 }, { x: 73, y: 84 },
        ],
        2,
      );
    case "hex": {
      const pts: Pt[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        pts.push({ x: 50 + 33 * Math.cos(a), y: 50 + 37 * Math.sin(a) });
      }
      return chaikin(pts, 1);
    }
    case "fig8": {
      const pts: Pt[] = [];
      for (let i = 0; i < 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        pts.push({
          x: 50 + 39.2 * Math.sin(a) * Math.cos(a),
          y: 50 + 36 * Math.cos(a),
        });
      }
      return pts;
    }
  }
}

interface Belt {
  points: Pt[];
  cum: number[]; // cumulative length at each point
  length: number;
  path: string;
}

function buildBelt(kind: ShapeKind): Belt {
  const points = shapePoints(kind);
  const cum: number[] = [0];
  let length = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i] as Pt;
    const b = points[(i + 1) % points.length] as Pt;
    length += Math.hypot(b.x - a.x, b.y - a.y);
    cum.push(length);
  }
  const path =
    points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ") +
    " Z";
  return { points, cum, length, path };
}

const BELTS: Record<ShapeKind, Belt> = {
  rect: buildBelt("rect"),
  oval: buildBelt("oval"),
  u: buildBelt("u"),
  hex: buildBelt("hex"),
  fig8: buildBelt("fig8"),
};

/** Position + tangent angle (deg) at arc-length fraction t in [0,1). */
function posAt(belt: Belt, t: number): { x: number; y: number; angle: number } {
  const target = (((t % 1) + 1) % 1) * belt.length;
  let lo = 0;
  let hi = belt.points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((belt.cum[mid + 1] ?? belt.length) < target) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, belt.points.length - 1);
  const a = belt.points[i] as Pt;
  const b = belt.points[(i + 1) % belt.points.length] as Pt;
  const segStart = belt.cum[i] ?? 0;
  const segLen = Math.max(0.0001, (belt.cum[i + 1] ?? belt.length) - segStart);
  const f = Math.min(1, Math.max(0, (target - segStart) / segLen));
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
  };
}

/** Arc-length fraction of the belt point nearest to (x,y). */
function nearestT(belt: Belt, x: number, y: number): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < belt.points.length; i++) {
    const p = belt.points[i] as Pt;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return (belt.cum[best] ?? 0) / belt.length;
}

/** Did moving from prev to next (fractions, next may exceed 1) cross target? */
function crossed(prev: number, next: number, target: number): boolean {
  const span = next - prev;
  if (span <= 0) return false;
  const rel = (((target - prev) % 1) + 1) % 1;
  return rel > 0 && rel <= span;
}

/* 心情值 = 耐心比例（0~1）：內部一律按心情值排序（最低優先），
   畫面只顯示心情條、不用數字；低於一半變色提醒（見客人泡泡）。
   新客人心情滿（1）自然排在後面，不搶心情低的客人。 */
const moodFrac = (c: Customer) =>
  Math.max(0, Math.min(1, c.patience / Math.max(1, c.maxPatience)));
const byMood = (a: Customer, b: Customer) =>
  moodFrac(a) - moodFrac(b) || (a.spawnedAt ?? 0) - (b.spawnedAt ?? 0) || a.id - b.id;
/* 餐在客人面前：跨過座位點、或剛好停在座位點/座位點後一小段都算。
   修「面前很多同級菜卻吃不到」：出餐口正對上方座位，新餐一出生就停在
   那位客人面前（rel=0），舊 crossed 判定永遠不成立，要等繞一整圈；
   客人剛入座/訂單剛刷新時餐已在面前同理。窗口約 1.2% 圈長。 */
const inFrontOfSeat = (prev: number, next: number, cur: number, seat: number) =>
  crossed(prev, next, seat) || (((cur - seat) % 1) + 1) % 1 <= 0.012;

/* 座位：顯示位置（輸送帶外）+ 觸發點由最近的帶上位置決定 */
const SEAT_POS: Record<ShapeKind, Pt[]> = {
  rect: [
    { x: 50, y: 7 }, { x: 92, y: 32 }, { x: 92, y: 68 },
    { x: 50, y: 93 }, { x: 8, y: 68 }, { x: 8, y: 32 },
  ],
  oval: [
    { x: 50, y: 6 }, { x: 90, y: 30 }, { x: 90, y: 70 },
    { x: 50, y: 94 }, { x: 10, y: 70 }, { x: 10, y: 30 },
  ],
  u: [
    { x: 9, y: 30 }, { x: 33, y: 8 }, { x: 65, y: 8 },
    { x: 90, y: 34 }, { x: 90, y: 72 }, { x: 49, y: 94 },
  ],
  hex: [
    { x: 50, y: 5 }, { x: 90, y: 28 }, { x: 90, y: 72 },
    { x: 50, y: 95 }, { x: 10, y: 72 }, { x: 10, y: 28 },
  ],
  fig8: [
    { x: 50, y: 5 }, { x: 87, y: 27 }, { x: 87, y: 73 },
    { x: 50, y: 95 }, { x: 13, y: 73 }, { x: 13, y: 27 },
  ],
};

/* 站點插槽：8 個；8 字型的中央交會點是特殊槽，每圈觸發兩次 */
interface Slot {
  t: number;
  extraT?: number;
  center?: boolean;
}
function slotsFor(kind: ShapeKind): Slot[] {
  if (kind === "fig8") {
    const belt = BELTS.fig8;
    // 兩次經過中心 (50,50)：找上半圈與下半圈各自最近的 t
    let t1 = 0.25;
    let t2 = 0.75;
    let d1 = Infinity;
    let d2 = Infinity;
    for (let i = 0; i < belt.points.length; i++) {
      const p = belt.points[i] as Pt;
      const d = (p.x - 50) ** 2 + (p.y - 50) ** 2;
      const t = (belt.cum[i] ?? 0) / belt.length;
      if (t < 0.5 && d < d1) { d1 = d; t1 = t; }
      if (t >= 0.5 && d < d2) { d2 = d; t2 = t; }
    }
    return [
      { t: 0.0 }, { t: 0.125 }, { t: t1, extraT: t2, center: true }, { t: 0.375 },
      { t: 0.5 }, { t: 0.625 }, { t: 0.875 }, { t: 0.0625 },
    ];
  }
  return Array.from({ length: 8 }, (_, i) => ({ t: i / 8 + 0.0625 }));
}
const SLOTS: Record<ShapeKind, Slot[]> = {
  rect: slotsFor("rect"),
  oval: slotsFor("oval"),
  u: slotsFor("u"),
  hex: slotsFor("hex"),
  fig8: slotsFor("fig8"),
};
const SEAT_T: Record<ShapeKind, number[]> = {
  rect: SEAT_POS.rect.map((p) => nearestT(BELTS.rect, p.x, p.y)),
  oval: SEAT_POS.oval.map((p) => nearestT(BELTS.oval, p.x, p.y)),
  u: SEAT_POS.u.map((p) => nearestT(BELTS.u, p.x, p.y)),
  hex: SEAT_POS.hex.map((p) => nearestT(BELTS.hex, p.x, p.y)),
  fig8: SEAT_POS.fig8.map((p) => nearestT(BELTS.fig8, p.x, p.y)),
};

/* 站點圖片的顯示位置：放在軌道那圈的內部，不壓在軌道上擋壽司。
   每個位置都對應同序號插槽的觸發點（畫面上有虛線連到軌道上的觸發點），
   中心離軌道約 10.5 單位（壽司盤半徑約 5 + 站點圖半徑約 4.3，不重疊）；
   U 型帶寬較窄、8 字型下半圈較擠，位置有特別避開相鄰軌道與彼此。 */
const GATE_POS: Record<ShapeKind, Pt[]> = {
  rect: [
    { x: 43, y: 25.5 }, { x: 71.5, y: 25.5 }, { x: 71.5, y: 43 }, { x: 71.5, y: 74.5 },
    { x: 57, y: 74.5 }, { x: 28.5, y: 74.5 }, { x: 28.5, y: 57 }, { x: 28.5, y: 25.5 },
  ],
  oval: [
    { x: 68, y: 59.5 }, { x: 58, y: 74 }, { x: 42, y: 74 }, { x: 32, y: 59.5 },
    { x: 32, y: 40.5 }, { x: 42, y: 26 }, { x: 58, y: 26 }, { x: 68, y: 40.5 },
  ],
  u: [
    { x: 33, y: 45.5 }, { x: 33, y: 34 }, { x: 35, y: 61.5 }, { x: 65, y: 44 },
    { x: 65, y: 34 }, { x: 63, y: 61 }, { x: 54.5, y: 73 }, { x: 40.5, y: 71 },
  ],
  hex: [
    { x: 61.5, y: 33 }, { x: 68, y: 45 }, { x: 64.5, y: 63.5 }, { x: 55, y: 71.5 },
    { x: 38.5, y: 67 }, { x: 32, y: 55 }, { x: 35.5, y: 36.5 }, { x: 45, y: 28.5 },
  ],
  fig8: [
    { x: 50.5, y: 75.5 }, { x: 56.5, y: 67 }, { x: 50, y: 50 }, { x: 40.5, y: 25.5 },
    { x: 50, y: 24.5 }, { x: 59.5, y: 25.5 }, { x: 40.5, y: 74.5 }, { x: 61, y: 75.5 },
  ],
};
const gateDisplayPos = (shape: ShapeKind, slotIdx: number): Pt =>
  GATE_POS[shape][slotIdx] ?? { x: 50, y: 50 };

/* ============================== 遊戲狀態 ============================== */

interface Sushi {
  id: number;
  kind?: "drink" | "side"; // 缺省 = 壽司（舊存檔相容）；drink/side 時 tier 是菜品 Lv.1~12
  tier: number;
  t: number;
  fresh: number; // 0..100
  boostUntil: number; // game-time seconds
  boostMult: number;
  bornAt: number;
  warned?: boolean; // 已提醒過快不新鮮，避免浮字洗版
  golden?: boolean; // 稀有金盤：限時點到拿大獎勵
  goldenUntil?: number; // 金盤消失的遊戲時間
  goldenSafeUntil?: number; // 保護期：這之前客人不能吃，給玩家點的時間
  reservedFor?: number; // 同菜預留：這份菜預留給的客人 id（運行時狀態，不進存檔）
}
interface Gate {
  slot: number;
  type: GateType;
  level: number;
  cooldownUntil: number;
}
type CustomerKind = "normal" | "cat" | "vip" | "critic" | "regular";
interface Customer {
  id: number;
  seat: number;
  kind: CustomerKind;
  order: number;
  order2?: number; // 第5關起第二種菜品
  wantsDrink?: boolean; // 舊版模糊飲料需求（相容：載入/生成時轉成 drinkOrder）
  drinkOrder?: number; // 點的飲料等級 Lv.1~12（擴建Lv2後）
  sideOrder?: number; // 點的小菜等級 Lv.1~12（擴建Lv3後）
  dualDone?: boolean;
  patience: number;
  maxPatience: number;
  state: "waiting" | "eating" | "leaving";
  stateTimer: number;
  hue: number;
  guestId?: string; // 稀有客人/熟客的故事 id
  spawnedAt?: number; // 入座的遊戲時間（點評算等待用）
  pendingReview?: Review; // 吃完後才貼上點評牆
  reservedCount?: number; // 帶上有幾份菜預留給他（運行時狀態，不顯示標記）
}
/* 服務員送餐狀態機（不存檔，載入後在茶水間待命重生）：
   idle 待命 → pickup 在茶水間取餐 → deliver 端托盤走向客人 →
   handover 交餐結算 → return 走回茶水間。一人一次只送一份。 */
interface WaiterAgent {
  x: number;
  y: number;
  state: "idle" | "pickup" | "deliver" | "handover" | "return";
  timer: number; // pickup/handover 停頓倒數
  customerId?: number;
  kind?: "drink" | "side";
  lv?: number;
  path: Pt[]; // 待走的路點（最後一個是目的地）
  returnPath: Pt[]; // 交餐/取消後走回茶水間的路點
  facing: 1 | -1;
  carrying: boolean; // 托盤上有餐（取餐完成後）
}
interface Popup {
  id: number;
  bornAt: number; // 遊戲時間，過期移除避免 DOM 累積
  x: number;
  y: number;
  text: string;
  color: string;
  big?: boolean;
  life?: number; // 存活秒數（缺省 CONFIG.popupLifeSec；出餐標籤約 1.2 秒）
}

interface Game {
  coins: number;
  totalEarned: number;
  served: number;
  bestCombo: number;
  combo: number;
  comboTimer: number;
  sushi: Sushi[];
  gates: Gate[];
  branch: number;
  maxBranch: number;
  collection: Record<number, number>; // tier -> 累計做出幾貫
  drinkCollection: Record<number, number>; // 飲料 Lv -> 累計做出幾份
  sideCollection: Record<number, number>; // 小菜 Lv -> 累計做出幾份
  unlockedTiers: number[]; // 已付費解鎖壽司等級（Lv1~3 免費，Lv4 起花金幣逐級解鎖）
  unlockedDrinks: number[]; // 已解鎖飲料等級（1-3 免費，4+ 花金幣解鎖）
  unlockedSides: number[]; // 已解鎖小菜等級（1-3 免費，4+ 花金幣解鎖）
  customers: Customer[];
  popups: Popup[];
  time: number;
  spawnTimer: number;
  spawned: number; // 累計來過的客人數（開局保證貓客人很快出現）
  chefTimer: number;
  rateEma: number;
  earnWindow: number;
  nextId: number;
  claimed: string[]; // 已領取的成就 id
  prestige: number; // 聲望星級：開新店轉生 +1，收益永久 x1.6
  daily: {
    date: string; served: number; earned: number; merges: number;
    cats: number; high: number; combo: number; reviews: number; addons: number; claimed: string[];
  };
  tasksClaimedTotal: number;
  tokens: number; // 活動壽司幣
  tokensEarned: number;
  guests: Record<string, number>; // 客人故事 id -> 來訪次數
  cosmeticsOwned: string[];
  cosmeticsEquipped: Partial<Record<CosmeticSlot, string>>;
  shopName: string; // 自取店名（空 = 用預設店名）
  boostUntilTs: number; // 加速券到期（epoch ms），期間收益 x2
  boostTickets: number;
  giftDate: string; // 每日禮包上次領取日期
  rush: { tier: number; until: number; reward: number } | null; // 限時急單（until 為遊戲時間）
  rushTimer: number;
  starterClaimed: boolean;
  monthCardUntilTs: number;
  monthClaimedDate: string;
  adFree: boolean;
  adCooldownUntilTs: number;
  cheers: number; // 舊版打氣次數（存檔兼容保留，不再使用）
  specials: { date: string; tiers: number[] }; // 今日特餐（每天重選）
  specialsSold: number; // 累計賣出特餐貫數（成就用）
  goldTimer: number; // 下一盤金盤倒數（不存檔）
  goldCaught: number; // 累計點到金盤次數（成就用）
  reviews: Review[]; // 客人點評牆（最新在前，最多留 30 則）
  reviewStats: { count: number; stars: number }; // 累計點評數與星等總和（平均用）
  reviewsSeen: number; // 玩家已看過的累計點評數（新點評徽章用）
  regulars: Record<string, RegularMemory>; // 熟客好感度與記憶
  chatsTotal: number; // 累計聊天次數（成就用）
  rep: ReviewMeta; // 評語系統：口碑等級/任務/回覆/爆紅/招牌菜/口碑點數
  auto: { seen: boolean; adUntilTs: number; adDate: string; adCount: number; adEver: boolean; pausedSpawn: boolean; pausedMerge: boolean }; // 自動出餐與自動拼盤都只靠每日廣告（無站點）；pausedSpawn/pausedMerge=各自手動暫停（權益保留、不用重看廣告）；adEver=曾開啟廣告自動（成就用）
  autoTimers: { spawn: number; merge: number; warnAt: number }; // 不存檔
  expand: { level: number; waiters: number; waiterLv: number; addons: number }; // 店面擴建（開新店保留）
  waiters: WaiterAgent[]; // 服務員送餐狀態（不存檔；人數/等級在 expand）
  staffConverted?: { waiters: number; coins: number }; // 舊員工換算通知（不存檔）
  autoSpawnRefunded?: number; // 舊自動出餐站移除退款通知（不存檔）
  autoMergeRefunded?: number; // 舊自動拼盤站移除退款通知（不存檔）
  stage: { level: number; served0: number; earned0: number; addons0: number; five0: number; made0: number; high0: number; v2: number; cappedDone: number; sideDone: number };
  menu: { slots: number; items: string[]; custom: boolean; v?: number }; // 菜單上架位：items 為 "sushi:5"/"drink:3"/"side:2"，custom=玩家改過（升關不自動換），v=2 為默認3格版（舊存檔一次性遷移標記）
  settings: { beltLimit: number; hideRank: boolean }; // 玩家設定：軌道餐品上限（預設30）+隱藏我的店鋪資訊（排行榜不上榜，預設關=公開）；清除紀錄保留
  genLooks: GeneratedLook[]; // 外觀工坊「我的生成」收藏
  genEquipped: Partial<Record<GenSlot, string>>; // 各部位裝備的生成外觀 id
  genCount: number; // 累計生成次數（成就用）
  guide: { claimed: string[] }; // 經營任務鏈已領取 id（老存檔遷移時已完成段自動跳過）
  buffs: { pending: number[]; picks: Record<string, BuffId> }; // 每5關三選一：待選關卡 + 已選（key=關卡），開新店重置
  wipedNotice: boolean; // 載入時舊存檔已被全部清掉（不存檔，通知用）
}

function freshGame(): Game {
  const g: Game = {
    coins: 500, // 開局金幣對齊微信版
    totalEarned: 0,
    served: 0,
    bestCombo: 0,
    combo: 0,
    comboTimer: 0,
    sushi: [],
    gates: [{ slot: 1, type: "coin", level: 1, cooldownUntil: 0 }],
    branch: 0,
    maxBranch: 0,
    collection: { 1: 4 },
    drinkCollection: {},
    sideCollection: {},
    unlockedTiers: [1, 2, 3],
    unlockedDrinks: [1, 2, 3],
    unlockedSides: [1, 2, 3],
    customers: [],
    popups: [],
    time: 0,
    spawnTimer: 0.3,
    spawned: 0,
    chefTimer: 0,
    rateEma: 0,
    earnWindow: 0,
    nextId: 1,
    claimed: [],
    prestige: 0,
    daily: { date: todayKey(), served: 0, earned: 0, merges: 0, cats: 0, high: 0, combo: 0, reviews: 0, addons: 0, claimed: [] },
    tasksClaimedTotal: 0,
    tokens: 10, // 開局壽司幣對齊微信版
    tokensEarned: 0,
    guests: {},
    cosmeticsOwned: [],
    cosmeticsEquipped: {},
    shopName: "",
    boostUntilTs: 0,
    boostTickets: 0,
    giftDate: "",
    rush: null,
    rushTimer: 75,
    starterClaimed: false,
    monthCardUntilTs: 0,
    monthClaimedDate: "",
    adFree: false,
    adCooldownUntilTs: 0,
    cheers: 0,
    auto: { seen: false, adUntilTs: 0, adDate: "", adCount: 0, adEver: false, pausedSpawn: false, pausedMerge: false },
    autoTimers: { spawn: 2, merge: 3, warnAt: 0 },
    expand: { level: 0, waiters: 0, waiterLv: 1, addons: 0 },
    waiters: [],
    stage: { level: 1, served0: 0, earned0: 0, addons0: 0, five0: 0, made0: 0, high0: 0, v2: 1, cappedDone: 0, sideDone: 0 },
    menu: { slots: 3, items: [], custom: false, v: 2 }, // freshGame 結尾自動上架已解鎖最高3道壽司
    settings: { beltLimit: BELT_LIMIT_DEFAULT, hideRank: false },
    specials: { date: todayKey(), tiers: [] },
    specialsSold: 0,
    goldTimer: 45,
    goldCaught: 0,
    reviews: [],
    reviewStats: { count: 0, stars: 0 },
    reviewsSeen: 0,
    regulars: {},
    chatsTotal: 0,
    rep: freshRep(),
    genLooks: [],
    genEquipped: {},
    genCount: 0,
    guide: { claimed: [] },
    buffs: { pending: [], picks: {} },
    wipedNotice: false,
  };
  for (let i = 0; i < 4; i++) {
    g.sushi.push({
      id: g.nextId++, tier: 1, t: i / 4 + 0.05, fresh: 100,
      boostUntil: 0, boostMult: 1, bornAt: 0,
    });
  }
  // 開局只免費解鎖 Lv1~3，自動菜單上架最高3道（1~3級）；Lv4 起花金幣逐級解鎖
  g.menu.items = defaultMenuItems(g);
  return g;
}

/* ============================== 成就 ============================== */

interface Achievement {
  id: string;
  names: LText;
  descs: LText;
  reward: number;
  tokens?: number; // 額外壽司幣獎勵（評語成就用）
  progress: (g: Game) => [number, number];
}
const ACHIEVEMENTS: Achievement[] = [
  {
    id: "first-guest", reward: 150,
    names: { "zh-TW": "第一位客人", "zh-CN": "第一位客人", en: "First Guest", ja: "最初のお客さん", ko: "첫 손님" },
    descs: { "zh-TW": "服務 1 位客人", "zh-CN": "服务 1 位客人", en: "Serve 1 guest", ja: "客を1人接客", ko: "손님 1명 접대" },
    progress: (g) => [Math.min(g.served, 1), 1],
  },
  {
    id: "regulars", reward: 1200,
    names: { "zh-TW": "熟客滿座", "zh-CN": "熟客满座", en: "Regulars", ja: "常連さん", ko: "단골 손님" },
    descs: { "zh-TW": "累計服務 50 位客人", "zh-CN": "累计服务 50 位客人", en: "Serve 50 guests total", ja: "累計50人接客", ko: "누적 손님 50명 접대" },
    progress: (g) => [Math.min(g.served, 50), 50],
  },
  {
    id: "combo-10", reward: 2000,
    names: { "zh-TW": "連擊達人", "zh-CN": "连击达人", en: "Combo Master", ja: "コンボ達人", ko: "콤보 달인" },
    descs: { "zh-TW": "達成 10 連擊", "zh-CN": "达成 10 连击", en: "Reach a 10 combo", ja: "10コンボ達成", ko: "10콤보 달성" },
    progress: (g) => [Math.min(g.bestCombo, 10), 10],
  },
  {
    id: "dex-5", reward: 3000,
    names: { "zh-TW": "壽司收藏家", "zh-CN": "寿司收藏家", en: "Sushi Collector", ja: "寿司コレクター", ko: "초밥 수집가" },
    descs: { "zh-TW": "圖鑑解鎖 5 種壽司", "zh-CN": "图鉴解锁 5 种寿司", en: "Unlock 5 dex entries", ja: "図鑑を5種解放", ko: "도감 5종 해금" },
    progress: (g) => [Math.min(TIERS.filter((_, i) => (g.collection[i + 1] ?? 0) > 0).length, 5), 5],
  },
  {
    id: "dex-9", reward: 30000,
    names: { "zh-TW": "圖鑑二十五種", "zh-CN": "图鉴二十五种", en: "Dex: 25 Tiers", ja: "図鑑25種", ko: "도감 25종" },
    descs: { "zh-TW": "圖鑑集到 25 級壽司", "zh-CN": "图鉴集到 25 级寿司", en: "Collect 25 sushi tiers in the dex", ja: "図鑑に寿司25ランクを集める", ko: "도감에 초밥 25등급 모으기" },
    progress: (g) => [Math.min(TIERS.filter((_, i) => (g.collection[i + 1] ?? 0) > 0).length, 25), 25],
  },
  {
    id: "branch-2", reward: 2500,
    names: { "zh-TW": "開枝散葉", "zh-CN": "开枝散叶", en: "Second Shop", ja: "2店舗目", ko: "두 번째 가게" },
    descs: { "zh-TW": "開設第二間分店", "zh-CN": "开设第二间分店", en: "Open your second shop", ja: "2店舗目を開店", ko: "두 번째 지점 열기" },
    progress: (g) => [Math.min(g.maxBranch, 1), 1],
  },
  {
    id: "gates-4", reward: 4000,
    names: { "zh-TW": "站點齊全", "zh-CN": "站点齐全", en: "Station Keeper", ja: "駅マスター", ko: "스테이션 마스터" },
    descs: { "zh-TW": "同時擁有 4 個站點", "zh-CN": "同时拥有 4 个站点", en: "Own 4 stations at once", ja: "駅を4つ保有", ko: "스테이션 4개 보유" },
    progress: (g) => [Math.min(g.gates.length, 4), 4],
  },
  {
    id: "rich", reward: 15000,
    names: { "zh-TW": "日進斗金", "zh-CN": "日进斗金", en: "Rolling in Coins", ja: "大繁盛", ko: "대박 가게" },
    descs: { "zh-TW": "累計賺取 100k 金幣", "zh-CN": "累计赚取 100k 金币", en: "Earn 100k coins total", ja: "累計100kコイン獲得", ko: "누적 100k코인 획득" },
    progress: (g) => [Math.min(Math.floor(g.totalEarned), 100000), 100000],
  },
  {
    id: "prestige-1", reward: 5000,
    names: { "zh-TW": "聲望一星", "zh-CN": "声望一星", en: "First Prestige Star", ja: "名声の星ひとつ", ko: "명성 별 하나" },
    descs: { "zh-TW": "轉生開新店 1 次", "zh-CN": "开新店：新店 1 次", en: "Prestige into a new shop once", ja: "新店舗へ転生1回", ko: "새 지점으로 환생 1회" },
    progress: (g) => [Math.min(g.prestige, 1), 1],
  },
  {
    id: "daily-10", reward: 6000,
    names: { "zh-TW": "每日店長", "zh-CN": "每日店长", en: "Daily Manager", ja: "毎日の店長", ko: "매일의 점장" },
    descs: { "zh-TW": "累計領取 10 個每日任務", "zh-CN": "累计领取 10 个每日任务", en: "Claim 10 daily tasks total", ja: "デイリー任務を累計10回受け取る", ko: "일일 임무 누적 10회 받기" },
    progress: (g) => [Math.min(g.tasksClaimedTotal, 10), 10],
  },
  {
    id: "critic-1", reward: 8000,
    names: { "zh-TW": "評論家認證", "zh-CN": "评论家认证", en: "Critic Approved", ja: "評論家のお墨付き", ko: "평론가 인증" },
    descs: { "zh-TW": "招待美食評論家 1 次", "zh-CN": "招待美食评论家 1 次", en: "Serve the food critic once", ja: "美食評論家を1回接客", ko: "미식 평론가 1회 접대" },
    progress: (g) => [Math.min(g.guests["critic"] ?? 0, 1), 1],
  },
  {
    id: "dex-12", reward: 5000000000, tokens: 999,
    names: { "zh-TW": "集滿 99 級", "zh-CN": "集满 99 级", en: "All 99 Tiers", ja: "全99ランク制覇", ko: "99등급 완성" },
    descs: { "zh-TW": "圖鑑集滿全部 99 級壽司", "zh-CN": "图鉴集满全部 99 级寿司", en: "Collect all 99 sushi tiers in the dex", ja: "図鑑の全99ランクを集める", ko: "도감 초밥 99등급 모두 모으기" },
    progress: (g) => [Math.min(TIERS.filter((_, i) => (g.collection[i + 1] ?? 0) > 0).length, 99), 99],
  },
  {
    id: "tea-1", reward: 6000,
    names: { "zh-TW": "奉茶待客", "zh-CN": "奉茶待客", en: "Tea for Guests", ja: "お茶でおもてなし", ko: "차 대접" },
    descs: { "zh-TW": "設置 1 個茶水站", "zh-CN": "设置 1 个茶水站", en: "Place a Tea House station", ja: "お茶処を1つ設置", ko: "찻집 스테이션 1개 설치" },
    progress: (g) => [Math.min(g.gates.filter((gt) => gt.type === "tea").length, 1), 1],
  },
  {
    id: "addon-10", reward: 8000,
    names: { "zh-TW": "飲料小菜達人", "zh-CN": "饮料小菜达人", en: "Drinks & Sides Pro", ja: "飲み物小鉢の達人", ko: "음료·사이드 달인" },
    descs: { "zh-TW": "賣出 10 份飲料/小菜", "zh-CN": "卖出 10 份饮料/小菜", en: "Sell 10 drinks/sides", ja: "飲み物/小鉢を10個売る", ko: "음료/사이드 10개 판매" },
    progress: (g) => [Math.min(g.expand.addons, 10), 10],
  },
  {
    id: "decor-3", reward: 10000,
    names: { "zh-TW": "裝潢達人", "zh-CN": "装潢达人", en: "Decor Master", ja: "装飾マスター", ko: "장식 달인" },
    descs: { "zh-TW": "擁有 3 件店面外觀", "zh-CN": "拥有 3 件店面外观", en: "Own 3 decor items", ja: "装飾を3つ所有", ko: "장식 3개 보유" },
    progress: (g) => [Math.min(g.cosmeticsOwned.length, 3), 3],
  },
  {
    id: "staff-1", reward: 3000,
    names: { "zh-TW": "第一位服務員", "zh-CN": "第一位服务员", en: "First Waiter", ja: "初めてのホール店員", ko: "첫 서빙 직원" },
    descs: { "zh-TW": "雇用 1 位服務員從茶水間送餐", "zh-CN": "雇用 1 位服务员从茶水间送餐", en: "Hire 1 waiter to deliver from the tea room", ja: "お茶処から運ぶ店員を1人雇う", ko: "찻집에서 배달할 직원 1명 고용" },
    progress: (g) => [Math.min(g.expand.waiters, 1), 1],
  },
  {
    id: "staff-all", reward: 20000,
    names: { "zh-TW": "三位服務員", "zh-CN": "三位服务员", en: "Three Waiters", ja: "店員3人", ko: "직원 3명" },
    descs: { "zh-TW": "雇用 3 位服務員", "zh-CN": "雇用 3 位服务员", en: "Hire 3 waiters", ja: "店員を3人雇う", ko: "직원 3명 고용" },
    progress: (g) => [g.expand.waiters, 3],
  },
  {
    id: "special-30", reward: 12000,
    names: { "zh-TW": "主推主打星", "zh-CN": "主推主打星", en: "Specials Star", ja: "おすすめの星", ko: "특선의 별" },
    descs: { "zh-TW": "累計賣出 30 貫今日主推菜", "zh-CN": "累计卖出 30 贯今日主推菜", en: "Sell 30 daily specials total", ja: "今日のおすすめを累計30貫売る", ko: "오늘의 특선 누적 30개 판매" },
    progress: (g) => [Math.min(g.specialsSold, 30), 30],
  },
  {
    id: "gold-1", reward: 5000,
    names: { "zh-TW": "金光閃閃", "zh-CN": "金光闪闪", en: "Golden Touch", ja: "金色の輝き", ko: "황금빛" },
    descs: { "zh-TW": "點到 1 盤稀有金盤", "zh-CN": "点到 1 盘稀有金盘", en: "Tap 1 rare golden plate", ja: "レア金皿を1回タップ", ko: "희귀 황금 접시 1회 누르기" },
    progress: (g) => [Math.min(g.goldCaught, 1), 1],
  },
  {
    id: "gold-10", reward: 40000,
    names: { "zh-TW": "金盤獵人", "zh-CN": "金盘猎人", en: "Golden Hunter", ja: "金皿ハンター", ko: "황금 접시 사냥꾼" },
    descs: { "zh-TW": "累計點到 10 盤稀有金盤", "zh-CN": "累计点到 10 盘稀有金盘", en: "Tap 10 rare golden plates total", ja: "レア金皿を累計10回タップ", ko: "희귀 황금 접시 누적 10회 누르기" },
    progress: (g) => [Math.min(g.goldCaught, 10), 10],
  },
  {
    id: "review-10", reward: 6000,
    names: { "zh-TW": "口碑累積", "zh-CN": "口碑累积", en: "Word of Mouth", ja: "口コミ蓄積", ko: "입소문 축적" },
    descs: { "zh-TW": "累計收到 10 則客人點評", "zh-CN": "累计收到 10 则客人点评", en: "Receive 10 guest reviews total", ja: "口コミを累計10件もらう", ko: "리뷰 누적 10개 받기" },
    progress: (g) => [Math.min(g.reviewStats.count, 10), 10],
  },
  {
    id: "review-avg45", reward: 20000,
    names: { "zh-TW": "五星名店", "zh-CN": "五星名店", en: "Five-Star Shop", ja: "五つ星の名店", ko: "별 다섯 명가" },
    descs: { "zh-TW": "點評平均達 ★4.5（至少 10 則）", "zh-CN": "点评平均达 ★4.5（至少 10 则）", en: "Reach a ★4.5 review average (10+ reviews)", ja: "口コミ平均★4.5（10件以上）", ko: "리뷰 평균 ★4.5 달성 (10개 이상)" },
    progress: (g) => [
      g.reviewStats.count >= 10 && g.reviewStats.stars / g.reviewStats.count >= 4.5 ? 1 : 0,
      1,
    ],
  },
  {
    id: "chat-5", reward: 6000,
    names: { "zh-TW": "熟客知心", "zh-CN": "熟客知心", en: "Regulars' Friend", ja: "常連の友", ko: "단골의 친구" },
    descs: { "zh-TW": "和熟客聊天 5 次", "zh-CN": "和熟客聊天 5 次", en: "Chat with regulars 5 times", ja: "常連と5回おしゃべり", ko: "단골과 5회 대화" },
    progress: (g) => [Math.min(g.chatsTotal, 5), 5],
  },
  {
    id: "gen-1", reward: 5000,
    names: { "zh-TW": "外觀設計師", "zh-CN": "外观设计师", en: "Look Designer", ja: "見た目デザイナー", ko: "외관 디자이너" },
    descs: { "zh-TW": "在外觀工坊生成 1 件外觀", "zh-CN": "在外观工坊生成 1 件外观", en: "Generate 1 look in the atelier", ja: "工房で見た目を1件生成", ko: "공방에서 외관 1개 생성" },
    progress: (g) => [Math.min(g.genCount, 1), 1],
  },
  {
    id: "gen-5", reward: 25000,
    names: { "zh-TW": "造型收藏家", "zh-CN": "造型收藏家", en: "Look Collector", ja: "見た目コレクター", ko: "외관 수집가" },
    descs: { "zh-TW": "累計生成 5 件外觀", "zh-CN": "累计生成 5 件外观", en: "Generate 5 looks total", ja: "見た目を累計5件生成", ko: "외관 누적 5개 생성" },
    progress: (g) => [Math.min(g.genCount, 5), 5],
  },
  {
    id: "rev-five-1", reward: 1000,
    names: { "zh-TW": "第一則五星", "zh-CN": "第一则五星", en: "First Five Stars", ja: "初めての★5", ko: "첫 별 5개" },
    descs: { "zh-TW": "拿到 1 則五星評語", "zh-CN": "拿到 1 则五星评语", en: "Earn 1 five-star review", ja: "★5口コミを1件もらう", ko: "별 5개 리뷰 1개 받기" },
    progress: (g) => [Math.min(g.rep.fiveStar, 1), 1],
  },
  {
    id: "rev-five-10", reward: 6000,
    names: { "zh-TW": "五星連發", "zh-CN": "五星连发", en: "Five-Star Streak", ja: "★5連発", ko: "별 5개 연속" },
    descs: { "zh-TW": "累計 10 則五星評語", "zh-CN": "累计 10 则五星评语", en: "Earn 10 five-star reviews total", ja: "★5口コミを累計10件", ko: "별 5개 리뷰 누적 10개" },
    progress: (g) => [Math.min(g.rep.fiveStar, 10), 10],
  },
  {
    id: "rev-five-50", reward: 30000, tokens: 10,
    names: { "zh-TW": "五星滿牆", "zh-CN": "五星满墙", en: "Wall of Five Stars", ja: "★5の壁", ko: "별 5개 가득" },
    descs: { "zh-TW": "累計 50 則五星評語", "zh-CN": "累计 50 则五星评语", en: "Earn 50 five-star reviews total", ja: "★5口コミを累計50件", ko: "별 5개 리뷰 누적 50개" },
    progress: (g) => [Math.min(g.rep.fiveStar, 50), 50],
  },
  {
    id: "rev-critic-5", reward: 15000,
    names: { "zh-TW": "評論家滿分", "zh-CN": "评论家满分", en: "Critic's Perfect Score", ja: "評論家の満点", ko: "평론가 만점" },
    descs: { "zh-TW": "拿到美食評論家的五星評語", "zh-CN": "拿到美食评论家的五星评语", en: "Earn a five-star review from the food critic", ja: "美食評論家から★5をもらう", ko: "미식 평론가에게 별 5개 받기" },
    progress: (g) => [Math.min(g.rep.criticFive, 1), 1],
  },
  {
    id: "rev-streak-8", reward: 12000,
    names: { "zh-TW": "好評連珠", "zh-CN": "好评连珠", en: "Praise Streak", ja: "高評価の連鎖", ko: "호평 연속" },
    descs: { "zh-TW": "連續 8 則四星以上好評", "zh-CN": "连续 8 则四星以上好评", en: "8 reviews in a row at 4 stars or more", ja: "★4以上を8件連続", ko: "별 4개 이상 8개 연속" },
    progress: (g) => [Math.min(g.rep.bestStreak, 8), 8],
  },
  {
    id: "rev-zero-low", reward: 10000,
    names: { "zh-TW": "零差評一天", "zh-CN": "零差评一天", en: "A Day Without Complaints", ja: "低評価ゼロの日", ko: "낮은 리뷰 없는 하루" },
    descs: { "zh-TW": "單日至少 5 則評語且零差評", "zh-CN": "单日至少 5 则评语且零差评", en: "A day with 5+ reviews and no low ones", ja: "1日に5件以上で低評価ゼロ", ko: "하루 리뷰 5개 이상, 낮은 리뷰 0개" },
    progress: (g) => [Math.min(g.rep.zeroLowDays, 1), 1],
  },
  {
    id: "rev-rescue-1", reward: 3000,
    names: { "zh-TW": "挽回一顆心", "zh-CN": "挽回一颗心", en: "Won One Back", ja: "心を取り戻す", ko: "마음 되돌리기" },
    descs: { "zh-TW": "回覆挽回 1 則低星評語", "zh-CN": "回复挽回 1 则低星评语", en: "Rescue 1 low-star review by replying", ja: "返信で低評価を1件挽回", ko: "답글로 낮은 리뷰 1개 만회" },
    progress: (g) => [Math.min(g.rep.rescued, 1), 1],
  },
  {
    id: "rev-rescue-10", reward: 10000,
    names: { "zh-TW": "危機處理大師", "zh-CN": "危机处理大师", en: "Crisis Manager", ja: "危機管理の達人", ko: "위기 관리 달인" },
    descs: { "zh-TW": "累計挽回 10 則低星評語", "zh-CN": "累计挽回 10 则低星评语", en: "Rescue 10 low-star reviews total", ja: "低評価を累計10件挽回", ko: "낮은 리뷰 누적 10개 만회" },
    progress: (g) => [Math.min(g.rep.rescued, 10), 10],
  },
  {
    id: "rev-reply-10", reward: 6000,
    names: { "zh-TW": "有問必答", "zh-CN": "有问必答", en: "Always Replies", ja: "必ず返信", ko: "꼭 답글" },
    descs: { "zh-TW": "累計回覆 10 則評語", "zh-CN": "累计回复 10 则评语", en: "Reply to 10 reviews total", ja: "口コミに累計10件返信", ko: "리뷰에 누적 10개 답글" },
    progress: (g) => [Math.min(g.rep.replies, 10), 10],
  },
  {
    id: "rev-viral-1", reward: 20000, tokens: 10,
    names: { "zh-TW": "爆紅也撐得住", "zh-CN": "爆红也撑得住", en: "Survived Going Viral", ja: "バズりにも耐える", ko: "폭발도 버티기" },
    descs: { "zh-TW": "評語爆紅時撐過去 1 次", "zh-CN": "评语爆红时撑过去 1 次", en: "Survive a viral review rush once", ja: "バズりを1回乗り切る", ko: "리뷰 폭발 1회 버티기" },
    progress: (g) => [Math.min(g.rep.viralWins, 1), 1],
  },
  {
    id: "rev-signature-1", reward: 8000,
    names: { "zh-TW": "第一道招牌菜", "zh-CN": "第一道招牌菜", en: "First Signature Dish", ja: "最初の看板メニュー", ko: "첫 대표 메뉴" },
    descs: { "zh-TW": "認證 1 道招牌菜", "zh-CN": "认证 1 道招牌菜", en: "Certify 1 signature dish", ja: "看板メニューを1品認定", ko: "대표 메뉴 1개 인증" },
    progress: (g) => [Math.min(g.rep.signature.length, 1), 1],
  },
  {
    id: "rev-signature-3", reward: 25000,
    names: { "zh-TW": "招牌滿桌", "zh-CN": "招牌满桌", en: "Signature Spread", ja: "看板メニュー揃い", ko: "대표 메뉴 가득" },
    descs: { "zh-TW": "認證 3 道招牌菜", "zh-CN": "认证 3 道招牌菜", en: "Certify 3 signature dishes", ja: "看板メニューを3品認定", ko: "대표 메뉴 3개 인증" },
    progress: (g) => [Math.min(g.rep.signature.length, 3), 3],
  },
  {
    id: "rep-level-2", reward: 10000,
    names: { "zh-TW": "排隊名店", "zh-CN": "排队名店", en: "Worth the Queue", ja: "行列の名店", ko: "줄 서는 명가" },
    descs: { "zh-TW": "口碑等級達到排隊名店", "zh-CN": "口碑等级达到排队名店", en: "Reach the Worth the Queue reputation level", ja: "評判レベル「行列の名店」に到達", ko: "입소문 등급 '줄 서는 명가' 달성" },
    progress: (g) => [Math.min(g.rep.bestRepLevel, 2), 2],
  },
  {
    id: "rep-level-4", reward: 60000, tokens: 20,
    names: { "zh-TW": "傳說名店", "zh-CN": "传说名店", en: "Legendary Shop", ja: "伝説の名店", ko: "전설의 명가" },
    descs: { "zh-TW": "口碑等級達到傳說名店", "zh-CN": "口碑等级达到传说名店", en: "Reach the Legendary Shop reputation level", ja: "評判レベル「伝説の名店」に到達", ko: "입소문 등급 '전설의 명가' 달성" },
    progress: (g) => [Math.min(g.rep.bestRepLevel, 4), 4],
  },
  {
    id: "served-300", reward: 20000,
    names: { "zh-TW": "街坊名店", "zh-CN": "街坊名店", en: "Neighborhood Favorite", ja: "近所の名店", ko: "동네 명가" },
    descs: { "zh-TW": "累計服務 300 位客人", "zh-CN": "累计服务 300 位客人", en: "Serve 300 guests total", ja: "累計300人接客", ko: "누적 손님 300명 접대" },
    progress: (g) => [Math.min(g.served, 300), 300],
  },
  {
    id: "dex-12tier", reward: 150000,
    names: { "zh-TW": "食材行家", "zh-CN": "食材行家", en: "Ingredient Expert", ja: "食材の達人", ko: "식재료 전문가" },
    descs: { "zh-TW": "圖鑑集到 12 級壽司", "zh-CN": "图鉴集到 12 级寿司", en: "Collect 12 sushi tiers in the dex", ja: "図鑑に寿司12ランクを集める", ko: "도감에 초밥 12등급 모으기" },
    progress: (g) => [Math.min(TIERS.filter((_, i) => (g.collection[i + 1] ?? 0) > 0).length, 12), 12],
  },
  {
    id: "dex-20", reward: 5000000, tokens: 50,
    names: { "zh-TW": "二十級圖鑑", "zh-CN": "二十级图鉴", en: "Dex: 20 Tiers", ja: "図鑑20種", ko: "도감 20종" },
    descs: { "zh-TW": "圖鑑集到 20 級壽司", "zh-CN": "图鉴集到 20 级寿司", en: "Collect 20 sushi tiers in the dex", ja: "図鑑に寿司20ランクを集める", ko: "도감에 초밥 20등급 모으기" },
    progress: (g) => [Math.min(TIERS.filter((_, i) => (g.collection[i + 1] ?? 0) > 0).length, 20), 20],
  },
  {
    id: "dex-50", reward: 50000000, tokens: 100,
    names: { "zh-TW": "五十級圖鑑", "zh-CN": "五十级图鉴", en: "Dex: 50 Tiers", ja: "図鑑50種", ko: "도감 50종" },
    descs: { "zh-TW": "圖鑑集到 50 級壽司", "zh-CN": "图鉴集到 50 级寿司", en: "Collect 50 sushi tiers in the dex", ja: "図鑑に寿司50ランクを集める", ko: "도감에 초밥 50등급 모으기" },
    progress: (g) => [Math.min(TIERS.filter((_, i) => (g.collection[i + 1] ?? 0) > 0).length, 50), 50],
  },
  {
    id: "expand-1", reward: 30000,
    names: { "zh-TW": "第一次擴建", "zh-CN": "第一次扩建", en: "First Expansion", ja: "初めての拡張", ko: "첫 확장" },
    descs: { "zh-TW": "完成 1 次擴建", "zh-CN": "完成 1 次扩建", en: "Expand the shop once", ja: "拡張を1回完了", ko: "확장 1회 완료" },
    progress: (g) => [Math.min(g.expand.level, 1), 1],
  },
  {
    id: "auto-1", reward: 100000,
    names: { "zh-TW": "自動化起步", "zh-CN": "自动化起步", en: "Automation Begins", ja: "自動化の第一歩", ko: "자동화 시작" },
    descs: { "zh-TW": "看廣告開啟自動出餐與自動拼盤", "zh-CN": "看广告开启自动出餐与自动拼盘", en: "Turn on ad auto-serve and auto-merge", ja: "広告で自動配膳と自動合成をオンにする", ko: "광고로 자동 서빙과 자동 합성 켜기" },
    progress: (g) => [g.auto.adEver ? 1 : 0, 1],
  },
  {
    id: "stage-20", reward: 50000,
    names: { "zh-TW": "二十關達成", "zh-CN": "二十关达成", en: "Stage 20 Reached", ja: "第20ステージ到達", ko: "20스테이지 도달" },
    descs: { "zh-TW": "打到第 20 關", "zh-CN": "打到第 20 关", en: "Reach stage 20", ja: "第20ステージに到達", ko: "20스테이지에 도달" },
    progress: (g) => [Math.min(g.stage.level, 20), 20],
  },
];

/* 評語任務：每日從池子抽 3 個（日期種子固定），常駐 3 個累計里程碑。
   進度與領取都在點評牆，獎勵量級跟每日任務/成就一致，金幣隨聲望星放大。 */
interface ReviewQuestDef {
  id: string;
  names: LText;
  coins: number;
  tokens: number;
  progress: (g: Game) => [number, number];
  failed?: (g: Game) => boolean;
}
const REVIEW_DAILY_POOL: ReviewQuestDef[] = [
  { id: "rq-five3", coins: 1500, tokens: 0,
    names: { "zh-TW": "今日拿到 3 則五星評語", "zh-CN": "今天拿到3则五星评语", en: "Get 3 five-star reviews today", ja: "今日★5口コミを3件もらう", ko: "오늘 별 5개 리뷰 3개 받기" },
    progress: (g) => [Math.min(g.rep.daily.five, 3), 3] },
  { id: "rq-avg45", coins: 3000, tokens: 0,
    names: { "zh-TW": "平均星等達到 4.5", "zh-CN": "平均星等达到4.5", en: "Reach a 4.5 average rating", ja: "平均★4.5に到達", ko: "평균 별점 4.5 달성" },
    progress: (g) => [Math.min(45, Math.round(reviewAvg(g) * 10)), 45] },
  { id: "rq-reply1", coins: 800, tokens: 0,
    names: { "zh-TW": "回覆 1 則評語", "zh-CN": "回复1则评语", en: "Reply to 1 review", ja: "口コミに1件返信", ko: "리뷰 1개에 답글" },
    progress: (g) => [Math.min(g.rep.daily.replies, 1), 1] },
];
const REVIEW_STANDING_QUESTS: ReviewQuestDef[] = [
  { id: "rq-stand-five30", coins: 8000, tokens: 5,
    names: { "zh-TW": "累計 30 則五星評語", "zh-CN": "累计 30 则五星评语", en: "30 five-star reviews total", ja: "★5口コミ累計30件", ko: "별 5개 리뷰 누적 30개" },
    progress: (g) => [Math.min(g.rep.fiveStar, 30), 30] },
  { id: "rq-stand-rescue5", coins: 6000, tokens: 5,
    names: { "zh-TW": "累計挽回 5 則低星評語", "zh-CN": "累计挽回 5 则低星评语", en: "rescue 5 low-star reviews total", ja: "低評価を累計5件挽回", ko: "낮은 리뷰 누적 5개 만회" },
    progress: (g) => [Math.min(g.rep.rescued, 5), 5] },
  { id: "rq-stand-signature1", coins: 6000, tokens: 5,
    names: { "zh-TW": "認證 1 道招牌菜", "zh-CN": "认证 1 道招牌菜", en: "certify 1 signature dish", ja: "看板メニューを1品認定", ko: "대표 메뉴 1개 인증" },
    progress: (g) => [Math.min(g.rep.signature.length, 1), 1] },
];
function reviewDailyQuests(_dateKey: string): ReviewQuestDef[] {
  return REVIEW_DAILY_POOL; // 對齊微信版：評語任務固定 3 個，不抽選
}
const reviewQuestReward = (_g: Game, q: ReviewQuestDef) => q.coins; // 對齊微信版：評語任務獎勵固定
function claimableReviewQuests(g: Game): number {
  const daily = reviewDailyQuests(g.rep.daily.date).filter((q) => {
    const [cur, target] = q.progress(g);
    return cur >= target && !g.rep.daily.claimed.includes(q.id);
  }).length;
  const standing = REVIEW_STANDING_QUESTS.filter((q) => {
    const [cur, target] = q.progress(g);
    return cur >= target && !g.rep.questClaimed.includes(q.id);
  }).length;
  return daily + standing;
}

/* 存檔世代：2 = 全部清掉重來之後。舊世代存檔載入時整份清除（只保留語言），
   新存檔寫入世代 2，之後不會再清。 */
const SAVE_VERSION = 2;

interface SaveData {
  coins: number;
  totalEarned: number;
  served: number;
  bestCombo: number;
  sushi: { tier: number; t: number; fresh: number; kind?: DishKind }[];
  drinkCollection?: Record<string, number>;
  sideCollection?: Record<string, number>;
  unlockedTiers?: number[];
  unlockedDrinks?: number[];
  unlockedSides?: number[];
  gates: { slot: number; type: GateType; level: number }[];
  branch: number;
  maxBranch: number;
  collection: Record<string, number>;
  rateEma: number;
  spawned?: number;
  lang?: Lang;
  claimed?: string[];
  prestige?: number;
  daily?: Game["daily"];
  tasksClaimedTotal?: number;
  tokens?: number;
  tokensEarned?: number;
  guests?: Record<string, number>;
  cosmeticsOwned?: string[];
  cosmeticsEquipped?: Partial<Record<CosmeticSlot, string>>;
  shopName?: string;
  boostUntilTs?: number;
  boostTickets?: number;
  giftDate?: string;
  starterClaimed?: boolean;
  monthCardUntilTs?: number;
  monthClaimedDate?: string;
  adFree?: boolean;
  adCooldownUntilTs?: number;
  cheers?: number;
  staff?: Partial<Record<string, number>>; // 舊版員工（只讀換算，不再寫入）
  specials?: { date: string; tiers: number[] };
  specialsSold?: number;
  goldCaught?: number;
  reviews?: Review[];
  reviewStats?: { count: number; stars: number };
  reviewsSeen?: number;
  regulars?: Record<string, RegularMemory>;
  chatsTotal?: number;
  rep?: ReviewMeta;
  genLooks?: GeneratedLook[];
  genEquipped?: Partial<Record<GenSlot, string>>;
  genCount?: number;
  // 舊存檔可能帶 spawnOwned/spawnOn/spawnLv（已移除的自動出餐站）與
  // mergeOwned/mergeOn/mergeLv（已移除的自動拼盤站）：只讀來退款，不再寫入
  auto?: Game["auto"] & { spawnOwned?: boolean; spawnOn?: boolean; spawnLv?: number; mergeOwned?: boolean; mergeOn?: boolean; mergeLv?: number };
  expand?: Game["expand"];
  stage?: Game["stage"];
  menu?: Game["menu"];
  settings?: Game["settings"];
  guide?: Game["guide"];
  buffs?: Game["buffs"];
  saveVersion?: number;
}

function serialize(g: Game): string {
  const data: SaveData = {
    coins: Math.floor(g.coins),
    totalEarned: Math.floor(g.totalEarned),
    served: g.served,
    bestCombo: g.bestCombo,
    sushi: g.sushi.map((s) => ({ tier: s.tier, t: s.t, fresh: s.fresh, ...(s.kind ? { kind: s.kind } : {}) })),
    drinkCollection: g.drinkCollection,
    sideCollection: g.sideCollection,
    unlockedTiers: g.unlockedTiers,
    unlockedDrinks: g.unlockedDrinks,
    unlockedSides: g.unlockedSides,
    gates: g.gates.map((gt) => ({ slot: gt.slot, type: gt.type, level: gt.level })),
    branch: g.branch,
    maxBranch: g.maxBranch,
    collection: Object.fromEntries(
      Object.entries(g.collection).map(([k, v]) => [k, v]),
    ),
    rateEma: g.rateEma,
    spawned: g.spawned,
    lang: LANG,
    claimed: g.claimed,
    prestige: g.prestige,
    daily: g.daily,
    tasksClaimedTotal: g.tasksClaimedTotal,
    tokens: g.tokens,
    tokensEarned: g.tokensEarned,
    guests: g.guests,
    cosmeticsOwned: g.cosmeticsOwned,
    cosmeticsEquipped: g.cosmeticsEquipped,
    shopName: g.shopName,
    boostUntilTs: g.boostUntilTs,
    boostTickets: g.boostTickets,
    giftDate: g.giftDate,
    starterClaimed: g.starterClaimed,
    monthCardUntilTs: g.monthCardUntilTs,
    monthClaimedDate: g.monthClaimedDate,
    adFree: g.adFree,
    adCooldownUntilTs: g.adCooldownUntilTs,
    cheers: g.cheers,
    specials: g.specials,
    specialsSold: g.specialsSold,
    goldCaught: g.goldCaught,
    reviews: g.reviews,
    reviewStats: g.reviewStats,
    reviewsSeen: g.reviewsSeen,
    regulars: g.regulars,
    chatsTotal: g.chatsTotal,
    rep: g.rep,
    genLooks: g.genLooks,
    genEquipped: g.genEquipped,
    genCount: g.genCount,
    auto: g.auto,
    expand: g.expand,
    stage: g.stage,
    menu: g.menu,
    settings: g.settings,
    guide: g.guide,
    buffs: g.buffs,
    saveVersion: SAVE_VERSION,
  };
  return JSON.stringify(data);
}

/* 把裝備中的生成外觀同步到 SVG 造型讀的全域變數 */
function syncGenLooks(g: Game) {
  GEN_LOOKS = {};
  for (const slot of GEN_SLOTS) {
    const id = g.genEquipped[slot];
    const look = id ? g.genLooks.find((x) => x.id === id && x.slot === slot) : undefined;
    if (look) GEN_LOOKS[slot] = look;
  }
}

const isHexColor = (v: unknown): v is string =>
  typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);

/* 存檔裡的生成外觀逐項驗證，壞掉的直接丟棄，不讓存檔毀掉遊戲 */
function sanitizeGenLook(raw: unknown): GeneratedLook | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<GeneratedLook>;
  if (typeof r.id !== "string" || !r.id.startsWith("gen-")) return null;
  if (!GEN_SLOTS.includes(r.slot as GenSlot)) return null;
  if (!ACCESSORY_IDS.includes(r.accessory as AccessoryId)) return null;
  if (!PATTERN_IDS.includes(r.pattern as PatternId)) return null;
  const pal = r.palette as Partial<LookPalette> | undefined;
  if (
    !pal || !isHexColor(pal.primary) || !isHexColor(pal.secondary) ||
    !isHexColor(pal.accent) || !isHexColor(pal.dark) || !isHexColor(pal.light)
  ) return null;
  return {
    id: r.id.slice(0, 40),
    name: typeof r.name === "string" ? r.name.slice(0, 16) : "",
    prompt: typeof r.prompt === "string" ? r.prompt.slice(0, 60) : "",
    slot: r.slot as GenSlot,
    seed: typeof r.seed === "number" ? r.seed >>> 0 : 0,
    theme: typeof r.theme === "string" ? r.theme.slice(0, 24) : "sakura",
    accessory: r.accessory as AccessoryId,
    pattern: r.pattern as PatternId,
    palette: {
      primary: pal.primary, secondary: pal.secondary, accent: pal.accent,
      dark: pal.dark, light: pal.light,
    },
    createdAt: typeof r.createdAt === "number" ? r.createdAt : 0,
  };
}

function sanitizeReview(raw: unknown): Review | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Review>;
  const kinds: CustomerKind[] = ["normal", "cat", "vip", "critic", "regular"];
  if (!kinds.includes(r.kind as CustomerKind)) return null;
  if (r.outcome !== "ate" && r.outcome !== "left") return null;
  const num = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : fallback;
  return {
    id: num(r.id, 0),
    at: num(r.at, Date.now()),
    kind: r.kind as CustomerKind,
    guestId: typeof r.guestId === "string" && guestDef(r.guestId) ? r.guestId : undefined,
    nameIdx: Math.max(0, Math.floor(num(r.nameIdx, 0))),
    stars: Math.min(5, Math.max(1, Math.round(num(r.stars, 3)))),
    tier: Math.min(MAX_TIER, Math.max(1, Math.round(num(r.tier, 1)))),
    outcome: r.outcome,
    patienceFrac: Math.min(1, Math.max(0, num(r.patienceFrac, 0))),
    fresh: Math.min(100, Math.max(0, num(r.fresh, 50))),
    combo: Math.max(0, Math.floor(num(r.combo, 0))),
    special: r.special === true,
    golden: r.golden === true,
    tea: r.tea === true,
    waiterLv: Math.max(0, Math.floor(num(r.waiterLv ?? (r as { hostLv?: number }).hostLv, 0))),
    waiterCount: Math.max(0, Math.floor(num(
      r.waiterCount ?? (((r as { staffLv?: number }).staffLv ?? 0) >= 6 ? 2 : ((r as { staffLv?: number }).staffLv ?? 0) > 0 ? 1 : 0),
      0,
    ))),
    branch: Math.min(BRANCHES.length - 1, Math.max(0, Math.floor(num(r.branch, 0)))),
    prestige: Math.max(0, Math.floor(num(r.prestige, 0))),
    shopName: typeof r.shopName === "string" && r.shopName !== '\u84dd\u5e18\u5bff\u53f8' && r.shopName !== '\u85cd\u7c3e\u58fd\u53f8' ? r.shopName.slice(0, 24) : "",
    specials: Array.isArray(r.specials)
      ? r.specials.filter((t) => Number.isInteger(t) && t >= 1 && t <= MAX_TIER).slice(0, 3)
      : [],
    seed: num(r.seed, 0) >>> 0,
    replyKind:
      r.replyKind === "apology" || r.replyKind === "thanks" || r.replyKind === "tea"
        ? r.replyKind
        : undefined,
    replyDelta:
      typeof r.replyDelta === "number"
        ? Math.min(3, Math.max(0, Math.floor(r.replyDelta)))
        : undefined,
    viral: r.viral === true ? true : undefined,
  };
}

/* 評語系統存檔驗證。舊存檔沒有 rep：用牆上保留的點評回推累計
   （五星數/好評提及/口碑點數等），玩家既有口碑不會歸零。 */
function sanitizeRep(
  raw: unknown,
  reviews: Review[],
  stats: { count: number; stars: number },
): ReviewMeta {
  const rep = freshRep();
  const num = (v: unknown, fallback = 0) =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : fallback;
  if (!raw || typeof raw !== "object") {
    // 舊存檔回推：reviews 最新在前
    let run = 0;
    for (const r of reviews) {
      if (r.stars === 5) rep.fiveStar += 1;
      if (r.kind === "critic") {
        rep.criticBest = Math.max(rep.criticBest, r.stars);
        if (r.stars === 5) rep.criticFive += 1;
      }
      if (r.kind === "cat" && r.stars >= 4) rep.catGood += 1;
      if (r.outcome === "left") rep.leftTotal += 1;
      if (r.outcome === "ate" && r.stars >= 4) {
        rep.praiseByTier[r.tier] = (rep.praiseByTier[r.tier] ?? 0) + 1;
      }
      const pts = pointsForReview(r.stars, r.kind);
      rep.points += pts;
      rep.pointsEarned += pts;
      if (r.replyKind) {
        rep.replies += 1;
        if (r.stars <= 3 && (r.replyDelta ?? 0) > 0) rep.rescued += 1;
      }
      if (r.viral) rep.viralCount += 1;
      run = r.stars >= 4 ? run + 1 : 0;
      rep.bestStreak = Math.max(rep.bestStreak, run);
    }
    rep.streak = 0;
    for (const r of reviews) {
      if (r.stars >= 4) rep.streak += 1;
      else break;
    }
  } else {
    const r = raw as Partial<ReviewMeta>;
    rep.points = num(r.points);
    rep.pointsEarned = Math.max(rep.points, num(r.pointsEarned));
    rep.fiveStar = num(r.fiveStar);
    rep.criticFive = num(r.criticFive);
    rep.criticBest = Math.min(5, num(r.criticBest));
    rep.catGood = num(r.catGood);
    rep.streak = num(r.streak);
    rep.bestStreak = Math.max(rep.streak, num(r.bestStreak));
    rep.rescued = num(r.rescued);
    rep.replies = num(r.replies);
    rep.leftTotal = num(r.leftTotal);
    rep.viralCount = num(r.viralCount);
    rep.viralWins = num(r.viralWins);
    rep.freeGen = num(r.freeGen);
    rep.zeroLowDays = num(r.zeroLowDays);
    rep.bestRepLevel = Math.min(REP_LEVELS.length - 1, num(r.bestRepLevel));
    rep.questClaimed = Array.isArray(r.questClaimed)
      ? r.questClaimed.filter((id) =>
          REVIEW_STANDING_QUESTS.some((q) => q.id === id),
        )
      : [];
    if (r.praiseByTier && typeof r.praiseByTier === "object") {
      for (const [k, v] of Object.entries(r.praiseByTier)) {
        const tier = Number(k);
        if (tier >= 1 && tier <= MAX_TIER && typeof v === "number" && Number.isFinite(v)) {
          rep.praiseByTier[tier] = Math.max(0, Math.floor(v));
        }
      }
    }
    rep.signature = Array.isArray(r.signature)
      ? [...new Set(r.signature)].filter(
          (t) => Number.isInteger(t) && t >= 1 && t <= MAX_TIER,
        )
      : [];
    // 爆紅進行中跨重開保留；已過期就默默結束（離線不懲罰），冷卻照算
    const now = Date.now();
    rep.viralCooldownUntilTs =
      typeof r.viralCooldownUntilTs === "number" && Number.isFinite(r.viralCooldownUntilTs) ? Math.max(0, r.viralCooldownUntilTs) : 0;
    if (typeof r.viralUntilTs === "number" && Number.isFinite(r.viralUntilTs) && r.viralUntilTs > now) {
      rep.viralUntilTs = r.viralUntilTs;
      rep.viralServedStart = num(r.viralServedStart);
      rep.viralLeftStart = num(r.viralLeftStart);
      rep.viralReviewId = num(r.viralReviewId);
    }
    if (r.daily && typeof r.daily === "object") {
      const d = r.daily as Partial<ReviewDay>;
      rep.daily = {
        date: typeof d.date === "string" ? d.date : todayKey(),
        total: num(d.total), stars: num(d.stars), five: num(d.five),
        low: num(d.low), criticGood: num(d.criticGood), catGood: num(d.catGood),
        rescued: num(d.rescued), replies: num(d.replies),
        claimed: Array.isArray(d.claimed)
          ? d.claimed.filter((id) => REVIEW_DAILY_POOL.some((q) => q.id === id))
          : [],
      };
    }
  }
  // 好評提及達門檻的壽司自動認證（舊存檔回推或數值修正時不漏）
  for (let tier = 1; tier <= MAX_TIER; tier++) {
    if (
      (rep.praiseByTier[tier] ?? 0) >= signatureNeed(tier) &&
      !rep.signature.includes(tier)
    ) {
      rep.signature.push(tier);
    }
  }
  rep.signature.sort((a, b) => a - b);
  // 跨日：結算零差評一天，再重置今日評語進度
  if (rep.daily.date !== todayKey()) {
    if (rep.daily.total >= 5 && rep.daily.low === 0) rep.zeroLowDays += 1;
    rep.daily = freshReviewDay();
  }
  const avg = stats.count > 0 ? stats.stars / stats.count : 0;
  rep.bestRepLevel = Math.max(rep.bestRepLevel, repLevelOf(stats.count, avg));
  return rep;
}

function deserialize(raw: string): Game | null {
  try {
    const d = JSON.parse(raw) as Partial<SaveData>;
    if (typeof d.coins !== "number" || !Array.isArray(d.sushi)) return null;
    /* 存檔數值一律過有限檢查：NaN/Infinity（壞檔或手改）退回預設，不讓經濟公式爆掉 */
    const fin = (v: unknown, fallback: number) =>
      typeof v === "number" && Number.isFinite(v) ? v : fallback;
    if (d.saveVersion !== SAVE_VERSION) {
      // 舊世代存檔：全部清掉重來，只保留語言與軌道上限設定
      const fresh = freshGame();
      fresh.settings = { beltLimit: normalizeBeltLimit(d.settings?.beltLimit), hideRank: d.settings?.hideRank === true };
      fresh.wipedNotice = true;
      if (isLang(d.lang)) LANG = d.lang;
      PLATE_SKIN = "";
      CAT_SKIN = "";
      SUSHI_SKIN = "";
      GUEST_SKIN = "";
      GEN_LOOKS = {};
      return fresh;
    }
    const g = freshGame();
    g.coins = Math.max(0, fin(d.coins, 0));
    g.totalEarned = Math.max(0, fin(d.totalEarned, 0));
    g.served = Math.max(0, Math.floor(fin(d.served, 0)));
    g.bestCombo = Math.max(0, Math.floor(fin(d.bestCombo, 0)));
    g.branch = Math.min(BRANCHES.length - 1, Math.max(0, Math.floor(fin(d.branch, 0))));
    g.maxBranch = Math.min(BRANCHES.length - 1, Math.max(g.branch, Math.floor(fin(d.maxBranch, 0))));
    g.rateEma = Math.max(0, fin(d.rateEma, 0));
    // 舊存檔沒有 spawned：已服務過客人就視為開局階段已過
    g.spawned = Math.max(0, Math.floor(fin(d.spawned, g.served > 0 ? 99 : 0)));
    g.sushi = d.sushi.slice(0, BELT_LIMIT_MAX).map((s) => ({
      id: g.nextId++,
      kind: s.kind === "drink" || s.kind === "side" ? s.kind : undefined,
      tier: s.kind === "drink" || s.kind === "side"
        ? Math.min(DISH_MAX_LV, Math.max(1, Math.round(fin(s.tier, 1))))
        : Math.min(MAX_TIER, Math.max(1, Math.round(fin(s.tier, 1)))),
      t: ((fin(s.t, 0.1) % 1) + 1) % 1,
      fresh: Math.min(100, Math.max(5, fin(s.fresh, 100))),
      boostUntil: 0,
      boostMult: 1,
      bornAt: 0,
    }));
    if (g.sushi.length === 0) {
      g.sushi.push({ id: g.nextId++, tier: 1, t: 0.1, fresh: 100, boostUntil: 0, boostMult: 1, bornAt: 0 });
    }
    g.gates = (Array.isArray(d.gates) ? d.gates : [])
      .filter((gt) => Number.isInteger(gt.slot) && gt.slot >= 0 && gt.slot < 8 && GATE_TYPES.includes(gt.type))
      .slice(0, 8)
      .map((gt) => ({
        slot: gt.slot, type: gt.type,
        level: Math.min(GATE_MAX_LV, Math.max(1, Math.round(fin(gt.level, 1)))),
        cooldownUntil: 0,
      }));
    g.collection = {};
    if (d.collection) {
      for (const [k, v] of Object.entries(d.collection)) {
        const tier = Number(k);
        if (tier >= 1 && tier <= MAX_TIER && typeof v === "number" && Number.isFinite(v)) g.collection[tier] = Math.max(0, Math.floor(v));
      }
    }
    if (!g.collection[1]) g.collection[1] = 1;
    {
      /* 解鎖只認存檔的付費解鎖清單（Lv1~3 免費）：圖鑑 collection 只是
         「曾經做出過」的紀錄，不能反推免費解鎖——未花錢解鎖卻合出新菜
         是 bug，帶上已有的超解鎖菜保留可賣/丟棄，但不再產新的。 */
      const parseUnlocked = (raw: unknown, max: number) => {
        const set = new Set<number>([1, 2, 3]);
        if (Array.isArray(raw)) {
          for (const v of raw) if (Number.isInteger(v) && v >= 1 && v <= max) set.add(v);
        }
        return [...set].sort((a, b) => a - b);
      };
      g.unlockedTiers = parseUnlocked(d.unlockedTiers, MAX_TIER);
    }
    for (const [field, target] of [["drinkCollection", g.drinkCollection], ["sideCollection", g.sideCollection]] as const) {
      const src = d[field];
      if (src) {
        for (const [k, v] of Object.entries(src)) {
          const lv = Number(k);
          if (lv >= 1 && lv <= DISH_MAX_LV && typeof v === "number" && Number.isFinite(v)) target[lv] = Math.max(0, Math.floor(v));
        }
      }
    }
    {
      // 飲料小菜同壽司：collection 紀錄不反推免費解鎖，只認付費清單（Lv1~3 免費）
      const parseDishUnlocked = (raw: unknown) => {
        const set = new Set<number>([1, 2, 3]);
        if (Array.isArray(raw)) {
          for (const v of raw) if (Number.isInteger(v) && v >= 1 && v <= DISH_MAX_LV) set.add(v);
        }
        return [...set].sort((a, b) => a - b);
      };
      g.unlockedDrinks = parseDishUnlocked(d.unlockedDrinks);
      g.unlockedSides = parseDishUnlocked(d.unlockedSides);
    }
    // 舊帶上超解鎖存貨直接清除（沒花錢解鎖絕不出現）
    g.sushi = g.sushi.filter((x) => isUnlocked(g, x.kind ?? "sushi", x.tier));
    if (g.sushi.length === 0) g.sushi.push({ id: g.nextId++, tier: 1, t: 0.1, fresh: 100, boostUntil: 0, boostMult: 1, bornAt: 0 });
    g.claimed = Array.isArray(d.claimed)
      ? d.claimed.filter((id) => ACHIEVEMENTS.some((a) => a.id === id))
      : [];
    // 舊存檔沒有聲望：已開的分店數就是已轉生次數，倍率不變、進度不重置
    g.prestige = Math.max(0, Math.floor(fin(d.prestige, g.maxBranch)));
    if (d.daily && d.daily.date === todayKey()) {
      g.daily = {
        date: d.daily.date,
        served: Math.max(0, fin(d.daily.served, 0)), earned: Math.max(0, fin(d.daily.earned, 0)),
        merges: Math.max(0, fin(d.daily.merges, 0)), cats: Math.max(0, fin(d.daily.cats, 0)),
        high: Math.max(0, fin(d.daily.high, 0)), combo: Math.max(0, fin(d.daily.combo, 0)),
        reviews: Math.max(0, fin((d.daily as { reviews?: number }).reviews, 0)),
        addons: Math.max(0, fin((d.daily as { addons?: number }).addons, 0)),
        claimed: Array.isArray(d.daily.claimed) ? d.daily.claimed : [],
      };
    }
    g.tasksClaimedTotal = Math.max(0, Math.floor(fin(d.tasksClaimedTotal, 0)));
    g.tokens = Math.max(0, Math.floor(fin(d.tokens, 0)));
    g.tokensEarned = Math.max(0, Math.floor(fin(d.tokensEarned, 0)));
    g.guests = {};
    if (d.guests) {
      for (const [k, v] of Object.entries(d.guests)) {
        if (guestDef(k) && typeof v === "number" && Number.isFinite(v)) g.guests[k] = Math.max(0, Math.floor(v));
      }
    }
    g.cosmeticsOwned = Array.isArray(d.cosmeticsOwned)
      ? d.cosmeticsOwned.filter((id) => COSMETICS.some((c) => c.id === id))
      : [];
    g.cosmeticsEquipped = {};
    if (d.cosmeticsEquipped) {
      for (const c of COSMETICS) {
        if (d.cosmeticsEquipped[c.slot] === c.id && g.cosmeticsOwned.includes(c.id)) {
          g.cosmeticsEquipped[c.slot] = c.id;
        }
      }
    }
    g.shopName = typeof d.shopName === "string" ? d.shopName.slice(0, 12) : "";
    if (g.shopName === '\u84dd\u5e18\u5bff\u53f8' || g.shopName === '\u85cd\u7c3e\u58fd\u53f8') g.shopName = ""; // 舊預設店名遷移為新預設，自取店名不動
    g.boostUntilTs = Math.max(0, fin(d.boostUntilTs, 0));
    g.boostTickets = Math.max(0, Math.floor(fin(d.boostTickets, 0)));
    g.giftDate = typeof d.giftDate === "string" ? d.giftDate : "";
    g.starterClaimed = d.starterClaimed === true;
    g.monthCardUntilTs = Math.max(0, fin(d.monthCardUntilTs, 0));
    g.monthClaimedDate = typeof d.monthClaimedDate === "string" ? d.monthClaimedDate : "";
    g.adFree = d.adFree === true;
    g.adCooldownUntilTs = Math.max(0, fin(d.adCooldownUntilTs, 0));
  if (d.auto && typeof d.auto === "object") {
    g.auto = {
      seen: d.auto.seen === true,
      adUntilTs: Math.max(0, fin(d.auto.adUntilTs, 0)),
      adDate: typeof d.auto.adDate === "string" ? d.auto.adDate : "",
      adCount: Math.max(0, Math.floor(fin(d.auto.adCount, 0))),
      // 曾看廣告自動、或曾有舊自動出餐/拼盤站，都算達成過自動化（成就不倒退）
      pausedSpawn: d.auto.pausedSpawn === true,
      pausedMerge: d.auto.pausedMerge === true,
      adEver: d.auto.adEver === true
        || (typeof d.auto.adDate === "string" && d.auto.adDate !== "")
        || d.auto.spawnOwned === true
        || d.auto.mergeOwned === true,
    };
    /* 舊自動出餐站已移除（改只靠每日廣告）：已買的讀檔時全額退回
       購買費 + 每一級升級費（當年公式：購買 5 萬、升級 5,000*2.2^(lv-1)，
       聲望倍率用目前聲望，同其他舊制退款）。寫回存檔後不再有 spawnOwned，
       重讀不會重複退款（冪等）。 */
    if (d.auto.spawnOwned === true) {
      const legacySpawnLv = Math.min(20, Math.max(1, Math.floor(fin(d.auto.spawnLv, 1))));
      const prestigeMult = Math.pow(1.6, g.prestige);
      let refund = Math.round(50_000 * prestigeMult);
      for (let lv = 1; lv < legacySpawnLv; lv++)
        refund += Math.round(5_000 * Math.pow(2.2, lv - 1) * prestigeMult);
      g.coins += refund;
      g.autoSpawnRefunded = refund;
    }
    /* 舊自動拼盤站已移除（改只靠每日廣告）：已買的讀檔時全額退回
       購買費 + 每一級升級費（當年公式：購買 15 萬、升級 5,000*2.2^(lv-1)，
       等級上限 20，聲望倍率用目前聲望，同其他舊制退款）。寫回存檔後不再有
       mergeOwned/mergeOn/mergeLv，重讀不會重複退款（冪等）。 */
    if (d.auto.mergeOwned === true) {
      const legacyMergeLv = Math.min(20, Math.max(1, Math.floor(fin(d.auto.mergeLv, 1))));
      const prestigeMult = Math.pow(1.6, g.prestige);
      let refund = Math.round(150_000 * prestigeMult);
      for (let lv = 1; lv < legacyMergeLv; lv++)
        refund += Math.round(5_000 * Math.pow(2.2, lv - 1) * prestigeMult);
      g.coins += refund;
      g.autoMergeRefunded = refund;
    }
  }
  if (d.expand && typeof d.expand === "object") {
    const rawWaiterLv = Math.max(1, Math.floor(fin(d.expand.waiterLv, 1)));
    g.expand = {
      level: Math.min(6, Math.max(0, Math.floor(fin(d.expand.level, 0)))),
      waiters: Math.min(WAITER_MAX, Math.max(0, Math.floor(fin(d.expand.waiters, 0)))),
      waiterLv: Math.min(WAITER_MAX_LV, rawWaiterLv),
      addons: Math.max(0, Math.floor(fin(d.expand.addons, 0))),
    };
    // 舊存檔服務員等級超過新上限 Lv.5（舊版上限 10）：溢出等級按當年升級價退金幣，不懲罰
    if (rawWaiterLv > WAITER_MAX_LV) {
      let refund = 0;
      for (let lv = WAITER_MAX_LV; lv < rawWaiterLv; lv++)
        refund += Math.round(500_000 * Math.pow(2.4, lv - 1) * Math.pow(1.6, g.prestige));
      g.coins += refund;
      g.staffConverted = { waiters: 0, coins: refund };
    }
  }
  // 舊存檔站點等級超過新上限 Lv.20（舊版上限 30）：溢出等級按升級價退金幣
  {
    let gateRefund = 0;
    for (const gt of g.gates) {
      const rawLv = (Array.isArray(d.gates) ? d.gates : []).find(
        (x) => x && x.slot === gt.slot && x.type === gt.type,
      )?.level;
      const lv = typeof rawLv === "number" && Number.isFinite(rawLv) ? Math.floor(rawLv) : gt.level;
      for (let l = GATE_MAX_LV; l < lv; l++)
        gateRefund += Math.round(80 * Math.pow(1.8, l - 1) * Math.pow(1.6, g.prestige));
    }
    if (gateRefund > 0) {
      g.coins += gateRefund;
      g.staffConverted = {
        waiters: g.staffConverted?.waiters ?? 0,
        coins: (g.staffConverted?.coins ?? 0) + gateRefund,
      };
    }
  }
  let stageMigrated = false;
  if (d.stage && typeof d.stage === "object" && fin(d.stage.level, 0) >= 1 && d.stage.v2) {
    g.stage = {
      level: Math.max(1, Math.floor(fin(d.stage.level, 1))),
      served0: Math.max(0, fin(d.stage.served0, g.served)),
      earned0: Math.max(0, fin(d.stage.earned0, g.totalEarned)),
      addons0: Math.max(0, fin(d.stage.addons0, g.expand.addons)),
      five0: Math.max(0, fin(d.stage.five0, 0)),
      made0: Math.max(0, fin(d.stage.made0, madeTotal(g))),
      high0: Math.max(0, fin(d.stage.high0, 0)),
      v2: 1,
      cappedDone: d.stage.cappedDone ? 1 : 0,
      sideDone: d.stage.sideDone ? 1 : 0,
    };
  } else {
    /* 舊存檔遷移到「關卡=起始菜品等級」：依已解鎖等級/服務人數/舊關卡換算，
       不從第1關重打，也不跳到沒做過的菜品（最高超前已解鎖2關） */
    const highest = TIERS.reduce((m, _, i) => ((g.collection[i + 1] ?? 0) > 0 ? i + 1 : m), 1);
    const byServed = 1 + Math.floor(Math.sqrt(g.served / 10));
    const oldLevel = Math.max(1, Math.floor(fin(d.stage?.level, 1)));
    g.stage.level = Math.max(1, Math.min(STAGE_CAP, Math.max(highest, Math.min(Math.max(oldLevel, byServed), highest + 2)))); // 遷移封頂本版50關；v2舊存檔>50關保留不降級
    g.stage.v2 = 1;
    stageMigrated = true;
  }
    // 老存檔解鎖跟不上關卡也不免費補齊：客人只點菜單已上架已解鎖，未解鎖菜不產出
    g.cheers = Math.max(0, Math.floor(fin(d.cheers, 0)));
    /* 舊員工換算（不懲罰）：總等級每 5 級換 1 位服務員（1~5 級=1 位、
       6~10 級=2 位、11~15 級=3 位）；已雇滿服務員時，溢出的每位
       換服務員 +3 級（滿級再溢出換金幣）。另外全額退回當初雇用/升級
       花費（基價 800/1600/1000、每級 x2.6，乘目前聲望倍率），
       出餐與合成改看廣告自動。換算後存檔不再寫 staff，
       只會發生一次。 */
    if (d.staff && typeof d.staff === "object") {
      let totalLv = 0;
      let sunk = 0;
      for (const [role, base] of Object.entries(OLD_STAFF_BASE_COST)) {
        const raw = d.staff[role];
        const lv = typeof raw === "number" && Number.isFinite(raw)
          ? Math.min(5, Math.max(0, Math.floor(raw))) : 0;
        totalLv += lv;
        if (lv > 0) sunk += (base * (Math.pow(2.6, lv) - 1)) / 1.6;
      }
      if (totalLv > 0) {
        const prestigeMult = Math.pow(1.6, g.prestige);
        let refund = Math.round(sunk * prestigeMult);
        const target = Math.ceil(totalLv / 5);
        const added = Math.min(WAITER_MAX - g.expand.waiters, target);
        g.expand.waiters += added;
        const overflow = target - added;
        if (overflow > 0) {
          const lvAdd = Math.min(WAITER_MAX_LV - g.expand.waiterLv, overflow * 3);
          g.expand.waiterLv += lvAdd;
          const lvOverflow = overflow * 3 - lvAdd;
          if (lvOverflow > 0) refund += Math.round(lvOverflow * 100_000 * prestigeMult);
        }
        g.coins += refund;
        g.staffConverted = { waiters: added, coins: refund };
      }
    }
    if (d.specials && d.specials.date === todayKey() && Array.isArray(d.specials.tiers)) {
      g.specials = {
        date: d.specials.date,
        tiers: [...new Set(d.specials.tiers)]
          .filter((tier) => Number.isInteger(tier) && tier >= 1 && tier <= MAX_TIER)
          .slice(0, SPECIAL_MAX),
      };
    }
    g.specialsSold = Math.max(0, Math.floor(fin(d.specialsSold, 0)));
    g.goldCaught = Math.max(0, Math.floor(fin(d.goldCaught, 0)));
    // 點評牆與熟客記憶（舊存檔沒有就從空開始）
    g.reviews = Array.isArray(d.reviews)
      ? d.reviews.map(sanitizeReview).filter((r): r is Review => r !== null).slice(0, 30)
      : [];
    g.reviewStats = {
      count: Math.max(g.reviews.length, Math.floor(fin(d.reviewStats?.count, 0))),
      stars: Math.max(0, Math.floor(fin(d.reviewStats?.stars, 0))),
    };
    if (g.reviewStats.stars === 0 && g.reviews.length > 0) {
      g.reviewStats.stars = g.reviews.reduce((sum, r) => sum + r.stars, 0);
      g.reviewStats.count = Math.max(g.reviewStats.count, g.reviews.length);
    }
    g.reviewsSeen = Math.min(
      g.reviewStats.count,
      Math.max(0, Math.floor(fin(d.reviewsSeen, 0))),
    );
    g.regulars = {};
    if (d.regulars) {
      for (const [k, v] of Object.entries(d.regulars)) {
        if (!guestDef(k) || !v || typeof v !== "object") continue;
        const m = v as Partial<RegularMemory>;
        g.regulars[k] = {
          affinity: Math.min(100, Math.max(0, Math.floor(fin(m.affinity, 0)))),
          chats: Math.max(0, Math.floor(fin(m.chats, 0))),
          lastTier: Math.min(MAX_TIER, Math.max(0, Math.floor(fin(m.lastTier, 0)))),
          recommendedTier: Math.min(MAX_TIER, Math.max(0, Math.floor(fin(m.recommendedTier, 0)))),
          lastChatAt: Math.max(0, fin(m.lastChatAt, 0)),
          tips: Math.max(0, Math.floor(fin(m.tips, 0))),
        };
      }
    }
    g.chatsTotal = Math.max(0, Math.floor(fin(d.chatsTotal, 0)));
    g.rep = sanitizeRep(d.rep, g.reviews, g.reviewStats);
    // 外觀工坊收藏與裝備
    g.genLooks = Array.isArray(d.genLooks)
      ? d.genLooks
          .map(sanitizeGenLook)
          .filter((x): x is GeneratedLook => x !== null)
          .slice(0, GEN_MAX_LOOKS)
      : [];
    g.genEquipped = {};
    if (d.genEquipped) {
      for (const slot of GEN_SLOTS) {
        const id = d.genEquipped[slot];
        if (id && g.genLooks.some((x) => x.id === id && x.slot === slot)) {
          g.genEquipped[slot] = id;
        }
      }
    }
    g.genCount = Math.max(g.genLooks.length, Math.floor(fin(d.genCount, 0)));
    if (d.guide && Array.isArray(d.guide.claimed)) {
      g.guide = {
        claimed: d.guide.claimed.filter((id) =>
          GUIDE_TASKS.some((task) => task.id === id),
        ),
      };
    } else {
      /* 老存檔沒有任務鏈：已完成的段落直接跳過（不發獎、不逼重刷），
         從符合目前進度的那一格開始。 */
      g.guide = {
        claimed: GUIDE_TASKS.filter((task) => guideProgress(g, task)[0] >= guideProgress(g, task)[1]).map(
          (task) => task.id,
        ),
      };
    }
    if (d.buffs && typeof d.buffs === "object") {
      const picks: Record<string, BuffId> = {};
      if (d.buffs.picks && typeof d.buffs.picks === "object") {
        for (const [k, v] of Object.entries(d.buffs.picks)) {
          if (BUFF_IDS.includes(v as BuffId) && Number.isInteger(Number(k))) {
            picks[k] = v as BuffId;
          }
        }
      }
      g.buffs = {
        pending: Array.isArray(d.buffs.pending)
          ? [...new Set(d.buffs.pending)]
              .filter((n) => Number.isInteger(n) && n > 0 && !picks[String(n)])
              .slice(0, 10)
          : [],
        picks,
      };
    }
    if (stageMigrated) snapshotStage(g);
    /* 菜單上架位：默認 3 格（老板定版）。舊存檔（無 v=2 標記）一次性遷移：
       新格數 = max(3, 舊格數-3)（舊默認6→3、舊買滿12→9），寫回 v=2 後
       之後讀檔不再縮格；上架菜超出新格數時 ensureMenu 保留等級最高的。
       舊存檔沒有 menu = 3 格自動上架，不懲罰。 */
    if (d.menu && typeof d.menu === "object") {
      const oldSlots = Math.floor(fin(d.menu.slots, 6));
      const migrated = (d.menu as { v?: number }).v !== 2;
      g.menu = {
        slots: migrated
          ? Math.max(MENU_BASE_SLOTS, Math.min(MENU_MAX_SLOTS, oldSlots) - 3)
          : Math.min(MENU_MAX_SLOTS, Math.max(MENU_BASE_SLOTS, oldSlots)),
        items: Array.isArray(d.menu.items) ? d.menu.items.filter((x) => typeof x === "string").slice(0, MENU_MAX_SLOTS) : [],
        custom: d.menu.custom === true,
        v: 2,
      };
    }
    ensureMenu(g);
    if (!g.menu.custom) g.menu.items = defaultMenuItems(g);
    // 設定：舊存檔沒有 settings 就補預設 30；非法值夾回合法選項
    g.settings = { beltLimit: normalizeBeltLimit(d.settings?.beltLimit), hideRank: d.settings?.hideRank === true };
    syncGenLooks(g);
    PLATE_SKIN = g.cosmeticsEquipped.plate ?? "";
    CAT_SKIN = g.cosmeticsEquipped.cat ?? "";
    SUSHI_SKIN = g.cosmeticsEquipped.sushi ?? "";
    GUEST_SKIN = g.cosmeticsEquipped.guest ?? "";
    if (isLang(d.lang)) LANG = d.lang;
    return g;
  } catch {
    return null;
  }
}

/* 本機存檔鏡像：每次存檔同時寫進 localStorage。部署到 Vercel 等
   靜態網站時沒有 Muse 後端，遊戲就靠這份本機存檔繼續玩；
   在 Muse 裡則是伺服器存檔的備援（誰比較新用誰）。 */
const LOCAL_SAVE_KEY = "ao-noren-save-v1";

interface LocalSave {
  data: string;
  updatedAt: string;
  recovered?: boolean;
}

/* 雙槽備份 + 校驗碼（platform 層）：主槽損壞自動用備份槽恢復，
   不直接清檔。舊版單槽存檔（無校驗碼）照常讀，寫入時升級格式。 */
function readLocalSave(): LocalSave | null {
  return readSaveSlot(platform.storage, LOCAL_SAVE_KEY);
}

function writeLocalSave(data: string, updatedAt = new Date().toISOString()): boolean {
  return writeSaveSlot(platform.storage, LOCAL_SAVE_KEY, data, updatedAt);
}

function clearLocalSave() {
  clearSaveSlot(platform.storage, LOCAL_SAVE_KEY);
}

/* 本機收入紀錄榜（誠實標示：只存這台裝置，不是全服排行、不造假玩家）。
   totalEarned 是生涯累計、轉生不清，所以另外記本局起點 runStartEarned，
   本局收入 = totalEarned - runStartEarned。開新店（轉生）時把舊局入榜並重設起點；
   進行中的一局即時列入排名。舊存檔首次啟用：從未轉生者起點 0（本局=生涯，精確）；
   已轉生者無從得知本局起點，起點設為當下累計、從現在起算，不灌水。
   本週收入同口徑（與微信一致）：存本週基線 week（weekId=本週週一日期、
   base=基線當下生涯 totalEarned），本週收入 = totalEarned - base；
   自然週週一起算、跨週自動重置基線，退遊/舊紀錄不占本週；
   舊存檔首次以當下累計為基線，不把過去收入灌進本週。 */
const INCOME_BOARD_KEY = "ao-noren-income-board-v1";
const INCOME_BOARD_MAX = 50;
interface IncomeRecord {
  name: string; // 自取店名（空 = 顯示時用預設店名，不凍結語言）
  income: number; // 該局總收入
  stage: number; // 入榜當下關卡
  date: string; // 入榜日期 todayKey()
}
interface IncomeBoard {
  runStartEarned: number | null;
  records: IncomeRecord[];
  week: { weekId: string; base: number } | null; // 本週基線（weekId=週一日期）
}
function readIncomeBoard(): IncomeBoard {
  try {
    const raw = platform.storage.get(INCOME_BOARD_KEY);
    if (!raw) return { runStartEarned: null, records: [], week: null };
    const parsed = JSON.parse(raw) as Partial<IncomeBoard>;
    const records = Array.isArray(parsed.records)
      ? parsed.records
          .filter(
            (r): r is IncomeRecord =>
              !!r &&
              typeof r.name === "string" &&
              typeof r.income === "number" &&
              Number.isFinite(r.income) &&
              typeof r.stage === "number" &&
              typeof r.date === "string",
          )
          .map((r) => ({
            name: r.name.slice(0, 24),
            income: Math.max(0, Math.floor(r.income)),
            stage: Math.max(1, Math.floor(r.stage)),
            date: r.date,
          }))
          .sort((a, b) => b.income - a.income)
          .slice(0, INCOME_BOARD_MAX)
      : [];
    return {
      runStartEarned:
        typeof parsed.runStartEarned === "number" && Number.isFinite(parsed.runStartEarned)
          ? Math.max(0, Math.floor(parsed.runStartEarned))
          : null,
      records,
      week:
        parsed.week &&
        typeof parsed.week.weekId === "string" &&
        typeof parsed.week.base === "number" &&
        Number.isFinite(parsed.week.base)
          ? { weekId: parsed.week.weekId, base: Math.max(0, Math.floor(parsed.week.base)) }
          : null,
    };
  } catch {
    return { runStartEarned: null, records: [], week: null };
  }
}
function writeIncomeBoard(board: IncomeBoard) {
  platform.storage.set(INCOME_BOARD_KEY, JSON.stringify(board));
}
let weekBaseCache: { weekId: string; base: number } | null = null;
function clearIncomeBoard() {
  platform.storage.remove(INCOME_BOARD_KEY);
  weekBaseCache = null;
}
/* 本週週一日期（自然週週一起算，格式同 todayKey） */
const weekIdOf = (d = new Date()) => {
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return `${mon.getFullYear()}-${mon.getMonth() + 1}-${mon.getDate()}`;
};
/* 確保本週基線存在且屬本週：跨週/首次啟用/基線高於生涯累計（匯入較舊存檔）
   都以當下累計重設基線，從現在起算、不灌水。tick 每幀呼叫，靠快取免讀 storage。 */
function ensureWeekBase(g: Game): number {
  const weekId = weekIdOf();
  const total = Math.max(0, Math.floor(g.totalEarned));
  if (weekBaseCache && weekBaseCache.weekId === weekId && weekBaseCache.base <= total) {
    return weekBaseCache.base;
  }
  const board = readIncomeBoard();
  if (!board.week || board.week.weekId !== weekId || board.week.base > total) {
    board.week = { weekId, base: total };
    writeIncomeBoard(board);
  }
  weekBaseCache = board.week;
  return board.week.base;
}
const currentWeekIncome = (g: Game) =>
  Math.max(0, Math.floor(g.totalEarned) - ensureWeekBase(g));
/* 確保本局起點存在且不超過生涯累計（匯入較舊存檔時修正），回傳起點 */
function ensureRunStart(g: Game): number {
  const board = readIncomeBoard();
  const total = Math.max(0, Math.floor(g.totalEarned));
  if (board.runStartEarned === null || board.runStartEarned > total) {
    board.runStartEarned = g.prestige === 0 ? 0 : total;
    writeIncomeBoard(board);
  }
  return board.runStartEarned;
}
const currentRunIncome = (g: Game) =>
  Math.max(0, Math.floor(g.totalEarned) - ensureRunStart(g));
/* 開新店（轉生）結算前呼叫：舊局入榜、本局起點重設為當下累計 */
function recordRunOnPrestige(g: Game) {
  const board = readIncomeBoard();
  const total = Math.max(0, Math.floor(g.totalEarned));
  const start =
    board.runStartEarned === null || board.runStartEarned > total
      ? g.prestige === 0
        ? 0
        : total
      : board.runStartEarned;
  board.records = [
    ...board.records,
    {
      name: g.shopName.trim(),
      income: Math.max(0, total - start),
      stage: g.stage.level,
      date: todayKey(),
    },
  ]
    .sort((a, b) => b.income - a.income)
    .slice(0, INCOME_BOARD_MAX);
  board.runStartEarned = total;
  writeIncomeBoard(board);
}

/* ============================== 經濟公式 ============================== */

const fmt = (n: number): string => {
  const v = Math.floor(n);
  if (v < 1000) return String(v);
  if (v < 1_000_000) return `${(v / 1000).toFixed(v < 10_000 ? 1 : 0)}k`;
  if (v < 1_000_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v < 1e12) return `${(v / 1e9).toFixed(1)}B`;
  if (v < 1e15) return `${(v / 1e12).toFixed(1)}T`;
  if (v < 1e18) return `${(v / 1e15).toFixed(1)}Qa`;
  if (v < 1e21) return `${(v / 1e18).toFixed(1)}Qi`;
  return `${(v / 1e21).toFixed(1)}Sx`;
};

/* 出餐成本做實（老闆：買食材肯定要花錢，不能一直出沒人要的菜浪費）：
   每份食材費 = 該菜售價的 35%（與等級掛鉤），出餐當下扣、明示在按鈕上（約數）。
   賣掉賺售價扣成本的毛利；賣不掉的餐不回收、留在帶上越來越不新鮮，亂出餐會虧。
   錢不夠買最便宜的上架菜就不能出餐；買得起的範圍內才抽菜，不會抽到買不起的。 */
const SPAWN_COST_RATE = 0.35; // 出餐食材費 = 售價 35%（對齊微信版）
const PRICE_MULT = 1.8; // 壽司售價 = 菜品價值 x1.8（對齊微信版 priceFor）
const sushiPrice = (tier: number) => Math.max(18, tierDef(tier).value * PRICE_MULT);
const spawnCostOf = (g: Game, kind: DishKind, tier: number) =>
  Math.max(1, Math.round(
    (kind === "sushi" ? sushiPrice(tier) : dishPrice(g, kind, tier)) * SPAWN_COST_RATE,
  ));
/* 出餐只出菜單最低等級壽司（基礎菜），出餐費就是基礎菜食材費，明示不約算 */
const addCost = (g: Game) => spawnCostOf(g, "sushi", menuBaseTier(g));
const cheapestSpawnCost = (g: Game) => addCost(g);
/* 自動出餐節制：需求夠了或占用達上限 75% 就停，不浪費食材錢；
   但有未滿足需求（客人等的菜帶上不夠覆蓋）時不受 75% 擋，只受軌道上限擋。 */
const autoSpawnWanted = (g: Game): boolean => {
  const total = g.sushi.length;
  if (total >= beltCap(g)) return false; // 軌道上限是唯一硬擋
  if (unmetDemands(g, true).length > 0) return true; // 有買得起的未滿足需求必出
  if (total >= beltCap(g) * 0.75) return false; // 佔用達 75%：先賣掉再出
  const beltSushi = g.sushi.filter((x) => !x.kind).length;
  if (beltSushi < 4) return true; // 帶上壽司太少先補
  return false; // 需求已被帶上菜覆蓋
};
/* 客人正在等的等級：自動/批量拼盤保留至少一貫，別把玉子燒一出來就合掉 */
const waitingTiers = (g: Game) => new Set(g.customers.filter((c) => c.state === "waiting").flatMap((c) => [c.order, c.order2]).filter((t): t is number => t !== undefined));
interface MergePair { kind: DishKind; tier: number; a: Sushi; b: Sushi; blockedBy?: "locked" | "menu"; unlockTier?: number }
/* 合成意義（老板定版）：出餐只出基礎菜，高級菜靠一級級合成；
   合成可經未上架的中間等級，上限 = 菜單最高已上架已解鎖等級，
   超過上限不合（不吞菜），中間等級本身仍須已解鎖（逐級解鎖保證）。
   protect（批量）時客人正在等的等級保留一份給他，要 3 貫才合 2 留 1。 */
const mergePair = (g: Game, protect = false): MergePair | null => {
  const waitingCount = new Map<number, number>();
  if (protect) for (const c of g.customers) {
    if (c.state !== "waiting") continue;
    waitingCount.set(c.order, (waitingCount.get(c.order) ?? 0) + 1);
    if (c.order2 !== undefined) waitingCount.set(c.order2, (waitingCount.get(c.order2) ?? 0) + 1);
  }
  for (let tier = 1; tier < MAX_TIER; tier++) {
    // 合成產出夾上限：不超過菜單最高已上架已解鎖等級，中間等級未上架也可合
    if (tier + 1 > menuCapTier(g)) continue;
    if (!isUnlocked(g, "sushi", tier + 1)) continue;
    const same = g.sushi
      .filter((s) => !s.kind && s.tier === tier && !s.golden)
      .sort((a, b) => Number(a.reservedFor !== undefined) - Number(b.reservedFor !== undefined) || a.bornAt - b.bornAt);
    if (same.length >= (waitingCount.get(tier) ?? 0) + 2)
      return { kind: "sushi", tier, a: same[0] as Sushi, b: same[1] as Sushi };
  }
  // 飲料小菜由服務員專送、不上軌道，也不合成（帶上舊菜只等客人拿走或清除退款）
  return null;
};
/* 定版規則（老板要求根據問題制定一條規則且不要變；與微信版一致）：
   自動合成（自動拼盤＋主廚站）只合富餘、不合光低級，客人要低級時留夠：
   ① eligible 年齡：出餐/合成產出滿 AUTO_MERGE_MIN_AGE_SEC 秒即可合，不再轉滿一圈；
   ② 有客人等該級：同級留夠等候客人份數、富餘 >= 2 才合 2（need = waitingCount + 2）；
   ③ 沒人等該級：同級 >= 3 才合 2 留 1 賣（need = 3）；
   ④ 低於菜單基礎菜的舊菜（死菜）/未上架中間級 2 份就合（need = 2）；
   ⑤ 產出不超過菜單最高已上架已解鎖等級（可經未上架中間等級）。
   need 以帶上同級總數計（不只 eligible），實際合的那對須 eligible；
   不得再加「轉滿一圈」或「富餘 >= 3」門檻。
   冷卻在 autoMergeInterval（約 2~3 秒一次，廣告也不狂合）。
   手動合成不限制節制（只受合成上限），批量保留客人等的那份。 */
const AUTO_MERGE_MIN_AGE_SEC = 3;
const autoMergeWaitingCount = (g: Game): Map<number, number> => {
  const waitingCount = new Map<number, number>();
  for (const c of g.customers) {
    if (c.state !== "waiting") continue;
    waitingCount.set(c.order, (waitingCount.get(c.order) ?? 0) + 1);
    if (c.order2 !== undefined) waitingCount.set(c.order2, (waitingCount.get(c.order2) ?? 0) + 1);
  }
  return waitingCount;
};
/* 定版規則②③④的 need；excluded 供主廚站扣掉本幀已吃掉/已合掉的菜。 */
const autoMergeNeed = (
  g: Game,
  tier: number,
  waitingCount: Map<number, number>,
  excluded?: (id: number) => boolean,
): number => {
  void excluded;
  if (tier < menuBaseTier(g)) return 2; // ④死菜往上合
  const waiting = waitingCount.get(tier) ?? 0;
  if (waiting > 0) return waiting + 2; // ②留夠客人份數，富餘 2 才合
  return 3; // ③沒人等：合 2 留 1 賣
};
const autoMergePair = (g: Game): MergePair | null => {
  const waitingCount = autoMergeWaitingCount(g);
  const wanted = new Set<number>([
    ...g.customers.filter((c) => c.state === "waiting").map((c) => c.order),
    ...g.specials.tiers,
    ...g.rep.signature,
  ]);
  let best: MergePair | null = null;
  for (let tier = 1; tier < MAX_TIER; tier++) {
    if (tier + 1 > menuCapTier(g)) continue; // ⑤自動合成產出同樣夾菜單上限
    if (!isUnlocked(g, "sushi", tier + 1)) continue;
    const total = g.sushi.filter((x) => !x.kind && x.tier === tier && !x.golden).length;
    if (total < autoMergeNeed(g, tier, waitingCount)) continue;
    const same = g.sushi
      .filter((x) => !x.kind && x.tier === tier && !x.golden && g.time - x.bornAt >= AUTO_MERGE_MIN_AGE_SEC)
      .sort((a, b) => Number(a.reservedFor !== undefined) - Number(b.reservedFor !== undefined) || a.bornAt - b.bornAt);
    if (same.length >= 2) {
      const cand: MergePair = { kind: "sushi", tier, a: same[0] as Sushi, b: same[1] as Sushi };
      if (wanted.has(tier + 1)) return cand; // 優先合客人/特餐要的下一級
      if (!best) best = cand;
    }
  }
  return best; // 飲料小菜不上軌道，自動合成只合壽司
};
/* 合成暴擊 +2 級同樣夾上限：超過菜單最高已上架已解鎖等級（或未解鎖）就只 +1；
   可跳經未上架中間等級。+1 本身由 mergePair/autoMergePair/主廚站保證不超上限。 */
const mergeResultTier = (g: Game, kind: DishKind, tier: number, crit: boolean): number => {
  const cap = kind === "sushi" ? menuCapTier(g) : DISH_MAX_LV;
  if (crit && tier + 2 <= cap && isUnlocked(g, kind, tier + 2))
    return tier + 2;
  return Math.min(cap, tier + 1);
};
/* 有同級一對但合不了：產出超過菜單上限（去菜單上架更高級菜拉高上限）
   或下一級未解鎖（去圖鑑解鎖），拼盤鈕提示對應去處，不吞菜 */
const blockedMergePair = (g: Game): MergePair | null => {
  for (let tier = 1; tier < MAX_TIER; tier++) {
    const offMenu = tier + 1 > menuCapTier(g);
    const locked = !offMenu && !isUnlocked(g, "sushi", tier + 1);
    if (!locked && !offMenu) continue;
    const same = g.sushi.filter((x) => !x.kind && x.tier === tier && !x.golden);
    if (same.length >= 2)
      return {
        kind: "sushi", tier, a: same[0] as Sushi, b: same[1] as Sushi,
        blockedBy: offMenu ? "menu" : "locked",
        // 帶上超解鎖菜（舊 bug 產出）合不上去時，提示逐級解鎖的下一級，不是 tier+1
        unlockTier: nextLockedTier(g, "sushi") ?? tier + 1,
      };
  }
  return null; // 飲料小菜不合成，不擋拼盤提示
};
const mergeCost = (tier: number) => tier <= 20 ? Math.round(45 * Math.pow(1.55, tier - 1)) : Math.round(tierDef(tier).value * 0.25); // 對齊微信版 mergeCost
/* 圖鑑曾做出過的壽司種類數（成就/任務用） */
const unlockedTierCount = (g: Game) =>
  TIERS.filter((_, i) => (g.collection[i + 1] ?? 0) > 0).length;
/* 關卡只管進程（升關雙條件/擴建門檻/解鎖上限/經濟錨點），不再綁需求窗口：
   客人只點菜單已上架已解鎖的菜（老板定版）。
   關卡架構做到99關，本版先封頂50關；下版改 STAGE_CAP 數字解鎖 */
const STAGE_MAX = 99;
const STAGE_CAP = 50;
const stageTier = (g: Game) => Math.min(MAX_TIER, Math.min(STAGE_MAX, Math.max(1, g.stage.level)));
/* 未解鎖的菜不產出：點單池只取菜單已上架已解鎖菜（見 servePoolTiers），
   出餐只出菜單最低級，合成上限=菜單最高級，collection 不反推免費解鎖。 */
const maxUnlockedTier = (g: Game) => Math.max(3, ...g.unlockedTiers);
/* 本關期望菜品價值（經濟錨點，非需求）：本關~本關+4 級 30/30/20/10/10 加權，
   只供升關費/買格/小任務獎勵等既有經濟公式錨定量級，公式本身不動。 */
const stageExpectedValue = (g: Game, lv?: number) => {
  const base = Math.min(MAX_TIER, Math.max(1, lv ?? g.stage.level));
  const w = [0.3, 0.3, 0.2, 0.1, 0.1];
  let sum = 0;
  for (let i = 0; i < 5; i++) sum += (w[i] as number) * tierDef(Math.min(MAX_TIER, base + i)).value;
  return sum;
};
const expansionUnlocked = (g: Game) => g.stage.level >= 10 || g.expand.level > 0;
/* 出餐（手動+自動）只出菜單最低等級壽司，絕不直接出高級菜；
   出餐暴擊不跳級：多出一份基礎菜，帶滿改金幣獎勵（applyServeCrit）。 */
const SPAWN_CRIT_CHANCE = 0.02;
function rollSpawn(g: Game, luckBonus = 0): { tier: number; crit: number } {
  void luckBonus;
  return { tier: menuBaseTier(g), crit: Math.random() < SPAWN_CRIT_CHANCE ? 1 : 0 };
}
/* 出餐暴擊結算：帶上有位多一份基礎菜（免費），帶滿改給基礎菜售價金幣 */
function applyServeCrit(g: Game, tier: number, tPos: number, pos: Pt) {
  if (g.sushi.length < beltCap(g)) {
    g.sushi.push({
      id: g.nextId++, tier, t: tPos, fresh: 100,
      boostUntil: 0, boostMult: 1, bornAt: g.time,
    });
    g.collection[tier] = (g.collection[tier] ?? 0) + 1;
    addPopup(g, pos.x, pos.y - 7, S().spawnCrit(tierName(tier)), "#f0b84a", true);
  } else {
    const amt = Math.round(sushiPrice(tier) * globalMult(g));
    earn(g, amt);
    addPopup(g, pos.x, pos.y - 7, `${S().spawnCrit(tierName(tier))} +${fmt(amt)}`, "#f0b84a", true);
  }
  playSfx("golden");
}
function rollSpawnTier(g: Game, luckBonus = 0): number {
  return rollSpawn(g, luckBonus).tier;
}
/* 圖鑑進貨只限基礎菜（菜單最低級），不能買高級菜繞過合成；價格公式保留 */
const buyCost = (tier: number) => tier <= 20 ? Math.round(90 * Math.pow(2.05, tier - 1)) : Math.round(tierDef(tier).value * 2.2);
/* 自動化：自動出餐與自動拼盤都只靠每日廣告（服務 60 位解鎖廣告入口，
   無站點；站點只剩收銀/急行/冷藏/主廚/茶水五種）。
   手動暫停各自獨立：pausedSpawn 只停自動出餐、pausedMerge 只停自動拼盤，
   暫停不是停止——今日廣告權益（adDate/adUntilTs）不動，恢復不用重看廣告，
   各自計時器凍結保留。主廚站等站點不受暫停影響。 */
const AUTO_SPAWN_UNLOCK_SERVED = 60;
const autoSpawnUnlocked = (g: Game) => g.served >= AUTO_SPAWN_UNLOCK_SERVED || g.maxBranch >= 1 || g.prestige >= 1;
const autoUnlocked = (g: Game) => autoSpawnUnlocked(g);
const autoAdActive = (g: Game) => g.auto.adDate === todayKey();
const autoSpawnPaused = (g: Game) => autoAdActive(g) && g.auto.pausedSpawn === true;
const autoMergePaused = (g: Game) => autoAdActive(g) && g.auto.pausedMerge === true;
/* 自動出餐間隔固定用廣告速度 1.2 秒，不再有站點加速。 */
const AUTO_AD_SPAWN_INTERVAL = 1.2;
const autoSpawnInterval = () => AUTO_AD_SPAWN_INTERVAL;
/* 自動拼盤間隔固定用廣告速度約 3.2 秒（原廣告保底速度），不再有站點加速。 */
const AUTO_AD_MERGE_INTERVAL = 3.2;
const autoMergeInterval = () => AUTO_AD_MERGE_INTERVAL;
const AUTO_AD_DAILY_MAX = 1;
/* 店面擴建：同一間店分 6 階擴大，後期大額金幣出口；轉生保留 */
const EXPAND_COSTS = [200_000, 600_000, 2_000_000, 6_000_000, 20_000_000, 80_000_000]; // 恢復舊量級：20 萬起、旗艦 8000 萬（經濟再調的放大撤回）
const expandCost = (g: Game) =>
  g.expand.level >= 6 ? null : Math.round((EXPAND_COSTS[g.expand.level] as number) * Math.pow(1.6, g.prestige));
const waiterHireCost = (g: Game) => Math.round(20_000_000 * Math.pow(4, g.expand.waiters) * Math.pow(1.6, g.prestige)); // 舊量級固定價：2000 萬起、每多一位 x4（無免費服務員）
const waiterUpgradeCost = (g: Game) => Math.round(30_000_000 * Math.pow(3, g.expand.waiterLv - 1) * Math.pow(1.6, g.prestige)); // 舊量級固定價：3000 萬起、每級 x3
/* 服務員只做一件事：從茶水間把飲料小菜遞給客人（見 tickWaiters）。
   人數 = 同時送餐人數，升級 = 走更快（waiterSpeed）。 */
/* 軌道餐品上限只看玩家設定（預設 30），擴建不再加容量；
   調低上限時帶上已有的餐不拿掉，只是滿了擋下新出餐。 */
const beltCap = (g: Game) => normalizeBeltLimit(g.settings?.beltLimit);
/* 飲料/小菜經濟（對齊微信版 addonBasePrice）：售價 = 本關菜品價值 x
   （飲料 0.45 / 小菜 0.55）x 1.25^(等級-1)，隨關卡量級走。 */
/* 飲料/小菜開放門檻恢復原版：第 10 關開啟擴建，擴建 Lv2 開飲料、Lv3 開小菜
   （轉生保留擴建時更早）。未開放前不能解鎖/上架，預設菜單也不塞。 */
const addonUnlocked = (g: Game, kind: DishKind) =>
  kind === "sushi" || g.expand.level >= (kind === "drink" ? 2 : 3);
/* 服務員同門檻：擴建 Lv2（茶水間）後可雇，無免費服務員；
   多位服務員在 tickWaiters 各自接單並行送餐，不互相等。 */
const waiterUnlocked = (g: Game) => g.expand.level >= 2;
const dishPrice = (g: Game, kind: "drink" | "side", lv: number) =>
  tierDef(stageTier(g)).value * (kind === "drink" ? 0.45 : 0.55) * Math.pow(1.25, Math.min(DISH_MAX_LV, Math.max(1, lv)) - 1);
const dishValue = dishPrice;
const dishBuyCost = (g: Game, kind: "drink" | "side", lv: number) =>
  Math.max(1, Math.ceil(dishPrice(g, kind, lv) * 2.4)); // 對齊微信版 buyAddonCost
const dishMergeCost = (g: Game, kind: "drink" | "side", lv: number) =>
  Math.max(30, Math.ceil(dishPrice(g, kind, lv) * 0.12)); // 對齊微信版 mergeAddonCost
const pairMergeCost = (g: Game, pair: MergePair) =>
  pair.kind === "sushi" ? mergeCost(pair.tier) : dishMergeCost(g, pair.kind, pair.tier);
const itemValue = (g: Game, s: Sushi) =>
  s.kind === "drink" || s.kind === "side" ? dishPrice(g, s.kind, s.tier) : sushiPrice(s.tier);
/* 飲料小菜舊等級權重（保留給 rollDishLv 既有呼叫；副單點單改照菜單順位遞減，見 rollMenuDishLv） */
const DISH_LV_WEIGHTS = [22, 18, 15, 12, 10, 8, 5, 4, 3, 1.5, 1, 0.5];
function rollDishLv(cap: number = DISH_MAX_LV): number {
  let roll = Math.random() * 100;
  for (let i = 0; i < DISH_MAX_LV; i++) {
    roll -= DISH_LV_WEIGHTS[i] as number;
    if (roll < 0) return Math.min(cap, i + 1);
  }
  return Math.min(cap, DISH_MAX_LV);
}
/* 出餐只出壽司：飲料小菜一律由服務員從茶水間專送，不再上軌道
   （帶上舊飲料小菜的處理見 tickGame 的舊菜清除）。 */
/* 未滿足需求：只算等候客人的壽司訂單（order/order2），扣掉帶上已有菜的
   覆蓋（同級一份覆蓋一份需求）後剩下的。依心情值由低到高排（心情最低
   的先補）；只算已上架的菜。飲料小菜副單不進出餐需求，服務員專送。 */
interface ServeDemand { kind: DishKind; tier: number }
function unmetDemands(g: Game, affordableOnly = false): ServeDemand[] {
  const cover = new Map<string, number>();
  for (const x of g.sushi) {
    const key = `${x.kind ?? "sushi"}:${x.tier}`;
    cover.set(key, (cover.get(key) ?? 0) + 1);
  }
  const waiting = g.customers
    .filter((c) => c.state === "waiting")
    .sort(byMood);
  const out: ServeDemand[] = [];
  for (const c of waiting) {
    const wants: ServeDemand[] = [{ kind: "sushi", tier: c.order }];
    if (c.order2 !== undefined) wants.push({ kind: "sushi", tier: c.order2 });
    for (const want of wants) {
      // 只算菜單上的需求（下架的舊需求 refreshCustomerOrders 會刷新）
      if (!servePoolTiers(g).includes(want.tier)) continue;
      const key = `${want.kind}:${want.tier}`;
      const covered = cover.get(key) ?? 0;
      if (covered > 0) {
        cover.set(key, covered - 1);
        continue;
      }
      // 出餐只出基礎菜當合成材料，買得起基礎菜就算能補需求
      if (affordableOnly && addCost(g) > g.coins) continue;
      out.push(want);
    }
  }
  return out;
}
/* 出餐一律只出基礎菜（菜單最低級壽司）：客人要的高級菜靠合成一級級拼，
   出餐不直接補需求菜。是否出餐由 autoSpawnWanted 節制判斷（需求未滿足
   或帶上太少才自動出）。飲料小菜永遠不出餐上軌道，副單由服務員專送。 */
interface ServeRoll { kind: DishKind; tier: number; crit: number }
function rollServeDish(g: Game, mode: "manual" | "auto"): ServeRoll {
  void mode;
  const { tier, crit } = rollSpawn(g);
  return { kind: "sushi", tier, crit };
}
const dishCollectionOf = (g: Game, kind: "drink" | "side") =>
  kind === "drink" ? g.drinkCollection : g.sideCollection;

/* 菜品解鎖：Lv1~3 免費，壽司與飲料小菜 4 級以上每級首次解鎖花金幣
   （圖鑑或升關彈窗點），升關/讀檔都不免費補齊；未解鎖菜不產出。
   解鎖費 = 該級售價 x12 再乘等級放慢係數（對齊微信版同一曲線）：
   壽司 x(1+級/6)、飲料小菜 x(1+級/3)。tier 參數是目標等級（1 起算，
   呼叫處傳 nextLockedTier／圖鑑 lv／blocked.tier+1），不是 0 起算索引。
   未解鎖的等級出餐不出、客人暫不點、拼盤拼不上去；已解鎖的舊存檔不回收。 */
const unlockedList = (g: Game, kind: DishKind) =>
  kind === "sushi" ? g.unlockedTiers : kind === "drink" ? g.unlockedDrinks : g.unlockedSides;
const isUnlocked = (g: Game, kind: DishKind, tier: number) =>
  tier <= 3 || unlockedList(g, kind).includes(tier);
const unlockedCap = (g: Game, kind: DishKind) =>
  Math.max(3, ...unlockedList(g, kind));
const nextLockedTier = (g: Game, kind: DishKind): number | null => {
  const max = kind === "sushi" ? MAX_TIER : DISH_MAX_LV;
  for (let t = 4; t <= max; t++) if (!isUnlocked(g, kind, t)) return t;
  return null;
};
/* 解鎖費恢復舊量級：約售價 12 倍再乘等級放慢係數——
   壽司 12x(1+級/6)、飲料小菜 12x(1+級/3)（經濟再調的 x30/x40 放大撤回）。 */
const unlockCost = (g: Game, kind: DishKind, tier: number) =>
  Math.round(
    (kind === "sushi" ? tierDef(tier).value * PRICE_MULT : dishPrice(g, kind, tier)) *
      (kind === "sushi" ? 12 * (1 + tier / 6) : 12 * (1 + tier / 3)),
  );
/* 往下找最近的已解鎖等級（舊存檔解鎖可能有跳號） */
const nearestUnlockedDown = (g: Game, kind: DishKind, tier: number) => {
  let t = Math.max(1, tier);
  while (t > 3 && !isUnlocked(g, kind, t)) t -= 1;
  return t;
};

/* ============================== 菜單上架位 ==============================
   老闆定版：菜單默認 3 個菜位，花金幣買格最多 12 格。
   高級菜花錢逐級解鎖，解鎖後自己選上架（如 2~4 級、之後 10~15 級）；
   客人只根據菜單已上架且已解鎖的壽司點菜（無本關 N~N+4 硬窗口），
   需求多道分佈、由低到高遞減權重、最高級也有人點。
   特餐/急單/熟客/第二道只認菜單；飲料小菜佔菜位、只認上架、服務員送。
   出餐只出菜單最低級（基礎菜），合成可經未上架中間等級，
   上限 = 菜單最高已上架已解鎖等級。
   自動菜單（沒改過）：自動上架已解鎖最高 3 道壽司，解鎖/升關自動跟換；
   買到第 4/5 格起自動菜單依序加飲料/小菜（佔菜位），更多格再往下加壽司。
   改過（custom）保留選擇；一鍵上架 = 已解鎖最高幾道填滿並回到自動跟換。 */
const MENU_BASE_SLOTS = 3;
const MENU_MAX_SLOTS = 12;
const menuKey = (kind: DishKind, tier: number) => `${kind}:${tier}`;
const parseMenuKey = (key: string): { kind: DishKind; tier: number } | null => {
  const [kind, tierRaw] = key.split(":");
  const tier = Number(tierRaw);
  if ((kind !== "sushi" && kind !== "drink" && kind !== "side") || !Number.isInteger(tier)) return null;
  const max = kind === "sushi" ? MAX_TIER : DISH_MAX_LV;
  return tier >= 1 && tier <= max ? { kind, tier } : null;
};
const isOnMenu = (g: Game, kind: DishKind, tier: number) =>
  g.menu.items.includes(menuKey(kind, tier));
const menuTiersOf = (g: Game, kind: DishKind): number[] =>
  g.menu.items
    .map(parseMenuKey)
    .filter((x): x is { kind: DishKind; tier: number } => x !== null && x.kind === kind)
    .map((x) => x.tier)
    .sort((a, b) => a - b);
/* 菜單壽司（已上架且已解鎖，低→高）：需求池/基礎菜/合成上限都看它 */
const menuSushiTiers = (g: Game): number[] =>
  menuTiersOf(g, "sushi").filter((t) => isUnlocked(g, "sushi", t));
const menuBaseTier = (g: Game): number => servePoolTiers(g)[0] as number;
const menuCapTier = (g: Game): number => {
  const pool = servePoolTiers(g);
  return pool[pool.length - 1] as number;
};
/* 預設飲料/小菜等級：最高已解鎖級 */
const defaultDishLv = (g: Game, kind: "drink" | "side") =>
  Math.min(DISH_MAX_LV, unlockedCap(g, kind));
function defaultMenuItems(g: Game): string[] {
  const slots = Math.min(MENU_MAX_SLOTS, Math.max(MENU_BASE_SLOTS, Math.floor(g.menu.slots || MENU_BASE_SLOTS)));
  const addons = (["drink", "side"] as const).filter((k) => addonUnlocked(g, k));
  /* 自動菜單填格順序：最高兩道壽司（基礎菜+合成上限）→ 飲料 → 小菜
     → 再往下加壽司。飲料小菜開放後就優先佔位上架，客人照菜單點、
     服務員才有副單可送（默認 3 格全壽司會讓服務員永遠站著不走）。 */
  const sushiDesc: number[] = [];
  for (let t = MAX_TIER; t >= 1; t--) if (isUnlocked(g, "sushi", t)) sushiDesc.push(t);
  const out: string[] = [];
  const pushKey = (key: string) => { if (out.length < slots && !out.includes(key)) out.push(key); };
  for (const t of sushiDesc.slice(0, 2)) pushKey(menuKey("sushi", t));
  for (const kind of addons) pushKey(menuKey(kind, defaultDishLv(g, kind)));
  for (const t of sushiDesc.slice(2)) pushKey(menuKey("sushi", t));
  /* 格子比已解鎖壽司+飲料小菜種類還多時，用次高飲料/小菜等級填滿 */
  for (let lv = DISH_MAX_LV; lv >= 1 && out.length < slots; lv--) {
    for (const kind of addons) {
      if (out.length >= slots) break;
      if (!isUnlocked(g, kind, lv)) continue;
      const key = menuKey(kind, lv);
      if (!out.includes(key)) out.push(key);
    }
  }
  return out.slice(0, slots);
}
/* 存檔/異常修復：去重、丟未解鎖與壞 key；超出格數保留等級最高的
   （同級壽司優先，保證有壽司可點）；沒有壽司就補自動菜單，不卡死 */
function ensureMenu(g: Game) {
  g.menu.slots = Math.min(MENU_MAX_SLOTS, Math.max(MENU_BASE_SLOTS, Math.floor(g.menu.slots || MENU_BASE_SLOTS)));
  g.menu.v = 2;
  const seen = new Set<string>();
  let items = g.menu.items.filter((key) => {
    const parsed = parseMenuKey(key);
    if (!parsed || seen.has(key) || !isUnlocked(g, parsed.kind, parsed.tier) || !addonUnlocked(g, parsed.kind)) return false;
    seen.add(key);
    return true;
  });
  if (items.length > g.menu.slots) {
    const keep = new Set(
      [...items]
        .sort((a, b) => {
          const pa = parseMenuKey(a) as { kind: DishKind; tier: number };
          const pb = parseMenuKey(b) as { kind: DishKind; tier: number };
          return pb.tier - pa.tier || (pa.kind === "sushi" ? -1 : pb.kind === "sushi" ? 1 : 0);
        })
        .slice(0, g.menu.slots),
    );
    items = items.filter((key) => keep.has(key));
  }
  g.menu.items = items;
  if (menuSushiTiers(g).length === 0) {
    const fill = defaultMenuItems(g);
    const fillSushi = fill.filter((key) => key.startsWith("sushi:"));
    g.menu.items = [...new Set([...fillSushi, ...g.menu.items, ...fill])].slice(0, g.menu.slots);
    if (menuSushiTiers(g).length === 0) g.menu.items = fill;
    g.menu.custom = false;
  }
}
/* 買格價格以 3 格為起點：本關期望菜價 x40 起（買第 4 格），每格翻倍，上限 12 格 */
const menuSlotCost = (g: Game): number | null =>
  g.menu.slots >= MENU_MAX_SLOTS
    ? null
    : Math.round(
        stageExpectedValue(g) * 40 *
          Math.pow(2, g.menu.slots - MENU_BASE_SLOTS) *
          Math.pow(1.6, g.prestige),
      );
/* 客人需求池 = 菜單已上架且已解鎖的壽司（無關卡窗口限制）；
   菜單異常全空時保底已解鎖最高 3 道，不卡死也不產未解鎖菜。 */
function servePoolTiers(g: Game): number[] {
  const listed = menuSushiTiers(g);
  if (listed.length > 0) return listed;
  const unlocked: number[] = [];
  for (let t = MAX_TIER; t >= 1 && unlocked.length < 3; t--) {
    if (isUnlocked(g, "sushi", t)) unlocked.push(t);
  }
  return unlocked.length > 0 ? unlocked.sort((a, b) => a - b) : [1];
}
/* 飲料小菜副單池 = 菜單已上架且已解鎖的該種等級（無關卡下限） */
function addonServePool(g: Game, kind: "drink" | "side"): number[] {
  return menuTiersOf(g, kind).filter((lv) => isUnlocked(g, kind, lv));
}
/* 需求權重：照菜單順位由低到高遞減，最高級仍有份額；
   貴客/熟客/美食家略偏高級但仍遞減。特餐/招牌菜再加權。 */
const MENU_TIER_WEIGHTS = [30, 24, 19, 15, 12, 10, 8, 7, 6, 5, 4, 4];
const menuTierWeight = (g: Game, tier: number, kind?: string, pool?: number[]) => {
  const tiers = pool && pool.length > 0 ? pool : servePoolTiers(g);
  const rank = tiers.indexOf(tier);
  if (rank < 0) return 0;
  const base = MENU_TIER_WEIGHTS[Math.min(rank, MENU_TIER_WEIGHTS.length - 1)] as number;
  const kindMult = kind === "critic" ? 1 + rank * 0.12
    : kind === "vip" || kind === "regular" ? 1 + rank * 0.08
    : 1;
  const specialMult = (isSpecial(g, tier) ? 1.5 : 1) * (g.rep.signature.includes(tier) ? 1.3 : 1);
  return base * kindMult * specialMult;
};
function rollMenuTier(g: Game, kind?: string, exclude?: number, pool?: number[]): number {
  const fullPool = servePoolTiers(g);
  let tiers = pool && pool.length > 0
    ? pool.filter((t) => isUnlocked(g, "sushi", t))
    : fullPool;
  if (tiers.length === 0) tiers = fullPool;
  if (exclude !== undefined && tiers.length > 1) tiers = tiers.filter((t) => t !== exclude);
  let roll = Math.random() * tiers.reduce((a, t) => a + menuTierWeight(g, t, kind, fullPool), 0);
  for (const t of tiers) {
    roll -= menuTierWeight(g, t, kind, fullPool);
    if (roll < 0) return t;
  }
  return tiers[tiers.length - 1] as number;
}
/* 客人點飲料/小菜：只點菜單上架的等級，照順位由低到高遞減 */
function rollMenuDishLv(g: Game, kind: "drink" | "side", affordableOnly = false): number | null {
  const lvs = addonServePool(g, kind).filter(
    (lv) => !affordableOnly || spawnCostOf(g, kind, lv) <= g.coins,
  );
  if (lvs.length === 0) return null;
  const weightOf = (lv: number) =>
    MENU_TIER_WEIGHTS[Math.min(lvs.indexOf(lv), MENU_TIER_WEIGHTS.length - 1)] as number;
  let roll = Math.random() * lvs.reduce((a, lv) => a + weightOf(lv), 0);
  for (const lv of lvs) {
    roll -= weightOf(lv);
    if (roll < 0) return lv;
  }
  return lvs[lvs.length - 1] as number;
}

/* 升關/改菜單/解鎖後刷新現有訂單：不在菜單上的舊訂單刷新成菜單菜；
   飲料小菜下架就改點上架的、沒上架該種就取消。特餐不合規也重選。 */
function refreshCustomerOrders(g: Game) {
  const pool = servePoolTiers(g);
  for (const c of g.customers) {
    if (!pool.includes(c.order)) c.order = rollMenuTier(g, c.kind);
    if (c.order2 !== undefined && (!pool.includes(c.order2) || c.order2 === c.order)) {
      c.order2 = pool.length > 1 ? rollMenuTier(g, c.kind, c.order) : undefined;
      if (c.order2 === c.order) c.order2 = undefined;
    }
    if (c.drinkOrder !== undefined && !addonServePool(g, "drink").includes(c.drinkOrder))
      c.drinkOrder = rollMenuDishLv(g, "drink") ?? undefined;
    if (c.sideOrder !== undefined && !addonServePool(g, "side").includes(c.sideOrder))
      c.sideOrder = rollMenuDishLv(g, "side") ?? undefined;
  }
  if (g.specials.tiers.some((t) => !pool.includes(t)))
    g.specials = { date: todayKey(), tiers: recommendedSpecials(g) };
}

/* 後期無盡進程：店鋪等級 = 分店+擴建+聲望+口碑，全開後仍有目標 */
const shopLevel = (g: Game) => 1 + g.maxBranch * 2 + g.expand.level * 2 + g.prestige * 3 + repLevel(g);
/* 關卡：本版封頂 50 關（STAGE_CAP），目標輪換、難度獎勵平滑上升 */
const madeTotal = (g: Game) => Object.values(g.collection).reduce((a, b) => a + b, 0);
const madeAtLeast = (g: Game, tier: number) =>
  Object.entries(g.collection).reduce((a, [k, v]) => a + (Number(k) >= tier ? v : 0), 0);
/* 升關雙條件（老闆：不能讓玩家太有錢，要有升級難度；
   沒有關卡失敗、沒有倒計時，就是這一關玩久一點、賺多一點）：
   ①服務 N 位客人（N 隨關卡漲）②升關費（stageUpCost，還差多少明示）。
   兩個都達成才能升。原輪換目標降為「本關小任務」，只給獎勵不擋升關。 */
const stageServeNeed = (lv: number) => Math.min(160, 10 + 3 * lv); // 對齊微信版：第1關13位、每關+3、第50關160位（封頂）；舊存檔已服務進度（served-served0）不清零，只是門檻變高
function stageGoal(g: Game): { kind: number; need: number; have: number } {
  return { kind: 1, need: stageServeNeed(g.stage.level), have: Math.max(0, g.served - g.stage.served0) };
}
/* 本關小任務（原輪換目標）：完成自動給小獎勵，一關一次，不擋升關 */
function stageSideGoal(g: Game): { kind: number; need: number; have: number } {
  const lv = g.stage.level;
  const kind = lv % 5;
  const base = stageTier(g);
  if (kind === 1) return { kind, need: Math.min(120, 15 + lv), have: Math.max(0, g.served - g.stage.served0) };
  if (kind === 2) return { kind, need: Math.round(tierDef(base).value * (30 + Math.min(50, lv * 0.5))), have: Math.max(0, Math.floor(g.totalEarned - g.stage.earned0)) };
  if (kind === 3) return g.expand.level >= 2
    ? { kind, need: Math.min(30, 8 + Math.floor(lv / 3)), have: Math.max(0, g.expand.addons - g.stage.addons0) }
    : { kind, need: Math.min(120, 15 + lv), have: Math.max(0, g.served - g.stage.served0) };
  if (kind === 4) return { kind, need: Math.min(20, 4 + Math.floor(lv / 4)), have: Math.max(0, g.rep.fiveStar - g.stage.five0) };
  return { kind, need: Math.min(40, 10 + Math.floor(lv / 2)), have: Math.max(0, madeAtLeast(g, Math.min(MAX_TIER, base + 1)) - g.stage.high0) };
}
const stageSideReward = (g: Game) =>
  Math.round(stageExpectedValue(g) * 25 * Math.pow(1.6, g.prestige)); // 對齊微信版小目標獎勵，約升關費 4%
const stageRewardCoins = (g: Game) =>
  Math.round(stageExpectedValue(g) * 40 * Math.pow(1.6, g.prestige)); // 升關獎勵約升關費 7%，是彩頭不是退費
/* 升關費（保留放大，老闆說關卡太便宜）：本關期望菜價 x (500 + 30x關卡，
   1800 封頂），乘聲望倍率。第1關 530 倍、第3關 590 倍、第10關 800 倍、
   第30關 1400 倍；前期存幾分鐘、中後期更久，各關一致。 */
const stageUpCost = (g: Game) =>
  Math.round(
    stageExpectedValue(g) *
      Math.min(1800, 500 + 30 * g.stage.level) *
      Math.pow(1.6, g.prestige),
  );
const stageReady = (g: Game) =>
  g.stage.level < STAGE_CAP && stageGoal(g).have >= stageGoal(g).need;
/* 付費升關結算：扣升關費、發獎勵、排增益、客人訂單刷新（舊菜不回收，留在帶上） */
function applyStageUp(g: Game): boolean {
  if (!stageReady(g)) return false;
  const cost = stageUpCost(g);
  if (g.coins < cost) return false;
  g.coins -= cost;
  const reward = stageRewardCoins(g);
  earn(g, reward);
  if (
    g.stage.level % CONFIG.buffEveryStages === 0 &&
    !g.buffs.picks[String(g.stage.level)] &&
    !g.buffs.pending.includes(g.stage.level)
  ) {
    g.buffs.pending = [...g.buffs.pending, g.stage.level];
  }
  recordStageReached(g.stage.level + 1);
  playSfx("fanfare");
  g.stage.level += 1;
  // 升關不免費解鎖：未解鎖的新菜要花金幣逐級解鎖；服務員不免費配，擴建 Lv2 後自己雇
  snapshotStage(g);
  /* 菜單：沒改過就自動跟換已解鎖最高幾道；改過就保留，只提示 */
  if (!g.menu.custom) {
    g.menu.items = defaultMenuItems(g);
  } else {
    addPopup(g, 50, 38, S().menuKeepHint, "#a3b3d6", true);
  }
  /* 升關不回收沒上架的舊菜：餐留在帶上繼續轉；現有訂單刷新成已上架菜 */
  refreshCustomerOrders(g);
  for (const c of g.customers) {
    // 升關後現有客人也補副單：飲料小菜都有上架 70%、只有一種 55%（同新客人）
    if (g.expand.waiters > 0 && c.drinkOrder === undefined && c.sideOrder === undefined) {
      const kinds = (["drink", "side"] as const).filter(
        (k) => addonUnlocked(g, k) && menuTiersOf(g, k).length > 0,
      );
      if (kinds.length > 0 && (c.wantsDrink || Math.random() < (kinds.length > 1 ? 0.7 : 0.55))) {
        const k = kinds[Math.floor(Math.random() * kinds.length)] as "drink" | "side";
        const lv = rollMenuDishLv(g, k) ?? undefined;
        if (k === "drink") c.drinkOrder = lv; else c.sideOrder = lv;
      }
    }
    c.wantsDrink = undefined;
  }
  addPopup(g, 50, 30, S().stageDone(g.stage.level - 1, fmt(reward), menuBaseTier(g), tierName(menuBaseTier(g))), "#f0b84a", true);
  return true;
}
function snapshotStage(g: Game) {
  g.stage.sideDone = 0;
  g.stage.served0 = g.served;
  g.stage.earned0 = g.totalEarned;
  g.stage.addons0 = g.expand.addons;
  g.stage.five0 = g.rep.fiveStar;
  g.stage.made0 = madeTotal(g);
  g.stage.high0 = madeAtLeast(g, Math.min(MAX_TIER, stageTier(g) + 1));
}
/* 站點價格恢復舊量級：種類基價（固定幾百金幣）x1.85^(同種數)
   x1.6^(站點總數-1) x聲望倍率；不指定種類時取最便宜一種。 */
const GATE_BASE_COST: Record<GateType, number> = { coin: 160, speed: 420, fresh: 520, merge: 900, tea: 260 };
const gateCost = (g: Game, type?: GateType) => {
  const costOf = (t: GateType) => Math.round(
    GATE_BASE_COST[t] *
      Math.pow(1.85, g.gates.filter((x) => x.type === t).length) *
      Math.pow(1.6, Math.max(0, g.gates.length - 1)) *
      Math.pow(1.6, g.prestige),
  );
  return type ? costOf(type) : Math.min(...GATE_TYPES.map(costOf));
};
/* 強化費恢復舊量級：80 金幣起跳固定價 x2.1^(等級-1) x聲望倍率 */
const upgradeCost = (g: Game, gate: Gate) =>
  Math.round(80 * Math.pow(2.1, gate.level - 1) * Math.pow(1.6, g.prestige));
const convertCost = (g: Game, gate: Gate) => Math.round(stageExpectedValue(g) * 2 * gate.level); // 對齊微信版 convertStation
const isSpecial = (g: Game, tier: number) =>
  g.specials.date === todayKey() && g.specials.tiers.includes(tier);

/* 合成路徑：客人點的餐點要怎麼拼出來。
   出餐只出基礎菜（菜單最低級），need 從基礎菜起算每一級需要的貫數
   （目標級 1、下一級 2、再下一級 4…），可經未上架中間等級。
   材料進度用基礎菜份量換算，預估花費照批量合成模擬（同級成對往上合、
   不夠就出基礎菜），帶子滿了又沒得拼就標 blocked。 */
interface MergePlan {
  target: number;
  base: number;
  rows: { tier: number; need: number; have: number }[];
  onBelt: boolean;
  canMergeTier: number | null;
  equivNeed: number;
  equivHave: number;
  missingEquiv: number;
  estCost: number;
  blocked: boolean;
}
function mergePlan(g: Game, target: number): MergePlan {
  const base = Math.min(menuBaseTier(g), target);
  const counts: Record<number, number> = {};
  for (const s of g.sushi) if (!s.kind) counts[s.tier] = (counts[s.tier] ?? 0) + 1;
  const rows = Array.from({ length: target - base + 1 }, (_, i) => {
    const tier = base + i;
    return { tier, need: 2 ** (target - tier), have: counts[tier] ?? 0 };
  });
  const onBelt = (counts[target] ?? 0) >= 1;
  const equivNeed = 2 ** (target - base);
  let equivRaw = 0;
  for (let tier = 1; tier < target; tier++) equivRaw += (counts[tier] ?? 0) * 2 ** (tier - base);
  const equivHave = onBelt ? equivNeed : Math.min(equivNeed, Math.floor(equivRaw));
  const missingEquiv = onBelt ? 0 : Math.max(0, Math.ceil(equivNeed - equivRaw));
  const canMergeUp = (tier: number) =>
    tier + 1 <= menuCapTier(g) && isUnlocked(g, "sushi", tier + 1);
  // 拼盤按鈕拼的是全帶最低級的一對；那對低於目標級才對這條路徑有幫助
  let canMergeTier: number | null = null;
  for (let tier = 1; tier < target; tier++) {
    if (!canMergeUp(tier)) continue;
    if ((counts[tier] ?? 0) >= 2) { canMergeTier = tier; break; }
  }
  let estCost = 0;
  let blocked = false;
  if (!onBelt) {
    const sim: Record<number, number> = { ...counts };
    let beltCount = g.sushi.length;
    for (let guard = 0; guard < 400 && (sim[target] ?? 0) < 1; guard++) {
      let merged = false;
      for (let tier = 1; tier < target; tier++) {
        if (!canMergeUp(tier)) continue;
        const pairs = Math.floor((sim[tier] ?? 0) / 2);
        if (pairs > 0) {
          estCost += pairs * mergeCost(tier);
          sim[tier] = (sim[tier] ?? 0) - pairs * 2;
          sim[tier + 1] = (sim[tier + 1] ?? 0) + pairs;
          beltCount -= pairs;
          merged = true;
        }
      }
      if (merged) continue;
      if (beltCount < beltCap(g)) {
        let simEquiv = 0;
        for (let tier = 1; tier < target; tier++) simEquiv += (sim[tier] ?? 0) * 2 ** (tier - base);
        const spawnN = Math.min(
          beltCap(g) - beltCount,
          Math.max(1, Math.ceil(equivNeed - simEquiv)),
        );
        estCost += spawnN * addCost(g); // 出基礎菜的食材費
        sim[base] = (sim[base] ?? 0) + spawnN;
        beltCount += spawnN;
      } else {
        blocked = true;
        break;
      }
    }
    if ((sim[target] ?? 0) < 1 && !blocked) blocked = true; // 中間等級未解鎖等原因拼不上去
  }
  return { target, base, rows, onBelt, canMergeTier, equivNeed, equivHave, missingEquiv, estCost, blocked };
}

/* 點餐泡泡位置：客人頭上。頂排座位頭上沒空間（會出界或蓋住臉），
   改放斜上方、尾巴朝客人；其餘座位正上方，左右夾在棋盤內。 */
function bubblePos(p: Pt): Pt {
  let bx = p.x;
  let by = p.y - 11;
  if (p.y < 16) {
    bx = p.x + (p.x <= 50 ? 10.5 : -10.5);
    by = Math.max(6.8, p.y - 5.5);
  }
  return {
    x: Math.min(91.5, Math.max(8.5, bx)),
    y: Math.min(93, Math.max(6.8, by)),
  };
}

function globalMult(g: Game): number {
  let bonus = 0;
  for (const set of SETS) {
    if (set.tiers.every((t) => (g.collection[t] ?? 0) > 0)) bonus += set.bonus;
  }
  const boost = Date.now() < g.boostUntilTs ? 2 : 1;
  const viral = viralActive(g) ? 2 : 1; // 評語爆紅：限時收益加倍（網頁版專屬）
  const buffEarn = 1 + CONFIG.buffEarn * buffCount(g, "earn");
  // 對齊微信版 incomeMultiplier：聲望 x1.6^星、套裝、收益增益、口碑等級、擴建 +6%/階
  return Math.pow(1.6, g.prestige) * (1 + bonus) * boost * reviewMult(g) * viral * (1 + g.expand.level * 0.06) * buffEarn;
}
/* 新鮮度：前期是提醒、後期才是壓力。
   本店繞一圈只掉 6 點、售價最低還保有 72%，先讓玩家感受到冷藏站的價值；
   分店越後面掉越快、折扣越深，保鮮與加速才變成真正的策略。 */
const FRESH_DECAY_PER_LAP = [6, 8, 10, 12, 15];
const FRESH_PRICE_FLOOR = [0.72, 0.65, 0.58, 0.5, 0.42];
const freshFactor = (g: Game, fresh: number) => {
  const floor = FRESH_PRICE_FLOOR[Math.min(g.branch, FRESH_PRICE_FLOOR.length - 1)] ?? 0.42;
  return floor + (1 - floor) * (Math.min(100, Math.max(0, fresh)) / 100);
};
const comboMult = (g: Game) => 1 + Math.min(0.6, g.combo * (0.015 + buffCount(g, "combo") * 0.004)); // 對齊微信版連擊收益

/* 開新店 = 轉生：金幣/站點/壽司/連擊重算，保留圖鑑、成就、已開分店、
   客人故事、外觀與壽司幣，聲望星 +1（收益永久 x1.6）。
   超過開店費的金幣有 2% 轉成開店基金（上限 5000），多存一點不全浪費。 */
const prestigeAgainCost = (g: Game) =>
  Math.round(1_000_000 * Math.pow(4, Math.max(0, g.prestige - (BRANCHES.length - 1))));
function prestigeReset(g: Game, targetBranch: number, cost: number): number {
  recordRunOnPrestige(g); // 舊局收入先入本機榜，再重置
  const fund = Math.min(5000, Math.floor(Math.max(0, g.coins - cost) * 0.02));
  g.coins = 120 + fund;
  g.gates = [{ slot: 1, type: "coin", level: 1, cooldownUntil: 0 }];
  g.sushi = [];
  for (let i = 0; i < 4; i++) {
    g.sushi.push({
      id: g.nextId++, tier: menuTiersOf(g, "sushi")[0] ?? Math.min(stageTier(g), unlockedCap(g, "sushi")), t: i / 4 + 0.05, fresh: 100,
      boostUntil: 0, boostMult: 1, bornAt: g.time,
    });
  }
  snapshotStage(g);
  g.combo = 0;
  g.comboTimer = 0;
  g.customers = [];
  g.popups = [];
  g.spawned = 0;
  g.spawnTimer = 0.3;
  g.chefTimer = 0;
  g.rateEma = 0;
  g.earnWindow = 0;
  g.rush = null;
  g.rushTimer = 75;
  g.waiters = []; // 服務員人數/等級保留，回茶水間待命
  g.goldTimer = 70;
  g.branch = targetBranch;
  /* 本店增益重置（每5關再選）；經營任務是生涯目標，保留已領進度 */
  g.buffs = { pending: [], picks: {} };
  g.maxBranch = Math.max(g.maxBranch, targetBranch);
  g.prestige += 1;
  return fund;
}
const dailyProgress = (g: Game, task: DailyTaskDef): number =>
  task.metric === "earned" ? Math.floor(g.daily.earned) : g.daily[task.metric];
const dailyReward = (_g: Game, task: DailyTaskDef) => task.reward; // 對齊微信版：每日任務獎勵固定
const giftAmount = (g: Game) => Math.round(500 * Math.pow(1.6, g.prestige));
const adReward = (g: Game) => giftAmount(g) * 2;
const adFreePrice = (g: Game) => Math.round(60000 * Math.pow(1.6, g.prestige));

/* ============================== 下一步建議 ==============================
   依客人正在等什麼、帶上缺什麼、金幣夠做什麼，指出現在最值得的一步，
   讓四個按鈕輪流有存在感，而不是永遠按最便宜的那個。 */
type RecAction = "add" | "merge" | "gate" | "upgrade" | "branch" | "special" | "reviews" | "stage" | "unlock" | null;
interface Rec {
  action: RecAction;
  text: string;
  gateType?: GateType;
}

function recommend(g: Game): Rec {
  // 0. 目標達成：先升關（錢夠就付，不夠就存錢）
  if (stageReady(g)) {
    const cost = stageUpCost(g);
    return {
      action: "stage",
      text: g.coins >= cost
        ? S().recStageUp(g.stage.level + 1, fmt(cost))
        : S().recStageSave(fmt(cost - g.coins)),
    };
  }
  const pair = mergePair(g);
  const nextUnlock = nextLockedTier(g, "sushi");
  if (nextUnlock !== null && nextUnlock <= stageTier(g) + 1 && g.coins >= unlockCost(g, "sushi", nextUnlock)) {
    return {
      action: "unlock",
      text: S().recUnlockDish(itemName("sushi", nextUnlock), fmt(unlockCost(g, "sushi", nextUnlock))),
    };
  }
  const aCost = addCost(g);
  const gtCost = gateCost(g);
  const cheapest = g.gates.length
    ? [...g.gates].sort((a, b) => upgradeCost(g, a) - upgradeCost(g, b))[0]
    : undefined;
  const nextBranch = BRANCHES[g.maxBranch + 1];

  // 1. 金幣夠開分店：這是收益的階梯，優先提醒
  if (nextBranch && g.coins >= nextBranch.cost) {
    return {
      action: "branch",
      text: S().recBranch(branchName(g.maxBranch + 1)),
    };
  }

  // 2. 有客人等著帶上沒有的壽司：先解決他的訂單
  const waiting = g.customers.filter((c) => c.state === "waiting");
  const missing = waiting
    .filter((c) => !g.sushi.some((s) => !s.kind && s.tier === c.order))
    .sort(byMood)[0];
  if (missing) {
    const name = tierName(missing.order);
    const who = missing.kind === "vip" ? S().whoVip : missing.kind === "critic" ? S().whoCritic : missing.kind === "regular" ? S().whoRegular : missing.kind === "cat" ? S().whoCat : S().whoGuest;
    if (pair && pair.kind === "sushi" && pair.tier + 1 === missing.order) {
      return { action: "merge", text: S().recWaitMerge(who, name) };
    }
    if (missing.order === menuBaseTier(g)) {
      return { action: "add", text: S().recWaitAdd(who, name) };
    }
    if (pair && pair.kind === "sushi" && pair.tier < missing.order) {
      return { action: "merge", text: S().recWaitMergeUp(who, name) };
    }
    return { action: "add", text: S().recWaitAddMat(who, name) };
  }

  // 2.5 有同級一對但下一級還沒解鎖：去圖鑑花錢解鎖就能拼
  const blocked = !pair ? blockedMergePair(g) : null;
  if (blocked && blocked.blockedBy === "locked" && blocked.unlockTier !== undefined &&
      g.coins >= unlockCost(g, blocked.kind, blocked.unlockTier)) {
    return {
      action: "unlock",
      text: S().recUnlockDish(itemName(blocked.kind, blocked.unlockTier), fmt(unlockCost(g, blocked.kind, blocked.unlockTier))),
    };
  }

  // 3. 合成能解鎖圖鑑新壽司：開局第一步，也是一直以來的里程碑
  if (pair && pair.kind === "sushi" && (g.collection[pair.tier + 1] ?? 0) === 0) {
    return {
      action: "merge",
      text: S().recUnlock(tierName(pair.tier), tierName(pair.tier + 1)),
    };
  }

  // 4. 帶上太空：補貨，不然客人沒得吃
  if (g.sushi.length < 5) {
    return { action: "add", text: S().recLowBelt(g.sushi.length) };
  }

  // 4.5 還沒有茶水站且買得起：奉茶顧客人耐心（原招呼員的工作併入茶水站）
  if (g.served >= 15 && !g.gates.some((gt) => gt.type === "tea") && g.gates.length < 8 && g.coins >= gtCost) {
    return { action: "gate", gateType: "tea", text: S().recGateMore(gateName("tea")) };
  }

  // 5. 壽司開始不新鮮又沒有冷藏站：提醒它的價值
  const avgFresh = g.sushi.length
    ? g.sushi.reduce((sum, s) => sum + s.fresh, 0) / g.sushi.length
    : 100;
  if (avgFresh < 50 && !g.gates.some((gt) => gt.type === "fresh") && g.gates.length < 8) {
    return {
      action: "gate",
      gateType: "fresh",
      text: S().recFreshGate,
    };
  }

  // 5.5 客人快等不住了又沒有茶水站：奉茶顧耐心
  const impatient = waiting.some((c) => c.patience / c.maxPatience < 0.35);
  if (
    impatient &&
    !g.gates.some((gt) => gt.type === "tea") &&
    g.gates.length < 8 &&
    g.coins >= gtCost
  ) {
    return { action: "gate", gateType: "tea", text: S().recTeaGate };
  }

  // 6. 帶上太擠或同級太多：合成騰空間、拉高單價
  const dupCount = pair ? g.sushi.filter((s) => (s.kind ?? "sushi") === pair.kind && s.tier === pair.tier).length : 0;
  if (pair && (g.sushi.length >= 11 || dupCount >= 5)) {
    return {
      action: "merge",
      text: S().recDup(itemName(pair.kind, pair.tier), dupCount, itemName(pair.kind, pair.tier + 1)),
    };
  }

  // 7. 站點還少：鼓勵選種類（第一次選站點要快發生）
  if (g.gates.length < 3 && g.coins >= gtCost * 0.7) {
    const suggest: GateType =
      dupCount >= 3 ? "merge" : !g.gates.some((gt) => gt.type === "speed") ? "speed" : "coin";
    return {
      action: "gate",
      gateType: suggest,
      text:
        g.coins >= gtCost
          ? S().recGate(g.gates.length + 1, gateName(suggest))
          : S().recGateSave(fmt(gtCost - g.coins)),
    };
  }

  // 8. 金幣寬裕：強化站點 效果立刻變強
  if (cheapest && g.gates.length >= 2 && g.coins >= upgradeCost(g, cheapest) * 1.5) {
    return {
      action: "upgrade",
      text: S().recUpgrade(gateName(cheapest.type), cheapest.level + 1),
    };
  }

  // 9. 站點還沒滿且買得起
  if (g.gates.length < 8 && g.coins >= gtCost) {
    const suggest: GateType = !g.gates.some((gt) => gt.type === "merge")
      ? "merge"
      : !g.gates.some((gt) => gt.type === "fresh")
        ? "fresh"
        : !g.gates.some((gt) => gt.type === "tea")
          ? "tea"
          : "coin";
    return {
      action: "gate",
      gateType: suggest,
      text: S().recGateMore(gateName(suggest)),
    };
  }

  // 9.4 評語任務完成了：去點評牆領獎勵
  if (claimableReviewQuests(g) > 0) {
    return { action: "reviews", text: S().recReviewQuest };
  }

  // 9.5 還沒選今日特餐：主推三種讓客人更常點、賣更貴
  if (g.served >= 8 && g.specials.tiers.length === 0) {
    return { action: "special", text: S().recSpecial };
  }

  // 10. 有閒錢就合成往上，或存錢等分店
  if (pair && g.coins >= pairMergeCost(g, pair) * 2) {
    return {
      action: "merge",
      text: S().recMergeValue(itemName(pair.kind, pair.tier + 1), itemName(pair.kind, pair.tier)),
    };
  }
  if (nextBranch && g.coins >= nextBranch.cost * 0.6) {
    return { action: null, text: S().recSaveBranch(branchName(g.maxBranch + 1)) };
  }
  if (g.coins >= aCost) {
    return { action: "add", text: S().recAdd };
  }
  return { action: null, text: S().recWait };
}

/* ============================== 優化包核心邏輯 ==============================
   經營任務鏈、每5關三選一增益、一鍵領取、批量預覽。
   全部是純邏輯（不碰 DOM/JSX），之後搬微信小遊戲可直接共用。 */

type BuffId = "earn" | "patience" | "fresh" | "crit" | "tea" | "special" | "combo" | "addon"; // 對齊微信版 8 種增益
const BUFF_IDS: BuffId[] = ["earn", "patience", "fresh", "crit", "tea", "special", "combo", "addon"];
function buffCount(g: Game, id: BuffId): number {
  return Object.values(g.buffs.picks).filter((x) => x === id).length;
}
const buffName = (id: BuffId): string =>
  id === "earn" ? S().buffEarn
  : id === "patience" ? S().buffPatience
  : id === "fresh" ? S().buffFresh
  : id === "crit" ? S().buffCrit
  : id === "tea" ? S().buffTea
  : id === "special" ? S().buffSpecial
  : id === "combo" ? S().buffCombo
  : S().buffAddon;
/* 三選一組合依關卡輪換，每次看到的搭配不同，但同一關固定 */
function buffOptions(stage: number): BuffId[] {
  const start = Math.floor(stage / CONFIG.buffEveryStages) % BUFF_IDS.length;
  return [0, 1, 2].map((i) => BUFF_IDS[(start + i * 2) % BUFF_IDS.length] as BuffId);
}
/* 合成暴擊率：基礎 8% + 增益層數（對齊微信版），上限 45% */
function critChance(g: Game): number {
  return Math.min(0.45, 0.08 + CONFIG.buffCrit * buffCount(g, "crit"));
}

/* 經營任務鏈：一次只給一個目標。老存檔遷移時已完成段自動跳過
   （見 deserialize），新玩家照順序領獎，不會漏。 */
type GuidePanel =
  | "none" | "collection" | "gateType" | "special" | "expand" | "auto";
interface GuideTask {
  id: string;
  target: number;
  reward: number; // 基礎金幣，隨聲望星放大
  panel: GuidePanel;
  metric: (g: Game) => number;
  label: () => string;
}
const GUIDE_TASKS: GuideTask[] = [
  { id: "g-serve-1", target: 1, reward: 100, panel: "none",
    metric: (g) => g.served, label: () => S().guideServe(1) },
  { id: "g-merge-2", target: 2, reward: 150, panel: "none",
    metric: (g) => unlockedTierCount(g), label: () => S().guideMerge },
  { id: "g-gates-3", target: 2, reward: 300, panel: "gateType",
    metric: (g) => g.gates.length, label: () => S().guideGates(2) },
  { id: "g-serve-15", target: 15, reward: 600, panel: "none",
    metric: (g) => g.served, label: () => S().guideServe(15) },
  { id: "g-expand-1", target: 1, reward: 50000, panel: "expand",
    metric: (g) => g.expand.level, label: () => S().guideExpand },
  { id: "g-waiter-1", target: 1, reward: 1000, panel: "expand",
    metric: (g) => g.expand.waiters, label: () => S().guideWaiter },
  { id: "g-special-1", target: 1, reward: 800, panel: "special",
    metric: (g) => g.specialsSold, label: () => S().guideSpecial },
  { id: "g-dex-5", target: 5, reward: 2000, panel: "collection",
    metric: (g) => unlockedTierCount(g), label: () => S().guideDex(5) },
  { id: "g-review-10", target: 10, reward: 3000, panel: "none",
    metric: (g) => g.reviewStats.count, label: () => S().guideReview(10) },
  { id: "g-stage-5", target: 5, reward: 5000, panel: "expand",
    metric: (g) => g.stage.level, label: () => S().guideStage(5) },
  { id: "g-serve-60", target: 60, reward: 20000, panel: "auto",
    metric: (g) => g.served, label: () => S().guideServe(60) },
  { id: "g-stage-20", target: 20, reward: 100000, panel: "expand",
    metric: (g) => g.stage.level, label: () => S().guideStage(20) },
];
function guideProgress(g: Game, task: GuideTask): [number, number] {
  return [Math.min(task.metric(g), task.target), task.target];
}
const guideRewardCoins = (_g: Game, task: GuideTask) => task.reward; // 對齊微信版：經營任務獎勵固定
/* 目前任務 = 第一個未領取的；已完成就可領，未完成顯示進度 */
function currentGuideTask(g: Game): GuideTask | null {
  return GUIDE_TASKS.find((task) => !g.guide.claimed.includes(task.id)) ?? null;
}
function guideClaimable(g: Game): GuideTask | null {
  const task = currentGuideTask(g);
  if (!task) return null;
  const [cur, target] = guideProgress(g, task);
  return cur >= target ? task : null;
}

/* ---------- 一鍵領取：能安全合併的獎勵一次領完，逐項列清不吞獎 ---------- */
function claimableCount(g: Game): number {
  let n = 0;
  n += ACHIEVEMENTS.filter((a) => {
    const [cur, target] = a.progress(g);
    return cur >= target && !g.claimed.includes(a.id);
  }).length;
  n += dailyTasks(g.daily.date).filter(
    (task) => dailyProgress(g, task) >= task.target && !g.daily.claimed.includes(task.id),
  ).length;
  n += claimableReviewQuests(g);
  if (g.giftDate !== todayKey()) n += 1;
  if (!g.starterClaimed) n += 1;
  if (Date.now() < g.monthCardUntilTs && g.monthClaimedDate !== todayKey()) n += 1;
  if (guideClaimable(g)) n += 1;
  return n;
}

interface ClaimAllResult {
  lines: string[];
  coins: number;
  tokens: number;
  tickets: number;
  count: number;
}
function claimAllRewards(g: Game): ClaimAllResult {
  const lines: string[] = [];
  let coins = 0;
  let tokens = 0;
  let tickets = 0;
  const grant = (label: string, coinAmt: number, tokenAmt = 0, ticketAmt = 0) => {
    if (coinAmt > 0) earn(g, coinAmt);
    if (tokenAmt > 0) {
      g.tokens += tokenAmt;
      g.tokensEarned += tokenAmt;
    }
    if (ticketAmt > 0) g.boostTickets += ticketAmt;
    coins += coinAmt;
    tokens += tokenAmt;
    tickets += ticketAmt;
    lines.push(
      `${label} +${fmt(coinAmt)}${tokenAmt > 0 ? `・★${tokenAmt}` : ""}${ticketAmt > 0 ? `・${S().tickets(ticketAmt)}` : ""}`,
    );
  };
  /* 領取可能連鎖解鎖下一項（例如累計賺取成就），跑幾輪到沒有新的為止 */
  for (let pass = 0; pass < 4; pass++) {
    let progressed = false;
    for (const a of ACHIEVEMENTS) {
      const [cur, target] = a.progress(g);
      if (cur >= target && !g.claimed.includes(a.id)) {
        g.claimed = [...g.claimed, a.id];
        grant(lt(a.names), a.reward, a.tokens ?? 0);
        progressed = true;
      }
    }
    const todays = dailyTasks(g.daily.date);
    for (const task of todays) {
      if (dailyProgress(g, task) >= task.target && !g.daily.claimed.includes(task.id)) {
        g.daily.claimed = [...g.daily.claimed, task.id];
        g.tasksClaimedTotal += 1;
        grant(lt(task.names).replace("{n}", fmt(task.target)), dailyReward(g, task));
        progressed = true;
        if (todays.every((x) => g.daily.claimed.includes(x.id))) {
          grant(S().dailyTitle, 0, 0, 1);
        }
      }
    }
    ensureRepDay(g);
    for (const q of reviewDailyQuests(g.rep.daily.date)) {
      const [cur, target] = q.progress(g);
      if (cur >= target && !g.rep.daily.claimed.includes(q.id)) {
        g.rep.daily.claimed = [...g.rep.daily.claimed, q.id];
        grant(lt(q.names), reviewQuestReward(g, q), q.tokens);
        progressed = true;
      }
    }
    for (const q of REVIEW_STANDING_QUESTS) {
      const [cur, target] = q.progress(g);
      if (cur >= target && !g.rep.questClaimed.includes(q.id)) {
        g.rep.questClaimed = [...g.rep.questClaimed, q.id];
        grant(lt(q.names), reviewQuestReward(g, q), q.tokens);
        progressed = true;
      }
    }
    if (g.giftDate !== todayKey()) {
      g.giftDate = todayKey();
      grant(S().giftTitle, giftAmount(g));
      progressed = true;
    }
    if (!g.starterClaimed) {
      g.starterClaimed = true;
      grant(S().starterPack, giftAmount(g) * 4, 0, 2);
      progressed = true;
    }
    if (Date.now() < g.monthCardUntilTs && g.monthClaimedDate !== todayKey()) {
      g.monthClaimedDate = todayKey();
      grant(S().monthCard, giftAmount(g));
      progressed = true;
    }
    const guide = guideClaimable(g);
    if (guide) {
      g.guide.claimed = [...g.guide.claimed, guide.id];
      grant(`${S().guideTitle}・${guide.label()}`, guideRewardCoins(g, guide));
      progressed = true;
    }
    if (!progressed) break;
  }
  return { lines, coins, tokens, tickets, count: lines.length };
}

/* ---------- 批量操作預覽：按下前先算總價/可做次數/差額 ---------- */
type BatchKind = "add" | "merge" | "upgrade";
interface BatchPlan {
  kind: BatchKind;
  count: number; // 實際可執行次數（受空間/材料/金幣限制）
  wanted: number; // 想做的次數
  totalCost: number; // 可執行部分的總價
  fullCost: number; // 做滿 wanted 的總價（材料不足時 = totalCost）
  shortBy: number; // 金幣差額（0 = 夠）
  preview: string;
  large: boolean; // 是否需要二次確認
}
function batchPlan(g: Game, kind: BatchKind): BatchPlan {
  const wanted = CONFIG.batchSize;
  let count = 0;
  let totalCost = 0;
  let fullCost = 0;
  let preview = "";
  if (kind === "add") {
    const space = Math.max(0, beltCap(g) - g.sushi.length);
    const tryN = Math.min(wanted, space);
    const perPlate = addCost(g); // 基礎菜食材費（出餐只出基礎菜）
    let spent = 0;
    for (let i = 0; i < tryN; i++) {
      fullCost += perPlate;
      if (spent + perPlate <= g.coins) {
        spent += perPlate;
        count = i + 1;
        totalCost = spent;
      }
    }
    preview = S().batchPreviewAdd(g.sushi.length, count);
  } else if (kind === "merge") {
    /* 模擬連續拼最低級一對（與拼盤按鈕一致，只合壽司），不含暴擊跳級 */
    const counts: Record<number, number> = {};
    for (const s of g.sushi) {
      if (s.golden || s.kind) continue; // 舊飲料小菜不合成
      counts[s.tier] = (counts[s.tier] ?? 0) + 1;
    }
    const waiting = waitingTiers(g);
    let spent = 0;
    for (let i = 0; i < wanted; i++) {
      let tier = 0;
      for (let t = 1; t < MAX_TIER; t++) {
        if (t + 1 > menuCapTier(g)) continue; // 批量預覽同樣夾菜單上限，可經未上架中間等級
        if (!isUnlocked(g, "sushi", t + 1)) continue;
        if ((counts[t] ?? 0) >= (waiting.has(t) ? 3 : 2)) { tier = t; break; }
      }
      let cost = 0;
      if (tier) {
        cost = mergeCost(tier);
        counts[tier] = (counts[tier] ?? 0) - 2;
        counts[tier + 1] = (counts[tier + 1] ?? 0) + 1;
      } else {
        break; // 沒有可合的壽司就停（飲料小菜不合成）
      }
      fullCost += cost;
      if (spent + cost <= g.coins) {
        spent += cost;
        count = i + 1;
        totalCost = spent;
      }
    }
    preview = S().batchPreviewMerge(count);
  } else {
    const gate = g.gates.length
      ? [...g.gates].sort((a, b) => upgradeCost(g, a) - upgradeCost(g, b))[0]
      : undefined;
    if (gate) {
      let spent = 0;
      for (let i = 0; i < wanted && gate.level + i < GATE_MAX_LV; i++) {
        const cost = upgradeCost(g, { ...gate, level: gate.level + i });
        fullCost += cost;
        if (spent + cost <= g.coins) {
          spent += cost;
          count = i + 1;
          totalCost = spent;
        }
      }
      preview = S().batchPreviewUpgrade(gateName(gate.type), gate.level, gate.level + count);
    }
  }
  const shortBy = Math.max(0, Math.ceil(fullCost - g.coins));
  return {
    kind,
    count,
    wanted,
    totalCost,
    fullCost,
    shortBy: count < wanted && fullCost > totalCost ? shortBy : 0,
    preview,
    large: totalCost > CONFIG.batchConfirmCoins || totalCost > g.coins * 0.5,
  };
}

/* ============================== 壽司與客人造型 (SVG) ============================== */

/* 俯視盤面 + 原創擬人臉：每級一種盤色（迴轉壽司店用盤子分價），
   飯糰斜放、料覆在上面，臉畫在料的正面中央，表情隨等級變化，
   跟側面卡通壽司的常見畫法不同。 */
const PLATE_COLORS = [
  "#e8e2d4", "#b9c8a8", "#7fb3d5", "#5b7fb8", "#8e6cc8",
  "#e08a3c", "#d96a8a", "#3f7d6b", "#c9a227", "#f2e3c9",
  "#7a8b6f", "#2b2b3a", "#6e3b2a", "#24365e", "#33508c",
  "#b23c1a", "#e8dcc0", "#17171f", "#8a4430", "#1e7d6f",
];
const PLATE_DARK = [
  "#c9bfa6", "#93a97e", "#5d93ba", "#40619a", "#6d4da8",
  "#bd6a24", "#b44a6c", "#2c5f4f", "#9c7c14", "#d9bd8f",
  "#5a6b50", "#17171f", "#4a281a", "#16233f", "#24365e",
  "#7d2a10", "#c9bfa6", "#0d0d14", "#5d2c1c", "#14524a",
];

/* 擬人臉：眼睛三種輪替（彎彎笑眼 / 圓眼 / 眨眼），嘴巴與腮紅隨等級變化 */
function SushiFace({ tier }: { tier: number }) {
  const ink = "#4a2c1a";
  const eyeStyle = tier % 3;
  return (
    <g>
      {/* 腮紅 */}
      <ellipse cx="-1.95" cy="0.55" rx="0.62" ry="0.38" fill="#ff9db0" opacity="0.75" />
      <ellipse cx="1.95" cy="0.55" rx="0.62" ry="0.38" fill="#ff9db0" opacity="0.75" />
      {eyeStyle === 0 ? (
        <g stroke={ink} strokeWidth="0.34" fill="none" strokeLinecap="round">
          <path d="M-1.55,-0.35 Q-1.1,-0.85 -0.65,-0.35" />
          <path d="M0.65,-0.35 Q1.1,-0.85 1.55,-0.35" />
        </g>
      ) : eyeStyle === 1 ? (
        <g>
          <circle cx="-1.1" cy="-0.45" r="0.34" fill={ink} />
          <circle cx="1.1" cy="-0.45" r="0.34" fill={ink} />
          <circle cx="-0.98" cy="-0.58" r="0.12" fill="#fff" />
          <circle cx="1.22" cy="-0.58" r="0.12" fill="#fff" />
        </g>
      ) : (
        <g>
          <circle cx="-1.1" cy="-0.45" r="0.34" fill={ink} />
          <circle cx="-0.98" cy="-0.58" r="0.12" fill="#fff" />
          <path d="M0.65,-0.45 Q1.1,-0.15 1.55,-0.45" stroke={ink} strokeWidth="0.34" fill="none" strokeLinecap="round" />
        </g>
      )}
      {tier >= 7 ? (
        <ellipse cx="0" cy="0.55" rx="0.42" ry="0.5" fill="#a34a3a" />
      ) : tier % 2 === 0 ? (
        <path d="M-0.45,0.35 Q0,0.95 0.45,0.35 Q0,0.6 -0.45,0.35 Z" fill="#a34a3a" />
      ) : (
        <path d="M-0.5,0.3 Q0,0.85 0.5,0.3" stroke={ink} strokeWidth="0.32" fill="none" strokeLinecap="round" />
      )}
    </g>
  );
}

/* 生成外觀配件：本地座標以 (0,0) 為中心、寬約 6 單位，
   老闆／壽司／客人共用同一套配件，靠外層 transform 放位置與大小 */
function AccessoryShape({
  id, palette,
}: {
  id: AccessoryId; palette: LookPalette;
}) {
  const main = palette.accent;
  const sub = palette.secondary;
  const dark = palette.dark;
  switch (id) {
    case "catears":
      return (
        <g>
          <path d="M-2.9,1.2 L-3.4,-1.9 L-0.9,-0.4 Z" fill={palette.primary} stroke={dark} strokeWidth="0.3" strokeLinejoin="round" />
          <path d="M2.9,1.2 L3.4,-1.9 L0.9,-0.4 Z" fill={palette.primary} stroke={dark} strokeWidth="0.3" strokeLinejoin="round" />
          <path d="M-2.75,0.35 L-3,-1.15 L-1.75,-0.45 Z" fill={palette.light} />
          <path d="M2.75,0.35 L3,-1.15 L1.75,-0.45 Z" fill={palette.light} />
        </g>
      );
    case "crown":
      return (
        <g>
          <path d="M-2.4,1.3 L-2.4,-1.1 L-1.2,0.15 L0,-1.55 L1.2,0.15 L2.4,-1.1 L2.4,1.3 Z"
            fill="#f6c453" stroke="#c98a1b" strokeWidth="0.32" strokeLinejoin="round" />
          <rect x="-2.4" y="0.75" width="4.8" height="0.55" fill="#e8a91c" />
          <circle cx="-1.2" cy="0.15" r="0.38" fill={main} />
          <circle cx="0" cy="-0.2" r="0.44" fill={sub} />
          <circle cx="1.2" cy="0.15" r="0.38" fill={main} />
        </g>
      );
    case "bow":
      return (
        <g>
          <ellipse cx="-1.45" cy="0" rx="1.55" ry="0.9" fill={palette.primary} stroke={dark} strokeWidth="0.3" transform="rotate(-22 -1.45 0)" />
          <ellipse cx="1.45" cy="0" rx="1.55" ry="0.9" fill={palette.primary} stroke={dark} strokeWidth="0.3" transform="rotate(22 1.45 0)" />
          <path d="M-0.55,0.75 L-1.15,2.1 L-0.15,1.95 L0.15,2.2 L0.55,0.75 Z" fill={sub} stroke={dark} strokeWidth="0.24" strokeLinejoin="round" />
          <circle cx="0" cy="0" r="0.62" fill={main} stroke={dark} strokeWidth="0.26" />
          <circle cx="-0.2" cy="-0.2" r="0.2" fill={palette.light} />
        </g>
      );
    case "glasses":
      return (
        <g fill="rgba(170,215,255,0.22)" stroke={dark} strokeWidth="0.36">
          <circle cx="-1.45" cy="0" r="1.3" />
          <circle cx="1.45" cy="0" r="1.3" />
          <path d="M-0.15,-0.25 Q0,-0.5 0.15,-0.25 M-2.75,-0.25 L-3.7,-0.7 M2.75,-0.25 L3.7,-0.7" fill="none" strokeLinecap="round" />
        </g>
      );
    case "party":
      return (
        <g>
          <path d="M-1.8,1.6 L0,-2.5 L1.8,1.6 Q0,2.35 -1.8,1.6 Z" fill={palette.primary} stroke={dark} strokeWidth="0.3" strokeLinejoin="round" />
          <path d="M-1.15,0.1 Q0,0.65 1.15,0.1 M-0.6,-1.2 Q0,-0.8 0.6,-1.2" stroke={main} strokeWidth="0.45" fill="none" strokeLinecap="round" />
          <circle cx="0" cy="-2.7" r="0.62" fill={main} stroke={dark} strokeWidth="0.24" />
        </g>
      );
    case "flower":
      return (
        <g>
          {[0, 72, 144, 216, 288].map((deg) => (
            <circle
              key={deg}
              cx={Math.cos((deg * Math.PI) / 180) * 1.05}
              cy={Math.sin((deg * Math.PI) / 180) * 1.05}
              r="0.92"
              fill={sub}
              stroke={dark}
              strokeWidth="0.22"
            />
          ))}
          <circle cx="0" cy="0" r="0.72" fill="#f6c453" stroke="#c98a1b" strokeWidth="0.24" />
        </g>
      );
    case "bell":
      return (
        <g>
          <path d="M-2.3,-0.9 Q0,0.35 2.3,-0.9 L2.3,-0.15 Q0,1.05 -2.3,-0.15 Z" fill={main} stroke={dark} strokeWidth="0.26" strokeLinejoin="round" />
          <circle cx="0" cy="1.15" r="1.05" fill="#f6c453" stroke="#c98a1b" strokeWidth="0.3" />
          <path d="M-0.8,1.45 Q0,1.8 0.8,1.45" stroke="#c98a1b" strokeWidth="0.3" fill="none" />
          <circle cx="-0.35" cy="0.8" r="0.28" fill="#fff3d0" />
        </g>
      );
    case "scarf":
      return (
        <g>
          <path d="M-2.6,-0.7 Q0,0.9 2.6,-0.7 L2.35,0.75 Q0,2.2 -2.35,0.75 Z" fill={palette.primary} stroke={dark} strokeWidth="0.3" strokeLinejoin="round" />
          <path d="M1.35,0.9 L2.25,0.55 L2.6,3 L1.7,3.15 Z" fill={sub} stroke={dark} strokeWidth="0.24" strokeLinejoin="round" />
          <path d="M-2.6,-0.05 Q0,1.45 2.6,-0.05" stroke={palette.light} strokeWidth="0.36" fill="none" />
        </g>
      );
    case "star":
      return (
        <path
          d="M0,-2.3 L0.68,-0.72 L2.35,-0.6 L1.08,0.5 L1.45,2.15 L0,1.25 L-1.45,2.15 L-1.08,0.5 L-2.35,-0.6 L-0.68,-0.72 Z"
          fill="#f6c453" stroke="#c98a1b" strokeWidth="0.3" strokeLinejoin="round"
        />
      );
    case "moon":
      return (
        <g>
          <path d="M1.7,-2.1 A2.45,2.45 0 1 0 1.7,2.1 A1.95,1.95 0 1 1 1.7,-2.1 Z"
            fill="#f6c453" stroke="#c98a1b" strokeWidth="0.3" strokeLinejoin="round" />
          <path d="M2.15,-1.5 l0.28,0.62 0.62,0.28 -0.62,0.28 -0.28,0.62 -0.28,-0.62 -0.62,-0.28 0.62,-0.28 Z" fill={main} />
        </g>
      );
    case "heart":
      return (
        <path
          d="M0,2.1 C-2.6,0.4 -3.1,-0.9 -2.15,-1.85 C-1.35,-2.65 -0.3,-2.2 0,-1.35 C0.3,-2.2 1.35,-2.65 2.15,-1.85 C3.1,-0.9 2.6,0.4 0,2.1 Z"
          fill={main} stroke={dark} strokeWidth="0.3" strokeLinejoin="round"
        />
      );
    case "leaf":
      return (
        <g>
          <path d="M-1.9,1.7 Q-2.1,-1.6 2,-2.1 Q2.15,1.5 -1.9,1.7 Z"
            fill={palette.primary} stroke={dark} strokeWidth="0.3" strokeLinejoin="round" />
          <path d="M-1.7,1.55 Q0,-0.2 1.85,-1.95" stroke={palette.light} strokeWidth="0.34" fill="none" strokeLinecap="round" />
          <path d="M-1.9,1.7 Q-2.5,2.5 -3.1,2.9" stroke={dark} strokeWidth="0.34" fill="none" strokeLinecap="round" />
        </g>
      );
  }
}

/* 生成外觀圖案：一排小圖騰（圓點／條紋／波浪／星星／花瓣／愛心／格紋） */
function PatternMotifs({
  pattern, color, count = 5, spacing = 2.1, size = 0.62,
}: {
  pattern: PatternId; color: string; count?: number; spacing?: number; size?: number;
}) {
  const xs = Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * spacing);
  return (
    <g fill={color}>
      {xs.map((x, i) => {
        if (pattern === "dots") return <circle key={i} cx={x} cy="0" r={size * 0.72} />;
        if (pattern === "stripes")
          return <rect key={i} x={x - size * 0.32} y={-size * 1.15} width={size * 0.64} height={size * 2.3} rx={size * 0.3} />;
        if (pattern === "checks")
          return (
            <g key={i}>
              <rect x={x - size * 0.8} y={-size * 0.8} width={size * 1.6} height={size * 1.6} rx={size * 0.25} opacity="0.55" />
              <rect x={x - size * 0.8} y={-size * 0.22} width={size * 1.6} height={size * 0.44} />
            </g>
          );
        if (pattern === "waves")
          return (
            <path
              key={i}
              d={`M${x - size},${size * 0.5} A${size},${size} 0 0 1 ${x + size},${size * 0.5}`}
              fill="none" stroke={color} strokeWidth={size * 0.42} strokeLinecap="round"
            />
          );
        if (pattern === "stars")
          return (
            <path
              key={i}
              d={`M${x},${-size} L${x + size * 0.3},${-size * 0.3} L${x + size},${-size * 0.22} L${x + size * 0.45},${size * 0.28} L${x + size * 0.62},${size} L${x},${size * 0.55} L${x - size * 0.62},${size} L${x - size * 0.45},${size * 0.28} L${x - size},${-size * 0.22} L${x - size * 0.3},${-size * 0.3} Z`}
            />
          );
        if (pattern === "hearts")
          return (
            <path
              key={i}
              d={`M${x},${size * 0.95} C${x - size * 1.2},${size * 0.1} ${x - size * 1.35},${-size * 0.55} ${x - size * 0.8},${-size * 0.9} C${x - size * 0.4},${-size * 1.15} ${x - size * 0.1},${-size * 0.85} ${x},${-size * 0.5} C${x + size * 0.1},${-size * 0.85} ${x + size * 0.4},${-size * 1.15} ${x + size * 0.8},${-size * 0.9} C${x + size * 1.35},${-size * 0.55} ${x + size * 1.2},${size * 0.1} ${x},${size * 0.95} Z`}
            />
          );
        // petals
        return (
          <ellipse
            key={i} cx={x} cy="0" rx={size * 0.62} ry={size * 1.05}
            transform={`rotate(${i % 2 === 0 ? -24 : 24} ${x} 0)`}
          />
        );
      })}
    </g>
  );
}


/* 飲料杯 / 小菜盤造型（俯視小盤 + 杯/碗，跟壽司同一套擬人臉語言） */
function DishShape({
  kind, lv, scale = 1, dull = 0,
}: {
  kind: "drink" | "side"; lv: number; scale?: number; dull?: number;
}) {
  const def = dishDef(kind, lv);
  const sc = scale * (1 + Math.min(lv - 1, 11) * 0.035);
  return (
    <g transform={`scale(${sc})`} opacity={1 - dull * 0.45}>
      <ellipse cx="0" cy="0.55" rx="5.05" ry="4.85" fill="rgba(0,0,0,0.38)" />
      <circle cx="0" cy="0" r="5" fill={kind === "drink" ? "#b8d4e8" : "#e8cfa8"} />
      <circle cx="0" cy="-0.18" r="4.92" fill={kind === "drink" ? "#dff0fa" : "#f7e8cc"} />
      <circle cx="0" cy="-0.18" r="4.35" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.5" strokeDasharray="0.1 1.15" strokeLinecap="round" />
      {kind === "drink" ? (
        <g>
          {/* 杯身 + 飲料 + 杯蓋 + 吸管 */}
          <path d="M-2.5,-2.6 L2.5,-2.6 L1.9,3.1 L-1.9,3.1 Z" fill="rgba(255,255,255,0.75)" stroke="rgba(13,21,38,0.25)" strokeWidth="0.3" />
          <path d="M-2.28,-1.5 L2.28,-1.5 L1.9,3.1 L-1.9,3.1 Z" fill={def.color} />
          <ellipse cx="0" cy="-1.5" rx="2.28" ry="0.55" fill={def.accent} opacity="0.55" />
          <rect x="-2.7" y="-3.3" width="5.4" height="0.95" rx="0.45" fill="#f2ead9" stroke="rgba(13,21,38,0.25)" strokeWidth="0.3" />
          <path d="M1.1,-4.9 L0.55,-3.1" stroke={def.accent} strokeWidth="0.85" strokeLinecap="round" />
          {lv >= 8 && <circle cx="-1.5" cy="-2.9" r="0.85" fill="#ffd93c" stroke="#e8a81c" strokeWidth="0.28" />}
          {lv >= 11 && (
            <g fill="#f6c453">
              <path d="M-1.8,0.4 l0.7,0.25 -0.3,0.55 -0.65,-0.2 Z" />
              <path d="M0.9,1.5 l0.7,0.25 -0.3,0.55 -0.65,-0.2 Z" />
            </g>
          )}
          <ellipse cx="-1.55" cy="0.9" rx="0.5" ry="0.3" fill="#ff9db0" opacity="0.8" />
          <ellipse cx="1.55" cy="0.9" rx="0.5" ry="0.3" fill="#ff9db0" opacity="0.8" />
          <circle cx="-0.85" cy="0.35" r="0.34" fill="#24365e" />
          <circle cx="0.85" cy="0.35" r="0.34" fill="#24365e" />
          <path d="M-0.5,1.25 Q0,1.7 0.5,1.25" stroke="#24365e" strokeWidth="0.32" fill="none" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          {/* 小碗/小盤 + 菜餚隆起 + 蒸氣 */}
          <ellipse cx="0" cy="1.15" rx="3.5" ry="2.5" fill={def.accent} />
          <ellipse cx="0" cy="0.75" rx="3.5" ry="2.5" fill="#f2ead9" />
          <ellipse cx="0" cy="0.55" rx="3.05" ry="2.05" fill={def.color} />
          <ellipse cx="-1.1" cy="0" rx="1.15" ry="0.62" fill="rgba(255,255,255,0.5)" transform="rotate(-16 -1.1 0)" />
          {[-1.7, 0, 1.7].map((dx, i) => (
            <circle key={dx} cx={dx} cy={0.95 + (i % 2) * 0.45} r="0.52" fill={i === 1 ? "#ff9d7a" : def.accent} opacity="0.9" />
          ))}
          {lv >= 11 && (
            <g fill="#f6c453">
              <path d="M-2.1,-0.7 l0.7,0.25 -0.3,0.55 -0.65,-0.2 Z" />
              <path d="M1.4,-0.9 l0.7,0.25 -0.3,0.55 -0.65,-0.2 Z" />
            </g>
          )}
          <path d="M-1.2,-2.2 Q-1.8,-3.4 -1.1,-4.4 M1.2,-2.2 Q0.6,-3.4 1.3,-4.4"
            fill="none" stroke="rgba(242,234,217,0.85)" strokeWidth="0.5" strokeLinecap="round" />
          <ellipse cx="-1.9" cy="1.9" rx="0.5" ry="0.3" fill="#ff9db0" opacity="0.8" />
          <ellipse cx="1.9" cy="1.9" rx="0.5" ry="0.3" fill="#ff9db0" opacity="0.8" />
          <circle cx="-0.85" cy="1.55" r="0.32" fill="#24365e" />
          <circle cx="0.85" cy="1.55" r="0.32" fill="#24365e" />
        </g>
      )}
    </g>
  );
}

function SushiShape({
  tier, scale = 1, dull = 0, skin, plateSkin, golden = false, gen,
}: {
  tier: number; scale?: number; dull?: number; skin?: string; plateSkin?: string;
  golden?: boolean;
  gen?: GeneratedLook | null; // undefined = 用裝備中的生成外觀，null = 不用
}) {
  const def = tierDef(tier);
  const sushiSkin = skin ?? SUSHI_SKIN;
  const plateId = plateSkin ?? PLATE_SKIN;
  const genLook = gen === undefined ? (GEN_LOOKS.sushi ?? null) : gen;
  const plate = golden
    ? "#f6c453"
    : genLook ? genLook.palette.primary
    : plateId === "plate-sakura" ? "#f2c4ce"
    : plateId === "plate-gold" ? "#e8c85a"
    : PLATE_COLORS[(Math.max(1, tier) - 1) % PLATE_COLORS.length] ?? "#e8e2d4";
  const plateDark = golden
    ? "#b97f14"
    : genLook ? genLook.palette.dark
    : plateId === "plate-sakura" ? "#d99aab"
    : plateId === "plate-gold" ? "#b8912a"
    : PLATE_DARK[(Math.max(1, tier) - 1) % PLATE_DARK.length] ?? "#c9bfa6";
  const sc = scale * (1 + Math.min(tier - 1, 19) * 0.03 + Math.max(0, tier - 20) * 0.002);
  const clipId = `sushi-clip-${tier}`;
  return (
    <g transform={`scale(${sc})`} opacity={1 - dull * 0.45}>
      <defs>
        <clipPath id={clipId}>
          <rect x="-3.35" y="-1.8" width="6.7" height="3.3" rx="1.65" />
        </clipPath>
      </defs>
      {/* 21 級以上：光暈/光環/星芒隨等級增強 */}
      {tier >= 21 && <circle cx="0" cy="0" r="5.7" fill={def.accent} opacity={0.14 + Math.min(0.2, (tier - 20) / 400)} />}
      {tier >= 41 && <circle cx="0" cy="0" r="5.45" fill="none" stroke={def.accent} strokeWidth="0.32" opacity="0.8" />}
      {tier >= 61 && <ellipse cx="0" cy="-4.6" rx="2.6" ry="0.8" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="0.3" transform="rotate(-14)" />}
      {tier >= 81 && <path d="M-2,-4.2 L-1.2,-5.9 L0,-4.5 L1.2,-5.9 L2,-4.2 Z" fill="#ffd700" stroke="#c98a1b" strokeWidth="0.18" />}
      {/* 盤子（俯視）：影子、盤緣、點紋、內圈、光澤 */}
      <ellipse cx="0" cy="0.55" rx="5.05" ry="4.85" fill="rgba(0,0,0,0.38)" />
      <circle cx="0" cy="0" r="5" fill={plateDark} />
      <circle cx="0" cy="-0.18" r="4.92" fill={plate} />
      <circle cx="0" cy="-0.18" r="4.35" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.5" strokeDasharray="0.1 1.15" strokeLinecap="round" />
      {genLook && !golden && (
        <g transform="translate(0 4.15)">
          <PatternMotifs pattern={genLook.pattern} color={genLook.palette.light} count={5} spacing={1.55} size={0.42} />
        </g>
      )}
      <circle cx="0" cy="-0.18" r="3.6" fill="#f9f3e3" />
      <circle cx="0" cy="-0.18" r="3.6" fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="0.35" />
      <ellipse cx="-2.2" cy="-3.1" rx="1.7" ry="0.55" fill="rgba(255,255,255,0.5)" transform="rotate(-28 -2.2 -3.1)" />
      {/* 小手（擬人） */}
      <ellipse cx="-3.85" cy="1.15" rx="0.85" ry="0.5" fill="#fff6e8" stroke="#e3d9c2" strokeWidth="0.25" transform="rotate(32 -3.85 1.15)" />
      <ellipse cx="3.85" cy="1.15" rx="0.85" ry="0.5" fill="#fff6e8" stroke="#e3d9c2" strokeWidth="0.25" transform="rotate(-32 3.85 1.15)" />
      {/* 飯糰 + 料，斜放 */}
      <g transform="rotate(-14)">
        <rect x="-3.15" y="-1.35" width="6.3" height="3.15" rx="1.55" fill="#fffdf6" stroke="#e3d9c2" strokeWidth="0.3" />
        {/* 米粒紋 */}
        <g fill="#efe4cb">
          <ellipse cx="-2.5" cy="1.25" rx="0.42" ry="0.2" />
          <ellipse cx="-0.9" cy="1.45" rx="0.42" ry="0.2" />
          <ellipse cx="0.8" cy="1.4" rx="0.42" ry="0.2" />
          <ellipse cx="2.4" cy="1.2" rx="0.42" ry="0.2" />
        </g>
        {tier === 6 ? (
          <g>
            <rect x="-3.15" y="-1.7" width="6.3" height="3.2" rx="1.55" fill="#2f4f3e" />
            <rect x="-3.15" y="0.55" width="6.3" height="0.95" fill="#24402f" opacity="0.65" />
            {[-2.15, -0.72, 0.72, 2.15].map((x) => (
              <g key={x}>
                <circle cx={x} cy={-0.85} r="0.92" fill={def.topping} stroke={def.topping2} strokeWidth="0.3" />
                <circle cx={x - 0.3} cy={-1.15} r="0.28" fill="rgba(255,255,255,0.75)" />
              </g>
            ))}
            {[-1.45, 0, 1.45].map((x) => (
              <g key={x}>
                <circle cx={x} cy={0.45} r="0.86" fill={def.topping} stroke={def.topping2} strokeWidth="0.3" />
                <circle cx={x - 0.28} cy={0.18} r="0.25" fill="rgba(255,255,255,0.75)" />
              </g>
            ))}
          </g>
        ) : tier === 8 ? (
          <g>
            <rect x="-3.15" y="-1.7" width="6.3" height="3.2" rx="1.55" fill={def.accent} />
            <path d="M-2.75,0.75 Q-1.95,-1.85 -0.75,0.05 Q0.25,-2.1 1.3,-0.05 Q2.2,-1.6 2.75,0.75 Q0,1.6 -2.75,0.75 Z" fill={def.topping} />
            <path d="M-2.75,0.75 Q0,1.6 2.75,0.75 Q0,1.15 -2.75,0.75 Z" fill={def.topping2} opacity="0.55" />
            <ellipse cx="-1.3" cy="-0.9" rx="0.85" ry="0.32" fill="rgba(255,255,255,0.55)" transform="rotate(-18 -1.3 -0.9)" />
          </g>
        ) : (
          <g>
            <g clipPath={`url(#${clipId})`}>
              <rect x="-3.35" y="-1.8" width="6.7" height="3.3" fill={def.topping} />
              <rect x="-3.35" y="0.45" width="6.7" height="1.05" fill={def.topping2} opacity="0.6" />
              {(tier === 3 || tier === 4 || tier === 9 || tier === 12) &&
                [-2.5, -0.85, 0.85, 2.5].map((x) => (
                  <path key={x} d={`M${x},-1.9 Q${x + 0.95},-0.15 ${x},1.6`} stroke={def.accent} strokeWidth="0.62" fill="none" strokeLinecap="round" opacity="0.85" />
                ))}
              {tier === 5 &&
                [-1.05, 0.05, 1.1].map((y) => (
                  <path key={y} d={`M-3.2,${y} Q-1.2,${y - 0.55} 0.9,${y} Q2.2,${y + 0.4} 3.2,${y}`} stroke={def.accent} strokeWidth="0.5" fill="none" strokeLinecap="round" opacity="0.8" />
                ))}
              {tier === 1 &&
                [-0.95, 0.55].map((y) => (
                  <path key={y} d={`M-3.2,${y} Q0,${y + 0.4} 3.2,${y}`} stroke={def.topping2} strokeWidth="0.45" fill="none" opacity="0.7" />
                ))}
              {tier === 7 &&
                [-2.2, -0.4, 1.4].map((x) => (
                  <path key={x} d={`M${x},-1.8 Q${x + 0.7},0 ${x},1.5`} stroke={def.accent} strokeWidth="0.55" fill="none" strokeLinecap="round" opacity="0.75" />
                ))}
              <ellipse cx="-1.55" cy="-1.05" rx="1.5" ry="0.45" fill="rgba(255,255,255,0.5)" transform="rotate(-14 -1.55 -1.05)" />
            </g>
            <rect x="-3.35" y="-1.8" width="6.7" height="3.3" rx="1.65" fill="none" stroke="rgba(0,0,0,0.12)" strokeWidth="0.3" />
            {tier === 1 && <rect x="-0.52" y="-1.8" width="1.04" height="3.3" fill={def.accent} opacity="0.92" />}
            {tier === 2 && (
              <g>
                <ellipse cx="0" cy="-0.15" rx="1.65" ry="1.1" fill="#fff3dd" />
                <ellipse cx="-0.45" cy="-0.5" rx="0.7" ry="0.35" fill="rgba(255,255,255,0.8)" />
              </g>
            )}
            {tier === 7 && (
              <path d="M2.75,-1.55 Q4.75,-2.85 4.7,-0.55 Q3.6,-0.7 2.95,0.15 Z" fill={def.accent} stroke={def.topping2} strokeWidth="0.25" />
            )}
            {tier === 10 && (
              <g>
                {/* 干貝：圓潤貝柱 + 橘色貝唇 */}
                <ellipse cx="0" cy="-0.15" rx="2.15" ry="1.45" fill="#fffaf0" stroke={def.topping2} strokeWidth="0.3" />
                <path d="M-2.15,-0.15 Q-2.9,0.9 -1.2,1.25 Q-2.2,0.35 -1.7,-0.75 Z" fill={def.accent} />
                <ellipse cx="-0.7" cy="-0.75" rx="0.85" ry="0.32" fill="rgba(255,255,255,0.9)" transform="rotate(-16 -0.7 -0.75)" />
              </g>
            )}
            {tier === 11 && (
              <g fill="none" stroke={def.accent} strokeWidth="0.42" strokeLinecap="round" opacity="0.85">
                {/* 鮑魚：殼紋弧線 */}
                <path d="M-2.9,0.9 Q-1.6,-1.5 0.2,-1.55" />
                <path d="M-1.9,1.25 Q-0.9,-0.9 1.1,-1.15" />
                <path d="M-0.8,1.45 Q0.1,-0.35 2.1,-0.7" />
                <path d="M0.4,1.5 Q1.1,0.25 2.9,-0.15" />
              </g>
            )}
            {tier === 12 && (
              <g fill="#f6c453" stroke="#c98a1b" strokeWidth="0.16">
                {/* 金箔大腹：金箔碎片 */}
                <path d="M-2.7,-1.35 l0.85,0.3 -0.35,0.7 -0.8,-0.25 Z" />
                <path d="M1.55,-1.5 l0.9,0.35 -0.4,0.75 -0.85,-0.3 Z" />
                <path d="M-0.35,0.95 l0.8,0.28 -0.32,0.66 -0.75,-0.22 Z" />
                <path d="M2.45,0.55 l0.7,0.25 -0.28,0.58 -0.66,-0.2 Z" />
              </g>
            )}
          </g>
        )}
        {/* 擬人臉（玉子燒的海苔帶在臉後方，臉仍置中） */}
        <SushiFace tier={tier} />
        {/* 壽司風格配件（商城） */}
        {sushiSkin === "sushi-bow" && (
          <g transform="translate(2,-2.45) rotate(16)">
            <ellipse cx="-0.95" cy="0" rx="1" ry="0.58" fill="#f28bb4" stroke="#d96a8a" strokeWidth="0.28" transform="rotate(-24 -0.95 0)" />
            <ellipse cx="0.95" cy="0" rx="1" ry="0.58" fill="#f28bb4" stroke="#d96a8a" strokeWidth="0.28" transform="rotate(24 0.95 0)" />
            <circle cx="0" cy="0" r="0.45" fill="#d96a8a" />
            <circle cx="-0.14" cy="-0.14" r="0.14" fill="#ffd9e6" />
          </g>
        )}
        {sushiSkin === "sushi-neko" && (
          <g>
            <path d="M-3.15,-1.35 L-3.6,-3.5 L-1.35,-2.45 Z" fill="#f4a259" stroke="#d97f36" strokeWidth="0.3" strokeLinejoin="round" />
            <path d="M3.15,-1.35 L3.6,-3.5 L1.35,-2.45 Z" fill="#f4a259" stroke="#d97f36" strokeWidth="0.3" strokeLinejoin="round" />
            <path d="M-3.05,-2.05 L-3.3,-3.05 L-2.05,-2.45 Z" fill="#ffd9ae" />
            <path d="M3.05,-2.05 L3.3,-3.05 L2.05,-2.45 Z" fill="#ffd9ae" />
          </g>
        )}
        {sushiSkin === "sushi-crown" && (
          <g transform="translate(0,-2.75) rotate(-6)">
            <path d="M-1.75,0.75 L-1.75,-0.75 L-0.88,0.12 L0,-1.05 L0.88,0.12 L1.75,-0.75 L1.75,0.75 Z"
              fill="#f6c453" stroke="#c98a1b" strokeWidth="0.3" strokeLinejoin="round" />
            <rect x="-1.75" y="0.42" width="3.5" height="0.42" fill="#e8a91c" />
            <circle cx="-0.88" cy="0.05" r="0.3" fill="#e4572e" />
            <circle cx="0" cy="-0.18" r="0.34" fill="#2fae9c" />
            <circle cx="0.88" cy="0.05" r="0.3" fill="#d96a8a" />
          </g>
        )}
        {genLook && (
          <g
            transform={
              genLook.accessory === "glasses"
                ? "translate(0 -0.45) scale(0.72)"
                : genLook.accessory === "bell" || genLook.accessory === "scarf"
                  ? "translate(0 2.15) scale(0.8)"
                  : "translate(0 -3.05) scale(0.82)"
            }
          >
            {(genLook.accessories ?? [genLook.accessory]).map((accId, ai) => (<g key={accId} transform={`translate(${ai * 3.2 - ((genLook.accessories?.length ?? 1) - 1) * 1.6} ${-ai * 1.4})`}><AccessoryShape id={accId} palette={genLook.palette} /></g>))}{genLook.glow && (<g fill="#fff3bf"><path d="M-7,-7 l0.8,1.8 1.8,0.8 -1.8,0.8 -0.8,1.8 -0.8,-1.8 -1.8,-0.8 1.8,-0.8 Z" /><path d="M6.5,-5.5 l0.7,1.5 1.5,0.7 -1.5,0.7 -0.7,1.5 -0.7,-1.5 -1.5,-0.7 1.5,-0.7 Z" /><circle cx="0" cy="0" r="9.5" fill="rgba(255,209,102,0.14)" /></g>)}
          </g>
        )}
      </g>
      {/* 山葵與薑片小點綴 */}
      <circle cx="3.45" cy="3.05" r="0.78" fill="#7fae4c" />
      <circle cx="3.22" cy="2.85" r="0.3" fill="#a8cc7a" />
      <ellipse cx="-3.55" cy="2.95" rx="1" ry="0.62" fill="#f2c4ce" transform="rotate(-24 -3.55 2.95)" />
      <ellipse cx="-3.55" cy="2.95" rx="0.62" ry="0.36" fill="#f8dbe2" transform="rotate(-24 -3.55 2.95)" />
      {tier >= 8 && (
        <g fill="#f0b84a">
          <path d="M-4.6,-4.3 l0.45,1 1,0.45 -1,0.45 -0.45,1 -0.45,-1 -1,-0.45 1,-0.45 Z" />
          <path d="M4.35,-3.7 l0.32,0.72 0.72,0.32 -0.72,0.32 -0.32,0.72 -0.32,-0.72 -0.72,-0.32 0.72,-0.32 Z" opacity="0.85" />
        </g>
      )}
    </g>
  );
}

const SKIN = ["#ffe0bd", "#f7cfa5", "#e8b088", "#c98a5e"];
const HAIR = ["#4a2f23", "#7a4a21", "#22223b", "#b5654d", "#5b7a5e", "#8e6cc8"];
const CLOTHES = ["#e4572e", "#2fae9c", "#5aa9e6", "#e08a3c", "#8e6cc8", "#d96a8a"];

function CustomerShape({
  c, guestSkin, catSkin, gen, shadow = true,
}: {
  c: Customer; guestSkin?: string; catSkin?: string;
  gen?: GeneratedLook | null;
  shadow?: boolean; // 主畫面把影子畫在地面，急躁跳動時身體離地、影子不跟著跳
}) {
  const guestSkinId = guestSkin ?? GUEST_SKIN;
  const catSkinId = catSkin ?? CAT_SKIN;
  const genLook = gen === undefined ? (GEN_LOOKS.guest ?? null) : gen;
  const skin = SKIN[c.hue % SKIN.length] as string;
  const hair = HAIR[c.hue % HAIR.length] as string;
  const clothes = CLOTHES[c.hue % CLOTHES.length] as string;
  const impatient = c.state === "waiting" && c.patience / c.maxPatience < 0.3;
  const eating = c.state === "eating";
  return (
    <g>
      {shadow && <ellipse cx="0" cy="5.5" rx="3.9" ry="1" fill="rgba(0,0,0,0.3)" />}
      {(c.kind === "cat" || c.guestId === "catboss") && (
        <g>
          <path d="M-3.4,-2.6 L-4,-5.6 L-1.1,-4.1 Z" fill="#f4a259" stroke="#d97f36" strokeWidth="0.3" strokeLinejoin="round" />
          <path d="M3.4,-2.6 L4,-5.6 L1.1,-4.1 Z" fill="#f4a259" stroke="#d97f36" strokeWidth="0.3" strokeLinejoin="round" />
          <path d="M-3.35,-3.4 L-3.65,-4.9 L-1.9,-4.05 Z" fill="#ffd9ae" />
          <path d="M3.35,-3.4 L3.65,-4.9 L1.9,-4.05 Z" fill="#ffd9ae" />
        </g>
      )}
      {/* 身體：衣著 + 領口 + 陰影 */}
      <path d="M-3.7,5.5 Q-3.7,1.5 0,1.5 Q3.7,1.5 3.7,5.5 Z"
        fill={
          genLook && c.kind !== "cat" ? genLook.palette.primary
          : c.kind === "vip" || c.kind === "critic" ? "#5b3a8e"
          : c.kind === "cat" ? "#f4a259"
          : c.kind === "regular" && c.guestId ? (guestDef(c.guestId)?.color ?? clothes)
          : clothes
        } />
      {genLook && c.kind !== "cat" && (
        <g transform="translate(0 4.35)">
          <PatternMotifs pattern={genLook.pattern} color={genLook.palette.light} count={3} spacing={2} size={0.5} />
        </g>
      )}
      <path d="M-3.7,5.5 Q-3.7,1.5 0,1.5 L0,5.5 Z" fill="rgba(255,255,255,0.14)" />
      <path d="M-1.25,1.65 Q0,2.6 1.25,1.65 L0.85,1.35 Q0,2 -0.85,1.35 Z" fill="#fff6e8" opacity="0.9" />
      {/* 頭 */}
      <circle cx="0" cy="-1.2" r="3.55" fill={c.kind === "cat" || c.guestId === "catboss" ? "#ffd9ae" : skin} />
      <ellipse cx="-1.25" cy="-2.35" rx="1.35" ry="0.8" fill="rgba(255,255,255,0.35)" transform="rotate(-24 -1.25 -2.35)" />
      {c.kind !== "cat" && c.guestId !== "catboss" && (
        <g>
          <path d="M-3.55,-1.55 Q-3.45,-5 0,-5 Q3.45,-5 3.55,-1.55 Q1.85,-3.15 0,-3.05 Q-1.85,-3.15 -3.55,-1.55 Z" fill={hair} />
          <path d="M-2.6,-4.15 Q-1.2,-4.75 0.5,-4.6" stroke="rgba(255,255,255,0.4)" strokeWidth="0.5" fill="none" strokeLinecap="round" />
        </g>
      )}
      {(c.kind === "cat" || c.guestId === "catboss") && (
        <g>
          <path d="M-1.5,-4.55 Q0,-4.9 1.5,-4.55" stroke="#d97f36" strokeWidth="0.4" fill="none" strokeLinecap="round" />
          <g stroke="#d97f36" strokeWidth="0.28" strokeLinecap="round">
            <path d="M-3.4,-0.4 L-5.1,-0.95" /><path d="M-3.4,0.4 L-5.1,0.55" />
            <path d="M3.4,-0.4 L5.1,-0.95" /><path d="M3.4,0.4 L5.1,0.55" />
          </g>
        </g>
      )}
      {c.kind === "vip" && (
        <g>
          <path d="M-3.45,-2.95 Q0,-4.5 3.45,-2.95 L3.45,-1.9 Q0,-3.4 -3.45,-1.9 Z" fill="#f0b84a" />
          <path d="M-3.45,-2.95 Q0,-4.5 3.45,-2.95" stroke="#ffe1a0" strokeWidth="0.45" fill="none" strokeLinecap="round" />
          <circle cx="0" cy="-3.55" r="0.5" fill="#e4572e" stroke="#ffe1a0" strokeWidth="0.22" />
        </g>
      )}
      {/* 腮紅 */}
      <ellipse cx="-2.05" cy="0.15" rx="0.68" ry="0.42" fill="#ff9db0" opacity="0.65" />
      <ellipse cx="2.05" cy="0.15" rx="0.68" ry="0.42" fill="#ff9db0" opacity="0.65" />
      {eating ? (
        <g stroke="#4a2f23" strokeWidth="0.34" fill="none" strokeLinecap="round">
          <path d="M-1.65,-1.15 Q-1.2,-1.65 -0.75,-1.15" />
          <path d="M0.75,-1.15 Q1.2,-1.65 1.65,-1.15" />
        </g>
      ) : (
        <g>
          <circle cx="-1.2" cy="-1.1" r="0.38" fill="#4a2f23" />
          <circle cx="1.2" cy="-1.1" r="0.38" fill="#4a2f23" />
          <circle cx="-1.07" cy="-1.24" r="0.13" fill="#fff" />
          <circle cx="1.33" cy="-1.24" r="0.13" fill="#fff" />
        </g>
      )}
      {c.kind === "cat" && <path d="M-0.32,-0.25 Q0,-0.5 0.32,-0.25 Q0,0.02 -0.32,-0.25 Z" fill="#e08a7a" />}
      {eating ? (
        <ellipse cx="0" cy="0.62" rx="0.88" ry="0.68" fill="#a34a3a" />
      ) : impatient ? (
        <path d="M-0.7,0.92 Q0,0.32 0.7,0.92" stroke="#4a2f23" strokeWidth="0.32" fill="none" strokeLinecap="round" />
      ) : c.kind === "cat" ? (
        <path d="M0,0.05 Q-0.45,0.55 -0.85,0.25 M0,0.05 Q0.45,0.55 0.85,0.25" stroke="#4a2f23" strokeWidth="0.3" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M-0.7,0.35 Q0,0.98 0.7,0.35" stroke="#4a2f23" strokeWidth="0.32" fill="none" strokeLinecap="round" />
      )}
      {/* 客人風格配件（商城；貓客人用貓欄位，評論家/VIP 已有專屬頭飾不疊） */}
      {c.kind !== "cat" && c.guestId !== "catboss" && guestSkinId === "guest-flower" && (
        <g transform="translate(2.65,-3.7)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <circle
              key={deg}
              cx={Math.cos((deg * Math.PI) / 180) * 0.62}
              cy={Math.sin((deg * Math.PI) / 180) * 0.62}
              r="0.55"
              fill="#f7c3d4"
              stroke="#e58bb0"
              strokeWidth="0.18"
            />
          ))}
          <circle cx="0" cy="0" r="0.42" fill="#f6c453" />
        </g>
      )}
      {c.kind !== "cat" && c.kind !== "critic" && c.kind !== "vip" &&
        c.guestId !== "catboss" && guestSkinId === "guest-party" && (
        <g>
          <path d="M-1.65,-4.15 L0,-8.1 L1.65,-4.15 Q0,-3.45 -1.65,-4.15 Z" fill="#8e6cc8" stroke="#6f4fa8" strokeWidth="0.28" strokeLinejoin="round" />
          <path d="M-1.05,-5.6 Q0,-5.05 1.05,-5.6 M-0.55,-6.85 Q0,-6.45 0.55,-6.85" stroke="#f0b84a" strokeWidth="0.42" fill="none" strokeLinecap="round" />
          <circle cx="0" cy="-8.25" r="0.58" fill="#f0b84a" stroke="#c98a1b" strokeWidth="0.24" />
        </g>
      )}
      {c.kind !== "cat" && c.kind !== "critic" &&
        c.guestId !== "catboss" && guestSkinId === "guest-glasses" && (
        <g fill="rgba(170,215,255,0.2)" stroke="#3a4a6b" strokeWidth="0.34">
          <circle cx="-1.2" cy="-1.1" r="1.08" />
          <circle cx="1.2" cy="-1.1" r="1.08" />
          <path d="M-0.12,-1.3 Q0,-1.5 0.12,-1.3 M-2.28,-1.3 L-3.4,-1.7 M2.28,-1.3 L3.4,-1.7" fill="none" strokeLinecap="round" />
        </g>
      )}
      {genLook && c.kind !== "cat" && c.guestId !== "catboss" && (
        <g
          transform={
            genLook.accessory === "glasses"
              ? "translate(0 -1.1) scale(0.82)"
              : genLook.accessory === "bell" || genLook.accessory === "scarf"
                ? "translate(0 2.05) scale(0.85)"
                : "translate(0 -5.15) scale(0.9)"
          }
        >
          {(genLook.accessories ?? [genLook.accessory]).map((accId, ai) => (<g key={accId} transform={`translate(${ai * 3.2 - ((genLook.accessories?.length ?? 1) - 1) * 1.6} ${-ai * 1.4})`}><AccessoryShape id={accId} palette={genLook.palette} /></g>))}{genLook.glow && (<g fill="#fff3bf"><path d="M-7,-7 l0.8,1.8 1.8,0.8 -1.8,0.8 -0.8,1.8 -0.8,-1.8 -1.8,-0.8 1.8,-0.8 Z" /><path d="M6.5,-5.5 l0.7,1.5 1.5,0.7 -1.5,0.7 -0.7,1.5 -0.7,-1.5 -1.5,-0.7 1.5,-0.7 Z" /><circle cx="0" cy="0" r="9.5" fill="rgba(255,209,102,0.14)" /></g>)}
        </g>
      )}
      {c.kind === "critic" && (
        <g>
          <ellipse cx="0" cy="-4.35" rx="3.1" ry="1.05" fill="#3a2a5e" />
          <circle cx="0.9" cy="-5.15" r="0.42" fill="#3a2a5e" />
          <g fill="none" stroke="#2b2b3a" strokeWidth="0.34">
            <circle cx="-1.2" cy="-1.1" r="0.95" />
            <circle cx="1.2" cy="-1.1" r="0.95" />
            <path d="M-0.25,-1.25 Q0,-1.45 0.25,-1.25" />
          </g>
          <rect x="2.15" y="2.1" width="1.7" height="2.3" rx="0.3" fill="#fff6e8" stroke="#c9bfa6" strokeWidth="0.25" transform="rotate(12 3 3.25)" />
          <path d="M2.45,2.75 h1.15 M2.5,3.35 h1.05" stroke="#8a7a5a" strokeWidth="0.28" strokeLinecap="round" />
        </g>
      )}
      {c.kind === "regular" && c.guestId !== "catboss" && (
        <path d="M-2.1,1.7 Q0,2.9 2.1,1.7 L1.8,2.75 Q0,3.8 -1.8,2.75 Z" fill="#f6c453" opacity="0.95" />
      )}
      {(c.kind === "cat" || c.guestId === "catboss") && catSkinId === "cat-bell" && (
        <g>
          <path d="M-1.9,1.55 Q0,2.55 1.9,1.55 L1.9,2.15 Q0,3.1 -1.9,2.15 Z" fill="#a33327" />
          <circle cx="0" cy="2.85" r="0.72" fill="#f6c453" stroke="#c98a1b" strokeWidth="0.28" />
          <path d="M-0.55,3.05 Q0,3.3 0.55,3.05" stroke="#c98a1b" strokeWidth="0.28" fill="none" />
        </g>
      )}
      {(c.kind === "cat" || c.guestId === "catboss") && catSkinId === "cat-scarf" && (
        <g>
          <path d="M-2.2,1.6 Q0,3 2.2,1.6 L2,2.8 Q0,4 -2,2.8 Z" fill="#e4572e" />
          <path d="M1.15,2.7 L1.95,2.45 L2.25,4.6 L1.45,4.75 Z" fill="#c7431f" />
          <path d="M-2.2,2.05 Q0,3.35 2.2,2.05" stroke="#ffb59a" strokeWidth="0.32" fill="none" />
        </g>
      )}
      {c.kind === "vip" && (
        <g>
          <path d="M0,2.75 L-1.8,1.8 L-1.8,3.7 Z M0,2.75 L1.8,1.8 L1.8,3.7 Z" fill="#f0b84a" />
          <circle cx="0" cy="2.75" r="0.42" fill="#c98a1b" />
        </g>
      )}
    </g>
  );
}

/* 中央老闆：站在輸送帶中間招呼客人（揮手 + 托盤），造型在商城換。
   本地座標約 x -8.5..8、y -9..8.5，棋盤上 translate 到中央再縮放。 */
function BossShape({
  style = "", time = 0, emblem = "藍", gen,
}: {
  style?: string; time?: number; emblem?: string;
  gen?: GeneratedLook | null;
}) {
  const bob = Math.sin(time * 2.2) * 0.35;
  const wave = Math.sin(time * 3.2) * 15;
  const blink = time % 3.4 < 0.12;
  const genLook = gen === undefined ? (GEN_LOOKS.boss ?? null) : gen;
  const happi = genLook
    ? genLook.palette.primary
    : style === "boss-cat" ? "#e08a3c"
    : style === "boss-sakura" ? "#e58bb0"
    : style === "boss-gold" ? "#c9a227"
    : "#33508c";
  const happiDark = genLook
    ? genLook.palette.dark
    : style === "boss-cat" ? "#b96a24"
    : style === "boss-sakura" ? "#c96a92"
    : style === "boss-gold" ? "#9a7a16"
    : "#24365e";
  const band = genLook
    ? genLook.palette.light
    : style === "boss-cat" ? "#f4a259"
    : style === "boss-sakura" ? "#f7c3d4"
    : "#f2ead9";
  return (
    <g>
      <ellipse cx="0" cy="8.3" rx="5.6" ry="1.15" fill="rgba(0,0,0,0.35)" />
      <g transform={`translate(0 ${bob})`}>
        {/* 揮手的右臂（在身體後方先畫袖子） */}
        <g transform={`rotate(${wave} 4.1 1.4)`}>
          <path d="M3.4,2.6 Q5.6,0.4 6.2,-2.9 L4.4,-3.6 Q3.6,-0.6 2.2,1.2 Z" fill={happi} stroke={happiDark} strokeWidth="0.3" strokeLinejoin="round" />
          <circle cx="5.9" cy="-3.9" r="1.08" fill="#ffe0bd" stroke="#e8b088" strokeWidth="0.28" />
          <path d="M5.35,-4.75 L5.15,-5.6 M6.05,-4.9 L6.05,-5.8 M6.7,-4.6 L7.05,-5.35" stroke="#e8b088" strokeWidth="0.34" strokeLinecap="round" />
        </g>
        {/* 托盤的左臂 */}
        <path d="M-3.4,2.6 Q-5.4,2.2 -6.1,3.6 L-4.7,4.5 Q-3.9,3.6 -2.4,3.4 Z" fill={happi} stroke={happiDark} strokeWidth="0.3" strokeLinejoin="round" />
        <ellipse cx="-6.3" cy="3.15" rx="2.35" ry="0.62" fill="#5d3c20" />
        <ellipse cx="-6.3" cy="2.95" rx="2.35" ry="0.62" fill="#8a5a3b" />
        <rect x="-7.55" y="1.55" width="2.5" height="1.35" rx="0.6" fill="#fffdf6" stroke="#e3d9c2" strokeWidth="0.24" />
        <rect x="-7.7" y="1.05" width="2.8" height="1.05" rx="0.5" fill="#ff9a66" stroke="#f9733c" strokeWidth="0.24" />
        {/* 法被身體 + 領口 + 前掛 */}
        <path d="M-4.7,8.2 Q-4.9,1.6 -2.7,0.1 L2.7,0.1 Q4.9,1.6 4.7,8.2 Z" fill={happi} stroke={happiDark} strokeWidth="0.32" strokeLinejoin="round" />
        <path d="M-2.7,0.1 L0,3.6 L2.7,0.1 L1.65,-0.55 L0,2.35 L-1.65,-0.55 Z" fill="#fff6e8" />
        <path d="M-4.75,5.15 L4.75,5.15 L4.7,6.35 L-4.7,6.35 Z" fill={happiDark} opacity="0.75" />
        <rect x="-2.7" y="6.35" width="5.4" height="1.85" fill="#24365e" />
        <path d="M-2.7,7.05 L2.7,7.05" stroke="rgba(160,190,240,0.55)" strokeWidth="0.3" strokeDasharray="0.1 0.85" strokeLinecap="round" />
        {style === "boss-gold" && !genLook && (
          <g>
            <path d="M0,1.55 L-1.7,0.7 L-1.7,2.4 Z M0,1.55 L1.7,0.7 L1.7,2.4 Z" fill="#e4572e" />
            <circle cx="0" cy="1.55" r="0.42" fill="#c7431f" />
          </g>
        )}
        {genLook && (
          <g transform="translate(0 4.15)">
            <PatternMotifs pattern={genLook.pattern} color={genLook.palette.light} count={5} spacing={1.7} size={0.55} />
          </g>
        )}
        {/* 頭 */}
        <circle cx="-4.05" cy="-3.1" r="0.85" fill="#ffe0bd" />
        <circle cx="4.05" cy="-3.1" r="0.85" fill="#ffe0bd" />
        <circle cx="0" cy="-3.3" r="4.15" fill="#ffe0bd" stroke="#e8b088" strokeWidth="0.3" />
        <ellipse cx="-1.5" cy="-4.9" rx="1.5" ry="0.85" fill="rgba(255,255,255,0.4)" transform="rotate(-24 -1.5 -4.9)" />
        {style === "boss-sakura" && !genLook && (
          <g>
            <circle cx="0" cy="-7.9" r="1.55" fill="#4a2f23" />
            <path d="M-4.15,-4.3 Q-4.3,-7.6 0,-7.7 Q4.3,-7.6 4.15,-4.3 Q2.2,-6.1 0,-6 Q-2.2,-6.1 -4.15,-4.3 Z" fill="#4a2f23" />
          </g>
        )}
        {style === "boss-cat" && !genLook && (
          <g>
            <path d="M-3.6,-5.9 L-4.25,-9 L-1.15,-7.15 Z" fill="#f4a259" stroke="#d97f36" strokeWidth="0.32" strokeLinejoin="round" />
            <path d="M3.6,-5.9 L4.25,-9 L1.15,-7.15 Z" fill="#f4a259" stroke="#d97f36" strokeWidth="0.32" strokeLinejoin="round" />
            <path d="M-3.45,-6.7 L-3.8,-8.2 L-2.1,-7.2 Z" fill="#ffd9ae" />
            <path d="M3.45,-6.7 L3.8,-8.2 L2.1,-7.2 Z" fill="#ffd9ae" />
          </g>
        )}
        {/* 頭巾 / 皇冠 */}
        {style === "boss-gold" && !genLook ? (
          <g transform="translate(0,-7.35) rotate(-5)">
            <path d="M-2.5,1.05 L-2.5,-1.05 L-1.25,0.18 L0,-1.5 L1.25,0.18 L2.5,-1.05 L2.5,1.05 Z"
              fill="#f6c453" stroke="#c98a1b" strokeWidth="0.34" strokeLinejoin="round" />
            <rect x="-2.5" y="0.6" width="5" height="0.55" fill="#e8a91c" />
            <circle cx="-1.25" cy="0.05" r="0.4" fill="#e4572e" />
            <circle cx="0" cy="-0.3" r="0.46" fill="#2fae9c" />
            <circle cx="1.25" cy="0.05" r="0.4" fill="#d96a8a" />
          </g>
        ) : (
          <g>
            <path d="M-4.2,-5.15 Q0,-6.35 4.2,-5.15 L4.2,-3.95 Q0,-5.05 -4.2,-3.95 Z" fill={band} stroke="rgba(0,0,0,0.14)" strokeWidth="0.26" />
            <path d="M4.15,-4.9 L5.9,-4.15 L5.45,-2.75 L4.15,-3.7 Z" fill={band} stroke="rgba(0,0,0,0.14)" strokeWidth="0.24" strokeLinejoin="round" />
            <circle cx="0" cy="-5.12" r="0.92" fill="#e4572e" />
            <text x="0" y="-4.68" textAnchor="middle" fontSize="1.25" fontWeight="900" fill="#fff">{emblem}</text>
          </g>
        )}
        {style === "boss-sakura" && !genLook && (
          <g transform="translate(3.35,-6.3)">
            {[0, 72, 144, 216, 288].map((deg) => (
              <circle
                key={deg}
                cx={Math.cos((deg * Math.PI) / 180) * 0.66}
                cy={Math.sin((deg * Math.PI) / 180) * 0.66}
                r="0.58"
                fill="#f7c3d4"
                stroke="#e58bb0"
                strokeWidth="0.18"
              />
            ))}
            <circle cx="0" cy="0" r="0.44" fill="#f6c453" />
          </g>
        )}
        {/* 臉 */}
        <ellipse cx="-2.35" cy="-1.85" rx="0.78" ry="0.48" fill="#ff9db0" opacity="0.7" />
        <ellipse cx="2.35" cy="-1.85" rx="0.78" ry="0.48" fill="#ff9db0" opacity="0.7" />
        {blink ? (
          <g stroke="#4a2f23" strokeWidth="0.38" fill="none" strokeLinecap="round">
            <path d="M-1.95,-3.05 Q-1.35,-2.7 -0.75,-3.05" />
            <path d="M0.75,-3.05 Q1.35,-2.7 1.95,-3.05" />
          </g>
        ) : (
          <g>
            <circle cx="-1.35" cy="-3" r="0.44" fill="#4a2f23" />
            <circle cx="1.35" cy="-3" r="0.44" fill="#4a2f23" />
            <circle cx="-1.2" cy="-3.16" r="0.15" fill="#fff" />
            <circle cx="1.5" cy="-3.16" r="0.15" fill="#fff" />
          </g>
        )}
        <path d="M-2,-3.95 Q-1.35,-4.25 -0.7,-3.95 M0.7,-3.95 Q1.35,-4.25 2,-3.95" stroke="#4a2f23" strokeWidth="0.34" fill="none" strokeLinecap="round" />
        {(style === "" || style === "boss-classic" || style === "boss-gold") && (
          <path d="M0,-1.55 Q-1.15,-2.05 -1.95,-1.35 Q-1,-0.95 0,-1.25 Q1,-0.95 1.95,-1.35 Q1.15,-2.05 0,-1.55 Z" fill="#4a2f23" />
        )}
        <path d="M-0.85,-0.85 Q0,0.05 0.85,-0.85 Q0,-0.35 -0.85,-0.85 Z" fill="#a34a3a" />
        {style === "boss-cat" && !genLook && (
          <g>
            <path d="M-2.1,0.15 Q0,1.25 2.1,0.15 L2.1,0.85 Q0,1.9 -2.1,0.85 Z" fill="#a33327" />
            <circle cx="0" cy="1.6" r="0.78" fill="#f6c453" stroke="#c98a1b" strokeWidth="0.3" />
            <path d="M-0.6,1.82 Q0,2.08 0.6,1.82" stroke="#c98a1b" strokeWidth="0.3" fill="none" />
          </g>
        )}
        {genLook && (
          <g
            transform={
              genLook.accessory === "glasses"
                ? "translate(0 -3) scale(0.95)"
                : genLook.accessory === "bell" || genLook.accessory === "scarf"
                  ? "translate(0 1.15) scale(1)"
                  : "translate(0 -7.55) scale(1.05)"
            }
          >
            {(genLook.accessories ?? [genLook.accessory]).map((accId, ai) => (<g key={accId} transform={`translate(${ai * 3.2 - ((genLook.accessories?.length ?? 1) - 1) * 1.6} ${-ai * 1.4})`}><AccessoryShape id={accId} palette={genLook.palette} /></g>))}{genLook.glow && (<g fill="#fff3bf"><path d="M-7,-7 l0.8,1.8 1.8,0.8 -1.8,0.8 -0.8,1.8 -0.8,-1.8 -1.8,-0.8 1.8,-0.8 Z" /><path d="M6.5,-5.5 l0.7,1.5 1.5,0.7 -1.5,0.7 -0.7,1.5 -0.7,-1.5 -1.5,-0.7 1.5,-0.7 Z" /><circle cx="0" cy="0" r="9.5" fill="rgba(255,209,102,0.14)" /></g>)}
          </g>
        )}
      </g>
    </g>
  );
}

/* 服務員造型：端托盤的店員，三位不同顏色；走動時上下 bob + 腳步交替，
   托盤在朝向那側，取餐完成後托盤上真的放著要送的飲料/小菜。
   本地座標約 x -8..8、y -9..8.5，畫的時候 scale(0.58)。 */
const WAITER_COLORS = [
  { color: "#2fae9c", dark: "#1e7d6f" },
  { color: "#8e6cc8", dark: "#6d4da8" },
  { color: "#e08a3c", dark: "#a85a1e" },
];
function WaiterShape({
  idx, time = 0, moving = false, facing = 1, carrying = false, kind, lv, emblem,
}: {
  idx: number; time?: number; moving?: boolean; facing?: 1 | -1;
  carrying?: boolean; kind?: "drink" | "side"; lv?: number; emblem: string;
}) {
  const def = WAITER_COLORS[idx % WAITER_COLORS.length] as (typeof WAITER_COLORS)[number];
  const phase = idx * 2.1;
  const bob = moving
    ? Math.abs(Math.sin(time * 9 + phase)) * -0.55
    : Math.sin(time * 2.6 + phase) * 0.28;
  const step = moving ? Math.sin(time * 9 + phase) * 1.15 : 0;
  const blink = (time + phase) % 3.7 < 0.12;
  return (
    <g>
      <ellipse cx="0" cy="8.3" rx="4.6" ry="1" fill="rgba(0,0,0,0.35)" />
      {/* 腳：走動時前後交替 */}
      <ellipse cx={-1.7 + step} cy="8.15" rx="1.25" ry="0.55" fill="#24365e" />
      <ellipse cx={1.7 - step} cy="8.15" rx="1.25" ry="0.55" fill="#24365e" />
      <g transform={`translate(0 ${bob})`}>
        {/* 身體法被 + 領口 + 前掛 */}
        <path d="M-3.9,8.2 Q-4.1,1.8 -2.3,0.2 L2.3,0.2 Q4.1,1.8 3.9,8.2 Z" fill={def.color} stroke={def.dark} strokeWidth="0.32" strokeLinejoin="round" />
        <path d="M-2.3,0.2 L0,3.2 L2.3,0.2 L1.4,-0.5 L0,2.1 L-1.4,-0.5 Z" fill="#fff6e8" />
        <path d="M-3.95,5 L3.95,5 L3.9,6.1 L-3.9,6.1 Z" fill={def.dark} opacity="0.75" />
        <rect x="-2.3" y="6.1" width="4.6" height="2.1" fill="#f2ead9" />
        {/* 非托盤側手臂擺動 */}
        <path
          d={`M${-facing * 2.9},2.6 Q${-facing * (4.4 + (moving ? step * 0.4 : 0))},3.6 ${-facing * 4.5},5 L${-facing * 3.1},5.4 Q${-facing * 3},4 ${-facing * 2},3.3 Z`}
          fill={def.color} stroke={def.dark} strokeWidth="0.3" strokeLinejoin="round"
        />
        {/* 托盤側手臂 + 托盤（餐品在取餐後出現） */}
        <path
          d={`M${facing * 2.9},2.6 Q${facing * 4.8},2.1 ${facing * 5.5},0.9 L${facing * 4.1},0.1 Q${facing * 3.4},1.1 ${facing * 2},1.7 Z`}
          fill={def.color} stroke={def.dark} strokeWidth="0.3" strokeLinejoin="round"
        />
        <g transform={`translate(${facing * 5.7} 0.2)`}>
          <ellipse cx="0" cy="0.35" rx="3.1" ry="0.8" fill="#5d3c20" />
          <ellipse cx="0" cy="0.12" rx="3.1" ry="0.8" fill="#a06a3c" stroke="rgba(13,21,38,0.35)" strokeWidth="0.25" />
          {carrying && kind && lv !== undefined && (
            <g transform="translate(0 -2.1)">
              <DishShape kind={kind} lv={lv} scale={0.42} />
            </g>
          )}
        </g>
        {/* 頭 */}
        <circle cx="-3.45" cy="-2.9" r="0.75" fill="#ffe0bd" />
        <circle cx="3.45" cy="-2.9" r="0.75" fill="#ffe0bd" />
        <circle cx="0" cy="-3.1" r="3.55" fill="#ffe0bd" stroke="#e8b088" strokeWidth="0.3" />
        <ellipse cx="-1.3" cy="-4.5" rx="1.3" ry="0.75" fill="rgba(255,255,255,0.4)" transform="rotate(-24 -1.3 -4.5)" />
        {/* 頭巾 + 茶水間字 */}
        <path d="M-3.6,-4.75 Q0,-5.85 3.6,-4.75 L3.6,-3.65 Q0,-4.65 -3.6,-3.65 Z" fill="#f2ead9" stroke="rgba(0,0,0,0.14)" strokeWidth="0.26" />
        <path d="M3.55,-4.55 L5.1,-3.9 L4.7,-2.6 L3.55,-3.45 Z" fill="#f2ead9" stroke="rgba(0,0,0,0.14)" strokeWidth="0.24" strokeLinejoin="round" />
        <circle cx="0" cy="-4.72" r="0.95" fill={def.color} />
        <text x="0" y="-4.32" textAnchor="middle" fontSize="1.15" fontWeight="900" fill="#fff">{emblem}</text>
        {/* 臉 */}
        <ellipse cx="-2" cy="-1.7" rx="0.68" ry="0.42" fill="#ff9db0" opacity="0.7" />
        <ellipse cx="2" cy="-1.7" rx="0.68" ry="0.42" fill="#ff9db0" opacity="0.7" />
        {blink ? (
          <g stroke="#4a2f23" strokeWidth="0.36" fill="none" strokeLinecap="round">
            <path d="M-1.7,-2.85 Q-1.15,-2.55 -0.6,-2.85" />
            <path d="M0.6,-2.85 Q1.15,-2.55 1.7,-2.85" />
          </g>
        ) : (
          <g>
            <circle cx="-1.15" cy="-2.8" r="0.4" fill="#4a2f23" />
            <circle cx="1.15" cy="-2.8" r="0.4" fill="#4a2f23" />
            <circle cx="-1.02" cy="-2.95" r="0.14" fill="#fff" />
            <circle cx="1.28" cy="-2.95" r="0.14" fill="#fff" />
          </g>
        )}
        <path d="M-0.75,-1.15 Q0,-0.35 0.75,-1.15 Q0,-0.72 -0.75,-1.15 Z" fill="#a34a3a" />
      </g>
    </g>
  );
}

/* 茶水間：內圈中央小站台（招牌 + 櫃檯 + 茶壺杯子），服務員在櫃檯前待命。
   本地座標約 x -9..9、y -10..6.5，中心對齊 teaRoomPos。 */
function TeaRoomShape({ label }: { label: string }) {
  return (
    <g>
      <ellipse cx="0" cy="6.4" rx="9.6" ry="1.7" fill="rgba(0,0,0,0.35)" />
      {/* 招牌 */}
      <line x1="-6.4" y1="-5.4" x2="-6.4" y2="-1.8" stroke="#8a5a3b" strokeWidth="0.7" strokeLinecap="round" />
      <line x1="6.4" y1="-5.4" x2="6.4" y2="-1.8" stroke="#8a5a3b" strokeWidth="0.7" strokeLinecap="round" />
      <rect x="-7.2" y="-10" width="14.4" height="4.7" rx="1.1" fill="#5d3c20" stroke="#8a5a3b" strokeWidth="0.45" />
      <rect x="-6.5" y="-9.35" width="13" height="3.4" rx="0.8" fill="none" stroke="rgba(240,184,74,0.6)" strokeWidth="0.3" />
      <text x="0" y="-6.55" textAnchor="middle" fontSize={label.length > 4 ? 2.45 : 3.15} fontWeight="900" fill="#f7efdc">
        {label}
      </text>
      {/* 後層架：瓶子與杯子 */}
      <rect x="-8" y="-4.6" width="16" height="3.4" rx="0.8" fill="#4a2f18" stroke="rgba(13,21,38,0.4)" strokeWidth="0.3" />
      {[-6.2, -3.8, 3.8, 6.2].map((x, i) => (
        <g key={x} transform={`translate(${x} -2.9)`}>
          <rect x="-0.75" y="-1.7" width="1.5" height="2.6" rx="0.55"
            fill={["#7fae4c", "#e0aa6e", "#5aa7d6", "#ff7d9c"][i % 4]} stroke="rgba(13,21,38,0.35)" strokeWidth="0.22" />
          <rect x="-0.32" y="-2.35" width="0.64" height="0.8" fill="#f2ead9" />
        </g>
      ))}
      {/* 茶壺 + 蒸氣 */}
      <g transform="translate(0 -2.6)">
        <path d="M-0.7,-2.6 Q-1.25,-3.7 -0.6,-4.6 M0.75,-2.6 Q0.2,-3.7 0.85,-4.6"
          fill="none" stroke="rgba(242,234,217,0.85)" strokeWidth="0.42" strokeLinecap="round" />
        <ellipse cx="0" cy="-0.7" rx="2.15" ry="1.55" fill="#33508c" stroke="#24365e" strokeWidth="0.35" />
        <path d="M1.9,-1.25 L3.15,-1.9 L3.3,-1.05 L2.1,-0.45 Z" fill="#33508c" stroke="#24365e" strokeWidth="0.3" strokeLinejoin="round" />
        <path d="M-2,-1.3 Q-3.25,-0.7 -2,0.15" fill="none" stroke="#24365e" strokeWidth="0.55" strokeLinecap="round" />
        <circle cx="0" cy="-2.25" r="0.5" fill="#f0b84a" stroke="#c98a1b" strokeWidth="0.25" />
      </g>
      {/* 櫃檯 */}
      <rect x="-8.6" y="-1.4" width="17.2" height="7.4" rx="1.6" fill="#7a4f28" stroke="#5d3c20" strokeWidth="0.45" />
      <rect x="-9.2" y="-2.3" width="18.4" height="2" rx="0.9" fill="#a06a3c" stroke="#5d3c20" strokeWidth="0.4" />
      {[-5.6, 0, 5.6].map((x) => (
        <rect key={x} x={x - 2.35} y="0.4" width="4.7" height="4.3" rx="0.7"
          fill="#33508c" stroke="#24365e" strokeWidth="0.35" />
      ))}
      {[-5.6, 0, 5.6].map((x) => (
        <circle key={x} cx={x} cy="2.55" r="1.05" fill="#f7efdc" opacity="0.92" />
      ))}
      {/* 櫃檯上的小杯 */}
      {[-6.8, 6.8].map((x) => (
        <g key={x} transform={`translate(${x} -2.9)`}>
          <path d="M-1.05,-0.9 L1.05,-0.9 L0.8,0.75 L-0.8,0.75 Z" fill="#f2ead9" stroke="rgba(13,21,38,0.3)" strokeWidth="0.25" />
          <ellipse cx="0" cy="-0.9" rx="1.05" ry="0.32" fill="#7fae4c" />
        </g>
      ))}
    </g>
  );
}

/* 商城外觀預覽：直接畫真的造型，不只色票 */
function CosmeticPreview({ c }: { c: CosmeticDef }) {
  if (c.slot === "boss") {
    return (
      <svg viewBox="-9 -10.2 18 19.4" className="h-14 w-14" aria-hidden="true">
        <BossShape style={c.id} gen={null} />
      </svg>
    );
  }
  if (c.slot === "sushi" || c.slot === "plate") {
    return (
      <svg viewBox="-6.2 -6.2 12.4 12.4" className="h-14 w-14" aria-hidden="true">
        <SushiShape
          tier={3}
          skin={c.slot === "sushi" ? c.id : undefined}
          plateSkin={c.slot === "plate" ? c.id : undefined}
          gen={null}
        />
      </svg>
    );
  }
  if (c.slot === "guest" || c.slot === "cat") {
    const dummy: Customer = {
      id: 0, seat: 0, kind: c.slot === "cat" ? "cat" : "normal",
      order: 1, patience: 1, maxPatience: 1, state: "waiting", stateTimer: 0, hue: 2,
    };
    return (
      <svg viewBox="-6.2 -9.6 12.4 16.2" className="h-14 w-14" aria-hidden="true">
        <CustomerShape
          c={dummy}
          guestSkin={c.slot === "guest" ? c.id : undefined}
          catSkin={c.slot === "cat" ? c.id : undefined}
          gen={null}
        />
      </svg>
    );
  }
  if (c.slot === "lantern") {
    const sakura = c.id === "lantern-sakura";
    return (
      <svg viewBox="-8 -9 16 18" className="h-14 w-14" aria-hidden="true">
        <circle cx="0" cy="0" r="7.6" fill={sakura ? "rgba(242,167,187,0.22)" : "rgba(183,154,224,0.22)"} />
        <line x1="0" y1="-8.6" x2="0" y2="-5.6" stroke="#8a5a3b" strokeWidth="0.7" />
        <ellipse cx="0" cy="0" rx="4.6" ry="5.8" fill={c.swatch} stroke={sakura ? "#c96a92" : "#6d4da8"} strokeWidth="0.45" />
        <path d="M-4.1,-2.9 Q0,-1.4 4.1,-2.9 M-4.6,0 Q0,1.5 4.6,0 M-4.1,2.9 Q0,4.4 4.1,2.9"
          stroke={sakura ? "#c96a92" : "#6d4da8"} strokeWidth="0.5" fill="none" opacity="0.75" />
        {sakura ? (
          <g transform="translate(0 0.4)">
            {[0, 72, 144, 216, 288].map((deg) => (
              <circle key={deg} cx={Math.cos((deg * Math.PI) / 180) * 1.35}
                cy={Math.sin((deg * Math.PI) / 180) * 1.35} r="1.15" fill="#fff0f5" opacity="0.95" />
            ))}
            <circle cx="0" cy="0" r="0.85" fill="#f6c453" />
          </g>
        ) : (
          <g fill="#fff7d6">
            <path d="M0,-3.4 L0.75,-1.1 L3.1,-1.05 L1.25,0.35 L1.9,2.7 L0,1.35 L-1.9,2.7 L-1.25,0.35 L-3.1,-1.05 L-0.75,-1.1 Z" />
            <circle cx="-3.1" cy="-4.3" r="0.5" /><circle cx="3.3" cy="3.9" r="0.45" /><circle cx="3.5" cy="-4.6" r="0.38" />
          </g>
        )}
        <rect x="-1.7" y="-6.4" width="3.4" height="1.3" rx="0.45" fill="#8a5a3b" />
        <rect x="-1.7" y="5.1" width="3.4" height="1.3" rx="0.45" fill="#8a5a3b" />
        <path d="M0,6.4 v2 M-0.9,8.4 h1.8" stroke="#e4572e" strokeWidth="0.7" strokeLinecap="round" />
      </svg>
    );
  }
  /* 櫃檯：迷你輸送帶場景（胡桃木紋 / 薄荷葉），不是色票 */
  const mint = c.id === "belt-mint";
  return (
    <svg viewBox="0 0 40 40" className="h-14 w-14" aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" rx="5" fill="#141f3a" />
      <rect x="5" y="13" width="30" height="15" rx="7.5" fill={mint ? "#1e7d6f" : "#4a2f1d"} />
      <rect x="7.5" y="15.5" width="25" height="10" rx="5" fill={mint ? "#2fae9c" : "#6b4527"} />
      <rect x="11" y="18.2" width="18" height="4.6" rx="2.3" fill="#27365c" />
      {mint ? (
        <g fill="#57cc99">
          {([[9, 11.5], [31, 11.5], [9, 30], [31, 30]] as const).map(([lx, ly], i) => (
            <path key={i} d={`M${lx},${ly} q3.2,-3.4 6,-3 q-0.4,3.4 -3.4,5 q-2,1 -2.6,-2 Z`}
              transform={`rotate(${i % 2 ? 140 : 0} ${lx} ${ly})`} opacity="0.95" />
          ))}
        </g>
      ) : (
        <g stroke="rgba(224,170,110,0.65)" strokeWidth="0.8" fill="none" strokeLinecap="round">
          <path d="M8,16.5 q6,-1.6 12,0 M20,25 q6,1.6 12,0 M9,27.5 q5,1.2 10,0" />
        </g>
      )}
      <g transform="translate(20 20.5) scale(0.62)">
        <SushiShape tier={3} gen={null} />
      </g>
    </svg>
  );
}

/* ============================== 引擎 ============================== */

function addPopup(g: Game, x: number, y: number, text: string, color: string, big = false, life?: number) {
  g.popups.push({ id: g.nextId++, bornAt: g.time, x, y, text, color, big, life });
  const cap = LOW_PERF ? CONFIG.popupCapLowPerf : CONFIG.popupCap;
  if (g.popups.length > cap) g.popups.splice(0, g.popups.length - cap);
}

/* 新菜出餐標籤：出餐口下方顯示餐名 + 等級約 1.2 秒（暴擊/稀有/食材費併同一浮字） */
function servePopup(
  g: Game, pos: Pt, kind: DishKind, tier: number, color: string,
  opts?: { big?: boolean; prefix?: string; fee?: number },
) {
  const text =
    `${opts?.prefix ? `${opts.prefix} ` : ""}${itemName(kind, tier)} Lv.${tier}` +
    (opts?.fee !== undefined ? ` ${S().spawnFee(fmt(opts.fee))}` : "");
  addPopup(g, pos.x, Math.min(93, pos.y + 7.5), text, color, opts?.big ?? false, 1.2);
}

function earn(g: Game, amount: number) {
  g.coins += amount;
  g.totalEarned += amount;
  g.earnWindow += amount;
  g.daily.earned += amount;
}

/* 菜品進圖鑑：第一次做出該等級跳解鎖浮字（計數只加一次） */
function recordDish(g: Game, kind: "drink" | "side", lv: number, x: number, y: number) {
  const col = dishCollectionOf(g, kind);
  const first = (col[lv] ?? 0) === 0;
  col[lv] = (col[lv] ?? 0) + 1;
  if (first) {
    playSfx("unlock");
    addPopup(g, x, y - 6, S().unlock(dishName(kind, lv)), kind === "drink" ? "#2a7fa8" : "#e0aa6e", true);
  }
}
function unlockTier(g: Game, tier: number, x: number, y: number) {
  const first = (g.collection[tier] ?? 0) === 0;
  g.collection[tier] = (g.collection[tier] ?? 0) + 1;
  if (first && tier > 1) {
    playSfx("unlock");
    addPopup(g, x, y - 6, S().unlock(tierName(tier)), "#ff7a59", true);
  }
}

/* ---------- 客人點評：依經營數據算星等，模板庫組合文字 ---------- */

function reviewAvg(g: Game): number {
  return g.reviewStats.count > 0 ? g.reviewStats.stars / g.reviewStats.count : 0;
}
/* 口碑等級：累計則數 + 平均星等雙門檻即時計算，掉星就降級 */
function repLevelOf(count: number, avg: number): number {
  let lv = 0;
  for (let i = 0; i < REP_LEVELS.length; i++) {
    const def = REP_LEVELS[i] as RepLevelDef;
    if (count >= def.minCount && avg >= def.minAvg) lv = i;
  }
  return lv;
}
function repLevel(g: Game): number {
  return repLevelOf(g.reviewStats.count, reviewAvg(g));
}
function repDef(g: Game): RepLevelDef {
  return REP_LEVELS[repLevel(g)] as RepLevelDef;
}
/* 口碑連動：平均星等影響全店收益（±6%）與客人耐心（±4.5%），
   再疊口碑等級的小幅加成；沒有點評時中性，不獎勵也不懲罰新店 */
function reviewMult(g: Game): number {
  return 1 + repDef(g).earn; // 對齊微信版：口碑等級收益 +4%/級
}
function reviewPatienceMult(g: Game): number {
  // 對齊微信版：耐心增益 +12%/層、口碑等級 +3%/級、擴建 Lv4 起 +10%
  return (1 + repDef(g).patience) * (1 + CONFIG.buffPatience * buffCount(g, "patience")) * (g.expand.level >= 4 ? 1.1 : 1);
}
/* 口碑點數：五星 +3、四星 +2、三星 +1，評論家好評雙倍 */
function pointsForReview(stars: number, kind: CustomerKind): number {
  const base = stars >= 5 ? 3 : stars === 4 ? 2 : stars === 3 ? 1 : 0;
  return kind === "critic" && base > 0 ? base * 2 : base;
}
function awardPoints(g: Game, n: number) {
  if (n <= 0) return;
  g.rep.points += n;
  g.rep.pointsEarned += n;
}
function viralActive(g: Game): boolean {
  return g.rep.viralUntilTs > Date.now();
}
/* 跨日結算：零差評一天（至少 5 則）記一筆，重置今日評語進度 */
function ensureRepDay(g: Game) {
  if (g.rep.daily.date === todayKey()) return;
  if (g.rep.daily.total >= 5 && g.rep.daily.low === 0) {
    g.rep.zeroLowDays += 1;
  }
  g.rep.daily = freshReviewDay();
}
/* 招牌菜認證：好評提及達門檻就認證，永久售價 +8%、點餐率提升 */
function checkSignature(g: Game, tier: number, x: number, y: number): boolean {
  if (g.rep.signature.includes(tier)) return false;
  if ((g.rep.praiseByTier[tier] ?? 0) < signatureNeed(tier)) return false;
  g.rep.signature = [...g.rep.signature, tier].sort((a, b) => a - b);
  awardPoints(g, 5);
  playSfx("fanfare");
  addPopup(g, x, y, S().signatureCertified(tierName(tier)), "#c98a1b", true);
  return true;
}

function buildReview(
  g: Game,
  c: Customer,
  outcome: "ate" | "left",
  facts: { fresh: number; special: boolean; golden: boolean },
): Review {
  const patienceFrac =
    outcome === "ate" ? Math.min(1, Math.max(0, c.patience / c.maxPatience)) : 0;
  const tea = g.gates.some((gt) => gt.type === "tea");
  const waiterLv = g.expand.waiters > 0 ? g.expand.waiterLv : 0;
  const waiterCount = g.expand.waiters;
  const seed = hashSeed(
    `review|${c.id}|${c.kind}|${c.order}|${g.served}|${Math.round(g.time)}`,
  );
  const jitter = (seededRng(seed)() - 0.5) * 0.7;
  let score: number;
  if (outcome === "ate") {
    score = 3.15;
    score += patienceFrac * 1.15; // 等得越短越滿意
    if (patienceFrac < 0.15) score -= 0.7; // 差點等到走
    score += Math.min(0.55, Math.max(-0.75, ((facts.fresh - 70) / 100) * 1.6));
    if (c.order >= 7) score += 0.35;
    if (c.order >= 10) score += 0.3;
    if (c.order <= 2) score -= 0.12;
    if (facts.special) score += 0.35;
    if (facts.golden) score += 0.5;
    if (g.combo >= 8) score += 0.3;
    if (g.combo >= 15) score += 0.2;
    if (tea) score += 0.15;
    if (waiterCount > 0) score += 0.08 + 0.01 * waiterLv + 0.04 * waiterCount;
    if (g.branch >= 2) score += 0.1;
    score += Math.min(3, g.prestige) * 0.08;
  } else {
    score = 1.65;
    if (tea) score += 0.25; // 至少有茶喝
    if (waiterCount > 0) score += 0.2; // 至少有人端茶水小菜過來
    if (facts.special) score -= 0.2; // 特餐沒吃到更失望
    if (c.order >= 7) score -= 0.15;
    score += Math.min(3, g.prestige) * 0.06;
  }
  // 客人類型語氣：評論家嚴格、VIP 挑剔、貓與熟客寬容
  if (c.kind === "critic") score -= outcome === "ate" && c.order < 6 ? 0.75 : 0.45;
  if (c.kind === "vip") score -= 0.25;
  if (c.kind === "cat") score += 0.25;
  if (c.kind === "regular") {
    score += 0.3;
    if (c.guestId) score += (g.regulars[c.guestId]?.affinity ?? 0) / 250;
  }
  score += jitter;
  const stars =
    outcome === "left"
      ? Math.min(3, Math.max(1, Math.round(score)))
      : Math.min(5, Math.max(1, Math.round(score)));
  return {
    id: g.nextId++,
    at: Date.now(),
    kind: c.kind,
    guestId: c.guestId,
    nameIdx: seed % 97,
    stars,
    tier: c.order,
    outcome,
    patienceFrac,
    fresh: facts.fresh,
    combo: g.combo,
    special: facts.special,
    golden: facts.golden,
    tea,
    waiterLv,
    waiterCount,
    branch: g.branch,
    prestige: g.prestige,
    shopName: g.shopName.trim() || S().shop,
    specials: isSpecial(g, c.order) || g.specials.date === todayKey()
      ? [...g.specials.tiers]
      : [],
    seed,
  };
}

/* 是否留下點評：評論家與熟客一定寫，一般客人看機率；
   第一則點評保證在服務滿 2 位後很快出現，讓玩家發現點評牆 */
function shouldReview(g: Game, c: Customer, outcome: "ate" | "left"): boolean {
  if (c.kind === "critic" || c.kind === "regular") return true;
  const last = g.reviews[0];
  if (last && Date.now() - last.at < 4000) return false; // 避免洗版
  if (outcome === "ate" && g.reviewStats.count === 0 && g.served >= 2) return true;
  const chance =
    outcome === "ate"
      ? c.kind === "vip" ? 0.85 : 0.55
      : c.kind === "vip" ? 0.7 : c.kind === "cat" ? 0.4 : 0.45;
  return Math.random() < chance;
}

function pushReview(g: Game, review: Review, x: number, y: number) {
  ensureRepDay(g);
  const levelBefore = repLevel(g);
  g.reviews = [review, ...g.reviews].slice(0, 30);
  g.reviewStats = {
    count: g.reviewStats.count + 1,
    stars: g.reviewStats.stars + review.stars,
  };
  const starText = "★".repeat(review.stars) + "☆".repeat(5 - review.stars);
  addPopup(g, x, y, starText, review.stars >= 4 ? "#c98a1b" : review.stars <= 2 ? "#a3b3d6" : "#f0b84a", review.kind === "critic");
  if (review.kind === "critic") playSfx("claim");

  /* 評語系統計數：任務/成就進度、口碑點數、招牌菜好評提及 */
  const rep = g.rep;
  const day = rep.daily;
  day.total += 1;
  g.daily.reviews += 1;
  day.stars += review.stars;
  if (review.stars === 5) {
    rep.fiveStar += 1;
    day.five += 1;
  }
  if (review.stars <= 2) day.low += 1;
  if (review.kind === "critic") {
    rep.criticBest = Math.max(rep.criticBest, review.stars);
    if (review.stars === 5) rep.criticFive += 1;
    if (review.stars >= 4) day.criticGood += 1;
  }
  if (review.kind === "cat" && review.stars >= 4) {
    rep.catGood += 1;
    day.catGood += 1;
  }
  if (review.outcome === "left") rep.leftTotal += 1;
  rep.streak = review.stars >= 4 ? rep.streak + 1 : 0;
  rep.bestStreak = Math.max(rep.bestStreak, rep.streak);
  awardPoints(g, pointsForReview(review.stars, review.kind));
  if (review.outcome === "ate" && review.stars >= 4) {
    rep.praiseByTier[review.tier] = (rep.praiseByTier[review.tier] ?? 0) + 1;
    checkSignature(g, review.tier, 50, 32);
  }

  /* 口碑等級升降提示（掉星會降級，讓玩家在意評語） */
  const levelAfter = repLevel(g);
  rep.bestRepLevel = Math.max(rep.bestRepLevel, levelAfter);
  if (levelAfter !== levelBefore) {
    playSfx(levelAfter > levelBefore ? "fanfare" : "leave");
    addPopup(
      g, 50, 28,
      `${S().repLevelTitle}：${repLevelName(levelAfter)}`,
      levelAfter > levelBefore ? "#c98a1b" : "#a3b3d6",
      true,
    );
  }

  /* 爆紅評語事件：好評偶爾爆紅，限時客流暴增、收益 x2、耐心變短。
     撐過去拿大獎勵，沒撐住星等下跌（結算在 tickGame）。 */
  const now = Date.now();
  const viralWorthy =
    review.stars === 5 || (review.kind === "critic" && review.stars >= 4);
  if (
    viralWorthy &&
    g.reviewStats.count >= 15 &&
    !viralActive(g) &&
    now >= rep.viralCooldownUntilTs &&
    Math.random() < (review.kind === "critic" ? 0.25 : 0.12)
  ) {
    review.viral = true;
    rep.viralCount += 1;
    rep.viralUntilTs = now + VIRAL_SECONDS * 1000;
    rep.viralServedStart = g.served;
    rep.viralLeftStart = rep.leftTotal;
    rep.viralReviewId = review.id;
    awardPoints(g, 5);
    playSfx("fanfare");
    addPopup(g, 50, 24, S().viralStart, "#e4572e", true);
  }
}

function reviewName(r: Review): string {
  if (r.guestId) {
    const def = guestDef(r.guestId);
    if (def) return lt(def.names);
  }
  const pool =
    r.kind === "cat" ? REVIEW_TEMPLATES[LANG].names.cat
    : r.kind === "vip" ? REVIEW_TEMPLATES[LANG].names.vip
    : REVIEW_TEMPLATES[LANG].names.normal;
  return pool[r.nameIdx % pool.length] as string;
}

function fillReviewTemplate(tpl: string, r: Review): string {
  return tpl
    .replaceAll("{shop}", r.shopName || S().shop)
    .replaceAll("{sushi}", tierName(r.tier))
    .replaceAll("{branch}", branchName(r.branch))
    .replaceAll(
      "{special}",
      r.specials.length > 0 ? r.specials.map((t) => tierName(t)).join("・") : tierName(r.tier),
    )
    .replaceAll("{combo}", String(r.combo));
}

/* 依星等與客人類型從模板庫組合：開頭 + 餐點 + 服務 + 語氣 + 結尾。
   服務句只會提到真的存在的茶水站／服務員／連擊，餐點句依新鮮度與特餐選。 */
function reviewText(r: Review): string {
  const tpl = REVIEW_TEMPLATES[LANG];
  const rng = seededRng(r.seed);
  const band: ReviewBand =
    r.outcome === "left" ? "left" : r.stars >= 4 ? "high" : r.stars === 3 ? "mid" : "low";
  const parts: string[] = [pickSeeded(rng, tpl.openers[band])];
  const foodKey =
    r.outcome === "left" ? "left"
    : r.special ? "special"
    : r.fresh >= 85 ? "great"
    : r.fresh < 45 ? "stale"
    : "ok";
  parts.push(pickSeeded(rng, tpl.food[foodKey]));
  const serviceKeys: (keyof ReviewTemplates["service"])[] = [];
  if (r.outcome === "left" || r.patienceFrac < 0.2) serviceKeys.push("slow");
  if (r.outcome === "ate" && r.patienceFrac >= 0.6) serviceKeys.push("fast");
  if (r.tea) serviceKeys.push("tea");
  if (r.waiterLv > 0) serviceKeys.push("waiter");
  if (r.combo >= 8) serviceKeys.push("combo");
  if (r.waiterCount >= 2) serviceKeys.push("waiters");
  if (serviceKeys.length > 0) {
    parts.push(pickSeeded(rng, tpl.service[pickSeeded(rng, serviceKeys)]));
  }
  if (r.kind !== "normal") {
    const kindPool = r.stars >= 3 ? tpl.kind[r.kind] : tpl.kindLow[r.kind];
    parts.push(pickSeeded(rng, kindPool));
  }
  parts.push(pickSeeded(rng, tpl.closers[band]));
  const joiner = LANG === "en" || LANG === "ko" ? " " : "";
  return parts.map((p) => fillReviewTemplate(p, r)).join(joiner);
}

/* ---------- 熟客記憶與對話 ---------- */

function regularMemory(g: Game, guestId: string): RegularMemory {
  return g.regulars[guestId] ?? freshRegular();
}
function ensureRegular(g: Game, guestId: string): RegularMemory {
  if (!g.regulars[guestId]) g.regulars[guestId] = freshRegular();
  return g.regulars[guestId] as RegularMemory;
}

function fillChatTemplate(
  tpl: string,
  vars: { name: string; sushi: string; fav: string; last: string; visits: number; shop: string; avg: string },
): string {
  return tpl
    .replaceAll("{name}", vars.name)
    .replaceAll("{sushi}", vars.sushi)
    .replaceAll("{fav}", vars.fav)
    .replaceAll("{last}", vars.last)
    .replaceAll("{visits}", String(vars.visits))
    .replaceAll("{shop}", vars.shop)
    .replaceAll("{avg}", vars.avg);
}

const CHAT_COOLDOWN_MS = 90_000;

/* 問候依好感度與記憶分流：初次／回訪／記得上次吃的／好感度高／冷卻中，
   再接上每位熟客的專屬個性台詞 */
function chatGreeting(g: Game, guest: GuestDef): string {
  const mem = regularMemory(g, guest.id);
  const tpl = CHAT_TEMPLATES[LANG];
  const rng = seededRng(hashSeed(`chat|${guest.id}|${mem.chats}|${todayKey()}`));
  const cooling = Date.now() - mem.lastChatAt < CHAT_COOLDOWN_MS && mem.chats > 0;
  const pool = cooling
    ? tpl.greetCooldown
    : mem.chats === 0 && (g.guests[guest.id] ?? 0) <= 1
      ? tpl.greetFirst
      : mem.affinity >= 60
        ? tpl.greetClose
        : mem.lastTier > 0 || mem.recommendedTier > 0
          ? tpl.greetMemory
          : tpl.greetReturn;
  const vars = {
    name: lt(guest.names),
    sushi: tierName(guest.favorite),
    fav: tierName(guest.favorite),
    last: tierName(mem.lastTier > 0 ? mem.lastTier : guest.favorite),
    visits: g.guests[guest.id] ?? 0,
    shop: g.shopName.trim() || S().shop,
    avg: reviewAvg(g) > 0 ? reviewAvg(g).toFixed(1) : "—",
  };
  const joiner = LANG === "en" || LANG === "ko" ? " " : "";
  return fillChatTemplate(pickSeeded(rng, pool), vars) + joiner + lt(CHAT_FLAVOR[guest.id] as LText);
}


/* 訂單硬規則：只點菜單已上架已解鎖的壽司 */
const orderTierCap = (g: Game) => menuCapTier(g);
/* 特餐只能選菜單菜：推薦組合取菜單低/中/高各一道（最高級也主推得到） */
const recommendedSpecials = (g: Game): number[] => {
  const pool = servePoolTiers(g);
  if (pool.length <= 3) return [...pool];
  const picks = [
    pool[0] as number,
    pool[Math.floor((pool.length - 1) / 2)] as number,
    pool[pool.length - 1] as number,
  ];
  return [...new Set(picks)].sort((a, b) => a - b);
};

function spawnCustomer(g: Game) {
  const taken = new Set(g.customers.map((c) => c.seat));
  const free = [0, 1, 2, 3, 4, 5].filter((s) => !taken.has(s));
  if (free.length === 0) return;
  const seat = free[Math.floor(Math.random() * free.length)] as number;
  // 開局節奏：第 3 位客人保證是貓客人，讓人很快看到小費與不同客人
  const isEarlyCat = g.spawned === 2;
  g.spawned += 1;
  const roll = Math.random();
  // 客人種類比例對齊微信版：美食家 7%+、貓 13%、貴客 10%+、熟客 18%（口碑/裝飾加成照微信公式）
  const repLv = repLevel(g);
  const decorBonus = g.expand.level >= 5 ? 1 : 0;
  const criticAt = 0.07 + repLv * 0.01 + decorBonus * 0.02;
  const catAt = criticAt + 0.13 * (currentEvent().id === "catfest" ? 1.5 : 1);
  const vipAt = catAt + 0.1 + repLv * 0.015 + decorBonus * 0.03;
  let kind: CustomerKind = isEarlyCat
    ? "cat"
    : roll < criticAt ? "critic"
    : roll < catAt ? "cat"
    : roll < vipAt ? "vip"
    : roll < vipAt + 0.18 ? "regular"
    : "normal";
  let guestId: string | undefined;
  if (kind === "critic") {
    if (g.served >= 15) guestId = "critic";
    else kind = "normal"; // 美食家故事客人服務滿 15 位後才登場（網頁版節奏）
  } else if (kind === "regular") {
    if (g.served >= 8) {
      const regulars = GUESTS.filter((x) => x.kind === "regular");
      const pick = regulars[Math.floor(Math.random() * regulars.length)] as GuestDef;
      guestId = pick.id;
    } else kind = "normal";
  }
  // 點餐硬規則：客人只點菜單已上架已解鎖的壽司，多道分佈由低到高遞減
  let order = rollMenuTier(g, kind);
  const pool = servePoolTiers(g);
  const specialCandidates =
    kind === "normal" || kind === "cat" || kind === "vip"
      ? g.specials.tiers.filter(
          (tier) => isSpecial(g, tier) && pool.includes(tier) && g.sushi.some((x) => !x.kind && x.tier === tier),
        )
      : [];
  const beltTiers = [...new Set(g.sushi.filter((x) => !x.kind && pool.includes(x.tier)).map((x) => x.tier))];
  // 帶上富余（份數>已有人點）只作小幅偏好：需求主體仍是菜單遞減分佈，
  // 不讓基礎菜堆滿帶子就把高級菜需求擠掉（合成意義）。
  const demandCount = new Map<number, number>();
  g.customers.forEach((c) => {
    demandCount.set(c.order, (demandCount.get(c.order) ?? 0) + 1);
    if (c.order2 !== undefined) demandCount.set(c.order2, (demandCount.get(c.order2) ?? 0) + 1);
  });
  const beltCount = new Map<number, number>();
  const oldestAge = new Map<number, number>();
  g.sushi.forEach((x) => {
    if (x.kind || x.golden || !pool.includes(x.tier)) return;
    beltCount.set(x.tier, (beltCount.get(x.tier) ?? 0) + 1);
    oldestAge.set(x.tier, Math.max(oldestAge.get(x.tier) ?? 0, g.time - x.bornAt));
  });
  const surplusTiers = beltTiers
    .filter((tier) => (beltCount.get(tier) ?? 0) > (demandCount.get(tier) ?? 0))
    .sort((a, b) =>
      ((beltCount.get(b) ?? 0) - (demandCount.get(b) ?? 0)) - ((beltCount.get(a) ?? 0) - (demandCount.get(a) ?? 0)) ||
      (oldestAge.get(b) ?? 0) - (oldestAge.get(a) ?? 0));
  if (specialCandidates.length > 0 && Math.random() < SPECIAL_ORDER_CHANCE * 0.5) {
    order = specialCandidates[Math.floor(Math.random() * specialCandidates.length)] as number;
  } else if (kind === "regular" && guestId && pool.includes((guestDef(guestId) as GuestDef).favorite) && Math.random() < 0.45) {
    order = (guestDef(guestId) as GuestDef).favorite; // 熟客最愛只在菜單上才點
  } else if (surplusTiers.length > 0 && Math.random() < 0.2) {
    order = rollMenuTier(g, kind, undefined, surplusTiers);
  }
  // 第5關起可能要兩種菜品（都是上架菜），也可能既要壽司又要飲料小菜副單
  let order2: number | undefined;
  if (g.stage.level >= 5 && Math.random() < 0.35 && pool.length > 1) {
    const surplus2 = surplusTiers.filter((tier) => tier !== order);
    order2 = surplus2.length > 0 && Math.random() < 0.2
      ? rollMenuTier(g, kind, order, surplus2)
      : rollMenuTier(g, kind, order);
    if (order2 === order) order2 = undefined;
  }
  // 擴建開放飲料小菜後，客人另外點一份上架的飲料或小菜（單種 55%、兩種都有 70%（飲料/小菜各約35%），只點一份）
  let drinkOrder: number | undefined;
  let sideOrder: number | undefined;
  {
    /* 副單只由服務員專送：沒雇服務員就不生成副單（不卡死、主單照常），
       主畫面茶水間會提示雇人；菜單上架決定副單種類/等級。 */
    const addonKinds = g.expand.waiters > 0
      ? (["drink", "side"] as const).filter(
          (k) => addonUnlocked(g, k) && menuTiersOf(g, k).length > 0,
        )
      : [];
    if (addonKinds.length > 0 && Math.random() < (addonKinds.length > 1 ? 0.70 : 0.55)) {
      const k = addonKinds[Math.floor(Math.random() * addonKinds.length)] as "drink" | "side";
      let lv = rollMenuDishLv(g, k) ?? undefined;
      if (lv !== undefined && (kind === "vip" || kind === "critic") && Math.random() < 0.3 && addonServePool(g, k).includes(lv + 1)) lv += 1;
      if (k === "drink") drinkOrder = lv;
      else sideOrder = lv;
    }
  }
  // 耐心跟著輸送帶一圈的時間走：帶上有他要的，至少等得到繞過來；
  // 點到帶上沒有的（要你現做），客人願意多等一圈多，不會壽司還沒做好就走
  // 耐心對齊微信版：貴客 40 / 美食家 48 / 其他 58 秒 + 訂單等級 x1.2，乘增益/口碑/擴建
  const patienceBase = kind === "vip" ? 40 : kind === "critic" ? 48 : 58;
  const summerBonus = currentEvent().id === "summer" ? 1.3 : 1;
  const patience = Math.round(
    (patienceBase + (order - 1) * 1.2) * summerBonus *
      reviewPatienceMult(g) * (viralActive(g) ? 0.8 : 1),
  );
  g.customers.push({
    id: g.nextId++, seat, kind, order, order2, drinkOrder, sideOrder,
    patience, maxPatience: patience,
    state: "waiting", stateTimer: 0,
    hue: Math.floor(Math.random() * 24),
    guestId,
    spawnedAt: g.time,
  });
}

/* 回覆挽回後客人回來再吃一次：有空位就入座點餐，沒空位回 false */
function seatReturnCustomer(
  g: Game,
  kind: CustomerKind,
  orderIn: number,
  guestId?: string,
): boolean {
  // 回來再吃的客人也只點菜單菜（最愛/舊評語菜不在菜單就改點菜單菜）
  const order = servePoolTiers(g).includes(orderIn) ? orderIn : rollMenuTier(g, kind);
  const taken = new Set(g.customers.map((c) => c.seat));
  const freeSeat = [0, 1, 2, 3, 4, 5].find((seat) => !taken.has(seat));
  if (freeSeat === undefined) return false;
  const patience = Math.round(
    (58 + (order - 1) * 1.2) * reviewPatienceMult(g) * (viralActive(g) ? 0.8 : 1),
  );
  g.customers.push({
    id: g.nextId++,
    seat: freeSeat,
    kind,
    order,
    patience,
    maxPatience: patience,
    state: "waiting",
    stateTimer: 0,
    hue: Math.floor(Math.random() * 24),
    guestId,
    spawnedAt: g.time,
  });
  return true;
}

/* ---------- 服務員送餐（茶水間 → 客人 → 茶水間） ---------- */

/* 人數跟 expand.waiters 同步：新雇的在茶水間待命出現 */
function syncWaiters(g: Game, shape: ShapeKind) {
  while (g.waiters.length < g.expand.waiters) {
    const home = waiterHomePos(shape, g.waiters.length);
    g.waiters.push({
      x: home.x, y: home.y, state: "idle", timer: 0,
      path: [], returnPath: [], facing: 1, carrying: false,
    });
  }
  if (g.waiters.length > g.expand.waiters) {
    g.waiters.length = g.expand.waiters;
  }
}

/* 遞餐點：座位往圓心拉 13 單位，站在軌道內緣遞給客人，
   不壓客人本體與頭上泡泡（服務員也畫在客人/壽司/泡泡之下）。 */
function deliveryTarget(seat: Pt): Pt {
  const dx = seat.x - 50;
  const dy = seat.y - 50;
  const len = Math.max(1, Math.hypot(dx, dy));
  return { x: seat.x - (dx / len) * 13, y: seat.y - (dy / len) * 13 };
}

/* 飲料/小菜成交結算：軌道轉到與服務員遞到共用同一套
   （付款、addons 計數、耐心回補 25%、連擊、popup）。 */
function settleAddon(
  g: Game, c: Customer, kind: "drink" | "side", lv: number,
  seat: Pt, mult: number, freshMult = 1, chargeCost = false,
) {
  if (chargeCost) {
    const cost = spawnCostOf(g, kind, lv);
    if (g.coins < cost) return false; // 結算時錢不夠就取消這單，不 clamp 照收
    g.coins -= cost;
    recordDish(g, kind, lv, seat.x, seat.y); // 服務員送的成交才進圖鑑（取消不算）
  }
  if (kind === "drink") c.drinkOrder = undefined;
  else c.sideOrder = undefined;
  c.patience = Math.min(c.maxPatience, c.patience + c.maxPatience * 0.15); // 對齊微信版
  g.combo += 1;
  g.comboTimer = currentEvent().id === "onsen" ? 22 : 14;
  g.bestCombo = Math.max(g.bestCombo, g.combo);
  g.daily.combo = Math.max(g.daily.combo, g.combo);
  const typeMult = // 對齊微信版：貴客 x2、美食家 x1.5、貓客人 x1.25
    c.kind === "critic" ? 1.5
    : c.kind === "vip" ? 2
    : c.kind === "cat" ? 1.25 * (currentEvent().id === "catfest" ? 1.5 : 1)
    : 1;
  const amt = dishPrice(g, kind, lv) * (1 + CONFIG.buffAddon * buffCount(g, "addon")) *
    freshMult * comboMult(g) * mult * typeMult;
  earn(g, amt);
  g.expand.addons += 1;
  g.daily.addons += 1;
  playSfx(kind === "drink" ? "tea" : "pop");
  addPopup(g, seat.x, seat.y - 12, S().addonPopup(dishName(kind, lv), fmt(amt)), kind === "drink" ? "#2a7fa8" : "#e0aa6e", true);
  return true;
}

function moveWaiter(w: WaiterAgent, dt: number, speed: number): boolean {
  let left = dt;
  while (left > 0 && w.path.length > 0) {
    const target = w.path[0] as Pt;
    const dx = target.x - w.x;
    const dy = target.y - w.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.01) { w.path.shift(); continue; }
    if (Math.abs(dx) > 0.05) w.facing = dx > 0 ? 1 : -1;
    const step = speed * left;
    if (dist <= step) {
      w.x = target.x; w.y = target.y;
      w.path.shift();
      left -= dist / speed;
    } else {
      w.x += (dx / dist) * step;
      w.y += (dy / dist) * step;
      left = 0;
    }
  }
  return w.path.length === 0;
}

function tickWaiters(
  g: Game, dt: number, shape: ShapeKind,
  seatPos: Pt[], _seatT: number[], _belt: Belt, mult: number,
) {
  syncWaiters(g, shape);
  if (g.waiters.length === 0) return;
  const tea = teaRoomPos(shape);
  const speed = waiterSpeed(g.expand.waiterLv);
  const orderOf = (c: Customer, kind: "drink" | "side") =>
    kind === "drink" ? c.drinkOrder : c.sideOrder;
  const validTarget = (w: WaiterAgent): Customer | null => {
    if (w.customerId === undefined || !w.kind || w.lv === undefined) return null;
    if (!addonServePool(g, w.kind).includes(w.lv)) return null; // 低於對應下限/下架了就不再送
    const c = g.customers.find((x) => x.id === w.customerId);
    if (!c || (c.state !== "waiting" && c.state !== "eating")) return null;
    return orderOf(c, w.kind) === w.lv ? c : null;
  };
  const startReturn = (w: WaiterAgent, carryingBack: boolean) => {
    w.state = "return";
    w.path = [...w.returnPath];
    w.carrying = carryingBack;
  };

  /* 派單（多服務員並行）：每一位空閒服務員各自接一單、同時出發，
     按心情值最低優先派，同一單不重複派（targeted 擋重複）。
     飲料小菜不上軌道，派單不再被帶上舊菜的 ETA 擋下；舊菜若先被
     客人拿走，validTarget 會讓在途服務員端回茶水間、不收錢。 */
  const targeted = new Set(
    g.waiters
      .filter((w) => w.state !== "idle" && w.state !== "return" && w.customerId !== undefined && w.kind)
      .map((w) => `${w.customerId}:${w.kind}`),
  );
  const orders: { c: Customer; kind: "drink" | "side"; lv: number }[] = [];
  const waiting = g.customers
    .filter((c) => c.state === "waiting" || c.state === "eating")
    .sort(byMood); // 心情最低的副單先派
  for (const c of waiting) {
    if (addonUnlocked(g, "drink") && c.drinkOrder !== undefined && addonServePool(g, "drink").includes(c.drinkOrder))
      orders.push({ c, kind: "drink", lv: c.drinkOrder });
    if (addonUnlocked(g, "side") && c.sideOrder !== undefined && addonServePool(g, "side").includes(c.sideOrder))
      orders.push({ c, kind: "side", lv: c.sideOrder });
  }
  /* 派單前先查餘額：扣掉已在途訂單預留的食材費，剩下的夠付才派新單 */
  let availableCoins = g.coins - g.waiters.reduce(
    (sum, w) => sum + (w.state !== "idle" && w.state !== "return" && w.kind && w.lv !== undefined
      ? spawnCostOf(g, w.kind, w.lv) : 0),
    0,
  );
  g.waiters.forEach((w, idx) => {
    if (w.state !== "idle") return;
    const home = waiterHomePos(shape, idx);
    w.x = home.x; w.y = home.y;
    for (const order of orders) {
      const key = `${order.c.id}:${order.kind}`;
      if (targeted.has(key)) continue;
      const target = deliveryTarget(seatPos[order.c.seat] as Pt);
      const orderCost = spawnCostOf(g, order.kind, order.lv);
      if (availableCoins < orderCost) continue; // 錢不夠就不派單，之後有錢再送（副單不擋主單）
      /* 正上方座位直線會穿過茶水間櫃檯，改走右側走道繞過去 */
      const via: Pt[] =
        target.y < tea.y - 10 && Math.abs(target.x - 50) < 12
          ? [{ x: 62, y: tea.y + 5 }, { x: 62, y: target.y + 9 }]
          : [];
      w.state = "pickup";
      w.timer = 0.7;
      w.customerId = order.c.id;
      w.kind = order.kind;
      w.lv = order.lv;
      w.carrying = false;
      w.path = [...via, target];
      w.returnPath = [...via].reverse().concat([home]);
      targeted.add(key);
      availableCoins -= orderCost;
      break;
    }
  });

  for (const w of g.waiters) {
    if (w.state === "pickup") {
      w.timer -= dt;
      if (w.timer <= 0) {
        if (!validTarget(w)) {
          w.state = "idle";
          w.customerId = undefined; w.kind = undefined; w.lv = undefined;
          w.path = []; w.returnPath = [];
        } else {
          w.carrying = true;
          w.state = "deliver";
        }
      }
    } else if (w.state === "deliver") {
      if (!validTarget(w)) {
        startReturn(w, true); // 客人走了/軌道先滿足：端回茶水間，不收錢
      } else if (moveWaiter(w, dt, speed)) {
        w.state = "handover";
        w.timer = 0.4;
      }
    } else if (w.state === "handover") {
      w.timer -= dt;
      if (w.timer <= 0) {
        const c = validTarget(w);
        const settled = !!(c && w.kind && w.lv !== undefined &&
          settleAddon(g, c, w.kind, w.lv, seatPos[c.seat] as Pt, mult, 1, true));
        startReturn(w, !settled); // 沒成交（客人走了/錢不夠取消）就端回茶水間
      }
    } else if (w.state === "return") {
      if (moveWaiter(w, dt, speed)) {
        w.state = "idle";
        w.customerId = undefined; w.kind = undefined; w.lv = undefined;
        w.carrying = false;
        w.returnPath = [];
      }
    }
  }
}

/* 同菜預留（心情值優先，老闆回饋：前面新客人一直點同一道高級菜，後面客人等不到就走）：
   同一種菜的需求按心情值最低→先到排隊（新客人心情滿排後面），帶上每份菜
   預留給排隊靠前的客人，預留菜轉過其他同需求客人面前不被搶吃；他吃到/
   離開/訂單變化後立刻釋放給下一位。心情低於一半是硬優先：只要佇列裡有人
   心情 <50%，同級菜全部預留給低心情佇列（輪流分配），心情高的客人一份
   都不能搶，他面前轉到的同級菜必吃；沒人低於一半時富餘的菜不預留。
   雙菜品兩道、舊飲料小菜各自算一份需求。金盤是限時獎勵不預留。 */
function refreshReservations(g: Game, seatT: number[], gone?: Set<number>) {
  /* 粘性預留（深挖模擬根因）：舊版每幀按「離誰最近」全量重排，菜一轉過預留
     客人面前就被改派給下一位，下一位面前又改派回去，一份菜換主上千次、
     轉很多圈誰都吃不到。現在預留定下就粘住，主人還在場且還點這道就不換人；
     只有吃到/離開/訂單變化才釋放。唯一例外：心情<50%的客人沒菜時，
     可從心情>=50%的客人手裡接過一份（心情硬優先）。 */
  const prev = new Map(g.sushi.map((x) => [x.id, x.reservedFor]));
  for (const x of g.sushi) x.reservedFor = undefined;
  for (const c of g.customers) c.reservedCount = 0;
  const byKey = new Map<string, Customer[]>();
  const waiting = g.customers
    .filter((c) => c.state === "waiting")
    .sort(byMood);
  for (const c of waiting) {
    const keys = [`s:${c.order}`];
    if (c.order2 !== undefined) keys.push(`s:${c.order2}`);
    if (c.drinkOrder !== undefined) keys.push(`drink:${c.drinkOrder}`);
    if (c.sideOrder !== undefined) keys.push(`side:${c.sideOrder}`);
    for (const k of keys) {
      const arr = byKey.get(k) ?? [];
      arr.push(c);
      byKey.set(k, arr);
    }
  }
  for (const [key, queue] of byKey) {
    const pool = g.sushi.filter(
      (x) => !x.golden && !(gone?.has(x.id)) && `${x.kind ?? "s"}:${x.tier}` === key,
    );
    const assigned = new Set<Sushi>();
    const got = new Set<Customer>();
    const distTo = (c: Customer, x: Sushi) => (((seatT[c.seat] ?? 0) - x.t) % 1 + 1) % 1;
    const nearest = (c: Customer, list: Sushi[]) =>
      list.slice().sort((a, b) => distTo(c, a) - distTo(c, b))[0] as Sushi;
    const assign = (c: Customer, item: Sushi) => {
      item.reservedFor = c.id;
      c.reservedCount = (c.reservedCount ?? 0) + 1;
      assigned.add(item);
      got.add(c);
    };
    // 1) 粘住舊預留
    for (const c of queue) {
      const mine = pool.find((x) => !assigned.has(x) && prev.get(x.id) === c.id);
      if (mine) assign(c, mine);
    }
    // 2) 沒預留的按心情佇列補；低心情沒菜時從高心情客人接過
    for (const c of queue) {
      if (got.has(c)) continue;
      const free = pool.filter((x) => !assigned.has(x));
      if (free.length > 0) { assign(c, nearest(c, free)); continue; }
      if (moodFrac(c) < 0.5) {
        const stealable = pool.filter((x) => {
          const o = queue.find((q) => q.id === x.reservedFor);
          return o !== undefined && moodFrac(o) >= 0.5;
        });
        if (stealable.length > 0) {
          const item = nearest(c, stealable);
          const owner = queue.find((q) => q.id === item.reservedFor) as Customer;
          owner.reservedCount = Math.max(0, (owner.reservedCount ?? 0) - 1);
          got.delete(owner);
          assigned.delete(item);
          assign(c, item);
        }
      }
    }
    /* 心情 <50% 硬優先：富餘的同級菜也輪流預留給低心情佇列，不開放搶吃；
       沒人低於一半時富餘菜維持不預留，誰轉到誰吃。 */
    const lowMood = queue.filter((c) => moodFrac(c) < 0.5);
    let turn = 0;
    for (;;) {
      const free = pool.filter((x) => !assigned.has(x));
      if (free.length === 0 || lowMood.length === 0) break;
      const c = lowMood[turn % lowMood.length] as Customer;
      turn += 1;
      assign(c, nearest(c, free));
    }
  }
}
/* 預留只限同菜同級：沒預留、預留給他、或這份菜根本不是預留客人點的那道
   （別級/別種），都不擋。17級預留絕不影響18級被吃，主單預留不擋副單，各級獨立。 */
const canTakeReserved = (g: Game, c: Customer, x: Sushi) => {
  if (x.reservedFor === undefined || x.reservedFor === c.id) return true;
  const owner = g.customers.find((o) => o.id === x.reservedFor && o.state === "waiting");
  if (!owner) return true; // 預留客人已不在場，旗標失效不擋人
  const ownerWants = x.kind === "drink" ? owner.drinkOrder === x.tier
    : x.kind === "side" ? owner.sideOrder === x.tier
    : owner.order === x.tier || owner.order2 === x.tier;
  return !ownerWants;
};

function tickGame(g: Game, dt: number) {
  g.time += dt;
  /* 浮字過期就移除，不留在 DOM 裡累積 */
  if (g.popups.length > 0) {
    g.popups = g.popups.filter((pop) => g.time - pop.bornAt < (pop.life ?? CONFIG.popupLifeSec));
  }
  if (g.daily.date !== todayKey()) {
    g.daily = { date: todayKey(), served: 0, earned: 0, merges: 0, cats: 0, high: 0, combo: 0, reviews: 0, addons: 0, claimed: [] };
  }
  ensureWeekBase(g); // 本週收入基線：開局建立、跨週（週一）自動重置，不等開榜才算
  if (g.specials.date !== todayKey() ||
      g.specials.tiers.some((t) => !servePoolTiers(g).includes(t))) {
    // 每日特餐自動選好菜單菜（特餐只能選菜單菜），玩家可自己換
    g.specials = { date: todayKey(), tiers: recommendedSpecials(g) };
  }
  ensureRepDay(g);
  // 爆紅結算：服務達標且離開不多 = 撐過去拿大獎勵；沒撐住星等下跌
  if (g.rep.viralUntilTs > 0 && Date.now() >= g.rep.viralUntilTs) {
    const servedDelta = g.served - g.rep.viralServedStart;
    const leftDelta = g.rep.leftTotal - g.rep.viralLeftStart;
    g.rep.viralUntilTs = 0;
    g.rep.viralCooldownUntilTs = Date.now() + VIRAL_COOLDOWN_MS;
    if (servedDelta >= VIRAL_NEED_SERVED && leftDelta <= VIRAL_MAX_LEFT) {
      const reward = Math.round(2500 * Math.pow(1.6, g.prestige));
      earn(g, reward);
      g.tokens += 10;
      g.tokensEarned += 10;
      g.rep.viralWins += 1;
      awardPoints(g, 10);
      playSfx("fanfare");
      addPopup(g, 50, 26, S().viralWin(fmt(reward), 10), "#c98a1b", true);
    } else {
      // 星等下跌：累計星等扣 2（平均不低於 1 星）
      g.reviewStats.stars = Math.max(
        g.reviewStats.count,
        g.reviewStats.stars - 2,
      );
      playSfx("leave");
      addPopup(g, 50, 26, S().viralFail, "#a3b3d6", true);
    }
  }
  // 限時急單：偶爾出現，限時內賣出指定壽司拿額外獎勵；急單只認菜單菜
  if (g.rush && !servePoolTiers(g).includes(g.rush.tier)) g.rush = null;
  if (g.rush && g.time > g.rush.until) {
    addPopup(g, 50, 40, S().rushExpired, "#a3b3d6", true);
    g.rush = null;
    g.rushTimer = 75 + Math.random() * 60;
  } else if (!g.rush && g.served >= 15) {
    g.rushTimer -= dt;
    if (g.rushTimer <= 0) {
      const tier = rollMenuTier(g);
      g.rush = {
        tier,
        until: g.time + 35, // 對齊微信版：35 秒限時、獎勵售價 x2（下限 300）
        reward: Math.max(300, Math.round(sushiPrice(tier) * 2 * globalMult(g))),
      };
      playSfx("rush");
      addPopup(g, 50, 40, S().rushTitle(tierName(tier)), "#e4572e", true);
    }
  }
  const branch = BRANCHES[g.branch] as BranchDef;
  const belt = BELTS[branch.shape];
  const slots = SLOTS[branch.shape];
  const seatT = SEAT_T[branch.shape];
  const seatPos = SEAT_POS[branch.shape];
  const mult = globalMult(g);

  // 收益速率估計（離線收益用）
  g.earnWindow *= Math.exp(-dt / 18);
  const instantRate = g.earnWindow / 18;
  g.rateEma += (instantRate - g.rateEma) * Math.min(1, dt / 6);

  // 連擊衰減（斷掉時給個提示，不要默默消失）
  if (g.combo > 0) {
    g.comboTimer -= dt;
    if (g.comboTimer <= 0) {
      if (g.combo >= 5) addPopup(g, 50, 42, S().comboEnd(g.combo), "#a3b3d6", true);
      g.combo = 0;
    }
  }

  // 客人生成：開局先來 3 位學基本循環，之後座位越空補越快
  g.spawnTimer -= dt;
  const maxCustomers = 4 + (g.expand.level >= 1 ? 1 : 0) + (g.expand.level >= 4 ? 1 : 0); // 座位數對齊微信版
  if (g.spawnTimer <= 0) {
    const waitingCount = g.customers.filter((c) => c.state === "waiting").length;
    if (waitingCount < maxCustomers) {
      spawnCustomer(g);
    }
    g.spawnTimer = viralActive(g) ? 0.8 : waitingCount < 2 ? 1.2 : 2.6;
  }

  /* 破產不死鎖（緊急出餐保底）：買不起最便宜的上架菜、帶上沒有客人要的菜、
     也沒有收銀站能靠繞圈賺錢時，廚師免費從出餐口補一份最低級上架壽司救急
     （不計圖鑑，不能靠保底刷菜）。帶滿也補（暫時超上限一份），不回收任何舊菜；
     已有一份保底菜在帶上就等客人點它，不重複免費補。 */
  {
    const broke = g.coins < cheapestSpawnCost(g);
    const chefTier = menuBaseTier(g); // 保底菜 = 菜單最低級基礎菜
    const sellable = g.sushi.some(
      (x) => x.golden || g.customers.some(
        (c) => c.state === "waiting" &&
          (x.kind === "drink" ? c.drinkOrder === x.tier
            : x.kind === "side" ? c.sideOrder === x.tier
            : c.order === x.tier || c.order2 === x.tier),
      ),
    );
    const hasIncome = g.gates.some((gt) => gt.type === "coin");
    const rescueOnBelt = g.sushi.some((x) => !x.kind && x.tier === chefTier);
    if (broke && !sellable && !hasIncome && !rescueOnBelt) {
      g.chefTimer -= dt;
      if (g.chefTimer <= 0) {
        const tPos = serveProgressOf(g);
        g.sushi.push({
          id: g.nextId++, tier: chefTier, t: tPos, fresh: 100,
          boostUntil: 0, boostMult: 1, bornAt: g.time,
        });
        servePopup(g, posAt(belt, tPos), "sushi", chefTier, "#a3b3d6", { prefix: S().chefRestock });
        g.chefTimer = 2.5;
      }
    } else {
      g.chefTimer = 1;
    }
  }

  // 自動化：自動出餐與自動拼盤都只靠今日廣告，各自可手動暫停（計時器凍結、權益保留）。
  // 成本照扣，金幣不足暫停提示
  {
    const adOn = autoAdActive(g);
    const spawnActive = adOn && !g.auto.pausedSpawn;
    const mergeActive = adOn && !g.auto.pausedMerge;
    if (spawnActive) {
      g.autoTimers.spawn -= dt;
      if (g.autoTimers.spawn <= 0) {
        g.autoTimers.spawn = autoSpawnInterval();
        /* 自動出餐節制：客人要的菜夠了或帶上佔用過高就停，
           只在需求未滿足或帶上菜太少時出，不浪費食材錢；
           軌道達/超過上限（調低設定時帶上可能已超）一律不出餐 */
        if (g.sushi.length < beltCap(g) && autoSpawnWanted(g)) {
          if (g.coins < cheapestSpawnCost(g)) {
            if (g.time > g.autoTimers.warnAt) {
              g.autoTimers.warnAt = g.time + 30;
              addPopup(g, 50, 40, S().autoNoCoins, "#e4572e", true);
            }
          } else {
            // 自動出餐只出基礎菜當合成材料；一律從固定出餐口出現
            const roll = rollServeDish(g, "auto");
            const cost = spawnCostOf(g, roll.kind, roll.tier);
            if (g.coins >= cost) {
              const tPos = serveProgressOf(g);
              const pos = posAt(belt, tPos);
              g.coins -= cost;
              g.sushi.push({
                id: g.nextId++,
                ...(roll.kind !== "sushi" ? { kind: roll.kind } : {}),
                tier: roll.tier, t: tPos, fresh: 100,
                boostUntil: 0, boostMult: 1, bornAt: g.time,
              });
              g.collection[roll.tier] = (g.collection[roll.tier] ?? 0) + 1;
              unlockTier(g, roll.tier, pos.x, pos.y);
              servePopup(g, pos, "sushi", roll.tier, "#3ec6a7", { prefix: S().autoPopup, fee: cost });
              if (roll.crit) applyServeCrit(g, roll.tier, tPos, pos); // 暴擊不跳級：多一份基礎菜/金幣
            }
          }
        }
      }
    }
    if (mergeActive) {
      g.autoTimers.merge -= dt;
      if (g.autoTimers.merge <= 0) {
        /* 自動合成照定版規則（見 AUTO_MERGE_MIN_AGE_SEC 註解全文）：
           留夠等該級客人份數、富餘才合，產出夾菜單上限、冷卻約 2~3 秒。
           沒東西合就暫停等待：短間隔重查、不扣錢不硬合，有得合才走完整冷卻 */
        const best = autoMergePair(g);
        g.autoTimers.merge = best ? autoMergeInterval() : 0.8;
        if (best) {
          const cost = pairMergeCost(g, best);
          if (g.coins >= cost) {
            g.coins -= cost;
            g.daily.merges += 1;
            const partnerPos = posAt(belt, best.b.t);
            addPopup(g, partnerPos.x, partnerPos.y - 5, S().mergePartner, "#a987dd");
            g.sushi = g.sushi.filter((x) => x.id !== best.b.id);
            const keep = best.a;
            const crit = Math.random() < critChance(g);
            const newTier = mergeResultTier(g, best.kind, keep.tier, crit);
            const didCrit = newTier === keep.tier + 2;
            keep.tier = newTier;
            keep.fresh = 100;
            keep.warned = false;
            keep.bornAt = g.time; // 合成產出滿 AUTO_MERGE_MIN_AGE_SEC 秒才可再自動合（定版規則①）
            const pos = posAt(belt, keep.t);
            playSfx("merge");
            if (best.kind === "sushi") unlockTier(g, keep.tier, pos.x, pos.y);
            else recordDish(g, best.kind, keep.tier, pos.x, pos.y);
            addPopup(g, pos.x, pos.y - 6, didCrit ? S().mergeCrit(itemName(best.kind, keep.tier)) : `${S().autoPopup} ${itemName(best.kind, keep.tier)}`, didCrit ? "#f0b84a" : "#a987dd", didCrit);
          } else if (g.time > g.autoTimers.warnAt) {
            g.autoTimers.warnAt = g.time + 30;
            addPopup(g, 50, 40, S().autoNoCoins, "#e4572e", true);
          }
        }
      }
    }
  }

  // 關卡封頂結算（50關打完給獎勵停在50；一般升關改付費，見 applyStageUp）
  {
    const goal = stageGoal(g);
    if (g.stage.level === STAGE_CAP && !g.stage.cappedDone && goal.have >= goal.need) {
      const reward = stageRewardCoins(g);
      earn(g, reward);
      if (!g.buffs.picks[String(g.stage.level)] && !g.buffs.pending.includes(g.stage.level))
        g.buffs.pending = [...g.buffs.pending, g.stage.level];
      g.stage.cappedDone = 1;
      snapshotStage(g);
      playSfx("fanfare");
      addPopup(g, 50, 30, S().stageCapDone(fmt(reward)), "#f0b84a", true);
    }
    /* 雙條件達成不自動升關：主畫面出現升關按鈕，付費才升（applyStageUp） */
    if (!g.stage.sideDone) {
      const side = stageSideGoal(g);
      if (side.have >= side.need) {
        g.stage.sideDone = 1;
        const reward = stageSideReward(g);
        earn(g, reward);
        playSfx("claim");
        addPopup(g, 50, 34, S().stageSideDone(fmt(reward)), "#3ec6a7", true);
      }
    }
  }

  // 稀有金盤：偶爾出現一盤金光壽司，限時點到拿大獎勵
  if (g.served >= 20 && !g.sushi.some((x) => x.golden)) { // 對齊微信版：服務 20 位後金盤出現
    g.goldTimer -= dt;
    if (g.goldTimer <= 0) {
      if (g.sushi.length < beltCap(g)) {
        const tier = rollMenuTier(g);
        g.sushi.push({
          id: g.nextId++, tier, t: Math.random(), fresh: 100,
          boostUntil: 0, boostMult: 1, bornAt: g.time,
          golden: true,
          goldenUntil: g.time + GOLD_LIFETIME,
          goldenSafeUntil: 0, // 不再有保護期：金盤客人優先吃
        });
        g.collection[tier] = Math.max(g.collection[tier] ?? 0, 0);
        playSfx("golden");
        addPopup(g, 50, 34, S().goldAppear, "#c98a1b", true);
        g.goldTimer = 70 + Math.random() * 70; // 對齊微信版
      } else {
        g.goldTimer = 10;
      }
    }
  }
  const goldGone = g.sushi.filter(
    (x) => x.golden && g.time > (x.goldenUntil ?? 0),
  );
  if (goldGone.length > 0) {
    for (const x of goldGone) {
      const pos = posAt(belt, x.t);
      const cons = Math.max(500, sushiPrice(Math.min(x.tier, menuCapTier(g))) * 1.5 * mult); // 對齊微信版：金盤離場補售價 x1.5
      earn(g, cons);
      addPopup(g, pos.x, pos.y - 5, `${S().goldGone} +${fmt(cons)}`, "#c98a1b", true);
    }
    g.sushi = g.sushi.filter((x) => !goldGone.includes(x));
  }

  /* 舊飲料小菜（改版前上軌道的存量）：有人點同種同級就留著讓他拿走吃完；
     沒人點的直接清除並退回食材費（出餐成本），不再新出、不佔軌道位置。
     沒雇服務員時，沒有舊菜可拿的副單直接取消，不讓客人乾等卡死。 */
  {
    const wantedAddon = (kind: "drink" | "side", lv: number) =>
      g.customers.some(
        (c) => (c.state === "waiting" || c.state === "eating") &&
          (kind === "drink" ? c.drinkOrder : c.sideOrder) === lv,
      );
    const legacyGone = g.sushi.filter(
      (x) => (x.kind === "drink" || x.kind === "side") && !wantedAddon(x.kind, x.tier),
    );
    if (legacyGone.length > 0) {
      const refund = legacyGone.reduce(
        (sum, x) => sum + spawnCostOf(g, x.kind as "drink" | "side", x.tier), 0,
      );
      g.coins += refund; // 退食材費，不是收益，不進 totalEarned
      g.sushi = g.sushi.filter((x) => !legacyGone.includes(x));
      const tea = teaRoomPos(branch.shape);
      addPopup(g, tea.x, tea.y - 10, S().legacyDishRefund(legacyGone.length, fmt(refund)), "#a3b3d6", true);
    }
    if (g.expand.waiters === 0) {
      for (const c of g.customers) {
        if (c.drinkOrder !== undefined && !g.sushi.some((x) => x.kind === "drink" && x.tier === c.drinkOrder))
          c.drinkOrder = undefined;
        if (c.sideOrder !== undefined && !g.sushi.some((x) => x.kind === "side" && x.tier === c.sideOrder))
          c.sideOrder = undefined;
      }
    }
  }

  /* 服務員送餐（多位並行）：先送到再扣耐心，趕在客人走掉前遞到能救回來。
     飲料小菜一律專送不上軌道；沒服務員時副單不生成（見 spawnCustomer）。 */
  tickWaiters(g, dt, branch.shape, seatPos, seatT, belt, mult);

  // 客人耐心（茶水站奉茶回復，見站點觸發）
  for (const c of g.customers) {
    if (c.state === "waiting") {
      c.patience -= dt;
      if (g.time - (c.spawnedAt ?? g.time) > c.maxPatience * 2.5) c.patience = Math.min(c.patience, 0);
      if (c.patience <= 0) {
        c.state = "leaving";
        c.stateTimer = 0.9;
        const comboHurt = g.combo >= 4;
        g.combo = Math.floor(g.combo / 2);
        const p = seatPos[c.seat] as Pt;
        playSfx("leave");
        addPopup(g, p.x, p.y - 5, comboHurt ? S().waitedCombo : S().waited, "#a3b3d6");
        // 等太久離開的客人也會留下點評（依店裡服務狀況算星等）
        if (shouldReview(g, c, "left")) {
          pushReview(
            g,
            buildReview(g, c, "left", {
              fresh: 0,
              special: isSpecial(g, c.order),
              golden: false,
            }),
            p.x,
            p.y - 9,
          );
        }
      }
    } else {
      c.stateTimer -= dt;
      // 吃完離席時把點評貼上點評牆
      if (c.state === "eating" && c.stateTimer <= 0 && c.pendingReview) {
        const p = seatPos[c.seat] as Pt;
        pushReview(g, c.pendingReview, p.x, p.y - 9);
        c.pendingReview = undefined;
      }
    }
  }
  g.customers = g.customers.filter((c) => c.state === "waiting" || c.stateTimer > 0);

  // 同菜預留：耐心每幀變，預留佇列跟著重排（等最久優先，新客人不搶吃）
  refreshReservations(g, seatT);

  // 壽司移動 + 站點 + 客人吃壽司
  const eaten = new Set<number>();
  const mergedAway = new Set<number>();
  for (const s of g.sushi) {
    if (eaten.has(s.id) || mergedAway.has(s.id)) continue;
    const boost = g.time < s.boostUntil ? s.boostMult : 1;
    const dist = BELT_SPEED * boost * dt;
    const prev = s.t;
    const next = prev + dist / belt.length;
    s.t = next % 1;
    // 新鮮度：掉多快看分店進度，前期慢、後期快（見 FRESH_DECAY_PER_LAP）
    const decay =
      (FRESH_DECAY_PER_LAP[Math.min(g.branch, FRESH_DECAY_PER_LAP.length - 1)] ?? 15) *
      (currentEvent().id === "sakura" ? 0.7 : 1) *
      Math.max(0.5, 1 - CONFIG.buffFresh * buffCount(g, "fresh"));
    // 不回收：新鮮度降到下限 0 就停，餐留在帶上繼續轉（售價保底、客人照吃）
    if (!s.golden) s.fresh = Math.max(0, s.fresh - (dist / belt.length) * decay * (s.kind ? 2 : 1));
    const pos = posAt(belt, s.t);
    // 先提醒、再懲罰：快不新鮮時浮字提醒一次，給玩家反應時間
    if (s.fresh < 30 && s.fresh > 0 && !s.warned) {
      s.warned = true;
      addPopup(g, pos.x, pos.y - 5, S().staleSoon(itemName(s.kind, s.tier)), "#d97f36");
    }

    // 站點觸發
    for (const gate of g.gates) {
      const slot = slots[gate.slot];
      if (!slot) continue;
      const hit =
        crossed(prev, next, slot.t) ||
        (slot.extraT !== undefined && crossed(prev, next, slot.extraT));
      if (!hit) continue;
      const gatePos = gateDisplayPos(branch.shape, gate.slot);
      if (gate.type === "coin") {
        const sameType = g.gates.filter((x) => x.type === "coin").length;
        const amount =
          itemValue(g, s) * (0.45 + 0.18 * (gate.level - 1)) * 0.12 /
          Math.sqrt(Math.max(1, sameType)) * mult *
          (currentEvent().id === "star" ? 1.3 : 1); // 對齊微信版收銀站（含同種遞減）
        earn(g, amount);
        playSfx("coin");
        addPopup(g, gatePos.x, gatePos.y - 4, `+${fmt(amount)}`, "#c98a1b");
      } else if (gate.type === "speed") {
        s.boostMult = speedGateMult(gate.level);
        s.boostUntil = g.time + speedGateSec(gate.level);
        playSfx("speed");
        addPopup(g, gatePos.x, gatePos.y - 4, S().rush(s.boostMult.toFixed(1), speedGateSec(gate.level)), "#2fae9c");
      } else if (gate.type === "fresh") {
        playSfx("fresh");
        const before = s.fresh;
        s.fresh = Math.min(100, s.fresh + freshGateAmt(gate.level));
        if (s.fresh > 50) s.warned = false;
        if (before > 92) {
          const sameType = g.gates.filter((x) => x.type === "fresh").length;
          const tip = itemValue(g, s) * 0.03 * gate.level / Math.sqrt(Math.max(1, sameType)) * mult;
          earn(g, tip);
          addPopup(g, gatePos.x, gatePos.y - 4, S().freshTip(fmt(tip)), "#3ec6a7");
        } else {
          // 浮字顯示實際回復量（被 100 上限吃掉的部分不灌水）
          addPopup(g, gatePos.x, gatePos.y - 4, S().keepFresh(Math.round(s.fresh - before)), "#3ec6a7");
        }
      } else if (gate.type === "merge") {
        /* 主廚站也是自動合成，照定版規則（見 AUTO_MERGE_MIN_AGE_SEC 註解全文）：
           年齡門檻與 need 與自動拼盤同一條，產出夾菜單上限（可經未上架中間等級）；
           低於基礎菜的舊菜主廚順手升級一等（同樣夾上限），不再占軌道。 */
        const belowFloor = !s.kind && s.tier < menuBaseTier(g);
        if (!s.golden && belowFloor && s.tier + 1 <= menuCapTier(g) && isUnlocked(g, "sushi", s.tier + 1) &&
            g.time - s.bornAt >= AUTO_MERGE_MIN_AGE_SEC &&
            g.time >= gate.cooldownUntil) {
          s.tier += 1;
          s.fresh = 100;
          s.warned = false;
          gate.cooldownUntil = g.time + mergeGateCooldown(gate.level);
          playSfx("merge");
          unlockTier(g, s.tier, pos.x, pos.y);
          addPopup(g, gatePos.x, gatePos.y - 5, S().mergedTo(itemName(s.kind, s.tier)), "#ff7a59", true);
        } else if (
          !s.golden &&
          !s.kind && // 舊飲料小菜不合成，只等客人拿走或清除退款
          g.time - s.bornAt >= AUTO_MERGE_MIN_AGE_SEC &&
          s.tier + 1 <= menuCapTier(g) && // 主廚站合成產出夾菜單上限
          isUnlocked(g, "sushi", s.tier + 1) &&
          g.time >= gate.cooldownUntil &&
          Math.random() < mergeGateChance(gate.level)
        ) {
          const waitingCount = autoMergeWaitingCount(g);
          const sameTierLeft = g.sushi.filter((o) => !o.kind && o.tier === s.tier && !o.golden && !eaten.has(o.id) && !mergedAway.has(o.id)).length;
          const need = autoMergeNeed(g, s.tier, waitingCount, (id) => eaten.has(id) || mergedAway.has(id));
          const partner = sameTierLeft >= need ? g.sushi
            .filter((o) => o.id !== s.id && !o.kind && o.tier === s.tier && !o.golden && !eaten.has(o.id) && !mergedAway.has(o.id) && g.time - o.bornAt >= AUTO_MERGE_MIN_AGE_SEC)
            .sort((a, b) => Number(a.reservedFor !== undefined) - Number(b.reservedFor !== undefined) || a.bornAt - b.bornAt)[0]
            : undefined;
          if (partner) {
            mergedAway.add(partner.id);
            const partnerPos = posAt(belt, partner.t);
            addPopup(g, partnerPos.x, partnerPos.y - 5, S().mergePartner, "#ff7a59");
            g.daily.merges += 1;
            s.tier += 1;
            s.fresh = 100;
            s.warned = false;
            s.bornAt = g.time;
            gate.cooldownUntil = g.time + mergeGateCooldown(gate.level);
            playSfx("merge");
            if (!s.kind) unlockTier(g, s.tier, pos.x, pos.y);
            else recordDish(g, s.kind, s.tier, pos.x, pos.y);
            addPopup(g, gatePos.x, gatePos.y - 5, S().mergedTo(itemName(s.kind, s.tier), Math.round(mergeGateChance(gate.level) * 100)), "#ff7a59", true);
          }
        }
      } else if (gate.type === "tea") {
        // 茶水站：奉茶回復全場等候客人的耐心（原招呼員併入），有冷卻避免洗版
        if (g.time >= gate.cooldownUntil) {
          gate.cooldownUntil = g.time + 6;
          let helped = false;
          const teaAmt = teaGateSec(gate.level) * (1 + CONFIG.buffTea * buffCount(g, "tea"));
          for (const c of g.customers) {
            // 茶水只補到心情一半：回滿會讓心情優先永遠不觸發
            if (c.state === "waiting" && c.patience < c.maxPatience * 0.5) {
              c.patience = Math.min(c.maxPatience * 0.5, c.patience + teaAmt);
              helped = true;
            }
          }
          playSfx("tea");
          if (helped) {
            addPopup(g, gatePos.x, gatePos.y - 4, S().teaServed(teaAmt.toFixed(1)), "#7fae4c");
          } else {
            const tip = 2 * gate.level / Math.sqrt(Math.max(1, g.gates.filter((x) => x.type === "tea").length)) * mult; // 對齊微信版茶資
            earn(g, tip);
            addPopup(g, gatePos.x, gatePos.y - 4, S().teaTip(fmt(tip)), "#7fae4c");
          }
        }
      }
    }

    // 客人拿舊飲料/小菜（改版前存量）：點了哪種哪級，轉到面前就拿走付錢，
    // 心情小回補。新副單一律服務員專送，這條只消化舊菜，結算共用 settleAddon。
    if (s.kind === "drink" || s.kind === "side") {
      for (const c of [...g.customers].sort(byMood)) {
        if (c.state !== "waiting" && c.state !== "eating") continue;
        const ordered = s.kind === "drink" ? c.drinkOrder : c.sideOrder;
        if (ordered !== s.tier) continue;
        if (!canTakeReserved(g, c, s)) continue; // 預留給心情更低的客人，不搶
        if (!inFrontOfSeat(prev, next, s.t, seatT[c.seat] as number)) continue;
        eaten.add(s.id);
        settleAddon(g, c, s.kind, s.tier, seatPos[c.seat] as Pt, mult, freshFactor(g, s.fresh));
        refreshReservations(g, seatT, eaten); // 拿到就釋放，他名下其他預留轉給下一位
        break;
      }
      continue;
    }

    // 客人吃壽司：候選按心情值最低優先，面前窗口內必吃（見 inFrontOfSeat）
    for (const c of [...g.customers].sort(byMood)) {
      if (c.state !== "waiting" || (c.order !== s.tier && c.order2 !== s.tier)) continue;
      if (!canTakeReserved(g, c, s)) continue; // 預留給心情更低的客人，不搶
      if (!inFrontOfSeat(prev, next, s.t, seatT[c.seat] as number)) continue;
      eaten.add(s.id);
      const dualPartial = c.order2 !== undefined;
      if (dualPartial) {
        const remain = s.tier === c.order ? (c.order2 as number) : c.order;
        c.order = remain;
        c.order2 = undefined;
        c.dualDone = true;
        c.patience = Math.min(c.maxPatience, c.patience + c.maxPatience * 0.4);
      } else {
        c.state = "eating";
        c.stateTimer = 1.1;
      }
      g.combo += 1;
      g.comboTimer = currentEvent().id === "onsen" ? 22 : 14;
      g.bestCombo = Math.max(g.bestCombo, g.combo);
      if (!dualPartial) g.served += 1;
      recordFirstEvent("first_serve");
      if (!dualPartial) g.daily.served += 1;
      g.daily.combo = Math.max(g.daily.combo, g.combo);
      if (!dualPartial && c.kind === "cat") g.daily.cats += 1;
      if (s.tier >= 7) g.daily.high += 1; // 高級壽司 = 7 級以上（對齊微信版 tier>=6 索引）
      const typeMult = // 對齊微信版：貴客 x2、美食家 x1.5、貓客人 x1.25
        c.kind === "critic" ? 1.5
        : c.kind === "vip" ? 2
        : c.kind === "cat" ? 1.25 * (currentEvent().id === "catfest" ? 1.5 : 1)
        : 1;
      const autumnMult = currentEvent().id === "autumn" && s.tier >= 5 ? 1.5 : 1;
      const specialMult = isSpecial(g, s.tier) ? SPECIAL_PRICE_MULT + CONFIG.buffSpecial * buffCount(g, "special") : 1;
      if (specialMult > 1) g.specialsSold += 1;
      const signatureMult = g.rep.signature.includes(s.tier)
        ? SIGNATURE_PRICE_MULT
        : 1;
      const goldMult = s.golden ? 3 : 1;
      const amount =
        sushiPrice(s.tier) * freshFactor(g, s.fresh) * comboMult(g) * mult * typeMult * autumnMult * specialMult * signatureMult * goldMult * (c.dualDone && !dualPartial ? 1.3 : 1);
      earn(g, amount);
      playSfx(s.golden ? "golden" : c.kind === "cat" ? "cat" : "eat", g.combo);
      const p = seatPos[c.seat] as Pt;
      if (s.golden) {
        addPopup(g, p.x, p.y - 9, S().goldEaten, "#c98a1b", true);
      }
      addPopup(
        g, p.x, p.y - 6,
        `+${fmt(amount)}${s.golden ? " ★" : signatureMult > 1 ? ` ${S().signatureTag}` : c.kind === "cat" ? S().tipSuffix : c.kind === "vip" ? " VIP" : ""}`,
        s.golden ? "#c98a1b" : "#ff7a59", true,
      );
      // 活動壽司幣：每位客人 1 枚，稀有客人更多，星空祭有機會雙倍
      let tokenGain = dualPartial ? 0 : c.kind === "critic" ? 3 : c.kind === "regular" ? 2 : 1;
      if (currentEvent().id === "star" && Math.random() < 0.35) tokenGain *= 2;
      g.tokens += tokenGain;
      g.tokensEarned += tokenGain;
      if (c.guestId) {
        const first = (g.guests[c.guestId] ?? 0) === 0;
        g.guests[c.guestId] = (g.guests[c.guestId] ?? 0) + 1;
        const def = guestDef(c.guestId);
        if (first && def) {
          addPopup(g, 50, 36, S().guestFirst(lt(def.names)), "#c98a1b", true);
        }
        // 熟客記憶：記住這次吃什麼，好感度慢慢累積
        const mem = ensureRegular(g, c.guestId);
        mem.lastTier = s.tier;
        mem.affinity = Math.min(
          100,
          mem.affinity + (def && s.tier === def.favorite ? 4 : 2),
        );
      }
      // 點評先算好（等待／新鮮度／特餐／連擊都是這一刻的數據），吃完再貼牆
      if (!dualPartial && shouldReview(g, c, "ate")) {
        c.pendingReview = buildReview(g, c, "ate", {
          fresh: s.fresh,
          special: specialMult > 1,
          golden: !!s.golden,
        });
      }
      if (g.rush && s.tier === g.rush.tier && g.time <= g.rush.until) {
        earn(g, g.rush.reward);
        playSfx("claim");
        addPopup(g, 50, 40, S().rushDone(fmt(g.rush.reward)), "#e4572e", true);
        g.rush = null;
        g.rushTimer = 75 + Math.random() * 60;
      }
      refreshReservations(g, seatT, eaten); // 吃到就釋放，他名下其他預留轉給下一位
      break;
    }
  }
  g.sushi = g.sushi.filter((s) => !eaten.has(s.id) && !mergedAway.has(s.id));
  refreshReservations(g, seatT);

  // 放太久不回收：不新鮮的餐留在帶上（新鮮度下限 0），金盤離場補錢照舊（見上方）
}

/* ============================== 主畫面 ============================== */

type Panel = "none" | "batch" | "menu" | "menuItems" | "tasks" | "collection" | "branch" | "income" | "gateType" | "gateDetail" | "help" | "language" | "achievements" | "path" | "daily" | "guests" | "event" | "shop" | "special" | "reviews" | "chat" | "atelier" | "credits" | "auto" | "expand";

function RecBadge() {
  return (
    <span className="absolute -top-2.5 -right-1 z-10 whitespace-nowrap rounded-sm bg-[#e4572e] px-1.5 py-px text-[10px] font-black text-white shadow">
      {S().recommended}
    </span>
  );
}

/* ============================== 軌道一屏裝飾 ============================== */
/* 簡單一個樂趣：整個店就是一屏軌道（112x112 世界，軌道區 100x100 置中），
   沒有分區頁面、沒有相機縮放平移。擴建不長出新區，只讓同一屏變豐富：
   Lv1 加寬軌道+座位、Lv2 飲料專送（旁邊小飲料櫃檯裝飾）、Lv3 小菜專送
   （小菜櫃檯裝飾）、Lv4 軌道旁座位、Lv5 軌道裝飾升級、Lv6 旗艦裝潢。 */

function ShopFloor({ level }: { level: number }) {
  const bottleColors = ["#7fae4c", "#e0aa6e", "#ff7d9c", "#f5b921", "#5aa7d6", "#c96f4a"];
  const plant = (x: number, y: number, s = 1) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-2.2,2.6 L2.2,2.6 L1.6,5.4 L-1.6,5.4 Z" fill="#a33327" stroke="rgba(13,21,38,0.4)" strokeWidth={0.3} />
      {[-2.4, -1.2, 0, 1.2, 2.4].map((dx, i) => (
        <path key={i} d={`M0,2.8 Q${dx},-1.5 ${dx * 1.35},${-3.6 - (i % 2)}`}
          fill="none" stroke={i % 2 ? "#3e8e5a" : "#57b06e"} strokeWidth={1.15} strokeLinecap="round" />
      ))}
    </g>
  );
  const lantern = (x: number, y: number, s = 1) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle cx={0} cy={0} r={7.6} fill="rgba(246,196,83,0.16)" />
      <ellipse cx={0} cy={0} rx={3.1} ry={3.7} fill="#f0b84a" stroke="#c98a1b" strokeWidth={0.45} />
      <path d="M-2.9,-1.4 Q0,0.2 2.9,-1.4 M-2.9,1.4 Q0,3 2.9,1.4" fill="none" stroke="#b97e14" strokeWidth={0.5} />
      <rect x={-1.3} y={-4.4} width={2.6} height={1.1} rx={0.4} fill="#8a5a3b" />
      <path d="M0,3.7 v1.8" stroke="#e4572e" strokeWidth={0.7} strokeLinecap="round" />
    </g>
  );
  const cornerTable = (x: number, y: number) => (
    <g transform={`translate(${x} ${y})`}>
      {[45, 135, 225, 315].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <circle key={deg} cx={Math.cos(rad) * 5.6} cy={Math.sin(rad) * 5.6}
            r={1.9} fill="#8a5a3b" stroke="#5d3c20" strokeWidth={0.4} />
        );
      })}
      <circle cx={0} cy={0.5} r={3.9} fill="rgba(0,0,0,0.3)" />
      <circle cx={0} cy={0} r={3.9} fill="#a06a3c" stroke="#5d3c20" strokeWidth={0.5} />
      <circle cx={0} cy={0} r={2.9} fill="#bd8550" />
      <circle cx={-1.2} cy={-0.7} r={1.05} fill="#f2ead9" />
      <circle cx={1.3} cy={0.8} r={0.9} fill="#f2ead9" />
    </g>
  );
  const boothSeat = (x: number, y: number, flip: boolean) => (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <rect x={-8.5} y={-5.5} width={17} height={11} rx={2.2} fill="#33477a" stroke="#24365e" strokeWidth={0.55} />
      <rect x={-7.4} y={-4.4} width={14.8} height={4} rx={1.6} fill="#7a2e3f" />
      <rect x={-5.4} y={0.6} width={10.8} height={3.4} rx={1.1} fill="#a06a3c" stroke="#5d3c20" strokeWidth={0.4} />
      <circle cx={-2.8} cy={2.3} r={1.05} fill="#f2ead9" />
      <circle cx={2.8} cy={2.3} r={1.05} fill="#ffd9a8" />
    </g>
  );

  return (
    <svg viewBox="0 0 112 112" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="shop-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7d5a38" />
          <stop offset="55%" stopColor="#6b4a2c" />
          <stop offset="100%" stopColor="#593c22" />
        </linearGradient>
        <pattern id="shop-plank" width="14" height="7" patternUnits="userSpaceOnUse">
          <path d="M0,0 H14 M0,7 H14 M7,0 V7" fill="none" stroke="rgba(40,24,10,0.35)" strokeWidth="0.45" />
          <path d="M0,3.5 H14" fill="none" stroke="rgba(255,220,170,0.08)" strokeWidth="0.8" />
        </pattern>
        <pattern id="shop-tatami" width="12" height="12" patternUnits="userSpaceOnUse">
          <rect width="12" height="12" fill="none" stroke="rgba(240,220,170,0.07)" strokeWidth="0.7" />
          <path d="M6,0 V12 M0,6 H12" stroke="rgba(20,30,55,0.25)" strokeWidth="0.4" />
        </pattern>
      </defs>

      {/* 店面外牆 + 木地板（一屏固定大小，不隨擴建長大） */}
      <rect x={0.4} y={0.4} width={111.2} height={111.2} rx={4.5}
        fill="#1e2c4d" stroke={level >= 6 ? "#f0b84a" : "#8a5a3b"} strokeWidth={level >= 6 ? 1.5 : 1} />
      <rect x={2.2} y={2.2} width={107.6} height={107.6} rx={3.4} fill="url(#shop-floor)" />
      <rect x={2.2} y={2.2} width={107.6} height={107.6} rx={3.4} fill="url(#shop-plank)" />
      {level >= 5 && (
        <rect x={4.2} y={4.2} width={103.6} height={103.6} rx={2.8} fill="none"
          stroke={level >= 6 ? "rgba(255,217,122,0.75)" : "rgba(240,184,74,0.4)"}
          strokeWidth={0.55} strokeDasharray="2.4 1.6" />
      )}
      {/* 軌道地墊：中央一塊 */}
      <rect x={3} y={3} width={106} height={106} rx={7}
        fill="#22355e" stroke="rgba(240,184,74,0.4)" strokeWidth={0.6} />
      <rect x={3} y={3} width={106} height={106} rx={7} fill="url(#shop-tatami)" />
      {/* Lv1 加寬軌道：地墊外圈加一道座位圈鑲邊 */}
      {level >= 1 && (
        <g className="shop-decor-in">
          <rect x={5} y={5} width={102} height={102} rx={6} fill="none"
            stroke="rgba(62,198,167,0.45)" strokeWidth={0.8} strokeDasharray="3 2" />
          {cornerTable(11, 11)}
          {cornerTable(101, 11)}
          {cornerTable(11, 101)}
          {cornerTable(101, 101)}
        </g>
      )}

      {/* Lv2 飲料專送：左上小飲料櫃檯（裝飾，飲料由服務員端送） */}
      {level >= 2 && (
        <g className="shop-decor-in">
          <rect x={13} y={4.6} width={19} height={7.6} rx={1.8} fill="#4a2f18" stroke="#8a5a3b" strokeWidth={0.5} />
          <rect x={13.8} y={5.4} width={17.4} height={6} rx={1.4} fill="#7a4f28" />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i} transform={`translate(${16.4 + i * 3.4} 8.4)`}>
              <rect x={-0.95} y={-3} width={1.9} height={6} rx={0.7}
                fill={bottleColors[i % bottleColors.length]} stroke="rgba(13,21,38,0.4)" strokeWidth={0.25} />
              <rect x={-0.4} y={-4.3} width={0.8} height={1.6} fill="#f2ead9" />
            </g>
          ))}
          {plant(8.6, 20, 0.9)}
        </g>
      )}

      {/* Lv3 小菜專送：右上小菜櫃檯（裝飾，小菜由服務員端送） */}
      {level >= 3 && (
        <g className="shop-decor-in">
          <rect x={80} y={4.6} width={19} height={7.6} rx={1.8} fill="#4a2f18" stroke="#8a5a3b" strokeWidth={0.5} />
          <rect x={80.8} y={5.4} width={17.4} height={6} rx={1.4} fill="#6d4525" />
          <rect x={81.4} y={6} width={16.2} height={4.8} rx={1.1}
            fill="rgba(200,230,245,0.28)" stroke="rgba(242,234,217,0.55)" strokeWidth={0.4} />
          {[0, 1, 2, 3].map((i) => (
            <g key={i} transform={`translate(${84 + i * 4.1} 8.6)`}>
              <ellipse cx={0} cy={0.9} rx={1.7} ry={0.8} fill="#f2ead9" stroke="rgba(13,21,38,0.35)" strokeWidth={0.28} />
              <circle cx={0} cy={0.15} r={1} fill={["#e8dcc0", "#7fae4c", "#ffd93c", "#ffb4c8"][i % 4]} />
            </g>
          ))}
          {plant(103.4, 20, 0.9)}
        </g>
      )}

      {/* Lv4 軌道旁座位：下方兩側包廂座 + 植物 */}
      {level >= 4 && (
        <g className="shop-decor-in">
          {boothSeat(17, 103.5, false)}
          {boothSeat(95, 103.5, true)}
          {plant(8.6, 92, 0.95)}
          {plant(103.4, 92, 0.95)}
        </g>
      )}

      {/* Lv5 軌道裝飾升級：四角燈籠 + 吊燈 */}
      {level >= 5 && (
        <g className="shop-decor-in">
          {lantern(11, 11, 0.85)}
          {lantern(101, 11, 0.85)}
          {lantern(11, 101, 0.85)}
          {lantern(101, 101, 0.85)}
          {[30, 82].map((x) => (
            <g key={x} transform={`translate(${x} 105.5)`}>
              <circle cx={0} cy={1.6} r={5.4} fill="rgba(246,196,83,0.16)" />
              <path d="M-2.6,1.8 L0,-0.6 L2.6,1.8 Z" fill="#2c4472" stroke="#f0b84a" strokeWidth={0.35} />
              <circle cx={0} cy={2.4} r={1.35} fill="#f6c453" stroke="#c98a1b" strokeWidth={0.3} />
            </g>
          ))}
        </g>
      )}

      {/* Lv6 旗艦裝潢：紅毯 + 暖簾大門 + 金招牌 */}
      {level >= 6 && (
        <g className="shop-decor-in">
          <rect x={49} y={100} width={14} height={10.4} fill="#a33327" opacity={0.85} />
          <rect x={49} y={100} width={14} height={10.4} fill="none"
            stroke="#f0b84a" strokeWidth={0.55} strokeDasharray="2.2 1.8" />
          <g transform="translate(56 108.6)">
            {[-9.6, -3.2, 3.2, 9.6].map((dx) => (
              <rect key={dx} x={dx - 2.9} y={-3.2} width={5.8} height={5.8} rx={0.7}
                fill="#33508c" stroke="#24365e" strokeWidth={0.4} />
            ))}
            <circle cx={0} cy={-0.3} r={1.5} fill="#f7efdc" />
          </g>
          {lantern(56, 8.6, 0.8)}
        </g>
      )}

      {/* 入口地墊（未到旗艦前在下方中央） */}
      {level < 6 && (
        <g transform="translate(56 109)">
          <rect x={-10} y={-1.8} width={20} height={3.6} rx={1.4} fill="#33508c" stroke="#24365e" strokeWidth={0.45} />
          <circle cx={0} cy={0} r={1.15} fill="#f7efdc" />
        </g>
      )}
    </svg>
  );
}

function GameApp() {
  const gameRef = useRef<Game>(freshGame());
  const initRef = useRef(false);
  const [, setFrame] = useState(0);
  const [ready, setReady] = useState(false);
  const [panel, setPanel] = useState<Panel>("none");
  const [placingType, setPlacingType] = useState<GateType | null>(null);
  const [pendingSlot, setPendingSlot] = useState<number | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [pathOrder, setPathOrder] = useState<{ tier: number; customerId: number } | null>(null);
  const [chatGuestId, setChatGuestId] = useState<string | null>(null);
  const [chatLog, setChatLog] = useState<{ from: "guest" | "player"; text: string }[]>([]);
  const [chatDone, setChatDone] = useState(false);
  const [chatReward, setChatReward] = useState<string[]>([]);
  const [genSlot, setGenSlot] = useState<GenSlot>("boss");
  const [genSlotManual, setGenSlotManual] = useState(false);
  const [genPrompt, setGenPrompt] = useState("");
  const [genName, setGenName] = useState("");
  const [genNameTouched, setGenNameTouched] = useState(false);
  const [genDeleteArmed, setGenDeleteArmed] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [offlineGain, setOfflineGain] = useState(0);
  const [wipeNotice, setWipeNotice] = useState(false);
  const [saveNote, setSaveNote] = useState("");
  const [resetArmed, setResetArmed] = useState(false);
  const [saveCode, setSaveCode] = useState("");
  const [importArmed, setImportArmed] = useState(false);
  const [prestigeArmed, setPrestigeArmed] = useState<number | null>(null); // 待確認轉生的分店 idx（-1 = 聲望傳承）
  const prestigeLockRef = useRef(0); // 轉生連點鎖：同一波連點只結算一次聲望
  const [adWaitSec, setAdWaitSec] = useState(0); // 模擬獎勵廣告倒數
  const [lang, setLangState] = useState<Lang>(LANG);
  const [lowPerf, setLowPerfState] = useState(LOW_PERF);
  const [jankHint, setJankHint] = useState(false);
  const [batchKind, setBatchKind] = useState<BatchKind>("add");
  const [batchArmed, setBatchArmed] = useState(false);
  const [claimSummary, setClaimSummary] = useState<string[] | null>(null);
  const [pendingDiscardId, setPendingDiscardId] = useState<number | null>(null); // 待確認丟棄的壽司 id
  const [stageUnlockTier, setStageUnlockTier] = useState<number | null>(null); // 升關後彈窗待解鎖的下一道壽司等級
  const lastSushiTapRef = useRef<{ id: number | null; at: number }>({ id: null, at: 0 });
  const [analyticsCode, setAnalyticsCode] = useState("");
  const [analyticsClearArmed, setAnalyticsClearArmed] = useState(false);
  const lastSavedRef = useRef("");
  const lastInteractRef = useRef(Date.now());
  const hiddenAtRef = useRef(0); // 切到後台的時刻：回來結算自動經營（每次最多15分鐘）
  const panelRef = useRef<Panel>("none");
  panelRef.current = panel;
  const [audioPrefs, setAudioPrefsState] = useState<AudioPrefs>(() => getAudioPrefs());
  const updateAudio = (next: Partial<AudioPrefs>) =>
    setAudioPrefsState(setAudioPrefs(next));
  /* 音樂試聽：點試聽先播、按使用這個才套用記住；離開選單自動停試聽 */
  const [previewing, setPreviewing] = useState<MusicTrack | null>(null);
  useEffect(() => {
    if (panel !== "menu" && previewing) {
      previewMusic(null);
      setPreviewing(null);
    }
  }, [panel, previewing]);

  /* 舞台固定一屏框住軌道：只量尺寸算棋盤邊長，沒有縮放/平移相機 */
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const boardPx = stageSize.w && stageSize.h ? Math.min(stageSize.w, stageSize.h) : 0;
  const beltPx = boardPx ? (boardPx * 100) / 112 : 360;
  const t = S();
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }, []);

  const errToast = useCallback(
    (msg: string) => {
      playSfx("error");
      showToast(msg);
    },
    [showToast],
  );

  const saveNow = useCallback((force = false) => {
    if (!initRef.current) return;
    const data = serialize(gameRef.current);
    /* 節流：內容沒變就不寫（雙槽輪替與伺服器同步都省下來） */
    if (!force && data === lastSavedRef.current) return;
    lastSavedRef.current = data;
    // 網站版存檔只放瀏覽器本機（雙槽備份 + 校驗碼）
    setSaveNote(writeLocalSave(data) ? S().saved : S().saveFailed);
  }, []);

  // 載入本機存檔 + 離線收益（網站版沒有伺服器存檔）
  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    const local = readLocalSave();
    const loaded = local ? deserialize(local.data) : null;
    if (loaded && local) {
      gameRef.current = loaded;
      if (loaded.wipedNotice) {
        loaded.wipedNotice = false;
        clearIncomeBoard(); // 舊存檔全清，收入榜一併清
        setWipeNotice(true);
        saveNow(true);
      } else if (loaded.rateEma > 0.05) {
        const elapsed = (Date.now() - new Date(local.updatedAt).getTime()) / 1000;
        const capped = Math.min(elapsed, 15 * 60); // 對齊微信版（老板拍板）：後台自動經營只算 15 分鐘就暫停，重新進入再啟動，一天可進很多次；收益 x0.5
        const gain = Math.floor(loaded.rateEma * capped * 0.5);
        if (elapsed > 120 && gain >= 50) setOfflineGain(gain);
      }
    }
    if (local?.recovered) {
      showToast(S().saveRecovered);
    }
    if (loaded && local && Date.now() - new Date(local.updatedAt).getTime() > 120_000) {
      recordEvent("offline_return");
    }
    if (loaded && autoUnlocked(loaded) && !loaded.auto.seen) {
      loaded.auto.seen = true;
      showToast(S().autoUnlockedToast);
    }
    if (loaded?.autoSpawnRefunded || loaded?.autoMergeRefunded || loaded?.staffConverted) {
      showToast([
        loaded.autoSpawnRefunded ? S().autoSpawnRefund(fmt(loaded.autoSpawnRefunded)) : null,
        loaded.autoMergeRefunded ? S().autoMergeRefund(fmt(loaded.autoMergeRefunded)) : null,
        loaded.staffConverted ? S().staffConverted(loaded.staffConverted.waiters, fmt(loaded.staffConverted.coins)) : null,
      ].filter(Boolean).join("；"));
      loaded.autoSpawnRefunded = undefined;
      loaded.autoMergeRefunded = undefined;
      loaded.staffConverted = undefined;
      saveNow(true); // 立刻寫回，退款/換算只發生一次
    }
    setLangState(LANG);
    setReady(true);
  }, [showToast, saveNow]);

  // 音效/音樂：瀏覽器規定先有使用者互動才能出聲
  useEffect(() => {
    platform.audio.register({ unlock: unlockAudio, resume: unlockAudio });
    const unlock = () => {
      lastInteractRef.current = Date.now();
      platform.audio.unlock();
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // 遊戲迴圈
  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let slowFrames = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const rawDt = (now - last) / 1000;
      const dt = Math.min(0.1, rawDt);
      last = now;
      if (document.visibilityState === "hidden") return;
      /* 卡頓偵測：持續掉幀就提示開低效能，不擅自改畫質 */
      if (!LOW_PERF && rawDt > 0.034 && rawDt < 0.5) {
        slowFrames += 1;
        if (slowFrames > 240) {
          slowFrames = 0;
          setJankHint(true);
        }
      } else if (rawDt <= 0.034) {
        slowFrames = Math.max(0, slowFrames - 2);
      }
      acc += dt;
      const fps = LOW_PERF
        ? CONFIG.fpsLowPerf
        : panelRef.current !== "none"
          ? CONFIG.fpsPanel
          : Date.now() - lastInteractRef.current > CONFIG.idleAfterMs
            ? CONFIG.fpsIdle
            : CONFIG.fpsNormal;
      if (acc >= 1 / fps) {
        tickGame(gameRef.current, acc);
        acc = 0;
        setFrame((f) => f + 1);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  // 自動存檔
  useEffect(() => {
    if (!ready) return;
    const iv = setInterval(() => saveNow(), CONFIG.saveIntervalMs);
    const onVis = () => {
      if (document.visibilityState === "hidden") { hiddenAtRef.current = Date.now(); saveNow(true); }
      else {
        platform.audio.resume();
        // 後台自動經營15分鐘就暫停，重新進入又啟動：切回來結算這段（封頂15分鐘、x0.5），一天可進很多次
        const g = gameRef.current;
        if (hiddenAtRef.current && g.rateEma > 0.05) {
          const elapsed = (Date.now() - hiddenAtRef.current) / 1000;
          const gain = Math.floor(g.rateEma * Math.min(elapsed, 15 * 60) * 0.5);
          if (elapsed > 120 && gain >= 50) setOfflineGain((prev) => prev + gain);
        }
        hiddenAtRef.current = 0;
      }
    };
    document.addEventListener("visibilitychange", onVis);
    const onUnload = () => saveNow(true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [ready, saveNow]);

  /* 量舞台尺寸（棋盤邊長 = 舞台短邊），轉向/縮放視窗時跟著更新 */
  useEffect(() => {
    if (!ready) return;
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setStageSize({ w: rect.width, h: rect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);

  const g = gameRef.current;
  const branch = BRANCHES[g.branch] as BranchDef;
  const belt = BELTS[branch.shape];
  const slots = SLOTS[branch.shape];
  const seatPos = SEAT_POS[branch.shape];
  const pair = mergePair(g);
  const aCost = addCost(g);
  const mCost = pair ? pairMergeCost(g, pair) : 0;
  const gtCost = gateCost(g);
  const cheapestGate = g.gates.length
    ? [...g.gates].sort((a, b) => upgradeCost(g, a) - upgradeCost(g, b))[0]
    : undefined;
  const nextBranch = BRANCHES[g.maxBranch + 1];
  const collectedCount = TIERS.filter((_, i) => (g.collection[i + 1] ?? 0) > 0).length;
  const rec = recommend(g);
  const recCost =
    rec.action === "stage" ? stageUpCost(g)
    : rec.action === "unlock" && nextLockedTier(g, "sushi") !== null
      ? unlockCost(g, "sushi", nextLockedTier(g, "sushi") as number)
    : rec.action === "add" ? aCost
    : rec.action === "merge" ? mCost
    : rec.action === "gate" ? gtCost
    : rec.action === "upgrade" && cheapestGate ? upgradeCost(g, cheapestGate)
    : 0;
  const recShortBy = recCost > g.coins ? Math.ceil(recCost - g.coins) : 0;
  const claimableAch = ACHIEVEMENTS.filter((a) => {
    const [cur, target] = a.progress(g);
    return cur >= target && !g.claimed.includes(a.id);
  }).length;
  const todaysTasks = dailyTasks(g.daily.date);
  const claimableDaily = todaysTasks.filter(
    (task) => dailyProgress(g, task) >= task.target && !g.daily.claimed.includes(task.id),
  ).length;
  const newReviews = Math.max(0, g.reviewStats.count - g.reviewsSeen);
  const claimableRevQuests = claimableReviewQuests(g);
  /* 紅點彙總：成就/每日/評語/禮包/任務鏈可領 + 新評語 + 增益待選
     + 特餐未選 + 今日廣告自動還沒看，全部收進選單紅點，不用逐面板找 */
  const claimableTotal = claimableCount(g);
  const guideTask = currentGuideTask(g);
  const guideReady = guideClaimable(g);
  const buffPendingStage = g.buffs.pending[0] ?? null;
  const specialMissing = g.served >= 8 && g.specials.tiers.length === 0;
  const autoAdAvailable = autoUnlocked(g) && !autoAdActive(g);
  const autoPausedCount = (autoSpawnPaused(g) ? 1 : 0) + (autoMergePaused(g) ? 1 : 0);
  const autoChipLabel = autoAdActive(g)
    ? autoPausedCount === 2 ? t.autoChipPaused
      : autoPausedCount === 1 ? t.autoChipPartialPaused
      : t.autoChipAd
    : autoUnlocked(g) ? t.autoChipBuy
    : t.autoChipLocked(Math.max(0, AUTO_SPAWN_UNLOCK_SERVED - g.served));
  const menuBadge =
    claimableTotal +
    newReviews +
    g.buffs.pending.length +
    (specialMissing ? 1 : 0) +
    (autoAdAvailable ? 1 : 0);
  const boostLeftMin = Math.max(0, Math.ceil((g.boostUntilTs - Date.now()) / 60000));
  const decorLook = g.genLooks.find(
    (x) => x.id === g.genEquipped.decor && x.slot === "decor",
  );
  const lanternColor = decorLook
    ? decorLook.palette.primary
    : g.cosmeticsEquipped.lantern === "lantern-sakura" ? "#f2a7bb"
    : g.cosmeticsEquipped.lantern === "lantern-star" ? "#b79ae0"
    : "#f6c453";
  const beltWood = decorLook
    ? decorLook.palette.primary
    : g.cosmeticsEquipped.belt === "belt-walnut" ? "#4a2f1d"
    : g.cosmeticsEquipped.belt === "belt-mint" ? "#1e7d6f"
    : "#8a5a3b";
  const beltWoodDark = decorLook
    ? decorLook.palette.dark
    : g.cosmeticsEquipped.belt === "belt-walnut" ? "#33200f"
    : g.cosmeticsEquipped.belt === "belt-mint" ? "#14564c"
    : "#5d3c20";

  const servePos = posAt(belt, SERVE_PROGRESS[branch.shape]); // 固定出餐口（頂邊中點）
  const hatchSignW = Math.max(10.4, t.serveHatch.length * 1.5);
  const shopDisplayName = g.shopName.trim() || t.shop;
  const signName = shopDisplayName.length > 7 ? `${shopDisplayName.slice(0, 7)}…` : shopDisplayName;
  const signW = Math.min(26, 5 + signName.length * 3.6);

  /* ---------- 玩家操作 ---------- */

  const bump = () => setFrame((f) => f + 1);

  function doSetLanguage(next: Lang) {
    LANG = next;
    setLangState(next);
    platform.storage.set("ao-noren-lang", next);
    playSfx("click");
    setPanel("none");
    saveNow();
    bump();
  }

  function doClaimAchievement(a: Achievement) {
    const [cur, target] = a.progress(g);
    if (cur < target || g.claimed.includes(a.id)) return;
    g.claimed = [...g.claimed, a.id];
    earn(g, a.reward);
    if (a.tokens) {
      g.tokens += a.tokens;
      g.tokensEarned += a.tokens;
    }
    playSfx("claim");
    showToast(
      S().achToast(lt(a.names), fmt(a.reward)) +
        (a.tokens ? `・${S().exchangeDoneTokens(a.tokens)}` : ""),
    );
    saveNow();
    bump();
  }

  function doClaimDaily(task: DailyTaskDef) {
    if (dailyProgress(g, task) < task.target || g.daily.claimed.includes(task.id)) return;
    g.daily.claimed = [...g.daily.claimed, task.id];
    g.tasksClaimedTotal += 1;
    earn(g, dailyReward(g, task));
    playSfx("claim");
    if (todaysTasks.every((x) => g.daily.claimed.includes(x.id))) {
      g.boostTickets += 1;
      showToast(S().dailyAllBonus);
    }
    saveNow();
    bump();
  }

  function doClaimGift() {
    if (g.giftDate === todayKey()) return;
    g.giftDate = todayKey();
    earn(g, giftAmount(g));
    playSfx("claim");
    showToast(`${S().giftTitle} +${fmt(giftAmount(g))}`);
    saveNow();
    bump();
  }

  function doUseBoost() {
    if (g.boostTickets <= 0) return;
    g.boostTickets -= 1;
    g.boostUntilTs = Math.max(Date.now(), g.boostUntilTs) + 10 * 60 * 1000;
    playSfx("speed");
    showToast(S().boostStarted);
    saveNow();
    bump();
  }

  function doBuyBoost() {
    if (g.tokens < 25) return errToast(S().notEnough(`25 ${S().eventTokenUnit}`));
    g.tokens -= 25;
    g.boostTickets += 1;
    saveNow();
    bump();
  }

  function doClaimStarter() {
    if (g.starterClaimed) return;
    g.starterClaimed = true;
    earn(g, giftAmount(g) * 4);
    playSfx("claim");
    g.boostTickets += 2;
    showToast(`${S().starterPack} +${fmt(giftAmount(g) * 4)}`);
    saveNow();
    bump();
  }

  function doBuyMonthCard() {
    if (g.tokens < 60) return errToast(S().notEnough(`60 ${S().eventTokenUnit}`));
    g.tokens -= 60;
    g.monthCardUntilTs = Math.max(Date.now(), g.monthCardUntilTs) + 30 * 24 * 3600 * 1000;
    saveNow();
    bump();
  }

  function doClaimMonthCard() {
    if (Date.now() >= g.monthCardUntilTs || g.monthClaimedDate === todayKey()) return;
    g.monthClaimedDate = todayKey();
    earn(g, giftAmount(g));
    playSfx("claim");
    saveNow();
    bump();
  }

  function doWatchAd() {
    if (adWaitSec > 0 || Date.now() < g.adCooldownUntilTs) return;
    recordEvent("ad_click");
    const finish = () => {
      recordEvent("ad_complete");
      earn(g, adReward(g));
      playSfx("claim");
      g.adCooldownUntilTs = Date.now() + 30 * 60 * 1000;
      showToast(`${S().adTitle} +${fmt(adReward(g))}`);
      saveNow();
      bump();
    };
    if (g.adFree) {
      finish();
      return;
    }
    void platform.rewardedAd
      .show({ seconds: 5, onTick: setAdWaitSec })
      .then((result) => {
        setAdWaitSec(0);
        if (result.completed) finish();
      });
  }

  function doWatchAutoAd() {
    if (!autoUnlocked(g))
      return errToast(t.autoLocked(Math.max(0, AUTO_SPAWN_UNLOCK_SERVED - g.served)));
    if (adWaitSec > 0 || autoAdActive(g)) return;
    recordEvent("ad_click");
    const finish = () => {
      recordEvent("ad_complete");
      // 看完才開啟今日廣告自動（播放中不先算已開）
      g.auto.adDate = todayKey();
      g.auto.adCount = AUTO_AD_DAILY_MAX;
      g.auto.adEver = true;
      g.auto.pausedSpawn = false;
      g.auto.pausedMerge = false;
      g.auto.adUntilTs = new Date(new Date().setHours(23, 59, 59, 999)).getTime();
      playSfx("claim");
      showToast(t.autoAdBtn);
      saveNow();
      bump();
    };
    if (g.adFree) { finish(); return; }
    void platform.rewardedAd
      .show({ seconds: 5, onTick: setAdWaitSec })
      .then((result) => {
        setAdWaitSec(0);
        if (result.completed) finish();
      });
  }

  /* 手動暫停/恢復：出餐與拼盤各自獨立，暫停保留今日廣告權益、不用重看廣告 */
  function doToggleAutoPause(kind: "spawn" | "merge") {
    if (!autoAdActive(g)) return;
    if (kind === "spawn") g.auto.pausedSpawn = !g.auto.pausedSpawn;
    else g.auto.pausedMerge = !g.auto.pausedMerge;
    const paused = kind === "spawn" ? g.auto.pausedSpawn : g.auto.pausedMerge;
    playSfx("click");
    showToast(paused
      ? t.autoPausedToast(kind === "spawn" ? t.autoSpawn : t.autoMerge)
      : t.autoResumedToast(kind === "spawn" ? t.autoSpawn : t.autoMerge));
    saveNow();
    bump();
  }

  /* 付費升關：目標達成後點升關按鈕，錢不夠顯示還差多少。
     升關後畫面中間彈窗問是否付開發費解鎖下一道更高級菜品，
     玩家手動點「是」解鎖、點「否」關閉稍後去圖鑑自行解鎖，不用回圖鑑。 */
  function doStageUp() {
    if (!stageReady(g)) return;
    const cost = stageUpCost(g);
    if (g.coins < cost) return errToast(S().stageUpShort(fmt(cost - g.coins)));
    if (applyStageUp(g)) {
      showToast(S().stageLevel(g.stage.level));
      setPanel("none");
      const next = nextLockedTier(g, "sushi");
      // 下一道在解鎖上限內才彈窗（超過 stage+7 上限的還不能解鎖，不彈）
      setStageUnlockTier(next !== null && next <= stageTier(g) + 7 ? next : null);
      saveNow();
      bump();
    }
  }

  /* 菜品解鎖：Lv4 起壽司與飲料小菜花金幣逐級解鎖（圖鑑或升關彈窗，升關不免費解鎖） */
  function doUnlock(kind: DishKind, tier: number) {
    if (!addonUnlocked(g, kind)) return errToast(S().addonLocked);
    if (isUnlocked(g, kind, tier)) return;
    if (nextLockedTier(g, kind) !== tier) return errToast(S().unlockSequential);
    if (kind === "sushi" && tier > stageTier(g) + 7) return errToast(S().unlockStageCap(stageTier(g) + 7)); // 對齊微信版解鎖上限（舊存檔已解鎖不回收）
    const cost = unlockCost(g, kind, tier);
    if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
    g.coins -= cost;
    unlockedList(g, kind).push(tier);
    unlockedList(g, kind).sort((a, b) => a - b);
    if (!g.menu.custom) g.menu.items = defaultMenuItems(g);
    // 解鎖後自動菜單跟換最高幾道；現有訂單/特餐刷新成菜單菜
    if (kind === "sushi") refreshCustomerOrders(g);
    playSfx("unlock");
    addPopup(g, 50, 36, S().unlock(itemName(kind, tier)), "#f0b84a", true);
    showToast(S().unlockDone(itemName(kind, tier), tier));
    saveNow();
    bump();
  }

  function doExpand() {
    if (!expansionUnlocked(g)) return errToast(S().stageIntro);
    const cost = expandCost(g);
    if (cost === null) return;
    if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
    g.coins -= cost;
    recordEvent("expand_buy");
    g.expand.level += 1;
    if (!g.menu.custom) g.menu.items = defaultMenuItems(g);
    playSfx("fanfare");
    addPopup(g, 50, 36, S().expandDone(S().expandNames[g.expand.level - 1] as string), "#f0b84a", true);
    setPanel("none");
    showToast(S().expandDone(S().expandNames[g.expand.level - 1] as string));
    saveNow();
    bump();
  }

  function doHireWaiter() {
    if (!waiterUnlocked(g)) return errToast(S().waiterIdle);
    if (g.expand.waiters >= WAITER_MAX) return;
    const cost = waiterHireCost(g);
    if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
    g.coins -= cost;
    g.expand.waiters += 1;
    syncWaiters(g, branch.shape);
    playSfx("claim");
    saveNow();
    bump();
  }

  function doUpgradeWaiter() {
    if (g.expand.waiters <= 0) return errToast(S().waiterIdle); // 先雇用才能升級
    if (g.expand.waiterLv >= WAITER_MAX_LV) return;
    const cost = waiterUpgradeCost(g);
    if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
    g.coins -= cost;
    g.expand.waiterLv += 1;
    playSfx("upgrade");
    saveNow();
    bump();
  }

  function doBuyAdFree() {
    if (g.adFree) return;
    const price = adFreePrice(g);
    if (g.coins < price) return errToast(S().notEnough(fmt(price)));
    g.coins -= price;
    g.adFree = true;
    saveNow();
    bump();
  }

  function doCosmetic(c: CosmeticDef) {
    if (g.cosmeticsOwned.includes(c.id)) {
      g.cosmeticsEquipped = { ...g.cosmeticsEquipped, [c.slot]: c.id };
    } else if (c.priceTokens !== undefined) {
      if (g.tokens < c.priceTokens) return errToast(S().notEnough(`${c.priceTokens} ${S().eventTokenUnit}`));
      g.tokens -= c.priceTokens;
      g.cosmeticsOwned = [...g.cosmeticsOwned, c.id];
      g.cosmeticsEquipped = { ...g.cosmeticsEquipped, [c.slot]: c.id };
    } else {
      const price = c.priceCoins ?? 0;
      if (g.coins < price) return errToast(S().notEnough(fmt(price)));
      g.coins -= price;
      g.cosmeticsOwned = [...g.cosmeticsOwned, c.id];
      g.cosmeticsEquipped = { ...g.cosmeticsEquipped, [c.slot]: c.id };
    }
    playSfx("place");
    // 裝備經典外觀時，該部位的生成外觀先卸下（貓客人／盤面與生成不衝突，不動）
    const genSlotOf: Partial<Record<CosmeticSlot, GenSlot>> = {
      boss: "boss", sushi: "sushi", guest: "guest", lantern: "decor", belt: "decor",
    };
    const clearSlot = genSlotOf[c.slot];
    if (clearSlot && g.genEquipped[clearSlot]) {
      g.genEquipped = { ...g.genEquipped };
      delete g.genEquipped[clearSlot];
      syncGenLooks(g);
    }
    PLATE_SKIN = g.cosmeticsEquipped.plate ?? "";
    CAT_SKIN = g.cosmeticsEquipped.cat ?? "";
    SUSHI_SKIN = g.cosmeticsEquipped.sushi ?? "";
    GUEST_SKIN = g.cosmeticsEquipped.guest ?? "";
    saveNow();
    bump();
  }

  function doRenameShop(name: string) {
    g.shopName = name.trim().slice(0, 12);
    playSfx("place");
    showToast(S().shopNameSaved);
    saveNow();
    bump();
  }

  /* ---------- 點評牆 / 熟客聊天 / 外觀工坊 ---------- */

  function openReviews() {
    playSfx("click");
    g.reviewsSeen = g.reviewStats.count;
    setPanel("reviews");
    saveNow();
    bump();
  }

  function doClaimReviewQuest(q: ReviewQuestDef, standing: boolean) {
    ensureRepDay(g);
    const claimedList = standing ? g.rep.questClaimed : g.rep.daily.claimed;
    const [cur, target] = q.progress(g);
    if (cur < target || claimedList.includes(q.id)) return;
    if (standing) {
      g.rep.questClaimed = [...g.rep.questClaimed, q.id];
    } else {
      g.rep.daily.claimed = [...g.rep.daily.claimed, q.id];
    }
    earn(g, reviewQuestReward(g, q));
    if (q.tokens > 0) {
      g.tokens += q.tokens;
      g.tokensEarned += q.tokens;
    }
    playSfx("claim");
    showToast(
      `${lt(q.names)}・${S().questReward(fmt(reviewQuestReward(g, q)), q.tokens)}`,
    );
    saveNow();
    bump();
  }

  function doExchangePoints(kind: "sushi coins" | "boost" | "gen") {
    const cost =
      kind === "sushi coins" ? POINT_COST_TOKENS
      : kind === "boost" ? POINT_COST_BOOST
      : POINT_COST_GEN;
    if (g.rep.points < cost) return errToast(S().pointsNotEnough(cost));
    g.rep.points -= cost;
    if (kind === "sushi coins") {
      g.tokens += POINT_GAIN_TOKENS;
      g.tokensEarned += POINT_GAIN_TOKENS;
      showToast(S().exchangeDoneTokens(POINT_GAIN_TOKENS));
    } else if (kind === "boost") {
      g.boostTickets += 1;
      showToast(S().exchangeDoneBoost);
    } else {
      g.rep.freeGen += 1;
      showToast(S().exchangeDoneGen);
    }
    playSfx("claim");
    saveNow();
    bump();
  }

  /* 回覆成本：道歉補償最貴、招待茶水次之、感謝免費；隨聲望星放大 */
  const replyCost = (kind: ReviewReplyKind) =>
    Math.round(
      (kind === "apology" ? 150 : kind === "tea" ? 60 : 0) *
        Math.pow(1.6, g.prestige),
    );

  /* 回覆評語：低星選對方式能挽回星等、客人回來再吃；高星感謝/茶水拿小費。
     每天上限 5 則、每則只能回一次，不能無限刷。結果由種子決定，同一則固定。 */
  function doReplyReview(r: Review, kind: ReviewReplyKind) {
    ensureRepDay(g);
    if (r.replyKind) return;
    if (g.rep.daily.replies >= REPLY_DAILY_MAX) {
      return errToast(S().replyLeft(0, REPLY_DAILY_MAX));
    }
    const cost = replyCost(kind);
    if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
    g.coins -= cost;
    const old = r.stars;
    const roll = seededRng(hashSeed(`reply|${r.id}|${kind}`))();
    let delta = 0;
    if (old <= 2) {
      if (kind === "apology") delta = roll < 0.75 ? 2 : 1;
      else if (kind === "tea") delta = roll < 0.25 ? 2 : roll < 0.85 ? 1 : 0;
      else delta = roll < 0.3 ? 1 : 0;
      delta = Math.min(delta, 4 - old); // 低星挽回上限 4 星
    } else if (old === 3) {
      delta = roll < (kind === "thanks" ? 0.35 : 0.5) ? 1 : 0;
    } else if (old === 4) {
      delta = kind === "thanks" && roll < 0.15 ? 1 : 0;
    }
    r.replyKind = kind;
    r.replyDelta = delta;
    r.stars = old + delta;
    g.reviewStats.stars += delta;
    g.rep.replies += 1;
    g.rep.daily.replies += 1;
    if (r.kind === "critic") {
      g.rep.criticBest = Math.max(g.rep.criticBest, r.stars);
    }
    const parts: string[] = [];
    const sameDay =
      new Date(r.at).toDateString() === new Date().toDateString();
    if (delta > 0) {
      parts.push(S().replyRescued(r.stars));
      if (old <= 2) {
        g.rep.rescued += 1;
        g.rep.daily.rescued += 1;
      }
      if (old < 5 && r.stars === 5) {
        g.rep.fiveStar += 1;
        if (sameDay) g.rep.daily.five += 1;
        if (r.kind === "critic") g.rep.criticFive += 1;
      }
      if (old < 4 && r.stars >= 4) {
        if (r.kind === "cat") {
          g.rep.catGood += 1;
          if (sameDay) g.rep.daily.catGood += 1;
        }
        if (r.kind === "critic" && sameDay) g.rep.daily.criticGood += 1;
        if (r.outcome === "ate") {
          g.rep.praiseByTier[r.tier] =
            (g.rep.praiseByTier[r.tier] ?? 0) + 1;
          checkSignature(g, r.tier, 50, 32);
        }
      }
      if (sameDay) {
        g.rep.daily.stars += delta;
        if (old <= 2 && r.stars > 2) {
          g.rep.daily.low = Math.max(0, g.rep.daily.low - 1);
        }
      }
      // 升星補口碑點數差額
      awardPoints(
        g,
        pointsForReview(r.stars, r.kind) - pointsForReview(old, r.kind),
      );
      // 挽回的客人回來再吃一次（有空位才入座）
      if (old <= 3) {
        const guest = r.guestId ? guestDef(r.guestId) : undefined;
        const seated = seatReturnCustomer(
          g,
          guest ? guest.kind
          : r.kind === "cat" ? "cat"
          : r.kind === "vip" ? "vip"
          : "normal",
          guest ? guest.favorite : r.tier,
          r.guestId,
        );
        if (seated) parts.push(S().replyReturn);
      }
    }
    if (old >= 4 && kind !== "apology") {
      const tip = Math.round(
        (60 + 40 * old) * Math.pow(1.6, g.prestige) * (kind === "tea" ? 0.6 : 1),
      );
      earn(g, tip);
      parts.push(S().replyTip(fmt(tip)));
    }
    if (r.guestId) {
      const mem = ensureRegular(g, r.guestId);
      const gain = kind === "tea" ? 2 : 3;
      mem.affinity = Math.min(100, mem.affinity + gain);
      parts.push(S().chatAffinityUp(gain));
    }
    if (parts.length === 0) parts.push(S().replyFlat);
    g.rep.bestRepLevel = Math.max(g.rep.bestRepLevel, repLevel(g));
    playSfx(delta > 0 ? "claim" : "click");
    showToast(parts.join("・"));
    saveNow();
    bump();
  }

  function openChat(guest: GuestDef) {
    playSfx("click");
    setChatGuestId(guest.id);
    setChatLog([{ from: "guest", text: chatGreeting(g, guest) }]);
    setChatDone(false);
    setChatReward([]);
    setPanel("chat");
  }

  type ChatChoice = "special" | "favorite" | "small" | "review";
  function doChatChoice(choice: ChatChoice) {
    const guest = chatGuestId ? guestDef(chatGuestId) : undefined;
    if (!guest || chatDone) return;
    const mem = ensureRegular(g, guest.id);
    const tpl = CHAT_TEMPLATES[LANG];
    const cooling = Date.now() - mem.lastChatAt < CHAT_COOLDOWN_MS && mem.chats > 0;
    const specialTier =
      g.specials.date === todayKey() && g.specials.tiers.length > 0
        ? (g.specials.tiers[0] as number)
        : 0;
    const recommendTier =
      choice === "special" ? specialTier : choice === "favorite" ? guest.favorite : 0;
    const vars = {
      name: lt(guest.names),
      sushi: tierName(recommendTier > 0 ? recommendTier : guest.favorite),
      fav: tierName(guest.favorite),
      last: tierName(mem.lastTier > 0 ? mem.lastTier : guest.favorite),
      visits: g.guests[guest.id] ?? 0,
      shop: shopDisplayName,
      avg: reviewAvg(g) > 0 ? reviewAvg(g).toFixed(1) : "—",
    };
    const playerText = fillChatTemplate(
      choice === "special" ? tpl.choiceSpecial
      : choice === "favorite" ? tpl.choiceFavorite
      : choice === "small" ? tpl.choiceSmall
      : tpl.choiceReview,
      vars,
    );
    const rng = seededRng(hashSeed(`chat-reply|${guest.id}|${mem.chats}|${choice}`));
    const favMatch = recommendTier === guest.favorite;
    let gain = 0;
    let replyPool: string[];
    if (cooling) {
      gain = 0; // 冷卻中只聊天：不給小費也不刷好感度
      replyPool = tpl.greetCooldown;
    } else if (choice === "special") {
      gain = favMatch ? 9 : 5;
      replyPool = favMatch ? tpl.replySpecialFav : tpl.replySpecial;
    } else if (choice === "favorite") {
      gain = 6;
      replyPool = tpl.replyFavorite;
    } else if (choice === "small") {
      gain = 3;
      replyPool = tpl.replySmall;
    } else {
      gain = reviewAvg(g) >= 4 ? 4 : 2;
      replyPool = reviewAvg(g) >= 3.8 ? tpl.replyReviewGood : tpl.replyReviewBad;
    }
    const reply = fillChatTemplate(pickSeeded(rng, replyPool), vars);
    // 小費：好感度越高、聲望越高給越多；冷卻中只聊天不給小費
    let tip = cooling
      ? 0
      : Math.round(
          (90 + mem.affinity * 2.2) *
            Math.pow(1.6, g.prestige) *
            (choice === "small" ? 0.6 : choice === "review" && reviewAvg(g) < 3.8 ? 0.5 : 1),
        );
    const rewards: string[] = [S().chatAffinityUp(gain)];
    // 專屬訂單：推薦對了、好感度夠，他就入座點那一貫
    const wantsOrder =
      !cooling &&
      recommendTier > 0 &&
      ((choice === "special" && (favMatch || mem.affinity >= 40)) ||
        (choice === "favorite" && mem.affinity >= 30));
    if (wantsOrder) {
      // 專屬訂單只在推薦菜在本關範圍池內時才點那一貫，低於下限就改點池內菜
      const orderTierChat = servePoolTiers(g).includes(recommendTier)
        ? recommendTier
        : rollMenuTier(g, "regular");
      const seated = g.customers.find((c) => c.guestId === guest.id && c.state === "waiting");
      if (seated) {
        seated.order = orderTierChat;
        seated.order2 = undefined;
        seated.patience = Math.max(seated.patience, seated.maxPatience * 0.8);
        rewards.push(S().chatOrder(tierName(orderTierChat)));
      } else {
        const taken = new Set(g.customers.map((c) => c.seat));
        const freeSeat = [0, 1, 2, 3, 4, 5].find((seat) => !taken.has(seat));
        if (freeSeat !== undefined) {
          const lapSeconds = belt.length / BELT_SPEED;
          const patience = Math.round(lapSeconds * 4.2 * reviewPatienceMult(g));
          g.customers.push({
            id: g.nextId++,
            seat: freeSeat,
            kind: guest.kind,
            order: orderTierChat,
            patience,
            maxPatience: patience,
            state: "waiting",
            stateTimer: 0,
            hue: Math.floor(Math.random() * 24),
            guestId: guest.id,
            spawnedAt: g.time,
          });
          rewards.push(S().chatOrder(tierName(orderTierChat)));
        } else {
          tip *= 2;
          rewards.push(S().chatOrderFull);
        }
      }
    }
    if (tip > 0) {
      earn(g, tip);
      mem.tips += tip;
      rewards.push(S().chatTip(fmt(tip)));
    }
    mem.affinity = Math.min(100, mem.affinity + gain);
    mem.chats += 1;
    mem.lastChatAt = Date.now();
    if (recommendTier > 0) mem.recommendedTier = recommendTier;
    g.chatsTotal += 1;
    playSfx(tip > 0 ? "claim" : "click");
    setChatLog((log) => [
      ...log,
      { from: "player" as const, text: playerText },
      { from: "guest" as const, text: reply },
    ]);
    setChatReward(rewards);
    setChatDone(true);
    saveNow();
    bump();
  }

  const effGenSlot: GenSlot = genSlotManual
    ? genSlot
    : (detectGenSlot(genPrompt) ?? genSlot);
  const genPreview: GeneratedLook | null = genPrompt.trim()
    ? parseLookPrompt(genPrompt, effGenSlot)
    : null;
  const genPreviewOwned = genPreview
    ? g.genLooks.find((x) => x.id === genPreview.id)
    : undefined;

  function doEquipGen(look: GeneratedLook) {
    g.genEquipped = { ...g.genEquipped, [look.slot]: look.id };
    syncGenLooks(g);
    playSfx("place");
    showToast(S().genEquippedToast(look.name || autoLookName(look)));
    saveNow();
    bump();
  }

  function doGenerateLook(pay: "sushi coins" | "coins" | "free") {
    if (!genPreview) return errToast(S().genPromptEmpty);
    if (genPreviewOwned) {
      doEquipGen(genPreviewOwned);
      return;
    }
    if (g.genLooks.length >= GEN_MAX_LOOKS) return errToast(S().genFull);
    if (pay === "free") {
      if (g.rep.freeGen <= 0) return errToast(S().genFreeHint);
      g.rep.freeGen -= 1;
    } else if (pay === "sushi coins") {
      if (g.tokens < GEN_COST_TOKENS) {
        return errToast(S().notEnough(`${GEN_COST_TOKENS} ${S().eventTokenUnit}`));
      }
      g.tokens -= GEN_COST_TOKENS;
    } else {
      const cost = genCostCoins(g.prestige);
      if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
      g.coins -= cost;
    }
    const look: GeneratedLook = {
      ...genPreview,
      name:
        genNameTouched && genName.trim()
          ? genName.trim().slice(0, 16)
          : autoLookName(genPreview),
      createdAt: Date.now(),
    };
    g.genLooks = [look, ...g.genLooks];
    g.genCount += 1;
    g.genEquipped = { ...g.genEquipped, [look.slot]: look.id };
    syncGenLooks(g);
    playSfx("fanfare");
    showToast(S().genSaved(look.name));
    saveNow();
    bump();
  }

  function doDeleteGen(look: GeneratedLook) {
    if (genDeleteArmed !== look.id) {
      setGenDeleteArmed(look.id);
      return;
    }
    setGenDeleteArmed(null);
    g.genLooks = g.genLooks.filter((x) => x.id !== look.id);
    if (g.genEquipped[look.slot] === look.id) {
      g.genEquipped = { ...g.genEquipped };
      delete g.genEquipped[look.slot];
      syncGenLooks(g);
    }
    playSfx("click");
    saveNow();
    bump();
  }

  /* 生成外觀預覽：直接畫真的造型（老闆／壽司／客人／店面小場景） */
  const renderGenPreview = (look: GeneratedLook, className = "h-24 w-24") => {
    if (look.slot === "boss") {
      return (
        <svg viewBox="-9 -10.6 18 19.8" className={className} aria-hidden="true">
          <BossShape gen={look} emblem={shopDisplayName.slice(0, 1)} />
        </svg>
      );
    }
    if (look.slot === "sushi") {
      return (
        <svg viewBox="-6.4 -7.2 12.8 13.6" className={className} aria-hidden="true">
          <SushiShape tier={3} gen={look} />
        </svg>
      );
    }
    if (look.slot === "guest") {
      const dummy: Customer = {
        id: 0, seat: 0, kind: "normal", order: 1, patience: 1, maxPatience: 1,
        state: "waiting", stateTimer: 0, hue: 2,
      };
      return (
        <svg viewBox="-6.4 -9.8 12.8 16.4" className={className} aria-hidden="true">
          <CustomerShape c={dummy} gen={look} />
        </svg>
      );
    }
    // 店面裝潢：燈籠 + 暖簾 + 櫃檯小場景
    const pal = look.palette;
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <rect x="2" y="2" width="36" height="36" rx="4" fill={pal.dark} />
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            d={`M${4 + i * 9},4 h7.5 v9 q-3.75,2.4 -7.5,0 Z`}
            fill={pal.primary} stroke={pal.dark} strokeWidth="0.7"
          />
        ))}
        <g transform="translate(20 11)">
          <PatternMotifs pattern={look.pattern} color={pal.light} count={5} spacing={4.6} size={1.15} />
        </g>
        <line x1="20" y1="13" x2="20" y2="16.5" stroke={pal.accent} strokeWidth="1" />
        <ellipse cx="20" cy="22.5" rx="6.4" ry="7.4" fill={pal.primary} stroke={pal.dark} strokeWidth="0.8" />
        <path d="M14.4,19 Q20,21 25.6,19 M13.8,22.5 Q20,24.5 26.2,22.5 M14.4,26 Q20,28 25.6,26"
          stroke={pal.dark} strokeWidth="0.8" fill="none" opacity="0.65" />
        <rect x="17.6" y="14.6" width="4.8" height="1.8" rx="0.6" fill={pal.accent} />
        <rect x="17.6" y="29.2" width="4.8" height="1.8" rx="0.6" fill={pal.accent} />
        <g transform="translate(20 22.5) scale(0.9)">
          <AccessoryShape id={look.accessory} palette={pal} />
        </g>
        <rect x="4" y="33.5" width="32" height="3.4" rx="1.4" fill={pal.primary} stroke={pal.dark} strokeWidth="0.7" />
      </svg>
    );
  };

  function doToggleSpecial(tier: number) {
    if (!g.specials.tiers.includes(tier) && !servePoolTiers(g).includes(tier)) {
      showToast(S().menuSpecialFirst(tierName(tier)));
      setPanel("menuItems");
      return;
    }
    if (g.specials.date !== todayKey()) {
      g.specials = { date: todayKey(), tiers: [] };
    }
    if (g.specials.tiers.includes(tier)) {
      g.specials.tiers = g.specials.tiers.filter((x) => x !== tier);
    } else {
      if (g.specials.tiers.length >= SPECIAL_MAX) {
        return errToast(S().specialFull);
      }
      g.specials.tiers = [...g.specials.tiers, tier].sort((a, b) => a - b);
    }
    playSfx("click");
    saveNow();
    bump();
  }

  function doAutoSpecials() {
    g.specials = {
      date: todayKey(),
      tiers: recommendedSpecials(g),
    };
    playSfx("claim");
    saveNow();
    bump();
  }

  /* 菜單上架/下架：改過就標 custom，升關保留不強換。
     最後一貫上架壽司不能下架（客人要沒菜可點了）。 */
  function doToggleMenuItem(kind: DishKind, tier: number) {
    const key = menuKey(kind, tier);
    if (g.menu.items.includes(key)) {
      if (kind === "sushi" && menuTiersOf(g, "sushi").length <= 1)
        return errToast(S().menuLastSushi);
      g.menu.items = g.menu.items.filter((x) => x !== key);
      showToast(S().menuDelisted(itemName(kind, tier)));
      if (kind === "sushi") {
        g.specials.tiers = g.specials.tiers.filter((t) => t !== tier);
      }
      refreshCustomerOrders(g); // 改菜單刷新現有訂單：下架的菜客人不再等
    } else {
      if (!addonUnlocked(g, kind)) return errToast(S().addonLocked);
      if (!isUnlocked(g, kind, tier)) return errToast(S().unlockFirst(itemName(kind, tier)));
      // 已解鎖的菜都能自己選上架（解鎖本身仍受逐級+關卡上限，見 doUnlock）
      if (g.menu.items.length >= g.menu.slots) return errToast(S().menuFull(g.menu.slots));
      g.menu.items = [...g.menu.items, key];
    }
    g.menu.custom = true;
    playSfx("click");
    saveNow();
    bump();
  }

  /* 一鍵上架：已解鎖最高幾道填滿菜位，回到自動菜單（解鎖/升關自動跟換） */
  function doOneClickMenu() {
    g.menu.custom = false;
    g.menu.items = defaultMenuItems(g);
    g.specials = { date: todayKey(), tiers: recommendedSpecials(g) };
    refreshCustomerOrders(g); // 改菜單刷新現有訂單
    playSfx("claim");
    showToast(S().menuOneClickDone);
    saveNow();
    bump();
  }

  /* 買菜單格：價格遞增、上限 12 格；預設模式自動補菜，自選模式留空格自己填 */
  function doBuyMenuSlot() {
    const cost = menuSlotCost(g);
    if (cost === null) return errToast(S().menuSlotMax);
    if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
    g.coins -= cost;
    g.menu.slots += 1;
    if (!g.menu.custom) g.menu.items = defaultMenuItems(g);
    refreshCustomerOrders(g);
    playSfx("fanfare");
    showToast(S().menuSlotDone(g.menu.slots));
    saveNow();
    bump();
  }

  function doCatchGolden(id: number) {
    const idx = g.sushi.findIndex((x) => x.id === id && x.golden);
    if (idx < 0) return;
    const plate = g.sushi[idx] as Sushi;
    g.sushi.splice(idx, 1);
    const reward = Math.max(1000, Math.round(
      sushiPrice(Math.min(plate.tier, menuCapTier(g))) * GOLD_REWARD_MULT * globalMult(g),
    ));
    earn(g, reward);
    g.tokens += GOLD_TOKENS;
    g.tokensEarned += GOLD_TOKENS;
    g.goldCaught += 1;
    g.combo += 1;
    g.comboTimer = Math.max(g.comboTimer, 10);
    g.bestCombo = Math.max(g.bestCombo, g.combo);
    const pos = posAt(belt, plate.t);
    playSfx("golden");
    playSfx("claim");
    addPopup(g, pos.x, pos.y - 6, S().goldCaught(fmt(reward)), "#c98a1b", true);
    saveNow();
    bump();
  }

  /* 雙擊壽司：同一貫 450 毫秒內點兩下。快不新鮮才彈確認丟垃圾桶；
     新鮮壽司雙擊只提示還新鮮，不彈確認、 不誤丟。單擊快不新鮮的先提示可雙擊。 */
  function doSushiTap(id: number) {
    const item = g.sushi.find((x) => x.id === id);
    if (!item) return;
    const nowMs = Date.now();
    const isDouble = lastSushiTapRef.current.id === id && nowMs - lastSushiTapRef.current.at <= 450;
    lastSushiTapRef.current = { id, at: nowMs };
    if (isDouble) {
      lastSushiTapRef.current = { id: null, at: 0 };
      if (canDiscardSushi(item)) setPendingDiscardId(id);
      else showToast(S().discardFresh);
    } else if (canDiscardSushi(item)) {
      showToast(S().discardHint);
    }
  }
  function doDiscardSushi(id: number) {
    setPendingDiscardId(null);
    const idx = g.sushi.findIndex((x) => x.id === id);
    if (idx < 0) return;
    const item = g.sushi[idx] as Sushi;
    if (!canDiscardSushi(item)) return showToast(S().discardFresh);
    g.sushi.splice(idx, 1);
    playSfx("click");
    showToast(S().discardDone(tierName(item.tier)));
    saveNow();
    bump();
  }

  /* 出餐一貫（單次與批量共用）：買食材花錢（售價 35%），只出菜單最低級
     基礎菜，高級菜靠合成；暴擊不跳級（多一份基礎菜/金幣）。
     一律從固定出餐口出現，帶滿直接擋下不回收舊菜。回傳實際花費 */
  function addOneSushi(): number | null {
    if (g.sushi.length >= beltCap(g) || g.coins < cheapestSpawnCost(g)) return null;
    recordFirstEvent("first_add");
    const roll = rollServeDish(g, "manual");
    const cost = spawnCostOf(g, roll.kind, roll.tier);
    if (g.coins < cost) return null;
    const tPos = serveProgressOf(g);
    const pos = posAt(belt, tPos);
    g.coins -= cost;
    g.sushi.push({
      id: g.nextId++,
      ...(roll.kind !== "sushi" ? { kind: roll.kind } : {}),
      tier: roll.tier, t: tPos, fresh: 100,
      boostUntil: 0, boostMult: 1, bornAt: g.time,
    });
    g.collection[roll.tier] = (g.collection[roll.tier] ?? 0) + 1;
    playSfx("pop");
    unlockTier(g, roll.tier, pos.x, pos.y);
    servePopup(g, pos, "sushi", roll.tier, "#3ec6a7", { fee: cost });
    if (roll.crit) applyServeCrit(g, roll.tier, tPos, pos);
    return cost;
  }

  function doAddSushi() {
    if (g.sushi.length >= beltCap(g)) {
      // 帶滿不回收舊菜直接擋下；又沒錢時給明確出路提示
      return errToast(g.coins < cheapestSpawnCost(g) ? S().beltStuckHint : S().beltFull);
    }
    const cheapest = cheapestSpawnCost(g);
    if (g.coins < cheapest)
      return errToast(S().spawnNoCoins(fmt(cheapest - g.coins)));
    addOneSushi();
    bump();
  }

  /* 拼盤一次（單次與批量共用）：回傳實際花費，失敗回 null */
  function mergeOne(protect = false): number | null {
    const current = mergePair(g, protect);
    if (!current) return null;
    const cost = pairMergeCost(g, current);
    if (g.coins < cost) return null;
    g.coins -= cost;
    recordFirstEvent("first_merge");
    g.daily.merges += 1;
    const keep = current.a;
    const partnerPos = posAt(belt, current.b.t);
    addPopup(g, partnerPos.x, partnerPos.y - 5, S().mergePartner, "#ff7a59");
    g.sushi = g.sushi.filter((s) => s.id !== current.b.id);
    const newTier = mergeResultTier(g, current.kind, keep.tier, Math.random() < critChance(g));
    const crit = newTier === keep.tier + 2;
    keep.tier = newTier;
    keep.fresh = 100;
    keep.warned = false;
    keep.bornAt = g.time; // 產出滿 AUTO_MERGE_MIN_AGE_SEC 秒，自動合成才接手（定版規則①）
    const pos = posAt(belt, keep.t);
    playSfx("merge");
    if (current.kind === "sushi") unlockTier(g, keep.tier, pos.x, pos.y);
    else recordDish(g, current.kind, keep.tier, pos.x, pos.y);
    addPopup(g, pos.x, pos.y - 5, crit ? S().mergeCrit(itemName(current.kind, keep.tier)) : S().tierBang(itemName(current.kind, keep.tier)), crit ? "#f0b84a" : "#ff7a59", true);
    if (crit) playSfx("golden");
    return cost;
  }

  function doMerge() {
    if (!pair) {
      const blocked = blockedMergePair(g);
      if (blocked && blocked.blockedBy === "menu") {
        // 產出超過菜單上限：提示上架更高級菜拉高上限，不吞菜
        showToast(S().menuMergeFirst(itemName(blocked.kind, blocked.tier + 1)));
        setPanel("menuItems");
        return;
      }
      if (blocked) {
        showToast(S().unlockFirst(itemName(blocked.kind, blocked.unlockTier ?? blocked.tier + 1)));
        setPanel("collection");
        return;
      }
      return errToast(S().noPair);
    }
    if (g.coins < mCost) return errToast(S().notEnough(fmt(mCost)));
    mergeOne();
    bump();
  }

  /* 圖鑑進貨只限基礎菜（菜單最低級）：高級菜不能買、靠合成拼出來 */
  function doBuyTier(tier: number) {
    if (!isUnlocked(g, "sushi", tier)) return errToast(S().unlockFirst(tierName(tier)));
    if (tier !== menuBaseTier(g)) return errToast(S().buyBaseOnly(tierName(menuBaseTier(g))));
    if (g.sushi.length >= beltCap(g)) return errToast(S().beltFull);
    const cost = buyCost(tier);
    if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
    g.coins -= cost;
    const tPos = serveProgressOf(g); // 圖鑑進貨也從固定出餐口出現
    g.sushi.push({ id: g.nextId++, tier, t: tPos, fresh: 100, boostUntil: 0, boostMult: 1, bornAt: g.time });
    g.collection[tier] = (g.collection[tier] ?? 0) + 1;
    const pos = posAt(belt, tPos);
    playSfx("claim");
    unlockTier(g, tier, pos.x, pos.y);
    servePopup(g, pos, "sushi", tier, "#3ec6a7", {});
    saveNow();
    bump();
  }

  /* 飲料小菜圖鑑只看不進貨：不上軌道、不合成，副單由服務員專送（見 tickWaiters） */

  function placeGate(slotIdx: number, type: GateType) {
    if (g.gates.some((gt) => gt.slot === slotIdx)) return;
    const cost = gateCost(g, type);
    if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
    g.coins -= cost;
    recordFirstEvent("first_gate");
    g.gates.push({ slot: slotIdx, type, level: 1, cooldownUntil: 0 });
    setPlacingType(null);
    setPendingSlot(null);
    setPanel("none");
    const pos = gateDisplayPos(branch.shape, slotIdx);
    playSfx("place");
    addPopup(g, pos.x, pos.y - 6, S().gateDone(gateName(type)), GATE_DEFS[type].dark, true);
    saveNow();
    bump();
  }

  function chooseGateType(type: GateType) {
    if (pendingSlot !== null) {
      placeGate(pendingSlot, type);
    } else {
      setPlacingType(type);
      setPanel("none");
      showToast(S().placeHint(gateName(type)));
    }
  }

  function doUpgradeGate(gate: Gate) {
    if (gate.level >= GATE_MAX_LV) return; // 與存檔 normalize 上限一致
    const cost = upgradeCost(g, gate);
    if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
    g.coins -= cost;
    gate.level += 1;
    playSfx("upgrade");
    const pos = gateDisplayPos(branch.shape, gate.slot);
    addPopup(g, pos.x, pos.y - 6, `${gateName(gate.type)} Lv.${gate.level}`, GATE_DEFS[gate.type].dark, true);
    saveNow();
    bump();
  }

  function doConvertGate(gate: Gate, type: GateType) {
    const cost = convertCost(g, gate);
    if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
    g.coins -= cost;
    gate.type = type;
    playSfx("upgrade");
    showToast(S().converted(gateName(type)));
    saveNow();
    bump();
  }

  function doRemoveGate(gate: Gate) {
    const refund = Math.floor(gateCost({ ...g, gates: g.gates.filter((x) => x.slot !== gate.slot) }, gate.type) * 0.4);
    g.gates = g.gates.filter((gt) => gt.slot !== gate.slot);
    g.coins += refund;
    playSfx("coin");
    setPanel("none");
    showToast(S().removed(fmt(refund)));
    saveNow();
    bump();
  }

  function doBranch(idx: number) {
    const target = BRANCHES[idx] as BranchDef;
    if (idx <= g.maxBranch) {
      g.branch = idx;
      g.customers = [];
      playSfx("click");
      setPrestigeArmed(null);
      showToast(S().switched(branchName(idx)));
    } else if (idx === g.maxBranch + 1) {
      if (g.coins < target.cost) return errToast(S().notEnough(fmt(target.cost)));
      // 開新店是轉生：先按一次看確認說明，再按一次才真的重置
      if (prestigeArmed !== idx) {
        setPrestigeArmed(idx);
        return;
      }
      if (Date.now() - prestigeLockRef.current < 1500) return;
      prestigeLockRef.current = Date.now();
      setPrestigeArmed(null);
      playSfx("fanfare");
      const fund = prestigeReset(g, idx, target.cost);
      showToast(
        `${S().opened(branchName(idx))} ${S().prestigeStars(g.prestige)}${fund > 0 ? ` ${S().prestigeFund(fmt(fund))}` : ""}`,
      );
    } else {
      return errToast(S().needPrev);
    }
    setPanel("none");
    saveNow();
    bump();
  }

  function doPrestigeAgain() {
    const cost = prestigeAgainCost(g);
    if (g.coins < cost) return errToast(S().notEnough(fmt(cost)));
    if (prestigeArmed !== -1) {
      setPrestigeArmed(-1);
      return;
    }
    if (Date.now() - prestigeLockRef.current < 1500) return;
    prestigeLockRef.current = Date.now();
    setPrestigeArmed(null);
    playSfx("fanfare");
    const fund = prestigeReset(g, 0, cost);
    showToast(
      `${S().opened(branchName(0))} ${S().prestigeStars(g.prestige)}${fund > 0 ? ` ${S().prestigeFund(fmt(fund))}` : ""}`,
    );
    setPanel("none");
    saveNow();
    bump();
  }

  function doReset() {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    setResetArmed(false);
    PLATE_SKIN = "";
    CAT_SKIN = "";
    SUSHI_SKIN = "";
    GUEST_SKIN = "";
    GEN_LOOKS = {};
    const keepSettings = { ...gameRef.current.settings }; // 清除紀錄保留設定
    gameRef.current = freshGame();
    gameRef.current.settings = keepSettings;
    setPanel("none");
    // 本機鏡像也要清掉並寫入新局，避免下次載入把舊進度撿回來
    clearLocalSave();
    clearIncomeBoard(); // 清除所有紀錄一併清收入榜
    writeLocalSave(serialize(gameRef.current));
    showToast(S().resetDone);
    bump();
  }

  function doExportSave() {
    setSaveCode(encodeSaveCode(serialize(gameRef.current)));
    setImportArmed(false);
    playSfx("click");
  }

  async function doCopySaveCode() {
    if (!saveCode.trim()) return;
    try {
      await navigator.clipboard.writeText(saveCode.trim());
      playSfx("claim");
      showToast(S().copiedToast);
    } catch {
      errToast(S().copyFail);
    }
  }

  function doImportSave() {
    const json = decodeSaveCode(saveCode);
    const loaded = json ? deserialize(json) : null;
    if (!loaded || loaded.wipedNotice) {
      errToast(S().importInvalid);
      return;
    }
    if (!importArmed) {
      setImportArmed(true);
      return;
    }
    setImportArmed(false);
    gameRef.current = loaded;
    setLangState(LANG);
    setPanel("none");
    playSfx("fanfare");
    showToast(
      loaded.autoSpawnRefunded || loaded.autoMergeRefunded || loaded.staffConverted
        ? [
            loaded.autoSpawnRefunded ? S().autoSpawnRefund(fmt(loaded.autoSpawnRefunded)) : null,
            loaded.autoMergeRefunded ? S().autoMergeRefund(fmt(loaded.autoMergeRefunded)) : null,
            loaded.staffConverted ? S().staffConverted(loaded.staffConverted.waiters, fmt(loaded.staffConverted.coins)) : null,
          ].filter(Boolean).join("；")
        : S().importDone,
    );
    loaded.autoSpawnRefunded = undefined;
    loaded.autoMergeRefunded = undefined;
    loaded.staffConverted = undefined;
    saveNow(true);
    bump();
  }

  /* ---------- 優化包操作：任務鏈 / 一鍵領取 / 增益 / 批量 / 設定 ---------- */

  function doClaimGuide() {
    const task = guideClaimable(g);
    if (!task) return;
    g.guide.claimed = [...g.guide.claimed, task.id];
    earn(g, guideRewardCoins(g, task));
    recordEvent("guide_claim");
    playSfx("claim");
    showToast(`${S().guideTitle}・${task.label()} +${fmt(guideRewardCoins(g, task))}`);
    saveNow();
    bump();
  }

  function doClaimAll() {
    if (claimableCount(g) === 0) {
      showToast(S().claimAllEmpty);
      return;
    }
    const result = claimAllRewards(g);
    recordEvent("claim_all");
    playSfx("fanfare");
    setClaimSummary([
      ...result.lines,
      S().claimTotal(fmt(result.coins), result.tokens, result.tickets),
    ]);
    saveNow();
    bump();
  }

  function doPickBuff(stage: number, id: BuffId) {
    if (!g.buffs.pending.includes(stage)) return;
    g.buffs.pending = g.buffs.pending.filter((n) => n !== stage);
    g.buffs.picks = { ...g.buffs.picks, [String(stage)]: id };
    recordEvent("buff_pick");
    playSfx("fanfare");
    showToast(S().buffPicked(buffName(id)));
    saveNow();
    bump();
  }

  function openBatch(kind: BatchKind) {
    playSfx("click");
    setBatchKind(kind);
    setBatchArmed(false);
    setPanel("batch");
  }

  function doBatch() {
    const plan = batchPlan(g, batchKind);
    if (plan.count === 0) return errToast(S().batchNone);
    if (plan.large && !batchArmed) {
      setBatchArmed(true);
      return;
    }
    setBatchArmed(false);
    let done = 0;
    let spent = 0;
    if (batchKind === "add") {
      for (let i = 0; i < plan.count; i++) {
        if (done > 0 && spent >= plan.totalCost) break; // 實際食材費超過預估就停
        const cost = addOneSushi();
        if (cost === null) break;
        spent += cost;
        done += 1;
      }
    } else if (batchKind === "merge") {
      for (let i = 0; i < plan.count; i++) {
        /* 暴擊跳級可能讓後續拼盤變貴：不超過預覽總價就停，不多扣 */
        const next = mergePair(g, true);
        if (!next || spent + pairMergeCost(g, next) > plan.totalCost) break;
        const cost = mergeOne(true);
        if (cost === null) break;
        spent += cost;
        done += 1;
      }
    } else {
      const gate = g.gates.length
        ? [...g.gates].sort((a, b) => upgradeCost(g, a) - upgradeCost(g, b))[0]
        : undefined;
      if (gate) {
        for (let i = 0; i < plan.count && gate.level < GATE_MAX_LV; i++) {
          const cost = upgradeCost(g, gate);
          if (g.coins < cost) break;
          g.coins -= cost;
          gate.level += 1;
          spent += cost;
          done += 1;
        }
        if (done > 0) {
          playSfx("upgrade");
          const pos = gateDisplayPos(branch.shape, gate.slot);
          addPopup(g, pos.x, pos.y - 6, `${gateName(gate.type)} Lv.${gate.level}`, GATE_DEFS[gate.type].dark, true);
        }
      }
    }
    recordEvent("batch");
    setPanel("none");
    showToast(S().batchResult(done, fmt(spent)));
    saveNow();
    bump();
  }

  function doSetBeltLimit(limit: number) {
    g.settings = { ...g.settings, beltLimit: normalizeBeltLimit(limit) };
    playSfx("click");
    saveNow();
    bump();
  }

  function doSetHideRank(on: boolean) {
    g.settings = { ...g.settings, hideRank: on };
    playSfx("click");
    saveNow();
    bump();
  }

  function doSetLowPerf(on: boolean) {
    LOW_PERF = on;
    setLowPerfState(on);
    setJankHint(false);
    platform.storage.set("ao-noren-lowperf", on ? "1" : "0");
    playSfx("click");
    bump();
  }

  function doExportAnalytics() {
    setAnalyticsCode(exportAnalytics());
    playSfx("click");
  }

  function doClearAnalytics() {
    if (!analyticsClearArmed) {
      setAnalyticsClearArmed(true);
      return;
    }
    setAnalyticsClearArmed(false);
    clearAnalytics();
    setAnalyticsCode("");
    showToast(S().analyticsCleared);
    bump();
  }

  async function doShareShop() {
    const ok = await platform.share({
      title: shopDisplayName,
      text: S().shareText(shopDisplayName, g.stage.level, g.served),
    });
    if (ok) showToast(S().shareDone);
  }

  const selectedGate =
    selectedSlot !== null ? g.gates.find((gt) => gt.slot === selectedSlot) : undefined;
  /* 不新鮮手指指示：fresh<65（canDiscardSushi）有多份時只標最不新鮮的一份，
     跟隨它在軌道上移動脈動，提示雙擊丟垃圾桶（見舞台壽司按鈕後的 overlay） */
  const staleHintSushi = g.sushi
    .filter(canDiscardSushi)
    .reduce<Sushi | null>((worst, x) => (worst === null || x.fresh < worst.fresh ? x : worst), null);
  const pathCustomer = pathOrder
    ? g.customers.find((c) => c.id === pathOrder.customerId)
    : undefined;
  const plan = pathOrder ? mergePlan(g, pathOrder.tier) : null;

  const navBtnClass =
    "chunky relative flex min-h-[70px] flex-col items-center justify-center gap-0.5 rounded-xl bg-gradient-to-b from-[#2c4472] to-[#24365e] px-1 py-1.5 text-center ring-1 ring-[#3d5a94]/80 landscape:min-h-[62px]";
  const navIconClass =
    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-black text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]";
  const navTitleClass = "block w-full truncate text-[11px] font-black leading-tight sm:text-[13px]";
  const navSubClass =
    "block min-h-[20px] w-full text-[9px] font-bold leading-[1.15] text-[#b9c8e8] line-clamp-2 sm:text-[10px]";
  const navPriceClass =
    "shrink-0 rounded-md bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] px-1.5 py-px text-[11px] font-black tabular-nums text-[#4a3419] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] sm:text-xs";

  const renderCosmeticCard = (c: CosmeticDef) => {
    const owned = g.cosmeticsOwned.includes(c.id);
    const equippedId =
      g.cosmeticsEquipped[c.slot] ??
      (c.slot === "boss" || c.slot === "sushi" || c.slot === "guest" ? `${c.slot}-classic` : "");
    const equipped = equippedId === c.id;
    const priceLabel =
      c.priceTokens !== undefined ? t.buyTokens(c.priceTokens)
      : (c.priceCoins ?? 0) === 0 ? t.freeLabel
      : t.buyCoins(fmt(c.priceCoins ?? 0));
    return (
      <div
        key={c.id}
        className={`rounded-2xl p-3 ring-1 ${
          equipped
            ? "bg-gradient-to-b from-[#f7efdc] to-[#f3e3bc] text-[#4a3419] ring-[#f0b84a]"
            : "bg-[#24365e] ring-[#33477a]/60"
        }`}
      >
        <CosmeticPreview c={c} />
        <p className="mt-1.5 text-sm font-black leading-tight">{cosmeticName(c)}</p>
        <button
          type="button"
          aria-label={`${cosmeticName(c)} ${equipped ? t.equipped : owned ? t.equip : priceLabel}`}
          disabled={equipped}
          onClick={() => doCosmetic(c)}
          className={`chunky mt-2 w-full rounded-full py-1.5 text-[13px] font-black ${
            equipped
              ? "bg-[#2bb3a3] text-white"
              : owned
                ? "bg-[#2fae9c] text-white"
                : "bg-[#f0b84a] text-[#4a3419]"
          }`}
        >
          {equipped ? t.equipped : owned ? `${t.owned} · ${t.equip}` : priceLabel}
        </button>
      </div>
    );
  };

  if (!ready) {
    return (
      <div className="floor-checker flex min-h-dvh items-center justify-center">
        <p className="text-lg font-bold text-[#a3b3d6]">{S().loading}</p>
      </div>
    );
  }

  return (
    <div className={`floor-checker ${lowPerf ? "low-perf" : ""}`}>
      <div className="mx-auto flex h-dvh w-full max-w-[72rem] flex-col px-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)]">
        {/* 版面：直式上下排（HUD／舞台／操作列）；橫式改左右排，
            舞台佔滿整個高度，HUD 與操作列收進右側欄，棋盤不再被擠小 */}
        <div className="flex min-h-0 flex-1 flex-col landscape:grid landscape:grid-cols-[minmax(0,1fr)_clamp(230px,34vw,340px)] landscape:grid-rows-[auto_minmax(0,1fr)] landscape:gap-x-2">
        {/* HUD */}
        <header className="mx-auto w-full max-w-[42rem] pt-1.5 landscape:col-start-2 landscape:row-start-1 landscape:mx-0 landscape:max-w-none">
          {/* 頂列：金幣 + 選單按鈕（圖鑑/分店/成就/玩法/語言收進選單），把高度讓給輸送帶 */}
          <div className="flex items-center gap-2">
            <div
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-gradient-to-b from-[#fdf6e3] to-[#f3e3bc] py-0.5 pl-0.5 pr-2.5 text-[#4a3419] shadow-[0_2px_0_rgba(5,9,20,0.55),inset_0_1px_0_rgba(255,255,255,0.8)] ring-1 ring-[#d9c48f]"
              aria-label={t.coinLabel(fmt(g.coins))}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-b from-[#ffd97a] to-[#e8a91c] text-[12px] font-black text-[#8a5a00] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] ring-2 ring-[#c98a1b]">
                {t.coinSymbol}
              </span>
              <span className="min-w-11 text-base font-black tabular-nums">{fmt(g.coins)}</span>
            </div>
            <span
              className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#24365e] px-2 py-1 text-[11px] font-black tabular-nums text-[#f0b84a] ring-1 ring-[#33477a]"
              aria-label={t.tokenLabel(g.tokens)}
            >
              <span aria-hidden="true">★</span>
              {g.tokens}
            </span>
            <span className="hidden max-w-40 truncate text-sm font-black tracking-[0.18em] text-[#a3b3d6] sm:block landscape:hidden!" aria-hidden="true">
              {shopDisplayName}
            </span>
            <button
              type="button"
              aria-label={audioPrefs.muted ? t.unmuteLabel : t.muteLabel}
              aria-pressed={audioPrefs.muted}
              onClick={() => {
                const next = !audioPrefs.muted;
                updateAudio({ muted: next });
                if (!next) {
                  unlockAudio();
                  playSfx("click");
                }
              }}
              className="chunky ml-auto flex h-8 w-9 items-center justify-center rounded-lg bg-gradient-to-b from-[#2a3c66] to-[#1e2c4d] ring-1 ring-[#33477a]"
            >
              <svg viewBox="0 0 24 24" className={`h-[18px] w-[18px] ${audioPrefs.muted ? "text-[#a3b3d6]" : "text-[#f0b84a]"}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke="none" />
                {audioPrefs.muted ? (
                  <path d="m15 9.5 5 5M20 9.5l-5 5" />
                ) : (
                  <>
                    <path d="M14.5 9.2a4 4 0 0 1 0 5.6" />
                    <path d="M17.2 6.8a7.4 7.4 0 0 1 0 10.4" />
                  </>
                )}
              </svg>
            </button>
            <button
              type="button"
              aria-label={t.tasksTitle}
              onClick={() => { playSfx("click"); setPanel("tasks"); }}
              className={`chunky relative flex h-8 items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#2a3c66] to-[#1e2c4d] px-3 text-[13px] font-black ring-1 ring-[#f0b84a]/60 ${claimableTotal > 0 ? "rec-glow" : ""}`}
            >
              {t.tasksTitle}
              {claimableTotal > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e4572e] px-0.5 text-[9px] font-black text-white">
                  {claimableTotal}
                </span>
              )}
            </button>
            <button
              type="button"
              aria-label={t.menuBtn}
              onClick={() => {
                playSfx("click");
                setPanel("menu");
              }}
              className={`chunky relative flex h-8 items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#2a3c66] to-[#1e2c4d] px-3 text-[13px] font-black ring-1 ring-[#f0b84a]/60 ${
                menuBadge > 0 || rec.action === "branch" || rec.action === "reviews" ? "rec-glow" : ""
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#f0b84a]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
              {t.menuBtn}
              {menuBadge > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e4572e] px-0.5 text-[9px] font-black text-white">
                  {menuBadge}
                </span>
              )}
            </button>
          </div>
          <div className="mt-1 flex items-center gap-x-2 text-[11px] font-bold text-[#a3b3d6]">
            <p className="min-w-0 flex-1 truncate">
              <span className="text-[#f0b84a]">{shopDisplayName}</span>
              {" · "}
              <span className="text-[#f2ead9]">{branchName(g.branch)}</span>
              {" · "}
              {t.income(globalMult(g).toFixed(2))}
              {g.prestige > 0 && <>{" · "}{t.prestigeStars(g.prestige)}</>}
              {" · "}
              {t.served(g.served)}
            </p>
            {saveNote && <span className="hidden shrink-0 opacity-70 sm:inline landscape:hidden!">{saveNote}</span>}
            {g.combo >= 2 && (
              <span className="wiggle shrink-0 whitespace-nowrap rounded-full bg-gradient-to-b from-[#ff7a4d] to-[#e4572e] px-2 py-px text-[10px] font-black text-white shadow-[0_2px_0_rgba(5,9,20,0.55)] ring-1 ring-[#ffb59a]/60">
                {t.combo(g.combo, comboMult(g).toFixed(2))}
              </span>
            )}
          </div>
          {nextBranch ? (
            <div className="mt-1 flex items-center gap-2">
              <div className="h-1.5 min-w-14 flex-1 overflow-hidden rounded-full bg-[#16213a] shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)] ring-1 ring-[#33477a]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#e8a91c] via-[#f0b84a] to-[#ffd97a] transition-[width] duration-300"
                  style={{ width: `${Math.min(100, (g.coins / nextBranch.cost) * 100)}%` }}
                />
              </div>
              <p className="max-w-[62%] shrink-0 text-right text-[10px] font-bold leading-tight text-[#a3b3d6] [@media(orientation:landscape)_and_(max-height:430px)]:hidden">
                {t.branchProgress(fmt(nextBranch.cost), branchName(g.maxBranch + 1), fmt(g.coins))}
              </p>
            </div>
          ) : (
            <div className="mt-1 flex items-center gap-2">
              <div className="h-1.5 min-w-14 flex-1 overflow-hidden rounded-full bg-[#16213a] shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)] ring-1 ring-[#33477a]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8e6cc8] to-[#c9a7eb] transition-[width] duration-300"
                  style={{ width: `${Math.min(100, (g.coins / prestigeAgainCost(g)) * 100)}%` }}
                />
              </div>
              <p className="max-w-[62%] shrink-0 text-right text-[10px] font-bold leading-tight text-[#a3b3d6] [@media(orientation:landscape)_and_(max-height:430px)]:hidden">
                {t.branchProgress(fmt(prestigeAgainCost(g)), t.prestigeAgain, fmt(g.coins))}
              </p>
            </div>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-label={t.specialChipAria}
                onClick={() => {
                  playSfx("click");
                  setPanel("special");
                }}
                className={`chunky flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black ring-1 ${
                  g.specials.tiers.length > 0
                    ? "bg-gradient-to-b from-[#fdf6e3] to-[#f3e3bc] text-[#4a3419] ring-[#d9c48f]"
                    : "bg-[#24365e] text-[#a3b3d6] ring-[#33477a]"
                } ${rec.action === "special" ? "rec-glow" : ""}`}
              >
                <span className="text-[#e4572e]">{t.specialBtn}</span>
                {g.specials.tiers.length > 0 ? (
                  g.specials.tiers.map((tier) => (
                    <svg key={tier} viewBox="-5.7 -5.7 11.4 11.4" className="h-5 w-5" aria-hidden="true">
                      <SushiShape tier={tier} scale={0.95} />
                    </svg>
                  ))
                ) : (
                  <span>{t.specialNone}</span>
                )}
              </button>
              <button
                type="button"
                aria-label={`${t.menuListBtn} ${t.menuSlots(g.menu.items.length, g.menu.slots)}`}
                onClick={() => { playSfx("click"); setPanel("menuItems"); }}
                className="chunky flex items-center gap-1 rounded-full bg-[#24365e] px-2.5 py-1 text-[11px] font-black text-[#f2ead9] ring-1 ring-[#33477a]"
              >
                <span className="text-[#3ec6a7]">{t.menuListBtn}</span>
                {g.menu.items.length}/{g.menu.slots}
              </button>
              {g.reviewStats.count > 0 && (
                <button
                  type="button"
                  aria-label={`${t.reviewsBtn} ${t.reviewsAvg(reviewAvg(g).toFixed(1), g.reviewStats.count)}`}
                  onClick={openReviews}
                  className="chunky relative flex items-center gap-1 rounded-full bg-[#24365e] px-2.5 py-1 text-[11px] font-black text-[#f0b84a] ring-1 ring-[#33477a]"
                >
                  <span aria-hidden="true">★</span>
                  {reviewAvg(g).toFixed(1)} {repLevelName(repLevel(g))}
                  {newReviews + claimableRevQuests > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e4572e] px-0.5 text-[9px] font-black text-white">
                      {newReviews + claimableRevQuests}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                aria-label={`${t.stageTitle} ${t.stageLevel(g.stage.level)}`}
                onClick={() => { playSfx("click"); setPanel("expand"); }}
                className="chunky relative flex items-center gap-1 rounded-full bg-[#24365e] px-2.5 py-1 text-[11px] font-black text-[#3ec6a7] ring-1 ring-[#33477a]"
              >
                {t.stageLevel(g.stage.level)}・{t.stageServeLine(Math.min(stageGoal(g).have, stageGoal(g).need), stageGoal(g).need)}・{fmt(stageUpCost(g))}
                {g.buffs.pending.length > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e4572e] px-0.5 text-[9px] font-black text-white">
                    {g.buffs.pending.length}
                  </span>
                )}
              </button>
              {stageReady(g) && (
                <button
                  type="button"
                  aria-label={t.stageUpBtn(g.stage.level + 1, fmt(stageUpCost(g)))}
                  onClick={doStageUp}
                  className={`chunky flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black ring-1 ${
                    g.coins >= stageUpCost(g)
                      ? "rec-glow bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] text-[#4a3419] ring-[#c98a1b]"
                      : "bg-[#24365e] text-[#a3b3d6] ring-[#33477a]"
                  }`}
                >
                  {g.coins >= stageUpCost(g)
                    ? t.stageUpBtn(g.stage.level + 1, fmt(stageUpCost(g)))
                    : t.stageUpShort(fmt(stageUpCost(g) - g.coins))}
                </button>
              )}
              {claimableTotal > 0 && (
                <button
                  type="button"
                  aria-label={t.claimAll(claimableTotal)}
                  onClick={doClaimAll}
                  className="chunky rec-glow flex items-center gap-1 rounded-full bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] px-2.5 py-1 text-[11px] font-black text-[#4a3419]"
                >
                  {t.claimAll(claimableTotal)}
                </button>
              )}
              {g.served >= 30 && (
                <button
                  type="button"
                  aria-label={t.autoTitle}
                  onClick={() => { playSfx("click"); setPanel("auto"); }}
                  className={`chunky flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black ring-1 ${
                    autoPausedCount > 0
                      ? "bg-[#8a6d2f] text-white ring-[#f0b84a]/60"
                      : autoAdActive(g)
                        ? "bg-[#1e7d6f] text-white ring-[#3ec6a7]/60"
                        : "bg-[#24365e] text-[#a3b3d6] ring-[#33477a]"
                  }`}
                >
                  {autoChipLabel}
                </button>
              )}
              {jankHint && !lowPerf && (
                <button
                  type="button"
                  aria-label={t.jankHint}
                  onClick={() => doSetLowPerf(true)}
                  className="chunky flex items-center gap-1 rounded-full bg-[#24365e] px-2.5 py-1 text-[11px] font-black text-[#f0b84a] ring-1 ring-[#f0b84a]/60"
                >
                  {t.jankHint}
                </button>
              )}
              {g.rush && (
                <button
                  type="button"
                  aria-label={t.rushAria(tierName(g.rush.tier))}
                  onClick={() => {
                    setPathOrder({ tier: (g.rush as { tier: number }).tier, customerId: -1 });
                    setPanel("path");
                  }}
                  className="chunky flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#ff7a4d] to-[#e4572e] px-2.5 py-1 text-[11px] font-black text-white"
                >
                  {t.rushTitle(tierName(g.rush.tier))}
                  <span className="tabular-nums opacity-90">
                    {Math.max(0, Math.ceil(g.rush.until - g.time))}s · +{fmt(g.rush.reward)}
                  </span>
                </button>
              )}
              {viralActive(g) && (
                <button
                  type="button"
                  aria-label={t.viralChip(
                    Math.max(0, Math.ceil((g.rep.viralUntilTs - Date.now()) / 1000)),
                    Math.max(0, g.served - g.rep.viralServedStart),
                    VIRAL_NEED_SERVED,
                  )}
                  onClick={openReviews}
                  className="chunky wiggle flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#ff7a4d] to-[#e4572e] px-2.5 py-1 text-[11px] font-black text-white"
                >
                  {t.viralChip(
                    Math.max(0, Math.ceil((g.rep.viralUntilTs - Date.now()) / 1000)),
                    Math.max(0, g.served - g.rep.viralServedStart),
                    VIRAL_NEED_SERVED,
                  )}
                </button>
              )}
              {boostLeftMin > 0 && (
                <span className="rounded-full bg-gradient-to-b from-[#a987dd] to-[#8e6cc8] px-2.5 py-1 text-[11px] font-black text-white">
                  {t.boostActive(boostLeftMin)}
                </span>
              )}
          </div>
          {!placingType && (
            <div
              role="status"
              className="mt-1 rounded-lg bg-gradient-to-b from-[#fdf6e3] to-[#f7efdc] px-2.5 py-1 text-center text-[11px] font-bold leading-snug text-[#4a3419] shadow-[0_2px_0_rgba(5,9,20,0.4)] ring-1 ring-[#d9c48f]"
            >
              <span className="mr-1.5 rounded-sm bg-[#e4572e] px-1.5 py-px text-[10px] font-black text-white">
                {t.nextStep}
              </span>
              {rec.text}
              {recShortBy > 0 && (
                <span className="text-[#8a6d3b]">{t.shortBy(fmt(recShortBy))}</span>
              )}
              {g.served < 10 && (
                <span className="mt-0.5 block text-[10px] font-bold text-[#8a6d3b] [@media(orientation:landscape)_and_(max-height:430px)]:hidden">
                  {t.earlyHint}
                </span>
              )}
              {/* 經營任務鏈：當前一個目標 + 進度 + 獎勵 + 一鍵前往/領取 */}
              {guideTask ? (
                <span className="mt-1 flex items-center gap-1.5 border-t border-[#d9c48f]/70 pt-1 text-left">
                  <button type="button" aria-label={t.tasksTitle} onClick={() => { playSfx("click"); setPanel("tasks"); }} className="shrink-0 rounded-sm bg-[#2fae9c] px-1.5 py-px text-[10px] font-black text-white">
                    {t.guideTitle}
                  </button>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11px] font-black leading-tight">
                      {guideTask.label()}
                      <span className="ml-1 font-bold text-[#8a6d3b]">
                        {guideProgress(g, guideTask)[0]}/{guideProgress(g, guideTask)[1]}・{t.guideReward(fmt(guideRewardCoins(g, guideTask)))}
                      </span>
                    </span>
                    <span className="mt-0.5 block h-1 overflow-hidden rounded-full bg-[#e8dcc0]">
                      <span
                        className="block h-full rounded-full bg-[#2fae9c] transition-[width] duration-300"
                        style={{ width: `${Math.min(100, (guideProgress(g, guideTask)[0] / guideProgress(g, guideTask)[1]) * 100)}%` }}
                      />
                    </span>
                  </span>
                  {guideReady ? (
                    <button
                      type="button"
                      aria-label={`${t.guideTitle} ${guideTask.label()} ${t.guideClaim(fmt(guideRewardCoins(g, guideTask)))}`}
                      onClick={doClaimGuide}
                      className="chunky shrink-0 rounded-full bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] px-2.5 py-1 text-[11px] font-black text-[#4a3419]"
                    >
                      {t.guideClaim(fmt(guideRewardCoins(g, guideTask)))}
                    </button>
                  ) : guideTask.panel !== "none" ? (
                    <button
                      type="button"
                      aria-label={`${t.guideTitle} ${guideTask.label()} ${t.guideGo}`}
                      onClick={() => { playSfx("click"); setPanel(guideTask.panel as Panel); }}
                      className="chunky shrink-0 rounded-full bg-[#24365e] px-2.5 py-1 text-[11px] font-black text-[#f2ead9]"
                    >
                      {t.guideGo}
                    </button>
                  ) : null}
                </span>
              ) : (
                <span className="mt-1 block border-t border-[#d9c48f]/70 pt-1 text-[10px] font-bold text-[#8a6d3b]">
                  {t.guideDoneAll}
                </span>
              )}
            </div>
          )}
          {placingType && (
            <div className="mt-1 flex items-center justify-center gap-2 rounded-xl bg-[#e4572e] px-3 py-1 text-[13px] font-bold text-white">
              {t.placing(gateName(placingType), fmt(gateCost(g, placingType)))}
              <button
                type="button"
                aria-label={t.cancelPlacingAria}
                onClick={() => setPlacingType(null)}
                className="rounded-full bg-white/20 px-2.5 py-0.5"
              >
                {t.cancel}
              </button>
            </div>
          )}
        </header>

        {/* 輸送帶舞台 */}
        <div className="relative min-h-0 flex-1 overflow-hidden [container-type:size] landscape:col-start-1 landscape:row-span-2 landscape:row-start-1">
          {/* 舞台：固定一屏框住整條軌道（點擊壽司/客人/站點/老闆照常） */}
          <div ref={stageRef} className="absolute inset-0 overflow-hidden">
            {/* 店面世界：112x112 固定大小，擴建只加裝飾不長大；量到尺寸前用 cqh 退路 */}
            <div
              className="absolute left-1/2 top-1/2"
              style={{
                width: boardPx ? `${boardPx}px` : "min(100%, 100cqh)",
                aspectRatio: "1 / 1",
                transform: "translate(-50%, -50%)",
              }}
            >
            {/* 地板與軌道旁裝飾（隨擴建等級增加，不成分區頁面） */}
            <ShopFloor level={g.expand.level} />
            {/* 軌道區：中央 100x100 座標（軌道/座位/泡泡/站點） */}
            <div
              className="absolute"
              style={{
                left: `${(6 / 112) * 100}%`,
                top: `${(6 / 112) * 100}%`,
                width: `${(100 / 112) * 100}%`,
                height: `${(100 / 112) * 100}%`,
              }}
            >
            <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <defs>
                <radialGradient id="lantern-glow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="rgba(246,196,83,0.5)" />
                  <stop offset="55%" stopColor="rgba(246,196,83,0.16)" />
                  <stop offset="100%" stopColor="rgba(246,196,83,0)" />
                </radialGradient>
                <radialGradient id="island-shade" cx="50%" cy="42%" r="65%">
                  <stop offset="0%" stopColor="#21335c" />
                  <stop offset="100%" stopColor="#141f3a" />
                </radialGradient>
                <pattern id="seigaiha" width="8" height="4" patternUnits="userSpaceOnUse">
                  <path d="M0,4 A4,4 0 0 1 8,4 M-4,4 A4,4 0 0 1 4,4 M4,4 A4,4 0 0 1 12,4" fill="none" stroke="rgba(110,150,220,0.16)" strokeWidth="0.45" />
                  <path d="M0,4 A2.4,2.4 0 0 1 4.8,4 M3.2,4 A2.4,2.4 0 0 1 8,4" fill="none" stroke="rgba(110,150,220,0.1)" strokeWidth="0.4" />
                </pattern>
              </defs>
              {/* 櫃檯內場：深靛島面 + 青海波紋 + 中央燈籠 */}
              <path d={belt.path} fill="url(#island-shade)" stroke="none" />
              <path d={belt.path} fill="url(#seigaiha)" stroke="none" />
              {branch.shape !== "fig8" && (
                <g transform="translate(50 39.5) scale(0.82) translate(-50 -50)">
                <g className="lantern-sway">
                  <circle cx="50" cy="50" r="15" fill="url(#lantern-glow)" />
                  <line x1="50" y1="38.5" x2="50" y2="42.4" stroke="#8a5a3b" strokeWidth="0.7" />
                  <ellipse cx="50" cy="50" rx="5.4" ry="6.6" fill={lanternColor} />
                  <ellipse cx="50" cy="50" rx="5.4" ry="6.6" fill="none" stroke={decorLook ? decorLook.palette.dark : "#d99a26"} strokeWidth="0.4" />
                  <path d="M45.2,46.4 Q50,48.3 54.8,46.4 M44.7,50 Q50,51.9 55.3,50 M45.2,53.6 Q50,55.5 54.8,53.6"
                    stroke={decorLook ? decorLook.palette.dark : "#c98a1b"} strokeWidth="0.55" fill="none" opacity={decorLook ? 0.6 : 1} />
                  {decorLook && (
                    <g transform="translate(50 54.6)">
                      <PatternMotifs pattern={decorLook.pattern} color={decorLook.palette.light} count={3} spacing={2.6} size={0.55} />
                    </g>
                  )}
                  <ellipse cx="48.1" cy="47" rx="1.5" ry="2.6" fill="rgba(255,255,255,0.45)" transform="rotate(-14 48.1 47)" />
                  <rect x="48.1" y="42.5" width="3.8" height="1.5" rx="0.5" fill="#8a5a3b" />
                  <rect x="48.1" y="56" width="3.8" height="1.5" rx="0.5" fill="#8a5a3b" />
                  <path d="M50,57.5 v2.6 M48.9,60.1 h2.2" stroke="#e4572e" strokeWidth="0.8" strokeLinecap="round" />
                  <text x="50" y="52.1" textAnchor="middle" fontSize="4.8" fontWeight="900" fill={decorLook ? decorLook.palette.light : "#7a3b12"}>{shopDisplayName.slice(0, 1)}</text>
                  {!decorLook && g.cosmeticsEquipped.lantern === "lantern-sakura" && (
                    <g fill="#f7c3d4" opacity="0.95">
                      {([[43.5, 44.5], [56.5, 45.5], [44.8, 55.5], [55.8, 54.8]] as const).map(([px, py], i) => (
                        <ellipse key={i} cx={px} cy={py} rx="1.5" ry="0.9" transform={`rotate(${i * 40} ${px} ${py})`} />
                      ))}
                    </g>
                  )}
                  {!decorLook && g.cosmeticsEquipped.lantern === "lantern-star" && (
                    <g fill="#fff7d6">
                      {([[43.8, 45], [56.4, 44.6], [45, 55.6], [55.6, 55.2]] as const).map(([px, py], i) => (
                        <path key={i} d={`M${px},${py - 1.5} L${px + 0.42},${py - 0.42} L${px + 1.5},${py} L${px + 0.42},${py + 0.42} L${px},${py + 1.5} L${px - 0.42},${py + 0.42} L${px - 1.5},${py} L${px - 0.42},${py - 0.42} Z`} />
                      ))}
                    </g>
                  )}
                </g>
                </g>
              )}
              {/* 輸送帶：木質櫃檯邊（木紋）+ 深色軌道 + 流動枕木紋 + 邊光 */}
              <path d={belt.path} fill="none" stroke={beltWoodDark} strokeWidth={g.expand.level >= 1 ? 14.6 : 13} strokeLinejoin="round" />
              <path d={belt.path} fill="none" stroke={beltWood} strokeWidth={g.expand.level >= 1 ? 13.5 : 12} strokeLinejoin="round" />
              <path d={belt.path} fill="none" stroke="rgba(255,220,170,0.35)" strokeWidth={g.expand.level >= 1 ? 13.5 : 12} strokeLinejoin="round" strokeDasharray="5.5 7.5" />
              <path d={belt.path} fill="none" stroke="rgba(60,35,15,0.45)" strokeWidth={g.expand.level >= 1 ? 13.5 : 12} strokeLinejoin="round" strokeDasharray="0.8 12.2" strokeDashoffset="4" />
              <path d={belt.path} fill="none" stroke="#1b2745" strokeWidth={g.expand.level >= 1 ? 10.6 : 9.4} strokeLinejoin="round" />
              <path d={belt.path} fill="none" stroke="#27365c" strokeWidth={g.expand.level >= 1 ? 9.7 : 8.6} strokeLinejoin="round" />
              <path
                d={belt.path} fill="none" stroke="rgba(240,184,74,0.3)" strokeWidth={g.expand.level >= 1 ? 9.7 : 8.6}
                strokeDasharray="0.7 3.6" strokeDashoffset={-(g.time * 7) % 4.3}
              />
              <path d={belt.path} fill="none" stroke="rgba(242,234,217,0.55)" strokeWidth="0.55" strokeLinejoin="round" />
              {!decorLook && g.cosmeticsEquipped.belt === "belt-mint" && (
                <path d={belt.path} fill="none" stroke="#57cc99" strokeWidth="1.15"
                  strokeDasharray="0.1 4.6" strokeLinecap="round" opacity="0.9" />
              )}
              {!decorLook && g.cosmeticsEquipped.belt === "belt-walnut" && (
                <path d={belt.path} fill="none" stroke="rgba(224,170,110,0.8)" strokeWidth="0.8"
                  strokeDasharray="3.4 5.2" strokeLinecap="round" />
              )}
              {/* 固定出餐口：廚房窗口 + 暖簾 + 出餐口牌，畫在壽司/客人/泡泡之下不擋畫面；
                  所有新出餐都從這裡出現（SERVE_PROGRESS） */}
              <g transform={`translate(${servePos.x} ${servePos.y})`} aria-hidden="true">
                <rect x="-7.6" y="-4.6" width="15.2" height="9.2" rx="1.6" fill="#241a12" stroke="#8a5a3b" strokeWidth="0.5" />
                <rect x="-6.6" y="-1.4" width="13.2" height="5.6" rx="1" fill="#120d09" />
                {[-6.6, -3.3, 0, 3.3].map((fx) => (
                  <path
                    key={fx}
                    d={`M${fx},-4.6 h3.3 v3.4 q-1.65,1.1 -3.3,0 Z`}
                    fill="#274b73" stroke="#16283f" strokeWidth="0.3"
                  />
                ))}
                <circle cx="0" cy="-3.1" r="1.05" fill="none" stroke="#f2ead9" strokeWidth="0.4" opacity="0.9" />
                <rect x="-7.6" y="3.7" width="15.2" height="0.9" rx="0.45" fill="#8a5a3b" />
                <rect x={-hatchSignW / 2} y="4.9" width={hatchSignW} height="3" rx="0.8" fill="#5d3c20" stroke="#f0b84a" strokeWidth="0.4" />
                <text
                  x="0" y="7.05" textAnchor="middle"
                  fontSize={t.serveHatch.length > 6 ? 1.75 : 2.35}
                  fontWeight="900" fill="#f7efdc"
                >
                  {t.serveHatch}
                </text>
              </g>
              {/* 站點在軌道內圈：虛線連到軌道上的觸發點（壽司畫在上面，不擋畫面） */}
              {slots.map((slot, idx) => {
                if (slot.center) return null;
                const gate = g.gates.find((gt) => gt.slot === idx);
                if (!gate && !placingType) return null;
                const from = gateDisplayPos(branch.shape, idx);
                const to = posAt(belt, slot.t);
                const color = gate ? GATE_DEFS[gate.type].color : "#f0b84a";
                // 等級越高、連到軌道的虛線與觸發點越粗（與站點圖大小/光圈同分檔）
                const tier = !gate ? 0 : gate.level >= 20 ? 4 : gate.level >= 15 ? 3 : gate.level >= 10 ? 2 : gate.level >= 5 ? 1 : 0;
                return (
                  <g key={idx} opacity={gate ? 0.75 : 0.55}>
                    <line
                      x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                      stroke={color} strokeWidth={0.55 + tier * 0.22} strokeDasharray="1.3 1.3" strokeLinecap="round"
                    />
                    <circle cx={to.x} cy={to.y} r={1.15 + tier * 0.28} fill={color} stroke="#0d1526" strokeWidth="0.35" />
                  </g>
                );
              })}
              {/* 茶水間：內圈中央小站台，服務員待命處（點開雇人/升級） */}
              <g transform={`translate(${teaRoomPos(branch.shape).x} ${teaRoomPos(branch.shape).y})`}>
                <TeaRoomShape label={t.teaRoom} />
              </g>
              {/* 服務員：茶水間待命 → 端托盤送到客人面前 → 走回茶水間。
                  畫在客人/壽司之下、泡泡（HTML z-15）之下，不擋餐點與泡泡。 */}
              {Array.from({ length: g.expand.waiters }).map((_, i) => {
                const home = waiterHomePos(branch.shape, i);
                const w = g.waiters[i] ?? {
                  x: home.x, y: home.y, state: "idle" as const, timer: 0,
                  path: [], returnPath: [], facing: 1 as const, carrying: false,
                };
                return (
                  <g key={i} transform={`translate(${w.x} ${w.y}) scale(0.58)`}>
                    <WaiterShape
                      idx={i}
                      time={g.time}
                      moving={w.state === "deliver" || w.state === "return"}
                      facing={w.facing}
                      carrying={w.carrying}
                      kind={w.kind}
                      lv={w.lv}
                      emblem={t.teaRoom.slice(0, 1)}
                    />
                  </g>
                );
              })}
              {/* 座位：木凳 + 座墊 */}
              {seatPos.map((p, i) => (
                <g key={i}>
                  <ellipse cx={p.x} cy={p.y + 0.7} rx="6" ry="5.4" fill="rgba(0,0,0,0.35)" />
                  <circle cx={p.x} cy={p.y} r="5.9" fill="#5d3c20" />
                  <circle cx={p.x} cy={p.y} r="5.15" fill="#8a5a3b" />
                  <circle cx={p.x} cy={p.y} r="4.55" fill={decorLook ? decorLook.palette.accent : "#a33327"} />
                  <circle cx={p.x} cy={p.y} r="4.55" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.4" strokeDasharray="0.1 1.05" strokeLinecap="round" />
                  <circle cx={p.x} cy={p.y} r="3.4" fill={decorLook ? decorLook.palette.secondary : "#b8402f"} />
                </g>
              ))}
              {/* 客人：心情低於 30% 急躁地一直跳（約 0.62 秒一跳、正常速度不太快），
                  跳到吃到主菜（eating）或等太久離席為止；影子留在地面不跟著跳，
                  心情條維持紅色、泡泡不再抖動 */}
              {g.customers.map((c) => {
                const p = seatPos[c.seat] as Pt;
                const jumping = c.state === "waiting" && moodFrac(c) < 0.3;
                const jump = jumping
                  ? -2.3 * Math.abs(Math.sin(Math.PI * (g.time / 0.62 + c.id * 0.37)))
                  : 0;
                return (
                  <g key={c.id} opacity={c.state === "leaving" ? Math.max(0, c.stateTimer / 0.9) : 1}>
                    <ellipse
                      cx={p.x} cy={p.y + 5.5}
                      rx={3.9 * (1 - (Math.abs(jump) / 2.3) * 0.18)} ry="1"
                      fill={`rgba(0,0,0,${0.3 - (Math.abs(jump) / 2.3) * 0.1})`}
                    />
                    <g transform={`translate(${p.x},${p.y + jump})`}>
                      <CustomerShape c={c} shadow={false} />
                      {jumping && (
                        <g
                          transform={`translate(5.1,-6.1) scale(${1 + Math.sin(g.time * 10 + c.id) * 0.12})`}
                          stroke="#e4572e" strokeWidth="0.6" fill="none" strokeLinecap="round"
                        >
                          <path d="M-1.5,-1.5 Q-0.4,-0.9 -0.9,0.1" />
                          <path d="M1.5,-1.5 Q0.4,-0.9 0.9,0.1" />
                          <path d="M-1.5,1.5 Q-0.4,0.9 -0.9,-0.1" />
                          <path d="M1.5,1.5 Q0.4,0.9 0.9,-0.1" />
                        </g>
                      )}
                    </g>
                    {c.state === "eating" && (
                      <text x={p.x} y={p.y - 7} textAnchor="middle" fontSize="4.4" fontWeight="900" fill="#f0b84a" stroke="rgba(13,21,38,0.65)" strokeWidth="0.35" paintOrder="stroke">
                        {t.eating}
                      </text>
                    )}
                  </g>
                );
              })}
              {/* 壽司 */}
              {g.sushi.map((s) => {
                const pos = posAt(belt, s.t);
                const age = g.time - s.bornAt;
                const pop = age < 0.25 ? 0.6 + (age / 0.25) * 0.4 : 1;
                return (
                  <g key={s.id} transform={`translate(${pos.x},${pos.y}) scale(${pop})`}>
                    {s.golden && (
                      <g>
                        <circle cx="0" cy="0" r="7.6" fill="rgba(246,196,83,0.35)" />
                        <circle cx="0" cy="0" r="6.1" fill="none" stroke="#f0b84a" strokeWidth="0.55" strokeDasharray="1.4 1.1" strokeDashoffset={-(g.time * 6) % 2.5} />
                        {[0, 90, 180, 270].map((deg) => {
                          const rad = ((deg + g.time * 40) * Math.PI) / 180;
                          const sx = Math.cos(rad) * 6.9;
                          const sy = Math.sin(rad) * 6.9;
                          return (
                            <path
                              key={deg}
                              d={`M${sx},${sy - 1.15} L${sx + 0.32},${sy - 0.32} L${sx + 1.15},${sy} L${sx + 0.32},${sy + 0.32} L${sx},${sy + 1.15} L${sx - 0.32},${sy + 0.32} L${sx - 1.15},${sy} L${sx - 0.32},${sy - 0.32} Z`}
                              fill="#ffd97a"
                              stroke="#c98a1b"
                              strokeWidth="0.18"
                            />
                          );
                        })}
                      </g>
                    )}
                    {s.kind === "drink" || s.kind === "side" ? (
                      <DishShape kind={s.kind} lv={s.tier} dull={1 - s.fresh / 100} />
                    ) : (
                      <SushiShape tier={s.tier} dull={1 - s.fresh / 100} golden={!!s.golden} />
                    )}
                    {!s.kind && !s.golden && g.rep.signature.includes(s.tier) && (
                      <g>
                        <circle cx="-4.3" cy="-4.3" r="1.9" fill="#c98a1b" stroke="#ffd97a" strokeWidth="0.35" />
                        <text x="-4.3" y="-3.55" textAnchor="middle" fontSize={t.signatureTag.length > 1 ? 1.5 : 2.3} fontWeight="900" fill="#fff">
                          {t.signatureTag}
                        </text>
                      </g>
                    )}
                    <circle cx="4.3" cy="-4.3" r="1.9" fill={s.kind === "drink" ? "#2a7fa8" : s.kind === "side" ? "#a86a2a" : "#16213a"} stroke="#f0b84a" strokeWidth="0.35" />
                    <text x="4.3" y="-3.55" textAnchor="middle" fontSize="2.5" fontWeight="900" fill="#fff">
                      {s.tier}
                    </text>
                    {s.fresh < 75 && (
                      <g>
                        <rect x="-3.6" y="5.7" width="7.2" height="1.05" rx="0.5" fill="rgba(13,21,38,0.65)" />
                        <rect
                          x="-3.6" y="5.7" width={7.2 * Math.max(0, s.fresh / 100)} height="1.05" rx="0.5"
                          fill={s.fresh < 30 ? "#ff6b6b" : "#3ec6a7"}
                        />
                      </g>
                    )}
                    {g.time < s.boostUntil && (
                      <path d="M-6.4,0.8 h-2.4 M-6.1,-1 h-1.8" stroke="#2fae9c" strokeWidth="0.7" strokeLinecap="round" />
                    )}
                  </g>
                );
              })}
              {/* 老闆縮小站內圈左上，最後畫完整露出不被壽司/站點蓋住 */}
              <g transform="translate(33 34) scale(0.55)">
                <BossShape
                  style={g.cosmeticsEquipped.boss ?? ""}
                  time={g.time}
                  emblem={shopDisplayName.slice(0, 1)}
                />
              </g>
              <g transform="translate(33 42.5) scale(0.8)">
                <path
                  d={`M${-signW / 2 + 1.6},-3.6 L${-signW / 2 + 1.6},-2 M${signW / 2 - 1.6},-3.6 L${signW / 2 - 1.6},-2`}
                  stroke="#8a5a3b" strokeWidth="0.45" strokeLinecap="round"
                />
                <rect x={-signW / 2} y="-2" width={signW} height="4.1" rx="1" fill={decorLook ? decorLook.palette.dark : "#5d3c20"} stroke={decorLook ? decorLook.palette.accent : "#8a5a3b"} strokeWidth="0.45" />
                <rect x={-signW / 2 + 0.7} y="-1.35" width={signW - 1.4} height="2.8" rx="0.7" fill="none" stroke="rgba(240,184,74,0.55)" strokeWidth="0.3" />
                <text x="0" y="1.12" textAnchor="middle" fontSize="3.05" fontWeight="900" fill="#f7efdc">
                  {signName}
                </text>
              </g>
            </svg>

            {/* 茶水間可點：開擴建面板雇服務員/升級（站點/泡泡在上層，不擋點擊） */}
            <button
              type="button"
              aria-label={`${t.teaRoom}・${t.waiterTitle} ${g.expand.waiters}/${WAITER_MAX}`}
              onClick={() => setPanel("expand")}
              style={{
                left: `${teaRoomPos(branch.shape).x}%`,
                top: `${teaRoomPos(branch.shape).y}%`,
              }}
              className="absolute z-[5] h-[13%] w-[17%] -translate-x-1/2 -translate-y-1/2 rounded-2xl"
            />

            {/* 沒雇服務員提示：副單暫不生成，點提示牌去雇人（雇了就消失） */}
            {g.expand.waiters === 0 && waiterUnlocked(g) && (
              <button
                type="button"
                onClick={() => setPanel("expand")}
                style={{
                  left: `${teaRoomPos(branch.shape).x}%`,
                  top: `${teaRoomPos(branch.shape).y + 11}%`,
                }}
                className="absolute z-[6] w-[38%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e4572e] px-2 py-1 text-center text-[10px] font-black leading-tight text-white shadow ring-1 ring-[#f0b84a]"
              >
                {t.needWaiterHint}
              </button>
            )}

            {/* 已雇服務員但飲料小菜沒上架：副單不會生成、服務員站著不走，提示去上架 */}
            {g.expand.waiters > 0 && menuTiersOf(g, "drink").length + menuTiersOf(g, "side").length === 0 && (
              <button
                type="button"
                onClick={() => setPanel("menuItems")}
                style={{
                  left: `${teaRoomPos(branch.shape).x}%`,
                  top: `${teaRoomPos(branch.shape).y + 11}%`,
                }}
                className="absolute z-[6] w-[38%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e4572e] px-2 py-1 text-center text-[10px] font-black leading-tight text-white shadow ring-1 ring-[#f0b84a]"
              >
                {t.needAddonHint}
              </button>
            )}

            {/* 壽司可點：雙擊快不新鮮的彈確認丟垃圾桶，新鮮的雙擊只提示（金盤走下面自己的按鈕） */}
            {g.sushi
              .filter((x) => !x.golden && !x.kind)
              .map((x) => {
                const pos = posAt(belt, x.t);
                return (
                  <button
                    key={x.id}
                    type="button"
                    aria-label={t.discardAria(tierName(x.tier), Math.round(x.fresh))}
                    onClick={() => doSushiTap(x.id)}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    className="absolute z-[15] h-[11%] w-[11%] -translate-x-1/2 -translate-y-1/2 rounded-full"
                  />
                );
              })}

            {/* 不新鮮手指指示：只標最不新鮮一份，跟隨移動脈動；pointer-events-none 不擋雙擊 */}
            {staleHintSushi && (() => {
              const pos = posAt(belt, staleHintSushi.t);
              const flipX = pos.x > 70; // 靠右邊改放左側，不溢出舞台
              const below = pos.y < 20; // 靠上緣改放下方
              const pulse = 1 + Math.sin(g.time * 6) * 0.07;
              return (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[17]">
                  <span
                    className="slot-pulse absolute h-[13%] w-[13%] rounded-full border-[3px] border-[#e4572e]/90"
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                  />
                  <span
                    className="absolute flex items-center gap-1 whitespace-nowrap rounded-full bg-[#e4572e] px-2 py-1 text-[10px] font-black leading-tight text-white shadow-[0_2px_0_rgba(5,9,20,0.55)] ring-1 ring-[#ffd97a]"
                    style={{
                      left: `${pos.x}%`,
                      top: `${pos.y}%`,
                      transform: `translate(${flipX ? "-112%" : "14%"}, ${below ? "58%" : "-158%"}) scale(${pulse})`,
                    }}
                  >
                    <svg
                      viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
                      strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0"
                    >
                      <path d="M22 14a8 8 0 0 1-8 8" />
                      <path d="M18 11v-1a2 2 0 0 0-2-2a2 2 0 0 0-2 2" />
                      <path d="M14 10V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2v1" />
                      <path d="M10 9.5V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v10" />
                      <path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
                    </svg>
                    {t.discardTapHint}
                  </span>
                </div>
              );
            })()}

            {/* 稀有金盤可點：限時點到拿大獎勵 */}
            {g.sushi
              .filter((x) => x.golden)
              .map((x) => {
                const pos = posAt(belt, x.t);
                const sec = Math.max(0, Math.ceil((x.goldenUntil ?? 0) - g.time));
                return (
                  <button
                    key={x.id}
                    type="button"
                    aria-label={t.goldAria(tierName(x.tier), sec)}
                    onClick={() => doCatchGolden(x.id)}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    className="absolute z-[16] h-[15%] w-[15%] -translate-x-1/2 -translate-y-1/2 rounded-full"
                  >
                    <span
                      aria-hidden="true"
                      className="gold-ring absolute left-1/2 top-1/2 h-[86%] w-[86%] rounded-full border-[3px] border-[#f0b84a]"
                    />
                    <span className="gold-bob absolute left-1/2 top-1/2 whitespace-nowrap rounded-full bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] px-2 py-0.5 text-[10px] font-black leading-tight text-[#4a3419] shadow-[0_2px_0_rgba(5,9,20,0.55)] ring-1 ring-[#c98a1b]">
                      ★ {sec}s
                    </span>
                  </button>
                );
              })}

            {/* 站點與空位（可點）：都在軌道內圈，不擋壽司 */}
            {slots.map((slot, idx) => {
              const gate = g.gates.find((gt) => gt.slot === idx);
              const pos = gateDisplayPos(branch.shape, idx);
              const style = { left: `${pos.x}%`, top: `${pos.y}%` };
              if (gate) {
                const def = GATE_DEFS[gate.type];
                // 等級分檔視覺：Lv.1-4 / 5-9 / 10-14 / 15-19 / 20，圖越大、邊框越粗、
                // 光圈越亮（最大直徑約 8.4 單位，中心離軌道約 10.5，不壓軌道）
                const tier = gate.level >= 20 ? 4 : gate.level >= 15 ? 3 : gate.level >= 10 ? 2 : gate.level >= 5 ? 1 : 0;
                const sizePct = [62, 67, 72, 76, 80][tier] as number;
                const glowPx = [0, 2, 4, 6, 8][tier] as number;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={t.gateAria(gateName(gate.type), gate.level, !!slot.center)}
                    onClick={() => {
                      setSelectedSlot(idx);
                      setPanel("gateDetail");
                    }}
                    style={style}
                    className="absolute z-10 flex h-[10.5%] w-[10.5%] -translate-x-1/2 -translate-y-1/2 items-center justify-center"
                  >
                    <span
                      className="chunky relative block"
                      style={{ height: `${sizePct}%`, width: `${sizePct}%` }}
                    >
                      <img
                        src={GATE_IMAGES[gate.type]}
                        alt=""
                        draggable={false}
                        style={{
                          borderColor: tier >= 3 ? def.light : def.dark,
                          borderWidth: [2, 2, 3, 3, 4][tier],
                          boxShadow: `0 2px 6px rgba(0,0,0,0.5)${glowPx ? `, 0 0 0 ${glowPx}px ${def.color}${tier >= 3 ? "59" : "38"}, 0 0 ${glowPx * 2}px ${def.color}80` : ""}`,
                        }}
                        className="h-full w-full rounded-full border-solid object-cover ring-1 ring-[#0d1526]/60"
                      />
                      <span
                        className={`absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-1 font-black leading-tight ring-1 ${
                          tier >= 4
                            ? "bg-[#f0b84a] text-[#4a3419] ring-[#ffd97a]"
                            : tier >= 2
                              ? "bg-[#0d1526]/95 text-[#ffd97a] ring-[#f0b84a]"
                              : "bg-[#0d1526]/90 text-[#f2ead9] ring-[#f0b84a]/70"
                        }`}
                        style={{ fontSize: Math.max(7, Math.min(9, beltPx * 0.024)) }}
                      >
                        Lv.{gate.level}
                      </span>
                      {slot.center && (
                        <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#e4572e] text-[8px] font-black text-white">
                          x2
                        </span>
                      )}
                    </span>
                  </button>
                );
              }
              return (
                <button
                  key={idx}
                  type="button"
                  aria-label={slot.center ? t.emptyCenterAria : t.emptySlotAria}
                  onClick={() => {
                    if (placingType) placeGate(idx, placingType);
                    else {
                      setPendingSlot(idx);
                      setPanel("gateType");
                    }
                  }}
                  style={style}
                  className="absolute z-10 flex h-[10.5%] w-[10.5%] -translate-x-1/2 -translate-y-1/2 items-center justify-center"
                >
                  {placingType ? (
                    <img
                      src={GATE_IMAGES[placingType]}
                      alt=""
                      draggable={false}
                      className="h-[62%] w-[62%] rounded-full border-2 border-dashed border-[#f0b84a] object-cover opacity-75 shadow-[0_0_0_4px_rgba(240,184,74,0.25)]"
                    />
                  ) : (
                    <span
                      className="flex h-[62%] w-[62%] items-center justify-center rounded-full border border-dashed border-[#f0b84a]/40 bg-[#0d1526]/35 font-black text-[#f0b84a]/70"
                      style={{ fontSize: Math.max(9, Math.min(13, beltPx * 0.034)) }}
                    >
                      +
                    </span>
                  )}
                </button>
              );
            })}

            {/* 客人頭上的點餐泡泡：點了看這貫的合成路徑 */}
            {g.customers
              .filter((c) => c.state === "waiting")
              .map((c) => {
                const seat = seatPos[c.seat] as Pt;
                const pos = bubblePos(seat);
                const mood = moodFrac(c); // 心情值只用條顯示，不顯示數字
                const lowMood = mood < 0.5; // 低於一半變色提醒
                const impatient = mood < 0.3;
                const who =
                  c.kind === "vip" ? t.whoVip
                  : c.kind === "critic" ? t.whoCritic
                  : c.kind === "regular" ? t.whoRegular
                  : c.kind === "cat" ? t.whoCat : t.whoGuest;
                const ring = impatient
                  ? "#e4572e"
                  : lowMood ? "#d97f36"
                  : isSpecial(g, c.order) ? "#c98a1b"
                  : c.kind === "critic" ? "#8e6cc8"
                  : c.kind === "regular" ? "#2fae9c"
                  : c.kind === "vip" ? "#c98a1b" : c.kind === "cat" ? "#e08a3c" : "#b8a888";
                const tailLeft = Math.min(82, Math.max(18, 50 + (seat.x - pos.x) * 4));
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={t.orderAria(who, tierName(c.order) + (c.order2 ? " + " + tierName(c.order2) : "") + (c.drinkOrder !== undefined ? ` + ${dishName("drink", c.drinkOrder)} Lv.${c.drinkOrder}` : "") + (c.sideOrder !== undefined ? ` + ${dishName("side", c.sideOrder)} Lv.${c.sideOrder}` : ""))}
                    onClick={() => {
                      setPathOrder({ tier: c.order, customerId: c.id });
                      setPanel("path");
                    }}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%`, width: c.order2 ? "17%" : "11.5%" }}
                    className="absolute z-[15] -translate-x-1/2 -translate-y-1/2"
                  >
                    <span
                      className="chunky relative block rounded-xl bg-[#fffdf6] px-0.5 pb-1 pt-0.5"
                      style={{ boxShadow: `0 0 0 2px ${ring}, 0 3px 0 rgba(5,9,20,0.55)` }}
                    >
                      <span className="flex items-center justify-center">
                        <svg viewBox="-5.7 -5.7 11.4 11.4" className={c.order2 ? "block w-1/2" : "mx-auto block w-full"} aria-hidden="true">
                          <SushiShape tier={c.order} scale={0.95} />
                        </svg>
                        {c.order2 && (
                          <>
                            <span className="text-[10px] font-black text-[#c0392b]">+</span>
                            <svg viewBox="-5.7 -5.7 11.4 11.4" className="block w-1/2" aria-hidden="true">
                              <SushiShape tier={c.order2} scale={0.95} />
                            </svg>
                          </>
                        )}
                      </span>
                      {(c.drinkOrder !== undefined || c.sideOrder !== undefined) && (
                        <span className="mb-0.5 flex flex-wrap items-center justify-center gap-0.5">
                          {c.drinkOrder !== undefined && (
                            <span className="flex items-center gap-0.5 rounded-full bg-[#2a7fa8] py-px pl-0.5 pr-1.5 text-[8px] font-black leading-3 text-white">
                              <svg viewBox="-5.7 -5.7 11.4 11.4" className="block h-3.5 w-3.5" aria-hidden="true">
                                <DishShape kind="drink" lv={c.drinkOrder} />
                              </svg>
                              {dishName("drink", c.drinkOrder)} Lv.{c.drinkOrder}
                            </span>
                          )}
                          {c.sideOrder !== undefined && (
                            <span className="flex items-center gap-0.5 rounded-full bg-[#a86a2a] py-px pl-0.5 pr-1.5 text-[8px] font-black leading-3 text-white">
                              <svg viewBox="-5.7 -5.7 11.4 11.4" className="block h-3.5 w-3.5" aria-hidden="true">
                                <DishShape kind="side" lv={c.sideOrder} />
                              </svg>
                              {dishName("side", c.sideOrder)} Lv.{c.sideOrder}
                            </span>
                          )}
                        </span>
                      )}
                      <span className="mx-0.5 block h-[5px] overflow-hidden rounded-full bg-[#e0d3b4]">
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${mood * 100}%`,
                            background: impatient ? "#e4572e" : lowMood ? "#e8a13c" : "#2fae9c",
                          }}
                        />
                      </span>
                      <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#16213a] px-0.5 text-[9px] font-black text-white ring-1 ring-[#f0b84a]">
                        {c.order2 ? `${c.order}+${c.order2}` : c.order}
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-[5px] h-2.5 w-2.5 -translate-x-1/2 rotate-45 bg-[#fffdf6]"
                        style={{
                          left: `${tailLeft}%`,
                          boxShadow: `2px 2px 0 0 ${ring}`,
                        }}
                      />
                    </span>
                  </button>
                );
              })}

            {/* 浮字 */}
            {g.popups.map((p) => (
              <span
                key={p.id}
                className="popup-float absolute z-20 whitespace-nowrap font-black"
                style={{
                  left: `${p.x}%`,
                  top: `${p.y}%`,
                  color: p.color,
                  fontSize: (p.big ? 17 : 13) * Math.min(1.1, Math.max(0.62, beltPx / 380)),
                  textShadow: "0 1px 0 #0d1526, 0 -1px 0 #0d1526, 1px 0 0 #0d1526, -1px 0 0 #0d1526",
                }}
              >
                {p.big && !lowPerf && (
                  <img
                    src={p.id % 3 === 0 ? fxFlareImg : p.id % 3 === 1 ? fxStarImg : fxSparkImg}
                    alt=""
                    aria-hidden="true"
                    className="fx-burst pointer-events-none absolute left-1/2 top-1/2 -z-10 h-16 w-16 max-w-none"
                  />
                )}
                {p.text}
              </span>
            ))}
            </div>
            </div>

            {toast && (
              <div
                role="status"
                className="absolute bottom-3 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0d1526] px-4 py-1.5 text-sm font-bold text-[#f2ead9] shadow-lg ring-1 ring-[#f0b84a]/60"
              >
                {toast}
              </div>
            )}

          </div>
        </div>

        {/* 底部按鈕：左=自動出餐、右=自動拼盤，各自獨立開關
            （未開看廣告開啟；已開點一下只暫停自己那邊、再點恢復，不用重看廣告） */}
        <div className="mx-auto grid w-full max-w-[42rem] grid-cols-2 gap-1.5 pb-1.5 landscape:col-start-2 landscape:mx-0 landscape:max-w-none">
          {(() => {
            const adOn = autoAdActive(g);
            const unlocked = autoSpawnUnlocked(g);
            const remaining = Math.max(0, AUTO_SPAWN_UNLOCK_SERVED - g.served);
            const sec = String(autoSpawnInterval());
            const paused = autoSpawnPaused(g);
            const line1 = adWaitSec > 0 ? t.adWaiting(adWaitSec)
              : paused ? `${t.autoSpawn}・${t.autoAdPaused}`
              : adOn ? `${t.autoSpawn}・${t.autoAdRunning}`
              : unlocked ? t.autoSpawnAdBtn
              : `${t.autoSpawn}・${t.autoLocked(remaining)}`;
            const line2 = paused ? t.autoAdPausedSub
              : adOn ? t.autoSpawnAdOnSub(sec)
              : unlocked ? t.autoSpawnAdSub(sec)
              : t.autoLocked(remaining);
            return (
            <button
              type="button"
              aria-label={`${line1} ${line2}`}
              aria-pressed={adOn && !paused}
              disabled={adWaitSec > 0}
              onClick={() => {
                if (adOn) doToggleAutoPause("spawn");
                else if (unlocked) doWatchAutoAd();
                else showToast(t.autoLocked(remaining));
              }}
              className={`chunky rounded-2xl px-2 py-1 text-white disabled:opacity-70 ${paused ? "bg-[#9a7b2d]" : adOn ? "bg-[#2d6a4f]" : unlocked ? "bg-[#148f77]" : "bg-[#5a6b7a]/60"}`}
            >
              <span className="block truncate text-[11px] font-black leading-tight">{line1}</span>
              <span className="block truncate text-[10px] font-bold leading-tight opacity-90">{line2}</span>
            </button>
            );
          })()}
          {(() => {
            const adOn = autoAdActive(g);
            const unlocked = autoSpawnUnlocked(g);
            const remaining = Math.max(0, AUTO_SPAWN_UNLOCK_SERVED - g.served);
            const sec = String(autoMergeInterval());
            const paused = autoMergePaused(g);
            const line1 = adWaitSec > 0 ? t.adWaiting(adWaitSec)
              : paused ? `${t.autoMerge}・${t.autoAdPaused}`
              : adOn ? `${t.autoMerge}・${t.autoAdRunning}`
              : unlocked ? t.autoMergeAdBtn
              : `${t.autoMerge}・${t.autoLocked(remaining)}`;
            const line2 = paused ? t.autoAdPausedSub
              : adOn ? t.autoSpawnAdOnSub(sec)
              : unlocked ? t.autoSpawnAdSub(sec)
              : t.autoLocked(remaining);
            return (
            <button
              type="button"
              aria-label={`${line1} ${line2}`}
              aria-pressed={adOn && !paused}
              disabled={adWaitSec > 0}
              onClick={() => {
                if (adOn) doToggleAutoPause("merge");
                else if (unlocked) doWatchAutoAd();
                else showToast(t.autoLocked(remaining));
              }}
              className={`chunky rounded-2xl px-2 py-1 text-white disabled:opacity-70 ${paused ? "bg-[#9a7b2d]" : adOn ? "bg-[#2d6a4f]" : unlocked ? "bg-[#148f77]" : "bg-[#5a6b7a]/60"}`}
            >
              <span className="block truncate text-[11px] font-black leading-tight">{line1}</span>
              <span className="block truncate text-[10px] font-bold leading-tight opacity-90">{line2}</span>
            </button>
            );
          })()}
        </div>

        {/* 櫃檯操作列：直式一列四顆；橫式收進右欄排 2x2，靠下方便拇指按 */}
        <nav
          className="mx-auto grid w-full max-w-[42rem] grid-cols-4 gap-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] landscape:col-start-2 landscape:row-start-2 landscape:mx-0 landscape:max-w-none landscape:grid-cols-2 landscape:self-end landscape:pb-[max(0.5rem,env(safe-area-inset-bottom))]"
          aria-label={t.navLabel}
        >
          <div className="relative flex">
          <button
            type="button"
            aria-label={t.addAria(rec.action === "add" ? t.recPrefix : "", fmt(aCost), g.sushi.length)}
            onClick={doAddSushi}
            className={`${navBtnClass} w-full ${g.coins < aCost ? "opacity-60" : ""} ${rec.action === "add" ? "rec-glow" : ""}`}
          >
            {rec.action === "add" && <RecBadge />}
            <span className="flex w-full items-center justify-between px-0.5">
              <span className={`${navIconClass} bg-gradient-to-b from-[#ff7a4d] to-[#e4572e]`}>{t.addIcon}</span>
              <span className={navPriceClass}>~{fmt(aCost)}</span>
            </span>
            <span className={navTitleClass}>{t.addTitle}</span>
            <span className={navSubClass}>{t.addSub(tierName(menuBaseTier(g)), g.sushi.length, beltCap(g))}</span>
          </button>
            <button
              type="button"
              aria-label={`${t.batchTitle} ${t.batchAdd(CONFIG.batchSize)}`}
              onClick={() => openBatch("add")}
              className="chunky absolute -top-2 left-1 z-20 rounded-full bg-[#0d1526] px-1.5 py-px text-[10px] font-black text-[#f0b84a] ring-1 ring-[#f0b84a]/70"
            >
              ×{CONFIG.batchSize}
            </button>
          </div>
          <div className="relative flex">
          <button
            type="button"
            aria-label={
              pair
                ? t.mergeAria(rec.action === "merge" ? t.recPrefix : "", itemName(pair.kind, pair.tier), itemName(pair.kind, pair.tier + 1), fmt(mCost))
                : t.mergeNoneAria
            }
            onClick={doMerge}
            className={`${navBtnClass} w-full ${!pair || g.coins < mCost ? "opacity-60" : ""} ${rec.action === "merge" ? "rec-glow" : ""}`}
          >
            {rec.action === "merge" && <RecBadge />}
            <span className="flex w-full items-center justify-between px-0.5">
              <span className={`${navIconClass} bg-gradient-to-b from-[#a987dd] to-[#8e6cc8]`}>{t.mergeIcon}</span>
              <span className={navPriceClass}>{pair ? fmt(mCost) : "—"}</span>
            </span>
            <span className={navTitleClass}>{t.mergeTitle}</span>
            <span className={navSubClass}>
              {pair
                ? t.mergeSub(itemName(pair.kind, pair.tier), itemName(pair.kind, pair.tier + 1))
                : blockedMergePair(g)
                  ? t.unlockFirst(itemName((blockedMergePair(g) as MergePair).kind, (blockedMergePair(g) as MergePair).unlockTier ?? (blockedMergePair(g) as MergePair).tier + 1))
                  : t.mergeNone}
            </span>
          </button>
            <button
              type="button"
              aria-label={`${t.batchTitle} ${t.batchMerge(CONFIG.batchSize)}`}
              onClick={() => openBatch("merge")}
              className="chunky absolute -top-2 left-1 z-20 rounded-full bg-[#0d1526] px-1.5 py-px text-[10px] font-black text-[#f0b84a] ring-1 ring-[#f0b84a]/70"
            >
              ×{CONFIG.batchSize}
            </button>
          </div>
          <button
            type="button"
            aria-label={t.addGateAria(rec.action === "gate" ? t.recPrefix : "", fmt(gtCost))}
            onClick={() => {
              if (g.gates.length >= 8) return showToast(t.gateFull);
              setPendingSlot(null);
              setPanel("gateType");
            }}
            className={`${navBtnClass} ${g.coins < gtCost ? "opacity-60" : ""} ${rec.action === "gate" ? "rec-glow" : ""}`}
          >
            {rec.action === "gate" && <RecBadge />}
            <span className="flex w-full items-center justify-between px-0.5">
              <span className={`${navIconClass} bg-gradient-to-b from-[#5fd3bf] to-[#2fae9c]`}>{t.gateIcon}</span>
              <span className={navPriceClass}>{fmt(gtCost)}</span>
            </span>
            <span className={navTitleClass}>{t.gateTitle}</span>
            <span className={navSubClass}>
              {t.gateSub(g.gates.length)}
            </span>
          </button>
          <div className="relative flex">
          <button
            type="button"
            aria-label={
              cheapestGate
                ? t.upgradeAria(rec.action === "upgrade" ? t.recPrefix : "", gateName(cheapestGate.type), cheapestGate.level + 1, fmt(upgradeCost(g, cheapestGate)))
                : t.upgradeNoneAria
            }
            onClick={() => {
              if (!cheapestGate) return showToast(t.noGateUpgrade);
              if (cheapestGate.level >= GATE_MAX_LV) return showToast(t.gateMaxed);
              doUpgradeGate(cheapestGate);
            }}
            className={`${navBtnClass} w-full ${
              !cheapestGate || g.coins < upgradeCost(g, cheapestGate) ? "opacity-60" : ""
            } ${rec.action === "upgrade" ? "rec-glow" : ""}`}
          >
            {rec.action === "upgrade" && <RecBadge />}
            <span className="flex w-full items-center justify-between px-0.5">
              <span className={`${navIconClass} bg-gradient-to-b from-[#93c9f5] to-[#5aa9e6]`}>{t.upgradeIcon}</span>
              <span className={navPriceClass}>{cheapestGate ? fmt(upgradeCost(g, cheapestGate)) : "—"}</span>
            </span>
            <span className={navTitleClass}>{t.upgradeTitle}</span>
            <span className={navSubClass}>
              {cheapestGate
                ? cheapestGate.level >= GATE_MAX_LV
                  ? t.gateMaxed
                  : t.upgradeSub(gateName(cheapestGate.type), cheapestGate.level)
                : t.upgradeNone}
            </span>
          </button>
            <button
              type="button"
              aria-label={`${t.batchTitle} ${t.batchUpgrade(CONFIG.batchSize)}`}
              onClick={() => openBatch("upgrade")}
              className="chunky absolute -top-2 left-1 z-20 rounded-full bg-[#0d1526] px-1.5 py-px text-[10px] font-black text-[#f0b84a] ring-1 ring-[#f0b84a]/70"
            >
              ×{CONFIG.batchSize}
            </button>
          </div>
        </nav>
        </div>
      </div>

      {/* 升關後解鎖彈窗（畫面中間）：升級更高級菜品需花多少錢、是否解鎖；
          是=付開發費解鎖，否=關閉並提醒去圖鑑自行解鎖 */}
      {stageUnlockTier !== null && panel === "none" && !wipeNotice && offlineGain === 0 && (() => {
        const tier = stageUnlockTier;
        if (isUnlocked(g, "sushi", tier)) return null;
        const cost = unlockCost(g, "sushi", tier);
        const short = Math.max(0, cost - g.coins);
        return (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-6">
            <div
              role="dialog"
              aria-label={t.stageUnlockTitle(g.stage.level)}
              className="game-panel sheet-up w-full max-w-xs rounded-3xl bg-[#1e2c4d] p-5 text-center shadow-xl ring-1 ring-[#f0b84a]/60"
            >
              <p className="text-lg font-black text-[#f0b84a]">{t.stageUnlockTitle(g.stage.level)}</p>
              <svg viewBox="-8 -8 16 16" className="mx-auto mt-2 h-20 w-20" aria-hidden="true">
                <SushiShape tier={tier} />
              </svg>
              <p className="mt-1 text-sm font-bold leading-relaxed text-[#c9d6f2]">
                {t.stageUnlockBody(tierName(tier), tier, fmt(cost))}
              </p>
              <p className="mt-1 text-xs font-bold leading-relaxed text-[#a3b3d6]">{t.stageUnlockHint}</p>
              {short > 0 && (
                <p className="mt-2 text-sm font-black text-[#ff8a5c]">{t.stageUnlockShort(fmt(short))}</p>
              )}
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  aria-label={t.stageUnlockYes(fmt(cost))}
                  disabled={short > 0}
                  onClick={() => {
                    doUnlock("sushi", tier);
                    if (isUnlocked(g, "sushi", tier)) setStageUnlockTier(null);
                  }}
                  className="chunky flex-1 rounded-full bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] py-2.5 font-black text-[#4a3419] disabled:opacity-50"
                >
                  {t.stageUnlockYes(fmt(cost))}
                </button>
                <button
                  type="button"
                  aria-label={t.stageUnlockNo}
                  onClick={() => {
                    setStageUnlockTier(null);
                    showToast(t.stageUnlockLater(tierName(tier)));
                  }}
                  className="chunky flex-1 rounded-full bg-[#33477a] py-2.5 font-black text-white"
                >
                  {t.stageUnlockNo}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 每5關三選一增益（本店永久，開新店重置） */}
      {buffPendingStage !== null && stageUnlockTier === null && panel === "none" && !wipeNotice && offlineGain === 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] landscape:inset-0 landscape:items-center">
          <div
            role="dialog"
            aria-label={t.buffTitle(buffPendingStage)}
            className="game-panel sheet-up w-full max-w-md rounded-3xl bg-gradient-to-b from-[#24365e] to-[#1e2c4d] p-4 shadow-xl ring-1 ring-[#f0b84a]/60"
          >
            <p className="text-base font-black text-[#f0b84a]">{t.buffTitle(buffPendingStage)}</p>
            <p className="mt-1 text-xs font-bold leading-relaxed text-[#a3b3d6]">{t.buffDesc}</p>
            {g.buffs.pending.length > 1 && (
              <p className="mt-1 text-xs font-black text-[#ff8a5c]">{t.buffPending(g.buffs.pending.length)}</p>
            )}
            <div className="mt-3 grid grid-cols-3 gap-2">
              {buffOptions(buffPendingStage).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-label={`${t.buffTitle(buffPendingStage)} ${buffName(id)}`}
                  onClick={() => doPickBuff(buffPendingStage, id)}
                  className="chunky rounded-2xl bg-gradient-to-b from-[#fdf6e3] to-[#f3e3bc] px-2 py-3 text-[13px] font-black leading-tight text-[#4a3419] ring-1 ring-[#d9c48f]"
                >
                  {buffName(id)}
                  {buffCount(g, id) > 0 && (
                    <span className="block text-[10px] font-bold text-[#8a6d3b]">x{buffCount(g, id)}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 雙擊丟棄確認：確認才丟、取消保留；丟棄不退金幣寫清楚 */}
      {pendingDiscardId !== null && (() => {
        const item = g.sushi.find((x) => x.id === pendingDiscardId);
        if (!item || !canDiscardSushi(item)) return null;
        return (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-6">
            <div role="dialog" aria-label={t.discardTitle} className="game-panel sheet-up w-full max-w-xs rounded-3xl bg-[#1e2c4d] p-5 text-center shadow-xl">
              <p className="text-lg font-black">{t.discardTitle}</p>
              <p className="mt-2 text-sm font-bold leading-relaxed text-[#a3b3d6]">
                {t.discardBody(tierName(item.tier), item.tier, Math.round(item.fresh))}
              </p>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  aria-label={t.discardCancel}
                  onClick={() => setPendingDiscardId(null)}
                  className="chunky flex-1 rounded-full bg-[#33477a] py-2.5 font-black text-white"
                >
                  {t.discardCancel}
                </button>
                <button
                  type="button"
                  aria-label={t.discardConfirm}
                  onClick={() => doDiscardSushi(item.id)}
                  className="chunky flex-1 rounded-full bg-[#c0392b] py-2.5 font-black text-white"
                >
                  {t.discardConfirm}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 一鍵領取明細 */}
      {claimSummary && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-6">
          <div
            role="dialog"
            aria-label={t.claimAllTitle}
            className="game-panel sheet-up max-h-[80dvh] w-full max-w-xs overflow-y-auto rounded-3xl bg-[#1e2c4d] p-5 shadow-xl"
          >
            <p className="text-lg font-black">{t.claimAllTitle}</p>
            <div className="mt-2 space-y-1 text-sm font-bold text-[#c9d6f2]">
              {claimSummary.map((line, i) => (
                <p key={i} className={i === claimSummary.length - 1 ? "border-t border-[#33477a] pt-1.5 font-black text-[#f0b84a]" : ""}>
                  {line}
                </p>
              ))}
            </div>
            <button
              type="button"
              aria-label={t.closePanel}
              onClick={() => setClaimSummary(null)}
              className="chunky mt-4 w-full rounded-full bg-[#e4572e] py-2.5 font-black text-white"
            >
              {t.closePanel}
            </button>
          </div>
        </div>
      )}

      {/* 舊存檔全部清掉通知 */}
      {wipeNotice && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-6">
          <div className="game-panel sheet-up w-full max-w-xs rounded-3xl bg-[#1e2c4d] p-5 text-center shadow-xl">
            <p className="text-lg font-black">{t.wipeTitle}</p>
            <p className="mt-2 text-sm font-bold leading-relaxed text-[#a3b3d6]">{t.wipeDesc}</p>
            <button
              type="button"
              aria-label={t.wipeOk}
              onClick={() => setWipeNotice(false)}
              className="chunky mt-4 w-full rounded-full bg-[#e4572e] py-2.5 font-black text-white"
            >
              {t.wipeOk}
            </button>
          </div>
        </div>
      )}

      {/* 離線收益 */}
      {offlineGain > 0 && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-6">
          <div className="game-panel sheet-up w-full max-w-xs rounded-3xl bg-[#1e2c4d] p-5 text-center shadow-xl">
            <p className="text-lg font-black">{t.offlineTitle}</p>
            <p className="mt-1 text-sm font-bold text-[#a3b3d6]">{t.offlineDesc}</p>
            <p className="my-3 text-3xl font-black text-[#f0b84a]">{t.coinsUnit(fmt(offlineGain))}</p>
            <button
              type="button"
              aria-label={t.claimAria}
              onClick={() => {
                earn(g, offlineGain);
                setOfflineGain(0);
                saveNow();
                bump();
              }}
              className="chunky w-full rounded-full bg-[#e4572e] py-2.5 font-black text-white"
            >
              {t.claim}
            </button>
            <button
              type="button"
              aria-label={t.offlineDouble(fmt(offlineGain * 2))}
              disabled={g.boostTickets <= 0}
              onClick={() => {
                if (g.boostTickets <= 0) return;
                g.boostTickets -= 1;
                earn(g, offlineGain * 2);
                setOfflineGain(0);
                saveNow();
                bump();
              }}
              className={`chunky mt-2 w-full rounded-full py-2.5 font-black text-white ${
                g.boostTickets > 0 ? "bg-gradient-to-b from-[#a987dd] to-[#8e6cc8]" : "bg-[#33477a] opacity-60"
              }`}
            >
              {g.boostTickets > 0 ? t.offlineDouble(fmt(offlineGain * 2)) : t.offlineNoTicket}
            </button>
          </div>
        </div>
      )}

      {/* 面板 */}
      {panel !== "none" && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 landscape:items-center landscape:px-4 landscape:py-3"
          onClick={() => setPanel("none")}
        >
          <div
            className="game-panel sheet-up max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-gradient-to-b from-[#24365e] to-[#1e2c4d] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-8px_32px_rgba(0,0,0,0.5)] ring-1 ring-[#3d5a94]/60 landscape:max-h-[94dvh] landscape:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={
              panel === "batch" ? t.batchTitle
              : panel === "menu" ? shopDisplayName
              : panel === "collection" ? t.collectionTitle(collectedCount)
              : panel === "branch" ? t.branchTitle
              : panel === "income" ? t.incomeBoardTitle
              : panel === "gateType" ? t.gateTypeTitle
              : panel === "gateDetail" && selectedGate ? `${gateName(selectedGate.type)} Lv.${selectedGate.level}`
              : panel === "language" ? t.langTitle
              : panel === "achievements" ? t.achievementsTitle
              : panel === "tasks" ? t.tasksTitle
              : panel === "daily" ? t.dailyTitle
              : panel === "guests" ? t.guestTitle
              : panel === "event" ? t.eventTitle
              : panel === "shop" ? t.shopTitle
              : panel === "special" ? t.specialTitle
              : panel === "menuItems" ? t.menuListBtn
              : panel === "reviews" ? t.reviewsTitle
              : panel === "credits" ? t.creditsTitle
              : panel === "auto" ? t.autoTitle
              : panel === "expand" ? t.expandTitle
              : panel === "atelier" ? t.genTitle
              : panel === "chat" && chatGuestId && guestDef(chatGuestId)
                ? t.chatTitle(lt((guestDef(chatGuestId) as GuestDef).names))
              : panel === "path" && pathOrder ? t.pathTitle(tierName(pathOrder.tier))
              : t.helpTitle
            }
          >
            <div className="game-panel-header mb-3 flex items-center justify-between">
              <h2 className="game-panel-title text-lg font-black">
                {panel === "batch" && t.batchTitle}
                {panel === "menu" && shopDisplayName}
                {panel === "collection" && t.collectionTitle(collectedCount)}
                {panel === "branch" && t.branchTitle}
                {panel === "income" && t.incomeBoardTitle}
                {panel === "gateType" && t.gateTypeTitle}
                {panel === "gateDetail" && selectedGate && `${gateName(selectedGate.type)} Lv.${selectedGate.level}`}
                {panel === "help" && t.helpTitle}
                {panel === "language" && t.langTitle}
                {panel === "achievements" && t.achievementsTitle}
                {panel === "tasks" && t.tasksTitle}
                {panel === "daily" && t.dailyTitle}
                {panel === "guests" && t.guestTitle}
                {panel === "event" && t.eventTitle}
                {panel === "shop" && t.shopTitle}
                {panel === "special" && t.specialTitle}
                {panel === "menuItems" && t.menuListBtn}
                {panel === "reviews" && t.reviewsTitle}
                {panel === "credits" && t.creditsTitle}
                {panel === "auto" && t.autoTitle}
                {panel === "expand" && t.expandTitle}
                {panel === "atelier" && t.genTitle}
                {panel === "chat" && chatGuestId && guestDef(chatGuestId) &&
                  t.chatTitle(lt((guestDef(chatGuestId) as GuestDef).names))}
                {panel === "path" && pathOrder && t.pathTitle(tierName(pathOrder.tier))}
              </h2>
              <button
                type="button"
                aria-label={t.closePanel}
                onClick={() => setPanel("none")}
                className="game-panel-close chunky flex h-9 w-9 items-center justify-center rounded-full bg-[#2a3c66] font-black"
              >
                ✕
              </button>
            </div>

            {panel === "menu" && (
              <div className="space-y-2">
                <div className="noren-cloth mb-2 h-3 rounded-b-md ring-1 ring-[#3d5a94]/70" aria-hidden="true" />
                {claimableTotal > 0 && (
                  <button
                    type="button"
                    aria-label={t.claimAll(claimableTotal)}
                    onClick={doClaimAll}
                    className="chunky rec-glow w-full rounded-2xl bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] px-3.5 py-3 text-left font-black text-[#4a3419]"
                  >
                    {t.claimAll(claimableTotal)}
                  </button>
                )}
                {(
                  [
                    ["help", t.helpTitle, t.helpMenuSub, 0, false],
                    ["collection", t.collectionTitle(collectedCount), t.fullCollection, 0, rec.action === "unlock"],
                    [
                      "branch",
                      t.branchTitle,
                      `${branchName(g.branch)} · ${t.income(globalMult(g).toFixed(2))}`,
                      0,
                      rec.action === "branch",
                    ],
                    [
                      "income",
                      t.incomeBoardTitle,
                      t.incomeBoardSub(fmt(currentRunIncome(g))),
                      0,
                      false,
                    ],
                    [
                      "special",
                      t.specialTitle,
                      g.specials.tiers.length > 0
                        ? g.specials.tiers.map((tier) => tierName(tier)).join(" · ")
                        : t.specialNone,
                      specialMissing ? 1 : 0,
                      rec.action === "special" || specialMissing,
                    ],
                    [
                      "menuItems",
                      t.menuListBtn,
                      `${t.menuSlots(g.menu.items.length, g.menu.slots)} · ${g.menu.custom ? t.menuCustomNote : t.menuAutoNote}`,
                      0,
                      false,
                    ],
                    [
                      "tasks",
                      t.tasksTitle,
                      `${t.dailyTitle} ${g.daily.claimed.length}/3 · ${t.achievementsTitle} ${g.claimed.length}/${ACHIEVEMENTS.length}`,
                      claimableAch + claimableDaily + (guideReady ? 1 : 0),
                      claimableAch + claimableDaily > 0 || guideReady,
                    ],
                    [
                      "guests",
                      t.guestTitle,
                      `${GUESTS.filter((x) => (g.guests[x.id] ?? 0) > 0).length}/${GUESTS.length}`,
                      0,
                      false,
                    ],
                    [
                      "reviews",
                      t.reviewsTitle,
                      g.reviewStats.count > 0
                        ? `${repLevelName(repLevel(g))}・${t.reviewsAvg(reviewAvg(g).toFixed(1), g.reviewStats.count)}・${t.repPoints(g.rep.points)}`
                        : t.reviewsEmpty,
                      newReviews + claimableRevQuests,
                      newReviews + claimableRevQuests > 0,
                    ],
                    [
                      "event",
                      t.eventTitle,
                      `${eventName()} · ${t.eventTokens(g.tokens)}`,
                      0,
                      false,
                    ],
                    [
                      "shop",
                      t.shopTitle,
                      `${t.cosmeticTitle} ${g.cosmeticsOwned.length}/${COSMETICS.length}`,
                      (g.giftDate !== todayKey() ? 1 : 0) +
                        (!g.starterClaimed ? 1 : 0) +
                        (Date.now() < g.monthCardUntilTs && g.monthClaimedDate !== todayKey() ? 1 : 0),
                      g.giftDate !== todayKey() || !g.starterClaimed,
                    ],
                    [
                      "atelier",
                      t.genTitle,
                      t.genCount(g.genLooks.length),
                      0,
                      false,
                    ],
                    ["auto", t.autoTitle, autoChipLabel, autoAdAvailable ? 1 : 0, (autoUnlocked(g) && !g.auto.seen) || autoAdAvailable],
                    ["expand", t.expandTitle, `${t.expandStage(g.expand.level)}・${t.waiterTitle} ${g.expand.waiters}/${WAITER_MAX}`, g.buffs.pending.length, g.buffs.pending.length > 0 || (expandCost(g) !== null && g.coins >= (expandCost(g) as number))],
                    ["credits", t.creditsTitle, t.creditsSub, 0, false],
                    [
                      "language",
                      t.langTitle,
                      (LANGS.find((l) => l.id === lang) as (typeof LANGS)[number]).label,
                      0,
                      false,
                    ],
                  ] as [Panel, string, string, number, boolean][]
                ).map(([pnl, label, sub, badge, glow]) => (
                  <button
                    key={pnl}
                    type="button"
                    aria-label={label}
                    onClick={() => (pnl === "reviews" ? openReviews() : setPanel(pnl))}
                    className={`chunky relative flex w-full items-center gap-3 rounded-2xl bg-[#24365e] px-3.5 py-3 text-left ring-1 ring-[#33477a]/60 ${
                      glow ? "rec-glow" : ""
                    }`}
                  >
                    {pnl === "branch" && rec.action === "branch" && <RecBadge />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-black leading-tight">{label}</span>
                      <span className="block truncate text-xs font-bold text-[#a3b3d6]">{sub}</span>
                    </span>
                    {badge > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#e4572e] px-1 text-[11px] font-black text-white">
                        {badge}
                      </span>
                    )}
                    <span className="shrink-0 text-xl font-black text-[#a3b3d6]" aria-hidden="true">
                      ›
                    </span>
                  </button>
                ))}
                {/* 音效與音樂設定 */}
                <div className="rounded-2xl bg-[#24365e] px-3.5 py-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black leading-tight">{t.soundTitle}</p>
                  <p className="mt-0.5 text-xs font-bold text-[#a3b3d6]">{t.soundDesc}</p>
                  {(
                    [
                      ["music", t.musicLabel, audioPrefs.music],
                      ["sfx", t.sfxLabel, audioPrefs.sfx],
                    ] as ["music" | "sfx", string, boolean][]
                  ).map(([key, label, on]) => (
                    <div key={key} className="mt-2.5 flex items-center gap-3">
                      <span className="min-w-0 flex-1 text-sm font-black">{label}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={label}
                        onClick={() => {
                          updateAudio({ [key]: !on, muted: false });
                          unlockAudio();
                          if (key === "sfx" && !on) playSfx("click");
                        }}
                        className={`chunky relative h-7 w-14 shrink-0 rounded-full ring-1 transition-colors ${
                          on
                            ? "bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] ring-[#3ec6a7]/60"
                            : "bg-[#16213a] ring-[#33477a]"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#fdf6e3] text-[9px] font-black text-[#4a3419] shadow transition-all ${
                            on ? "left-[26px]" : "left-0.5"
                          }`}
                        >
                          {on ? t.soundOn : t.soundOff}
                        </span>
                      </button>
                    </div>
                  ))}
                  <div className="mt-2.5 flex items-center gap-3">
                    <label htmlFor="audio-volume" className="shrink-0 text-sm font-black">
                      {t.volumeLabel}
                    </label>
                    <input
                      id="audio-volume"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round(audioPrefs.volume * 100)}
                      aria-label={t.volumeLabel}
                      onChange={(e) => {
                        updateAudio({ volume: Number(e.target.value) / 100, muted: false });
                        unlockAudio();
                      }}
                      onPointerUp={() => playSfx("coin")}
                      className="min-w-0 flex-1 accent-[#f0b84a]"
                    />
                    <span className="w-10 shrink-0 text-right text-xs font-black tabular-nums text-[#a3b3d6]">
                      {Math.round(audioPrefs.volume * 100)}%
                    </span>
                  </div>
                  <p className="mt-3 text-xs font-bold leading-relaxed text-[#a3b3d6]">
                    {t.auditionHint}
                  </p>
                  <p className="mt-2.5 text-sm font-black">{t.trackLabel}</p>
                  <div className="mt-1.5 space-y-1.5" role="group" aria-label={t.trackLabel}>
                    {(
                      [
                        ["komachi-a", t.trackKomachiA, t.trackKomachiADesc, false],
                        ["komachi-b", t.trackKomachiB, t.trackKomachiBDesc, false],
                                              ] as [MusicTrack, string, string, boolean][]
                    ).map(([track, label, desc, isOld]) => {
                      const using = audioPrefs.track === track;
                      const isPreviewing = previewing === track;
                      return (
                        <div
                          key={track}
                          className={`flex flex-wrap items-center justify-end gap-x-2 gap-y-1.5 rounded-xl px-2.5 py-2 ring-1 ${
                            using
                              ? "bg-[#f0b84a]/15 ring-[#f0b84a]/60"
                              : isPreviewing
                                ? "bg-[#2fae9c]/15 ring-[#3ec6a7]/60"
                                : "bg-[#16213a] ring-[#33477a]/60"
                          }`}
                        >
                          <span className="min-w-[7rem] flex-1">
                            <span className="flex flex-wrap items-center gap-1.5 text-sm font-black leading-tight">
                              {label}
                              {isOld && (
                                <span className="rounded-sm bg-[#33477a] px-1 py-px text-[10px] font-black text-[#a3b3d6]">
                                  {t.trackOldTag}
                                </span>
                              )}
                            </span>
                            {desc && (
                              <span className="block text-[11px] font-bold leading-snug text-[#a3b3d6]">
                                {desc}
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            aria-pressed={isPreviewing}
                            aria-label={`${t.auditionLabel} ${label}`}
                            onClick={() => {
                              unlockAudio();
                              if (audioPrefs.muted) updateAudio({ muted: false });
                              if (isPreviewing) {
                                previewMusic(null);
                                setPreviewing(null);
                              } else {
                                previewMusic(track);
                                setPreviewing(track);
                              }
                            }}
                            className={`chunky max-w-full shrink-0 rounded-full px-3 py-1.5 text-center text-xs font-black leading-snug ring-1 ${
                              isPreviewing
                                ? "bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] text-white ring-[#3ec6a7]/60"
                                : "bg-[#24365e] text-[#f2ead9] ring-[#3d5a94]/80"
                            }`}
                          >
                            {isPreviewing ? `■ ${t.auditionStop}` : `▶ ${t.auditionLabel}`}
                          </button>
                          <button
                            type="button"
                            disabled={using}
                            aria-pressed={using}
                            aria-label={`${t.useThisLabel} ${label}`}
                            onClick={() => {
                              unlockAudio();
                              previewMusic(null);
                              setPreviewing(null);
                              updateAudio({ track, music: true, muted: false });
                            }}
                            className={`chunky max-w-full shrink-0 rounded-full px-3 py-1.5 text-center text-xs font-black leading-snug ring-1 ${
                              using
                                ? "bg-gradient-to-b from-[#f0b84a] to-[#d99a26] text-[#4a3419] ring-[#ffd97a]/70"
                                : "bg-[#24365e] text-[#f0b84a] ring-[#f0b84a]/50"
                            }`}
                          >
                            {using ? t.equipped : t.useThisLabel}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-sm font-black">{t.sfxPackLabel}</p>
                  <div className="mt-1.5 space-y-1.5" role="group" aria-label={t.sfxPackLabel}>
                    {(
                      [
                        ["komachi", t.packKomachi, t.packKomachiDesc],
                                              ] as [SfxPack, string, string][]
                    ).map(([pack, label, desc]) => {
                      const using = audioPrefs.sfxPack === pack;
                      return (
                        <div
                          key={pack}
                          className={`flex flex-wrap items-center justify-end gap-x-2 gap-y-1.5 rounded-xl px-2.5 py-2 ring-1 ${
                            using
                              ? "bg-[#f0b84a]/15 ring-[#f0b84a]/60"
                              : "bg-[#16213a] ring-[#33477a]/60"
                          }`}
                        >
                          <span className="min-w-[7rem] flex-1">
                            <span className="block text-sm font-black leading-tight">{label}</span>
                            <span className="block text-[11px] font-bold leading-snug text-[#a3b3d6]">
                              {desc}
                            </span>
                          </span>
                          <button
                            type="button"
                            aria-label={`${t.auditionLabel} ${label}`}
                            onClick={() => {
                              unlockAudio();
                              if (audioPrefs.muted) updateAudio({ muted: false });
                              previewSfxPack(pack);
                            }}
                            className="chunky max-w-full shrink-0 rounded-full bg-[#24365e] px-3 py-1.5 text-center text-xs font-black leading-snug text-[#f2ead9] ring-1 ring-[#3d5a94]/80"
                          >
                            {`▶ ${t.auditionLabel}`}
                          </button>
                          <button
                            type="button"
                            disabled={using}
                            aria-pressed={using}
                            aria-label={`${t.useThisLabel} ${label}`}
                            onClick={() => {
                              unlockAudio();
                              updateAudio({ sfxPack: pack, sfx: true, muted: false });
                              previewSfxPack(pack);
                            }}
                            className={`chunky max-w-full shrink-0 rounded-full px-3 py-1.5 text-center text-xs font-black leading-snug ring-1 ${
                              using
                                ? "bg-gradient-to-b from-[#f0b84a] to-[#d99a26] text-[#4a3419] ring-[#ffd97a]/70"
                                : "bg-[#24365e] text-[#f0b84a] ring-[#f0b84a]/50"
                            }`}
                          >
                            {using ? t.equipped : t.useThisLabel}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {/* 設定：軌道餐品上限 / 低效能 / 本地數據 / 分享 */}
                <div className="rounded-2xl bg-[#24365e] px-3.5 py-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black leading-tight">{t.beltLimitTitle}</p>
                  <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#a3b3d6]">{t.beltLimitDesc}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={t.beltLimitTitle}>
                    {BELT_LIMIT_OPTIONS.map((limit) => {
                      const active = beltCap(g) === limit;
                      return (
                        <button
                          key={limit}
                          type="button"
                          aria-pressed={active}
                          aria-label={`${t.beltLimitTitle} ${limit}`}
                          onClick={() => doSetBeltLimit(limit)}
                          className={`chunky min-w-11 rounded-full px-3 py-1.5 text-sm font-black tabular-nums ring-1 ${
                            active
                              ? "bg-gradient-to-b from-[#f0b84a] to-[#d99a26] text-[#4a3419] ring-[#ffd97a]/70"
                              : "bg-[#16213a] text-[#f2ead9] ring-[#33477a]/80"
                          }`}
                        >
                          {limit}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3.5 flex items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-black leading-tight">{t.lowPerf}</span>
                      <span className="block text-xs font-bold text-[#a3b3d6]">{t.lowPerfDesc}</span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lowPerf}
                      aria-label={t.lowPerf}
                      onClick={() => doSetLowPerf(!lowPerf)}
                      className={`chunky relative h-7 w-14 shrink-0 rounded-full ring-1 transition-colors ${
                        lowPerf
                          ? "bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] ring-[#3ec6a7]/60"
                          : "bg-[#16213a] ring-[#33477a]"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#fdf6e3] text-[9px] font-black text-[#4a3419] shadow transition-all ${
                          lowPerf ? "left-[26px]" : "left-0.5"
                        }`}
                      >
                        {lowPerf ? t.soundOn : t.soundOff}
                      </span>
                    </button>
                  </div>
                  <div className="mt-3.5 flex items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-black leading-tight">{t.hideRank}</span>
                      <span className="block text-xs font-bold text-[#a3b3d6]">{t.hideRankDesc}</span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!!g.settings.hideRank}
                      aria-label={t.hideRank}
                      onClick={() => doSetHideRank(!g.settings.hideRank)}
                      className={`chunky relative h-7 w-14 shrink-0 rounded-full ring-1 transition-colors ${
                        g.settings.hideRank
                          ? "bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] ring-[#3ec6a7]/60"
                          : "bg-[#16213a] ring-[#33477a]"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#fdf6e3] text-[9px] font-black text-[#4a3419] shadow transition-all ${
                          g.settings.hideRank ? "left-[26px]" : "left-0.5"
                        }`}
                      >
                        {g.settings.hideRank ? t.soundOn : t.soundOff}
                      </span>
                    </button>
                  </div>
                  <p className="mt-3 font-black leading-tight">{t.analyticsTitle}</p>
                  <p className="mt-0.5 text-xs font-bold text-[#a3b3d6]">{t.analyticsDesc}</p>
                  <p className="mt-1.5 text-xs font-bold leading-relaxed text-[#c9d6f2]">
                    {t.analyticsStageMax(Math.max(readAnalytics().stageMax, g.stage.level))}
                    {"・"}
                    {t.analyticsOffline(readAnalytics().offlineReturns)}
                    {Object.entries(readAnalytics().events).map(([name, entry]) =>
                      entry ? (
                        <span key={name} className="block">
                          {t.analyticsEventNames[name as AnalyticsEvent] ?? name} x{entry.count}
                        </span>
                      ) : null,
                    )}
                  </p>
                  {analyticsCode && (
                    <textarea
                      value={analyticsCode}
                      readOnly
                      aria-label={t.analyticsTitle}
                      rows={4}
                      spellCheck={false}
                      className="mt-2 w-full resize-none break-all rounded-xl bg-[#16213a] px-3 py-2 text-[11px] font-bold leading-snug text-[#dbe6ff] ring-1 ring-[#33477a] focus:outline-none"
                    />
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-label={t.analyticsExport}
                      onClick={doExportAnalytics}
                      className="chunky rounded-xl bg-gradient-to-b from-[#2c4472] to-[#24365e] px-3 py-2 text-xs font-black ring-1 ring-[#3d5a94]/80"
                    >
                      {t.analyticsExport}
                    </button>
                    <button
                      type="button"
                      aria-label={analyticsClearArmed ? t.analyticsClearArm : t.analyticsClear}
                      onClick={doClearAnalytics}
                      className={`chunky rounded-xl px-3 py-2 text-xs font-black ring-1 ${
                        analyticsClearArmed
                          ? "bg-gradient-to-b from-[#e4572e] to-[#c7431f] text-white ring-[#ff8a5c]/70"
                          : "bg-gradient-to-b from-[#2c4472] to-[#24365e] ring-[#3d5a94]/80"
                      }`}
                    >
                      {analyticsClearArmed ? t.analyticsClearArm : t.analyticsClear}
                    </button>
                    <button
                      type="button"
                      aria-label={t.shareBtn}
                      onClick={() => void doShareShop()}
                      className="chunky rounded-xl bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] px-3 py-2 text-xs font-black text-white ring-1 ring-[#3ec6a7]/60"
                    >
                      {t.shareBtn}
                    </button>
                  </div>
                </div>
                {/* 存檔備份：本機存檔 + 備份碼搬移（網站版/換裝置） */}
                <div className="rounded-2xl bg-[#24365e] px-3.5 py-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black leading-tight">{t.saveTitle}</p>
                  <p className="mt-0.5 text-xs font-bold text-[#a3b3d6]">{t.saveDesc}</p>
                  <p className="mt-1 text-[11px] font-bold leading-relaxed text-[#7e93c4]">{t.saveSettingsNote}</p>
                  <textarea
                    value={saveCode}
                    onChange={(e) => {
                      setSaveCode(e.target.value);
                      setImportArmed(false);
                    }}
                    placeholder={t.saveCodePlaceholder}
                    aria-label={t.saveTitle}
                    rows={3}
                    spellCheck={false}
                    className="mt-2.5 w-full resize-none break-all rounded-xl bg-[#16213a] px-3 py-2 text-[11px] font-bold leading-snug text-[#dbe6ff] ring-1 ring-[#33477a] placeholder:text-[#7e93c4] focus:outline-none focus:ring-[#f0b84a]"
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-label={t.exportBtn}
                      onClick={doExportSave}
                      className="chunky rounded-xl bg-gradient-to-b from-[#2c4472] to-[#24365e] px-3 py-2 text-xs font-black ring-1 ring-[#3d5a94]/80"
                    >
                      {t.exportBtn}
                    </button>
                    <button
                      type="button"
                      aria-label={t.copyBtn}
                      disabled={!saveCode.trim()}
                      onClick={doCopySaveCode}
                      className="chunky rounded-xl bg-gradient-to-b from-[#2c4472] to-[#24365e] px-3 py-2 text-xs font-black ring-1 ring-[#3d5a94]/80"
                    >
                      {t.copyBtn}
                    </button>
                    <button
                      type="button"
                      aria-label={importArmed ? t.importArm : t.importBtn}
                      disabled={!saveCode.trim()}
                      onClick={doImportSave}
                      className={`chunky rounded-xl px-3 py-2 text-xs font-black ring-1 ${
                        importArmed
                          ? "bg-gradient-to-b from-[#e4572e] to-[#c7431f] text-white ring-[#ff8a5c]/70"
                          : "bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] text-white ring-[#3ec6a7]/60"
                      }`}
                    >
                      {importArmed ? t.importArm : t.importBtn}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {panel === "batch" && (() => {
              const plan = batchPlan(g, batchKind);
              const title =
                batchKind === "add" ? t.batchAdd(plan.count)
                : batchKind === "merge" ? t.batchMerge(plan.count)
                : t.batchUpgrade(plan.count);
              return (
                <div>
                  <p className="text-sm font-bold leading-relaxed text-[#a3b3d6]">
                    {plan.count > 0 ? plan.preview : t.batchNone}
                  </p>
                  {batchKind === "add" && (
                    <p className="mt-1 text-xs font-bold leading-relaxed text-[#a3b3d6]">{t.spawnCostNote}</p>
                  )}
                  <p className="mt-2 text-lg font-black text-[#f0b84a]">
                    {title}・{t.batchTotal(fmt(plan.totalCost))}
                  </p>
                  {plan.shortBy > 0 && (
                    <p className="mt-1 text-sm font-bold text-[#ff8a5c]">
                      {t.batchShort(fmt(plan.shortBy))}
                    </p>
                  )}
                  <button
                    type="button"
                    aria-label={`${t.batchTitle} ${title} ${t.batchTotal(fmt(plan.totalCost))}`}
                    disabled={plan.count === 0}
                    onClick={doBatch}
                    className={`chunky mt-3 w-full rounded-2xl px-3.5 py-3 font-black text-white disabled:opacity-50 ${
                      batchArmed
                        ? "bg-gradient-to-b from-[#e4572e] to-[#c7431f]"
                        : "bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f]"
                    }`}
                  >
                    {plan.large && batchArmed ? t.batchConfirmLarge : t.batchConfirm}
                  </button>
                </div>
              );
            })()}

            {panel === "special" && (
              <div>
                <p className="text-sm font-bold leading-relaxed text-[#a3b3d6]">
                  {t.specialIntro}
                </p>
                <p className="mt-2 text-sm font-black text-[#f0b84a]">
                  {t.specialSelected(g.specials.tiers.length)}
                  {g.specials.tiers.length > 0 && (
                    <span className="ml-2 font-bold text-[#f2ead9]">
                      {g.specials.tiers.map((tier) => tierName(tier)).join(" · ")}
                    </span>
                  )}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {TIERS.map((def, i) => {
                    const tier = i + 1;
                    const unlocked = isUnlocked(g, "sushi", tier);
                    const selected = g.specials.tiers.includes(tier);
                    return (
                      <button
                        key={tier}
                        type="button"
                        aria-label={t.specialAria(
                          unlocked ? tierName(tier) : t.unknownTier,
                          selected,
                        )}
                        aria-pressed={selected}
                        onClick={() => (unlocked ? doToggleSpecial(tier) : errToast(S().unlockFirst(tierName(tier))))}
                        className={`chunky relative rounded-2xl p-2 text-center ring-2 ${
                          selected
                            ? "bg-gradient-to-b from-[#fdf6e3] to-[#f3e3bc] text-[#4a3419] ring-[#f0b84a]"
                            : unlocked
                              ? "bg-[#2a3c66] ring-[#33477a]/60"
                              : "bg-[#33477a] opacity-55 ring-transparent"
                        }`}
                      >
                        <svg viewBox="-8 -8 16 16" className="mx-auto h-14 w-14" aria-hidden="true">
                          <SushiShape tier={tier} dull={unlocked ? 0 : 0.85} />
                        </svg>
                        <span className="block truncate text-[13px] font-black leading-tight">
                          {unlocked ? tierName(tier) : t.unknownTier}
                        </span>
                        <span
                          className={`block text-[11px] font-bold ${
                            selected ? "text-[#8a6d3b]" : "text-[#a3b3d6]"
                          }`}
                        >
                          {t.tierPrice(tier, fmt(sushiPrice(tier)))}
                          {unlocked && isOnMenu(g, "sushi", tier) ? ` · ${t.menuOnTag}` : ""}
                        </span>
                        {unlocked && tier === menuBaseTier(g) ? (
                          <button
                            type="button"
                            aria-label={`${t.buyTitle} ${tierName(tier)} ${fmt(buyCost(tier))}`}
                            onClick={(e) => { e.stopPropagation(); doBuyTier(tier); }}
                            className="chunky mt-1.5 w-full rounded-lg bg-[#2fae9c] px-1 py-1 text-[11px] font-black text-white"
                          >
                            {t.buyBtn(fmt(buyCost(tier)))}
                          </button>
                        ) : unlocked ? (
                          <span className="mt-1.5 block w-full rounded-lg bg-[#24365e] px-1 py-1 text-[11px] font-black text-[#a3b3d6]">
                            {t.buyMergeOnly}
                          </span>
                        ) : (
                          <button
                            type="button"
                            aria-label={t.unlockBtn(fmt(unlockCost(g, "sushi", tier)))}
                            disabled={nextLockedTier(g, "sushi") !== tier || g.coins < unlockCost(g, "sushi", tier)}
                            onClick={(e) => { e.stopPropagation(); doUnlock("sushi", tier); }}
                            className="chunky mt-1.5 w-full rounded-lg bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] px-1 py-1 text-[11px] font-black text-[#4a3419] disabled:opacity-50"
                          >
                            {t.unlockBtn(fmt(unlockCost(g, "sushi", tier)))}
                          </button>
                        )}
                        {(g.rep.signature.includes(tier) ||
                          (g.rep.praiseByTier[tier] ?? 0) > 0) && (
                          <span className="block text-[10px] font-black leading-tight text-[#f0b84a]">
                            {g.rep.signature.includes(tier)
                              ? t.signatureBadge
                              : t.signatureProgress(
                                  g.rep.praiseByTier[tier] ?? 0,
                                  signatureNeed(tier),
                                )}
                          </span>
                        )}
                        {selected && (
                          <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#e4572e] text-[11px] font-black text-white ring-1 ring-[#f0b84a]">
                            {"✓"}
                          </span>
                        )}
                        {g.rep.signature.includes(tier) && (
                          <span className="absolute -left-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#c98a1b] px-1 text-[10px] font-black text-white ring-1 ring-[#ffd97a]">
                            {t.signatureTag}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-label={t.specialAuto}
                    onClick={doAutoSpecials}
                    className="chunky rounded-full bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] px-4 py-2 text-[13px] font-black text-white"
                  >
                    {t.specialAuto}
                  </button>
                  <button
                    type="button"
                    aria-label={t.specialClear}
                    disabled={g.specials.tiers.length === 0}
                    onClick={() => {
                      g.specials = { date: todayKey(), tiers: [] };
                      playSfx("click");
                      saveNow();
                      bump();
                    }}
                    className="chunky rounded-full bg-[#33477a] px-4 py-2 text-[13px] font-black text-[#f2ead9]"
                  >
                    {t.specialClear}
                  </button>
                </div>
              </div>
            )}

            {panel === "menuItems" && (
              <div>
                <p className="text-sm font-bold leading-relaxed text-[#a3b3d6]">{t.menuIntro}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#24365e] px-3 py-1.5 text-sm font-black text-[#f0b84a] ring-1 ring-[#33477a]/60">
                    {t.menuSlots(g.menu.items.length, g.menu.slots)}
                  </span>
                  {menuSlotCost(g) !== null ? (
                    <button
                      type="button"
                      aria-label={t.menuBuySlot(fmt(menuSlotCost(g) as number))}
                      disabled={g.coins < (menuSlotCost(g) as number)}
                      onClick={doBuyMenuSlot}
                      className="chunky rounded-full bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] px-4 py-1.5 text-sm font-black text-[#4a3419] disabled:opacity-50"
                    >
                      {t.menuBuySlot(fmt(menuSlotCost(g) as number))}
                    </button>
                  ) : (
                    <span className="text-sm font-bold text-[#a3b3d6]">{t.menuSlotMax}</span>
                  )}
                  <button
                    type="button"
                    aria-label={t.menuOneClick}
                    onClick={doOneClickMenu}
                    className="chunky rounded-full bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] px-4 py-1.5 text-sm font-black text-white"
                  >
                    {t.menuOneClick}
                  </button>
                </div>
                <p className="mt-2 text-xs font-bold text-[#a3b3d6]">
                  {g.menu.custom ? t.menuCustomNote : t.menuAutoNote}
                </p>
                {([
                  ["sushi", t.menuSushiSec],
                  ["drink", t.menuDrinkSec],
                  ["side", t.menuSideSec],
                ] as [DishKind, string][]).map(([kind, label]) => {
                  const max = kind === "sushi" ? MAX_TIER : DISH_MAX_LV;
                  const tiers = Array.from({ length: max }, (_, i) => i + 1).filter(
                    (tier) => isUnlocked(g, kind, tier),
                  );
                  return (
                    <div key={kind} className="mt-4">
                      <p className="mb-2 text-sm font-black text-[#f0b84a]">{label}</p>
                      <div className="grid grid-cols-4 gap-2">
                        {tiers.map((tier) => {
                          const on = isOnMenu(g, kind, tier);
                          const name = itemName(kind, tier);
                          return (
                            <button
                              key={tier}
                              type="button"
                              aria-label={`${name} ${kind === "sushi" ? tier : `Lv.${tier}`} ${on ? t.menuOnTag : ""}`}
                              aria-pressed={on}
                              onClick={() => doToggleMenuItem(kind, tier)}
                              className={`chunky relative rounded-2xl p-1.5 text-center ring-2 [content-visibility:auto] ${
                                on
                                  ? "bg-gradient-to-b from-[#fdf6e3] to-[#f3e3bc] text-[#4a3419] ring-[#3ec6a7]"
                                  : "bg-[#2a3c66] text-[#a3b3d6] ring-[#33477a]/60"
                              }`}
                            >
                              <svg viewBox="-8 -8 16 16" className="mx-auto h-11 w-11" aria-hidden="true">
                                {kind === "sushi" ? (
                                  <SushiShape tier={tier} dull={on ? 0 : 0.6} />
                                ) : (
                                  <DishShape kind={kind} lv={tier} dull={on ? 0 : 0.6} />
                                )}
                              </svg>
                              <span className="block truncate text-[11px] font-black leading-tight">{name}</span>
                              <span className={`block text-[10px] font-bold ${on ? "text-[#1e7d6f]" : "text-[#7e93c4]"}`}>
                                {kind === "sushi" ? `${tier}` : `Lv.${tier}`}{on ? ` · ${t.menuOnTag}` : ""}
                              </span>
                              {on && (
                                <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#2fae9c] text-[11px] font-black text-white ring-1 ring-[#3ec6a7]">
                                  {"✓"}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {panel === "expand" && (
              <div className="space-y-3 text-sm">
                <p className="font-bold leading-relaxed text-[#c9d6f2]">{t.expandIntro}</p>
                {!expansionUnlocked(g) && (
                  <p className="rounded-2xl bg-[#24365e] px-3.5 py-3 font-black text-[#f0b84a] ring-1 ring-[#33477a]/60">{t.stageIntro}</p>
                )}
                <p className="font-black text-[#f0b84a]">{t.expandStage(g.expand.level)}</p>
                <div className="rounded-2xl bg-[#24365e] px-3.5 py-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black text-[#3ec6a7]">{t.stageLevel(g.stage.level)}・{stageTier(g)} {tierName(stageTier(g))}</p>
                  <p className="mt-0.5 text-xs font-bold text-[#a3b3d6]">{t.stageIntro}</p>
                  {g.stage.cappedDone ? <p className="mt-1 font-bold">{t.stageCapDone(fmt(0)).replace(/ \+0.*$/, "")}</p> : null}
                  <p className="mt-1 font-bold">
                    {t.stageServeLine(Math.min(stageGoal(g).have, stageGoal(g).need), stageGoal(g).need)}
                    {stageGoal(g).have >= stageGoal(g).need ? " ✓" : ""}
                    {` · ${t.stageReward(fmt(stageRewardCoins(g)))}`}
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-[#a3b3d6]">
                    {t.stageSideLabel}：
                    {stageSideGoal(g).kind === 1 ? t.stageGoalServe(stageSideGoal(g).need)
                      : stageSideGoal(g).kind === 2 ? t.stageGoalEarn(fmt(stageSideGoal(g).need))
                      : stageSideGoal(g).kind === 3 ? t.stageGoalAddon(stageSideGoal(g).need)
                      : stageSideGoal(g).kind === 4 ? t.stageGoalFive(stageSideGoal(g).need)
                      : t.stageGoalMerge(stageSideGoal(g).need, Math.min(99, stageTier(g) + 1))}
                    {` ${Math.min(stageSideGoal(g).have, stageSideGoal(g).need)}/${stageSideGoal(g).need}`}
                    {g.stage.sideDone ? " ✓" : ` · ${t.stageReward(fmt(stageSideReward(g)))}`}
                  </p>
                  <p className="mt-1 text-xs font-bold leading-relaxed text-[#a3b3d6]">
                    {t.stageNextGoal(`${Math.min(99, g.stage.level + 1)} · ${tierName(Math.min(99, g.stage.level + 1))}`)}
                  </p>
                  {g.stage.level < STAGE_CAP && (
                    <>
                      <p className="mt-1 text-xs font-bold leading-relaxed text-[#f0b84a]">
                        {t.stageUpFee(fmt(stageUpCost(g)))}
                        {g.coins < stageUpCost(g)
                          ? `・${t.stageUpShort(fmt(stageUpCost(g) - g.coins))}`
                          : " ✓"}
                      </p>
                      {stageReady(g) && (
                        <button
                          type="button"
                          aria-label={t.stageUpBtn(g.stage.level + 1, fmt(stageUpCost(g)))}
                          disabled={g.coins < stageUpCost(g)}
                          onClick={doStageUp}
                          className="chunky mt-2 w-full rounded-2xl bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] px-3.5 py-2.5 font-black text-[#4a3419] disabled:opacity-50"
                        >
                          {g.coins >= stageUpCost(g)
                            ? t.stageUpBtn(g.stage.level + 1, fmt(stageUpCost(g)))
                            : t.stageUpShort(fmt(stageUpCost(g) - g.coins))}
                        </button>
                      )}
                    </>
                  )}
                  <p className="mt-1 text-xs font-bold leading-relaxed text-[#c9d6f2]">
                    {Object.keys(g.buffs.picks).length > 0
                      ? t.buffOwned(
                          BUFF_IDS.filter((id) => buffCount(g, id) > 0)
                            .map((id) => `${buffName(id)} x${buffCount(g, id)}`)
                            .join("・"),
                        )
                      : t.buffNone}
                    {"・"}
                    {g.buffs.pending.length > 0
                      ? t.buffPending(g.buffs.pending.length)
                      : t.buffNext(CONFIG.buffEveryStages - (g.stage.level % CONFIG.buffEveryStages))}
                  </p>
                  <p className="mt-1 text-xs font-bold leading-relaxed text-[#a3b3d6]">
                    {t.nextUnlock(
                      !autoSpawnUnlocked(g)
                        ? `${t.autoSpawn}（${t.autoChipLocked(AUTO_SPAWN_UNLOCK_SERVED - g.served)}）`
                        : expandCost(g) !== null
                                ? `${t.expandNames[g.expand.level] as string}（${fmt(expandCost(g) as number)}）`
                                : nextBranch
                                  ? `${branchName(g.maxBranch + 1)}（${fmt(nextBranch.cost)}）`
                                  : t.guideDoneAll,
                    )}
                  </p>
                </div>
                <div className="space-y-1.5">
                  {t.expandNames.map((name, i) => (
                    <p key={i} className={`flex justify-between gap-2 rounded-xl px-3 py-2 font-bold ${g.expand.level > i ? "bg-[#2fae9c]/20 text-[#3ec6a7]" : "bg-[#24365e] text-[#a3b3d6]"}`}>
                      <span>{name}</span>
                      <span className="shrink-0">{g.expand.level > i ? "✓" : fmt(EXPAND_COSTS[i] as number)}</span>
                    </p>
                  ))}
                </div>
                {expandCost(g) !== null ? (
                  <>
                    <p className="font-bold text-[#c9d6f2]">
                      {t.expandNext(t.expandNames[g.expand.level] as string, fmt(expandCost(g) as number))}
                      {g.coins < (expandCost(g) as number) && `・${t.expandNeed(fmt((expandCost(g) as number) - g.coins))}`}
                    </p>
                    <button
                      type="button"
                      aria-label={t.expandBuy(fmt(expandCost(g) as number))}
                      disabled={!expansionUnlocked(g) || g.coins < (expandCost(g) as number)}
                      onClick={doExpand}
                      className="chunky w-full rounded-2xl bg-[#e4572e] px-3.5 py-3 font-black text-white disabled:opacity-50"
                    >
                      {t.expandBuy(fmt(expandCost(g) as number))}
                    </button>
                  </>
                ) : (
                  <p className="font-black text-[#f0b84a]">{t.expandMax}</p>
                )}
                <div className="rounded-2xl bg-[#24365e] px-3.5 py-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black">{t.teaRoom}・{t.waiterTitle}</p>
                  <p className="mt-0.5 text-xs font-bold text-[#a3b3d6]">{t.waiterDesc(g.expand.waiters, g.expand.waiterLv, Math.round(waiterCycleSec(g.expand.waiterLv) * 10) / 10)}</p>
                  {!waiterUnlocked(g) && <p className="mt-0.5 text-xs font-bold text-[#f0b84a]">{t.waiterIdle}</p>}
                  {waiterUnlocked(g) && g.expand.waiters === 0 && <p className="mt-0.5 text-xs font-bold text-[#f0b84a]">{t.needWaiterHint}</p>}
                  {g.expand.waiters > 0 && menuTiersOf(g, "drink").length + menuTiersOf(g, "side").length === 0 && <p className="mt-0.5 text-xs font-bold text-[#f0b84a]">{t.needAddonHint}</p>}
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      aria-label={t.waiterHire(fmt(waiterHireCost(g)))}
                      disabled={!waiterUnlocked(g) || g.expand.waiters >= WAITER_MAX || g.coins < waiterHireCost(g)}
                      onClick={doHireWaiter}
                      className="chunky flex-1 rounded-xl bg-[#2fae9c] px-3 py-2 font-black text-white disabled:opacity-50"
                    >
                      {g.expand.waiters >= WAITER_MAX ? "MAX" : t.waiterHire(fmt(waiterHireCost(g)))}
                    </button>
                    <button
                      type="button"
                      aria-label={t.waiterUpgrade(fmt(waiterUpgradeCost(g)))}
                      disabled={g.expand.waiters <= 0 || g.expand.waiterLv >= WAITER_MAX_LV || g.coins < waiterUpgradeCost(g)}
                      onClick={doUpgradeWaiter}
                      className="chunky flex-1 rounded-xl bg-[#8e6cc8] px-3 py-2 font-black text-white disabled:opacity-50"
                    >
                      {g.expand.waiterLv >= WAITER_MAX_LV ? "MAX" : t.waiterUpgrade(fmt(waiterUpgradeCost(g)))}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {panel === "auto" && (
              <div className="space-y-3 text-sm">
                <p className="font-bold leading-relaxed text-[#c9d6f2]">{t.autoIntro}</p>
                <p className="rounded-2xl bg-[#24365e] px-3.5 py-2.5 text-xs font-bold leading-relaxed text-[#a3b3d6] ring-1 ring-[#33477a]/60">{t.autoMergeRule}</p>
                {!autoUnlocked(g) && (
                  <p className="rounded-2xl bg-[#24365e] px-3.5 py-3 font-black text-[#f0b84a] ring-1 ring-[#33477a]/60">
                    {t.autoLocked(Math.max(0, AUTO_SPAWN_UNLOCK_SERVED - g.served))}
                  </p>
                )}
                {autoAdActive(g) && (
                  <p className="rounded-2xl bg-[#2fae9c]/20 px-3.5 py-2.5 font-black text-[#3ec6a7] ring-1 ring-[#2fae9c]/50">
                    {t.autoAdLeft(Math.floor((g.auto.adUntilTs - Date.now()) / 60000), Math.floor(((g.auto.adUntilTs - Date.now()) / 1000) % 60))}
                  </p>
                )}
                {/* 自動出餐：獨立開關（未開看廣告開啟；已開點一下只暫停出餐、再點恢復） */}
                {(() => {
                  const adOn = autoAdActive(g);
                  const paused = autoSpawnPaused(g);
                  const unlocked = autoSpawnUnlocked(g);
                  const remaining = Math.max(0, AUTO_SPAWN_UNLOCK_SERVED - g.served);
                  const sec = String(autoSpawnInterval());
                  return (
                  <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-2 rounded-2xl bg-[#24365e] px-3.5 py-3 ring-1 ring-[#33477a]/60">
                    <div className="min-w-[7rem] flex-1">
                      <p className="font-black">{t.autoSpawn}{paused ? `・${t.autoAdPaused}` : adOn ? `・${t.autoAdRunning}` : ""}</p>
                      <p className="text-xs font-bold text-[#a3b3d6]">{paused ? t.autoAdPausedSub : adOn ? t.autoSpawnAdOnSub(sec) : unlocked ? t.autoSpawnAdSub(sec) : t.autoLocked(remaining)}</p>
                    </div>
                    {adOn ? (
                    <button
                      type="button"
                      aria-label={`${t.autoSpawn} ${paused ? t.autoAdResumeBtn : t.autoAdPauseBtn}`}
                      aria-pressed={!paused}
                      onClick={() => doToggleAutoPause("spawn")}
                      className={`chunky max-w-full shrink-0 rounded-xl px-3.5 py-2 text-center font-black leading-snug text-white ${paused ? "bg-[#9a7b2d]" : "bg-[#2fae9c]"}`}
                    >
                      {paused ? t.autoAdResumeBtn : t.autoAdPauseBtn}
                    </button>
                    ) : (
                    <button
                      type="button"
                      aria-label={t.autoSpawnAdBtn}
                      disabled={!unlocked || adWaitSec > 0}
                      onClick={doWatchAutoAd}
                      className="chunky max-w-full shrink-0 rounded-xl bg-[#f0b84a] px-3.5 py-2 text-center font-black leading-snug text-[#3a2a05] disabled:opacity-50"
                    >
                      {adWaitSec > 0 ? t.adWaiting(adWaitSec) : unlocked ? t.autoSpawnAdBtn : t.autoLocked(remaining)}
                    </button>
                    )}
                  </div>
                  );
                })()}
                {/* 自動拼盤：獨立開關（未開看廣告開啟；已開點一下只暫停拼盤、再點恢復） */}
                {(() => {
                  const adOn = autoAdActive(g);
                  const paused = autoMergePaused(g);
                  const unlocked = autoSpawnUnlocked(g);
                  const remaining = Math.max(0, AUTO_SPAWN_UNLOCK_SERVED - g.served);
                  const sec = String(autoMergeInterval());
                  return (
                  <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-2 rounded-2xl bg-[#24365e] px-3.5 py-3 ring-1 ring-[#33477a]/60">
                    <div className="min-w-[7rem] flex-1">
                      <p className="font-black">{t.autoMerge}{paused ? `・${t.autoAdPaused}` : adOn ? `・${t.autoAdRunning}` : ""}</p>
                      <p className="text-xs font-bold text-[#a3b3d6]">{paused ? t.autoAdPausedSub : adOn ? t.autoSpawnAdOnSub(sec) : unlocked ? t.autoSpawnAdSub(sec) : t.autoLocked(remaining)}</p>
                    </div>
                    {adOn ? (
                    <button
                      type="button"
                      aria-label={`${t.autoMerge} ${paused ? t.autoAdResumeBtn : t.autoAdPauseBtn}`}
                      aria-pressed={!paused}
                      onClick={() => doToggleAutoPause("merge")}
                      className={`chunky max-w-full shrink-0 rounded-xl px-3.5 py-2 text-center font-black leading-snug text-white ${paused ? "bg-[#9a7b2d]" : "bg-[#2fae9c]"}`}
                    >
                      {paused ? t.autoAdResumeBtn : t.autoAdPauseBtn}
                    </button>
                    ) : (
                    <button
                      type="button"
                      aria-label={t.autoMergeAdBtn}
                      disabled={!unlocked || adWaitSec > 0}
                      onClick={doWatchAutoAd}
                      className="chunky max-w-full shrink-0 rounded-xl bg-[#f0b84a] px-3.5 py-2 text-center font-black leading-snug text-[#3a2a05] disabled:opacity-50"
                    >
                      {adWaitSec > 0 ? t.adWaiting(adWaitSec) : unlocked ? t.autoMergeAdBtn : t.autoLocked(remaining)}
                    </button>
                    )}
                  </div>
                  );
                })()}
                <p className="text-xs font-bold text-[#a3b3d6]">
                  {t.autoAdDaily(Math.max(0, AUTO_AD_DAILY_MAX - (g.auto.adDate === todayKey() ? g.auto.adCount : 0)))}
                </p>
              </div>
            )}

            {panel === "credits" && (
              <div className="space-y-3 text-sm">
                <p className="font-bold leading-relaxed text-[#c9d6f2]">{t.creditsIntro}</p>
                <div className="rounded-2xl bg-[#24365e] px-3.5 py-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black">{t.creditsMusic}</p>
                  <ul className="mt-1.5 space-y-1 font-bold text-[#c9d6f2]">
                    <li>{t.creditsMusicLine}</li>
                  </ul>
                </div>
                <div className="rounded-2xl bg-[#24365e] px-3.5 py-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black">{t.creditsSfx}</p>
                  <ul className="mt-1.5 space-y-1 font-bold text-[#c9d6f2]">
                    <li>{t.creditsSfxLine}</li>
                    <li>{t.creditsFxLine}</li>
                    <li>
                      <a className="text-[#f0b84a] underline" href="https://kenney.nl/assets/particle-pack" target="_blank" rel="noreferrer">
                        kenney.nl
                      </a>{" "}
                      · CC0 1.0
                    </li>
                  </ul>
                </div>
                <p className="text-xs font-bold text-[#a3b3d6]">
                  CC0:{" "}
                  <a className="text-[#f0b84a] underline" href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noreferrer">
                    creativecommons.org/publicdomain/zero/1.0
                  </a>
                </p>
              </div>
            )}

            {panel === "collection" && (
              <div>
                <p className="mb-2 text-sm font-bold leading-relaxed text-[#a3b3d6]">{t.buyIntro}</p>
                <p className="mb-2 rounded-2xl bg-[#24365e] px-3.5 py-2.5 text-xs font-bold leading-relaxed text-[#a3b3d6] ring-1 ring-[#33477a]/60">{t.spawnCostNote}</p>
                <p className="mb-2 rounded-2xl bg-[#24365e] px-3.5 py-2.5 text-sm font-black text-[#f0b84a] ring-1 ring-[#33477a]/60">{t.unlockIntro}</p>
                <div className="grid grid-cols-3 gap-2">
                  {TIERS.map((def, i) => {
                    const tier = i + 1;
                    const count = g.collection[tier] ?? 0;
                    const unlocked = isUnlocked(g, "sushi", tier);
                    const isNextUnlock = nextLockedTier(g, "sushi") === tier;
                    return (
                      <div
                        key={tier}
                        className={`rounded-2xl p-2 text-center [content-visibility:auto] ${unlocked ? "bg-[#2a3c66]" : "bg-[#33477a] opacity-60"}`}
                      >
                        <svg viewBox="-8 -8 16 16" className="mx-auto h-14 w-14" aria-hidden="true">
                          <SushiShape tier={tier} dull={unlocked ? 0 : 0.85} />
                        </svg>
                        <p className="flex min-h-[2.5rem] items-center justify-center text-sm font-black leading-tight [overflow-wrap:anywhere]">
                          {unlocked ? tierName(tier) : t.unknownTier}
                        </p>
                        <p className="text-[11px] font-bold leading-snug text-[#a3b3d6] [overflow-wrap:anywhere]">
                          {t.tierPrice(tier, fmt(sushiPrice(tier)))}
                          {unlocked ? t.madeCount(count) : ""}
                        </p>
                        {unlocked && tier === menuBaseTier(g) ? (
                          <button
                            type="button"
                            aria-label={`${t.buyTitle} ${tierName(tier)} ${fmt(buyCost(tier))}`}
                            onClick={() => doBuyTier(tier)}
                            className="chunky mt-1.5 w-full rounded-lg bg-[#2fae9c] px-1 py-1 text-[11px] font-black text-white"
                          >
                            {t.buyBtn(fmt(buyCost(tier)))}
                          </button>
                        ) : unlocked ? (
                          <p className="mt-1.5 w-full rounded-lg bg-[#24365e] px-1 py-1 text-[11px] font-black leading-snug text-[#a3b3d6]">
                            {t.buyMergeOnly}
                          </p>
                        ) : (
                          <button
                            type="button"
                            aria-label={t.unlockBtn(fmt(unlockCost(g, "sushi", tier)))}
                            disabled={!isNextUnlock || g.coins < unlockCost(g, "sushi", tier)}
                            onClick={() => doUnlock("sushi", tier)}
                            className={`chunky mt-1.5 w-full rounded-lg px-1 py-1 text-[11px] font-black disabled:opacity-50 ${isNextUnlock ? "bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] text-[#4a3419]" : "bg-[#33477a] text-[#a3b3d6]"}`}
                          >
                            {t.unlockBtn(fmt(unlockCost(g, "sushi", tier)))}
                          </button>
                        )}
                        {(g.rep.signature.includes(tier) ||
                          (g.rep.praiseByTier[tier] ?? 0) > 0) && (
                          <p className="mt-0.5 text-[11px] font-black leading-snug text-[#f0b84a]">
                            {g.rep.signature.includes(tier)
                              ? t.signatureBadge
                              : t.signatureProgress(
                                  g.rep.praiseByTier[tier] ?? 0,
                                  signatureNeed(tier),
                                )}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
                {/* 飲料/小菜圖鑑：正式菜品，各 12 級，服務員專送不上軌道（只解鎖/查看） */}
                {([["drink", DRINKS], ["side", SIDES]] as const).map(([kind, defs]) => {
                  const col = dishCollectionOf(g, kind);
                  const got = defs.filter((_, i) => (col[i + 1] ?? 0) > 0).length;
                  return (
                    <div key={kind} className="mt-4">
                      <p className="mb-2 text-sm font-black text-[#f0b84a]">
                        {kind === "drink" ? t.drinkDexTitle(got) : t.sideDexTitle(got)}
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {defs.map((def, i) => {
                          const lv = i + 1;
                          const count = col[lv] ?? 0;
                          const unlocked = isUnlocked(g, kind, lv);
                          const isNextUnlock = nextLockedTier(g, kind) === lv;
                          return (
                            <div
                              key={lv}
                              className={`rounded-2xl p-2 text-center [content-visibility:auto] ${unlocked ? "bg-[#2a3c66]" : "bg-[#33477a] opacity-60"}`}
                            >
                              <svg viewBox="-8 -8 16 16" className="mx-auto h-14 w-14" aria-hidden="true">
                                <DishShape kind={kind} lv={lv} dull={unlocked ? 0 : 0.85} />
                              </svg>
                              <p className="flex min-h-[2.5rem] items-center justify-center text-sm font-black leading-tight [overflow-wrap:anywhere]">
                                {unlocked ? lt(def.names) : t.unknownTier}
                              </p>
                              <p className="text-[11px] font-bold leading-snug text-[#a3b3d6] [overflow-wrap:anywhere]">
                                {t.dishPrice(lv, fmt(dishPrice(g, kind, lv)))}
                                {unlocked ? t.dishMade(count) : ""}
                              </p>
                              {unlocked ? (
                                <p className="mt-1.5 w-full rounded-lg bg-[#24365e] px-1 py-1 text-[11px] font-black leading-snug text-[#a3b3d6]">
                                  {t.dishWaiterOnly}
                                </p>
                              ) : (
                                <button
                                  type="button"
                                  aria-label={t.unlockBtn(fmt(unlockCost(g, kind, lv)))}
                                  disabled={!isNextUnlock || g.coins < unlockCost(g, kind, lv)}
                                  onClick={() => doUnlock(kind, lv)}
                                  className={`chunky mt-1.5 w-full rounded-lg px-1 py-1 text-[11px] font-black disabled:opacity-50 ${isNextUnlock ? "bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] text-[#4a3419]" : "bg-[#33477a] text-[#a3b3d6]"}`}
                                >
                                  {t.unlockBtn(fmt(unlockCost(g, kind, lv)))}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                <div className="mt-3 space-y-1.5">
                  {SETS.map((set, setIdx) => {
                    const done = set.tiers.every((tier) => (g.collection[tier] ?? 0) > 0);
                    return (
                      <p key={setIdx} className="flex justify-between gap-2 rounded-xl bg-[#24365e] px-3 py-2 text-sm font-bold">
                        <span>
                          {setName(setIdx)}（{set.tiers.map((tier) => tierName(tier)).join("、")}）
                        </span>
                        <span className={`shrink-0 ${done ? "text-[#3ec6a7]" : "text-[#a3b3d6]"}`}>
                          {t.setBonus(Math.round(set.bonus * 100), done)}
                        </span>
                      </p>
                    );
                  })}
                </div>
              </div>
            )}

            {panel === "branch" && (
              <div className="space-y-2">
                <p className="text-sm font-bold leading-relaxed text-[#a3b3d6]">{t.branchDesc}</p>
                <p className="rounded-2xl bg-[#24365e] px-3.5 py-2.5 font-black text-[#f0b84a] ring-1 ring-[#33477a]/60">
                  {`Lv.${shopLevel(g)} · ${t.expandStage(g.expand.level)} · ${repLevelName(repLevel(g))}`}
                </p>
                <div className="rounded-2xl bg-[#24365e] px-3 py-2.5 ring-1 ring-[#f0b84a]/50">
                  <p className="font-black text-[#f0b84a]">
                    {t.prestigeStars(g.prestige)} · {t.income(globalMult(g).toFixed(2))}
                  </p>
                  <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#a3b3d6]">
                    {t.prestigeResetList}
                    <br />
                    {t.prestigeKeepList} · {t.switchNote}
                  </p>
                </div>
                {BRANCHES.map((b, idx) => {
                  const state =
                    idx === g.branch ? "current"
                    : idx <= g.maxBranch ? "switch"
                    : idx === g.maxBranch + 1 ? "buy"
                    : "locked";
                  const armed = state === "buy" && prestigeArmed === idx;
                  return (
                    <div key={idx} className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60">
                      <svg viewBox="0 0 100 100" className="h-16 w-16 shrink-0" aria-hidden="true">
                        <path d={BELTS[b.shape].path} fill="#182544" stroke="#8a5a3b" strokeWidth="9" strokeLinejoin="round" />
                        <path d={BELTS[b.shape].path} fill="none" stroke="#232f4d" strokeWidth="6" strokeLinejoin="round" />
                      </svg>
                      <div className="min-w-[7.5rem] flex-1">
                        <p className="font-black">{branchName(idx)}</p>
                        <p className="text-xs font-bold leading-snug text-[#a3b3d6]">{branchTrait(idx)}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={
                          state === "current" ? t.branchAriaCurrent(branchName(idx))
                          : state === "switch" ? t.branchAriaSwitch(branchName(idx))
                          : state === "buy"
                            ? armed
                              ? `${t.prestigeConfirmShort}：${branchName(idx)}`
                              : t.branchAriaBuy(branchName(idx), fmt(b.cost))
                          : t.branchAriaLocked(branchName(idx))
                        }
                        disabled={state === "current" || state === "locked"}
                        onClick={() => doBranch(idx)}
                        className={`chunky relative max-w-full shrink-0 rounded-full px-3.5 py-2 text-center text-sm font-black leading-snug ${
                          state === "current" ? "bg-[#2bb3a3] text-white"
                          : state === "locked" ? "bg-[#33477a] text-[#a3b3d6]"
                          : armed ? "bg-[#e4572e] text-white"
                          : "bg-[#f0b84a] text-[#4a3419]"
                        } ${armed ? "w-full" : ""} ${state === "buy" && rec.action === "branch" ? "rec-glow" : ""}`}
                      >
                        {state === "buy" && rec.action === "branch" && <RecBadge />}
                        {state === "current" ? t.current
                          : state === "switch" ? t.switchTo
                          : state === "buy"
                            ? armed
                              ? t.prestigeConfirmShort
                              : t.openShop(fmt(b.cost))
                          : t.locked}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {panel === "branch" && !nextBranch && (
              <div className="mt-2 rounded-2xl bg-gradient-to-b from-[#3a2a5e] to-[#2a1f4d] p-3 ring-1 ring-[#8e6cc8]/70">
                <p className="font-black">{t.prestigeAgain}</p>
                <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#c9b8ec]">
                  {t.prestigeAgainDesc(fmt(prestigeAgainCost(g)))}
                </p>
                <button
                  type="button"
                  aria-label={t.prestigeAgain}
                  onClick={doPrestigeAgain}
                  className={`chunky mt-2 w-full rounded-full py-2.5 font-black text-white ${
                    prestigeArmed === -1 ? "bg-[#e4572e]" : "bg-gradient-to-b from-[#a987dd] to-[#8e6cc8]"
                  }`}
                >
                  {prestigeArmed === -1
                    ? t.prestigeConfirmShort
                    : `${t.prestigeAgain} · ${fmt(prestigeAgainCost(g))}`}
                </button>
              </div>
            )}

            {panel === "income" && (() => {
              const board = readIncomeBoard();
              const hideRank = !!g.settings.hideRank;
              const rows = [
                ...board.records.map((r) => ({ ...r, current: false })),
                ...(hideRank
                  ? []
                  : [
                      {
                        name: g.shopName.trim(),
                        income: currentRunIncome(g),
                        stage: g.stage.level,
                        date: todayKey(),
                        current: true,
                      },
                    ]),
              ]
                .sort((a, b) => b.income - a.income || Number(b.current) - Number(a.current))
                .slice(0, 20);
              return (
                <div className="space-y-2">
                  <div className="rounded-2xl bg-gradient-to-b from-[#3a2a5e] to-[#2a1f4d] px-3.5 py-3 ring-1 ring-[#8e6cc8]/70">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-black">{t.incomeWeekTitle}</span>
                      <span className="text-xl font-black text-[#f0b84a]">{hideRank ? "—" : fmt(currentWeekIncome(g))}</span>
                    </div>
                    <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#c9b8ec]">{hideRank ? t.hideRankNote : t.incomeWeekNote}</p>
                    <div className="mt-2.5 flex items-center gap-3">
                      <span className="min-w-0 flex-1">
                        <span className="block font-black leading-tight">{t.hideRank}</span>
                        <span className="block text-xs font-bold text-[#c9b8ec]">{t.hideRankDesc}</span>
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={hideRank}
                        aria-label={t.hideRank}
                        onClick={() => doSetHideRank(!hideRank)}
                        className={`chunky relative h-7 w-14 shrink-0 rounded-full ring-1 transition-colors ${
                          hideRank
                            ? "bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] ring-[#3ec6a7]/60"
                            : "bg-[#16213a] ring-[#33477a]"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#fdf6e3] text-[9px] font-black text-[#4a3419] shadow transition-all ${
                            hideRank ? "left-[26px]" : "left-0.5"
                          }`}
                        >
                          {hideRank ? t.soundOn : t.soundOff}
                        </span>
                      </button>
                    </div>
                  </div>
                  <p className="pt-1 font-black">{t.incomeHistoryTitle}</p>
                  <p className="rounded-2xl bg-[#24365e] px-3.5 py-2.5 text-sm font-bold leading-relaxed text-[#a3b3d6] ring-1 ring-[#33477a]/60">
                    {t.incomeBoardIntro}
                  </p>
                  {board.records.length === 0 && (
                    <p className="rounded-2xl bg-[#24365e] px-3.5 py-3 text-sm font-bold leading-relaxed text-[#a3b3d6] ring-1 ring-[#33477a]/60">
                      {t.incomeBoardEmpty}
                    </p>
                  )}
                  {rows.map((r, i) => (
                    <div
                      key={`${r.current ? "cur" : "rec"}-${r.date}-${r.income}-${i}`}
                      className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 ring-1 ${
                        r.current
                          ? "bg-gradient-to-b from-[#3a2a5e] to-[#2a1f4d] ring-[#8e6cc8]/70"
                          : "bg-[#24365e] ring-[#33477a]/60"
                      }`}
                    >
                      <span className="w-8 shrink-0 text-center font-black text-[#f0b84a]">#{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-black leading-tight">
                          {r.name || t.shop}
                          {r.current && (
                            <span className="ml-1.5 rounded-full bg-[#8e6cc8] px-1.5 py-px align-middle text-[10px] font-black text-white">
                              {t.incomeBoardCurrent}
                            </span>
                          )}
                        </span>
                        <span className="block text-xs font-bold text-[#a3b3d6]">
                          {t.stageLevel(r.stage)}・{r.date}
                        </span>
                      </span>
                      <span className="shrink-0 font-black text-[#f0b84a]">{fmt(r.income)}</span>
                    </div>
                  ))}
                </div>
              );
            })()}

            {panel === "tasks" && (
              <div className="mb-2 space-y-2">
                {claimableTotal > 0 && (
                  <button type="button" aria-label={t.claimAll(claimableTotal)} onClick={doClaimAll} className="chunky rec-glow w-full rounded-2xl bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] px-3.5 py-3 text-left font-black text-[#4a3419]">
                    {t.claimAll(claimableTotal)}
                  </button>
                )}
                <div className="rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black">{t.guideTitle}</p>
                  {guideTask ? (
                    <p className="text-sm font-bold text-[#a3b3d6]">
                      {guideTask.label()}・{guideProgress(g, guideTask)[0]}/{guideProgress(g, guideTask)[1]}・{t.guideReward(fmt(guideRewardCoins(g, guideTask)))}
                    </p>
                  ) : (
                    <p className="text-sm font-bold text-[#a3b3d6]">{t.guideDoneAll}</p>
                  )}
                  {guideReady && (
                    <button type="button" onClick={doClaimGuide} className="chunky mt-2 rounded-full bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] px-3 py-1.5 text-sm font-black text-[#4a3419]">
                      {t.guideClaim(fmt(guideRewardCoins(g, guideTask as NonNullable<typeof guideTask>)))}
                    </button>
                  )}
                </div>
                <div className="rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black">{t.stageLevel(g.stage.level)}・{stageTier(g)} {tierName(stageTier(g))}</p>
                  <p className="text-sm font-bold text-[#a3b3d6]">
                    {(() => { const goal = stageGoal(g); const label = goal.kind === 1 ? t.stageGoalServe(goal.need) : goal.kind === 2 ? t.stageGoalEarn(fmt(goal.need)) : goal.kind === 3 ? t.stageGoalAddon(goal.need) : goal.kind === 4 ? t.stageGoalFive(goal.need) : t.stageGoalMerge(goal.need, Math.min(99, stageTier(g) + 1)); return `${label}・${fmt(Math.min(goal.have, goal.need))}/${fmt(goal.need)}・${t.guideReward(fmt(stageRewardCoins(g)))}`; })()}
                  </p>
                </div>
                <p className="pt-1 font-black">{t.dailyTitle}</p>
              </div>
            )}

            {(panel === "daily" || panel === "tasks") && (
              <div className="space-y-2">
                <p className="text-sm font-bold text-[#a3b3d6]">{t.dailyIntro}</p>
                {g.rush && (
                  <button
                    type="button"
                    aria-label={t.rushAria(tierName(g.rush.tier))}
                    onClick={() => {
                      setPathOrder({ tier: (g.rush as { tier: number }).tier, customerId: -1 });
                      setPanel("path");
                    }}
                    className="chunky w-full rounded-2xl bg-gradient-to-b from-[#ff7a4d] to-[#e4572e] p-3 text-left text-white"
                  >
                    <span className="block font-black">{t.rushTitle(tierName(g.rush.tier))}</span>
                    <span className="block text-xs font-bold text-white/90">
                      {t.rushDesc(Math.max(0, Math.ceil(g.rush.until - g.time)), fmt(g.rush.reward))}
                    </span>
                  </button>
                )}
                {todaysTasks.map((task) => {
                  const cur = dailyProgress(g, task);
                  const done = cur >= task.target;
                  const claimed = g.daily.claimed.includes(task.id);
                  return (
                    <div
                      key={task.id}
                      className={`flex flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-2xl p-3 ring-1 ${
                        done && !claimed
                          ? "bg-gradient-to-b from-[#f7efdc] to-[#f3e3bc] text-[#4a3419] ring-[#f0b84a]"
                          : "bg-[#24365e] ring-[#33477a]/60"
                      } ${claimed ? "opacity-70" : ""}`}
                    >
                      <div className="min-w-[8rem] flex-1">
                        <p className="font-black leading-tight">
                          {lt(task.names).replace("{n}", fmt(task.target))}
                        </p>
                        <p className={`text-xs font-bold ${done && !claimed ? "text-[#8a6d3b]" : "text-[#a3b3d6]"}`}>
                          {t.dailyReward(fmt(dailyReward(g, task)))}・{fmt(Math.min(cur, task.target))} / {fmt(task.target)}
                        </p>
                        <div className={`mt-1.5 h-2 overflow-hidden rounded-full ${done && !claimed ? "bg-[#e3d3a8]" : "bg-[#16213a]"}`}>
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#2fae9c] to-[#3ec6a7]"
                            style={{ width: `${Math.min(100, (cur / task.target) * 100)}%` }}
                          />
                        </div>
                      </div>
                      {claimed ? (
                        <span className="max-w-full shrink-0 rounded-full bg-[#2bb3a3]/20 px-3 py-1.5 text-center text-sm font-black leading-snug text-[#3ec6a7]">
                          {t.dailyClaimed}
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label={`${lt(task.names).replace("{n}", fmt(task.target))} ${t.dailyReward(fmt(dailyReward(g, task)))}`}
                          disabled={!done}
                          onClick={() => doClaimDaily(task)}
                          className={`chunky max-w-full shrink-0 rounded-full px-3 py-1.5 text-center text-sm font-black leading-snug ${
                            done ? "bg-[#e4572e] text-white" : "bg-[#33477a] text-[#a3b3d6]"
                          }`}
                        >
                          {done ? `${t.dailyClaim} ${fmt(dailyReward(g, task))}` : fmt(dailyReward(g, task))}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {panel === "guests" && (
              <div className="space-y-2">
                <p className="text-sm font-bold text-[#a3b3d6]">{t.guestIntro}</p>
                {GUESTS.map((guest) => {
                  const visits = g.guests[guest.id] ?? 0;
                  const met = visits > 0;
                  return (
                    <div
                      key={guest.id}
                      className={`flex items-start gap-3 rounded-2xl p-3 ring-1 ring-[#33477a]/60 ${
                        met ? "bg-[#24365e]" : "bg-[#24365e] opacity-60"
                      }`}
                    >
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-black text-white"
                        style={{ background: met ? guest.color : "#33477a" }}
                        aria-hidden="true"
                      >
                        {met ? lt(guest.names).slice(0, 1) : "?"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-black leading-tight">
                          {met ? lt(guest.names) : t.guestLocked}
                          <span className="ml-2 text-[11px] font-bold text-[#f0b84a]">
                            {guest.kind === "critic" ? t.whoCritic : t.whoRegular}
                          </span>
                        </p>
                        {met ? (
                          <>
                            <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#a3b3d6]">
                              {lt(guest.stories)}
                            </p>
                            <p className="mt-1 text-[11px] font-black text-[#3ec6a7]">
                              {t.guestFavorite(tierName(guest.favorite))}・{t.guestVisits(visits)}
                            </p>
                            {(() => {
                              const mem = regularMemory(g, guest.id);
                              return (
                                <>
                                  <div className="mt-1.5 flex items-center gap-2">
                                    <span className="shrink-0 text-[11px] font-black text-[#f28bb4]">
                                      {t.chatAffinity(mem.affinity)}
                                    </span>
                                    <span className="h-1.5 min-w-10 flex-1 overflow-hidden rounded-full bg-[#16213a]">
                                      <span
                                        className="block h-full rounded-full bg-gradient-to-r from-[#f28bb4] to-[#e4572e]"
                                        style={{ width: `${mem.affinity}%` }}
                                      />
                                    </span>
                                  </div>
                                  {(mem.lastTier > 0 || mem.recommendedTier > 0) && (
                                    <p className="mt-1 text-[11px] font-bold text-[#a3b3d6]">
                                      {mem.lastTier > 0 && t.chatLastAte(tierName(mem.lastTier))}
                                      {mem.lastTier > 0 && mem.recommendedTier > 0 && "・"}
                                      {mem.recommendedTier > 0 &&
                                        t.chatRecommended(tierName(mem.recommendedTier))}
                                    </p>
                                  )}
                                  <button
                                    type="button"
                                    aria-label={t.chatTitle(lt(guest.names))}
                                    onClick={() => openChat(guest)}
                                    className="chunky mt-2 rounded-full bg-gradient-to-b from-[#ff7a4d] to-[#e4572e] px-4 py-1.5 text-[13px] font-black text-white"
                                  >
                                    {t.chatBtn}
                                  </button>
                                </>
                              );
                            })()}
                          </>
                        ) : (
                          <p className="mt-0.5 text-xs font-bold text-[#a3b3d6]">
                            {t.guestFavorite(tierName(guest.favorite))}・{t.chatLocked}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {panel === "event" && (
              <div className="space-y-3">
                <div
                  className="rounded-3xl p-4 ring-1 ring-white/20"
                  style={{ background: `linear-gradient(135deg, ${currentEvent().color}, #1e2c4d 130%)` }}
                >
                  <p className="text-xl font-black text-white">{t.eventNow(eventName())}</p>
                  <p className="mt-1 text-sm font-bold leading-relaxed text-white/90">
                    {lt(currentEvent().descs)}
                  </p>
                  <p className="mt-3 inline-block rounded-full bg-black/30 px-3 py-1 text-sm font-black tabular-nums text-[#ffd97a]">
                    {t.eventTokens(g.tokens)}
                  </p>
                </div>
                <p className="text-sm font-bold leading-relaxed text-[#a3b3d6]">{t.eventEndsNote}</p>
                <div className="grid grid-cols-2 gap-2">
                  {EVENTS.map((ev) => (
                    <div
                      key={ev.id}
                      className={`rounded-2xl px-3 py-2 ring-1 ${
                        ev.id === currentEvent().id
                          ? "bg-gradient-to-b from-[#f7efdc] to-[#f3e3bc] text-[#4a3419] ring-[#f0b84a]"
                          : "bg-[#24365e] ring-[#33477a]/60"
                      }`}
                    >
                      <span
                        className="mb-1 block h-2.5 w-2.5 rounded-full"
                        style={{ background: ev.color }}
                        aria-hidden="true"
                      />
                      <p className="text-sm font-black leading-tight">{lt(ev.names)}</p>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  aria-label={t.eventGoShop}
                  onClick={() => setPanel("shop")}
                  className="chunky w-full rounded-full bg-[#e4572e] py-2.5 font-black text-white"
                >
                  {t.eventGoShop}
                </button>
              </div>
            )}

            {panel === "shop" && (
              <div className="space-y-3">
                <p className="text-sm font-bold leading-relaxed text-[#a3b3d6]">{t.shopIntro}</p>
                <div className="rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black">
                    {t.shopNameTitle} · <span className="text-[#f0b84a]">{shopDisplayName}</span>
                  </p>
                  <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#a3b3d6]">{t.shopNameDesc}</p>
                  <form
                    className="mt-2 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      doRenameShop(String(fd.get("shopName") ?? ""));
                    }}
                  >
                    <input
                      name="shopName"
                      key={g.shopName}
                      defaultValue={g.shopName}
                      maxLength={12}
                      placeholder={t.shopNamePlaceholder}
                      aria-label={t.shopNameTitle}
                      className="min-w-0 flex-1 select-text rounded-full bg-[#16213a] px-3.5 py-2 text-sm font-bold text-[#f2ead9] ring-1 ring-[#33477a] placeholder:text-[#7d90ba] focus:outline-none focus:ring-[#f0b84a]"
                    />
                    <button
                      type="button"
                      aria-label={t.shopNameRandom}
                      title={t.shopNameRandom}
                      onClick={() => doRenameShop(randomShopName(shopDisplayName))}
                      className="chunky flex shrink-0 items-center justify-center rounded-full bg-[#2a3c66] px-3 py-2 text-[#f0b84a] ring-1 ring-[#33477a]"
                    >
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <rect x="3" y="3" width="18" height="18" rx="4" />
                        <circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
                        <circle cx="15.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
                        <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
                        <circle cx="8.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
                        <circle cx="15.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
                      </svg>
                    </button>
                    <button
                      type="submit"
                      aria-label={t.shopNameSave}
                      className="chunky shrink-0 rounded-full bg-[#f0b84a] px-3.5 py-2 text-sm font-black text-[#4a3419]"
                    >
                      {t.shopNameSave}
                    </button>
                  </form>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-2xl bg-gradient-to-b from-[#f7efdc] to-[#f3e3bc] p-3 text-[#4a3419] ring-1 ring-[#f0b84a]">
                  <div className="min-w-[8rem] flex-1">
                    <p className="font-black leading-tight">{t.giftTitle}</p>
                    <p className="text-xs font-bold text-[#8a6d3b]">{t.giftDesc(fmt(giftAmount(g)))}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={t.giftTitle}
                    disabled={g.giftDate === todayKey()}
                    onClick={doClaimGift}
                    className={`chunky max-w-full shrink-0 rounded-full px-3.5 py-2 text-center text-sm font-black leading-snug ${
                      g.giftDate === todayKey() ? "bg-[#d9c48f] text-[#8a6d3b]" : "bg-[#e4572e] text-white"
                    }`}
                  >
                    {g.giftDate === todayKey() ? t.giftClaimedToday : t.giftClaim}
                  </button>
                </div>
                <div className="rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black">
                    {t.boostTitle} · {t.tickets(g.boostTickets)}
                    {boostLeftMin > 0 && (
                      <span className="ml-2 text-xs font-black text-[#c9a7eb]">{t.boostActive(boostLeftMin)}</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#a3b3d6]">{t.boostDesc}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-label={t.boostUse(g.boostTickets)}
                      disabled={g.boostTickets <= 0}
                      onClick={doUseBoost}
                      className={`chunky rounded-full py-2 text-sm font-black text-white ${
                        g.boostTickets > 0 ? "bg-gradient-to-b from-[#a987dd] to-[#8e6cc8]" : "bg-[#33477a] opacity-60"
                      }`}
                    >
                      {t.boostUse(g.boostTickets)}
                    </button>
                    <button
                      type="button"
                      aria-label={t.boostBuy(25)}
                      disabled={g.tokens < 25}
                      onClick={doBuyBoost}
                      className={`chunky rounded-full py-2 text-sm font-black ${
                        g.tokens >= 25 ? "bg-[#f0b84a] text-[#4a3419]" : "bg-[#33477a] text-[#a3b3d6] opacity-60"
                      }`}
                    >
                      {t.boostBuy(25)}
                    </button>
                  </div>
                </div>
                <p className="text-sm font-black">{t.packTitle}</p>
                <p className="text-[11px] font-bold leading-relaxed text-[#a3b3d6]">{t.simNote}</p>
                {!g.starterClaimed && (
                  <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-2xl bg-gradient-to-b from-[#ffe9c9] to-[#f7d9a8] p-3 text-[#4a3419] ring-1 ring-[#f0b84a]">
                    <div className="min-w-[8rem] flex-1">
                      <p className="font-black leading-tight">{t.starterPack}</p>
                      <p className="text-xs font-bold text-[#8a6d3b]">{t.starterDesc(fmt(giftAmount(g) * 4))}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={t.starterClaim}
                      onClick={doClaimStarter}
                      className="chunky max-w-full shrink-0 rounded-full bg-[#e4572e] px-3.5 py-2 text-center text-sm font-black leading-snug text-white"
                    >
                      {t.giftClaim}
                    </button>
                  </div>
                )}
                <div className="rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black">
                    {t.monthCard}
                    {Date.now() < g.monthCardUntilTs && (
                      <span className="ml-2 text-xs font-black text-[#3ec6a7]">
                        {t.monthActive(Math.max(1, Math.ceil((g.monthCardUntilTs - Date.now()) / 86400000)))}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#a3b3d6]">{t.monthDesc}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-label={t.monthBuy(60)}
                      disabled={g.tokens < 60}
                      onClick={doBuyMonthCard}
                      className={`chunky rounded-full py-2 text-sm font-black ${
                        g.tokens >= 60 ? "bg-[#f0b84a] text-[#4a3419]" : "bg-[#33477a] text-[#a3b3d6] opacity-60"
                      }`}
                    >
                      {t.monthBuy(60)}
                    </button>
                    <button
                      type="button"
                      aria-label={t.monthClaimDaily(fmt(giftAmount(g)))}
                      disabled={Date.now() >= g.monthCardUntilTs || g.monthClaimedDate === todayKey()}
                      onClick={doClaimMonthCard}
                      className={`chunky rounded-full py-2 text-sm font-black text-white ${
                        Date.now() < g.monthCardUntilTs && g.monthClaimedDate !== todayKey()
                          ? "bg-[#2fae9c]"
                          : "bg-[#33477a] opacity-60"
                      }`}
                    >
                      {g.monthClaimedDate === todayKey() && Date.now() < g.monthCardUntilTs
                        ? t.monthClaimedToday
                        : t.monthClaimDaily(fmt(giftAmount(g)))}
                    </button>
                  </div>
                </div>
                <div className="rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60">
                  <p className="font-black">{t.adTitle}</p>
                  <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#a3b3d6]">
                    {t.adDesc(fmt(adReward(g)))}
                  </p>
                  <button
                    type="button"
                    aria-label={t.adWatch}
                    disabled={adWaitSec > 0 || Date.now() < g.adCooldownUntilTs}
                    onClick={doWatchAd}
                    className={`chunky mt-2 w-full rounded-full py-2 text-sm font-black text-white ${
                      adWaitSec > 0 || Date.now() < g.adCooldownUntilTs
                        ? "bg-[#33477a] opacity-70"
                        : "bg-gradient-to-b from-[#ff7a4d] to-[#e4572e]"
                    }`}
                  >
                    {adWaitSec > 0
                      ? t.adWaiting(adWaitSec)
                      : Date.now() < g.adCooldownUntilTs
                        ? t.adCooldown(Math.max(1, Math.ceil((g.adCooldownUntilTs - Date.now()) / 60000)))
                        : t.adWatch}
                  </button>
                  <p className="mt-3 font-black">{t.adFreeTitle}</p>
                  <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#a3b3d6]">{t.adFreeDesc}</p>
                  <button
                    type="button"
                    aria-label={g.adFree ? t.adFreeOwned : t.adFreeBuy(fmt(adFreePrice(g)))}
                    disabled={g.adFree}
                    onClick={doBuyAdFree}
                    className={`chunky mt-2 w-full rounded-full py-2 text-sm font-black ${
                      g.adFree ? "bg-[#2bb3a3] text-white" : "bg-[#f0b84a] text-[#4a3419]"
                    }`}
                  >
                    {g.adFree ? t.adFreeOwned : t.adFreeBuy(fmt(adFreePrice(g)))}
                  </button>
                </div>
                <p className="text-sm font-black">
                  {t.cosmeticTitle} · {t.eventTokens(g.tokens)}
                </p>
                {(
                  [
                    ["boss", t.slotBoss],
                    ["sushi", t.slotSushi],
                    ["guest", t.slotGuest],
                    ["cat", t.slotCat],
                    ["decor", t.slotDecor],
                  ] as [string, string][]
                ).map(([slot, label]) => (
                  <div key={slot}>
                    <p className="mb-1.5 mt-1 text-[13px] font-black text-[#f0b84a]">{label}</p>
                    <div className="grid grid-cols-2 gap-2">
                      {COSMETICS.filter((c) =>
                        slot === "decor"
                          ? c.slot === "lantern" || c.slot === "plate" || c.slot === "belt"
                          : c.slot === slot,
                      ).map((c) => renderCosmeticCard(c))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {panel === "gateType" && (
              <div className="space-y-2">
                <p className="text-sm font-bold leading-relaxed text-[#a3b3d6]">
                  {t.gateTypeDesc}
                  {branch.shape === "fig8" && t.fig8Note}
                </p>
                {GATE_TYPES.map((type) => {
                  const def = GATE_DEFS[type];
                  return (
                    <button
                      key={type}
                      type="button"
                      aria-label={t.chooseGateAria(rec.action === "gate" && rec.gateType === type ? t.recPrefix : "", gateName(type), fmt(gateCost(g, type)))}
                      onClick={() => chooseGateType(type)}
                      className={`chunky relative flex w-full items-center gap-3 rounded-2xl bg-[#24365e] p-3 text-left ${
                        rec.action === "gate" && rec.gateType === type ? "rec-glow" : ""
                      }`}
                    >
                      {rec.action === "gate" && rec.gateType === type && <RecBadge />}
                      <img
                        src={GATE_IMAGES[type]}
                        alt=""
                        draggable={false}
                        style={{ borderColor: def.dark }}
                        className="h-12 w-12 shrink-0 rounded-full border-[3px] object-cover"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-black">{gateName(type)} <span className="text-xs text-[#ffd97a]">Lv.1</span></span>
                        <span className="block text-xs font-bold leading-snug text-[#a3b3d6]">{gateDesc(type, 1)}</span>
                        <span className="block text-[11px] font-bold leading-snug text-[#7e90b8]">{t.gateNext(2)}：{gateDesc(type, 2)}</span>
                      </span>
                      <span className="rounded-sm bg-[#f0b84a] px-3 py-1 font-black tabular-nums text-[#4a3419]">
                        {fmt(gateCost(g, type))}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {panel === "gateDetail" && selectedGate && (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <img
                    src={GATE_IMAGES[selectedGate.type]}
                    alt=""
                    draggable={false}
                    style={{ borderColor: GATE_DEFS[selectedGate.type].dark }}
                    className="h-14 w-14 shrink-0 rounded-full border-[3px] object-cover"
                  />
                  <div className="min-w-0 text-sm font-bold leading-relaxed">
                    <p className="text-[#e8eefc]">
                      <span className="text-[#ffd97a]">{t.gateNow(selectedGate.level)}：</span>
                      {gateDesc(selectedGate.type, selectedGate.level)}
                      {(slots[selectedGate.slot] as Slot).center && t.centerNote}
                    </p>
                    {selectedGate.level < GATE_MAX_LV ? (
                      <p className="mt-1 text-xs text-[#a3b3d6]">
                        {t.gateNext(selectedGate.level + 1)}：{gateDesc(selectedGate.type, selectedGate.level + 1)}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs font-black text-[#ffd97a]">{t.gateMaxed}</p>
                    )}
                  </div>
                </div>
                {selectedGate.level < GATE_MAX_LV ? (
                  <button
                    type="button"
                    aria-label={t.upgradeGateAria(selectedGate.level + 1, fmt(upgradeCost(g, selectedGate)))}
                    onClick={() => doUpgradeGate(selectedGate)}
                    className="chunky w-full rounded-lg bg-[#f0b84a] py-2.5 font-black text-[#4a3419]"
                  >
                    {t.upgradeGateBtn(selectedGate.level, fmt(upgradeCost(g, selectedGate)))}
                  </button>
                ) : (
                  <p className="w-full rounded-lg bg-[#33477a] py-2.5 text-center font-black text-[#ffd97a]">
                    Lv.{GATE_MAX_LV}・{t.gateMaxed}
                  </p>
                )}
                <p className="text-sm font-black">{t.convertTitle(fmt(convertCost(g, selectedGate)))}</p>
                <div className="grid grid-cols-3 gap-2">
                  {GATE_TYPES.filter((gt) => gt !== selectedGate.type).map((type) => (
                    <button
                      key={type}
                      type="button"
                      aria-label={t.convertAria(gateName(type))}
                      onClick={() => doConvertGate(selectedGate, type)}
                      className="chunky flex flex-col items-center gap-1 rounded-lg py-2 font-black text-white"
                      style={{
                        background: `linear-gradient(180deg, ${GATE_DEFS[type].light}, ${GATE_DEFS[type].color} 55%, ${GATE_DEFS[type].dark})`,
                      }}
                    >
                      <img
                        src={GATE_IMAGES[type]}
                        alt=""
                        draggable={false}
                        className="h-10 w-10 rounded-full border-2 border-white/60 object-cover"
                      />
                      <span className="text-sm leading-tight">{gateName(type)} Lv.{selectedGate.level}</span>
                      <span className="px-1 text-[10px] font-bold leading-snug text-white/85">{gateDesc(type, selectedGate.level)}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  aria-label={t.removeGateBtn}
                  onClick={() => doRemoveGate(selectedGate)}
                  className="w-full rounded-full bg-[#33477a] py-2 text-sm font-bold text-[#a3b3d6]"
                >
                  {t.removeGateBtn}
                </button>
              </div>
            )}

            {panel === "help" && (
              <div className="space-y-2 text-sm font-bold leading-relaxed">
                <p className="rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#f0b84a]/40">{t.helpIntro}</p>
                {lang === "zh-TW" && (
                  <nav className="flex flex-wrap justify-around gap-2 text-[#ffd97a] underline">
                    <a target="_blank" rel="noopener" href="/guide.html">新手攻略</a>
                    <a target="_blank" rel="noopener" href="/faq.html">常見問題</a>
                    <a target="_blank" rel="noopener" href="/updates.html">更新日誌</a>
                  </nav>
                )}
                {t.helpSections.map(([title, body], i) => (
                  <section key={i} className="rounded-2xl bg-[#24365e]/70 p-3 ring-1 ring-[#33477a]/60">
                    <h3 className="flex items-center gap-2 text-[15px] font-black leading-snug text-[#ffd97a]">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e4572e] text-[11px] font-black text-white">
                        {i + 1}
                      </span>
                      {title}
                    </h3>
                    <p className="mt-1.5 text-sm font-bold leading-relaxed text-[#e8eefc]">{body}</p>
                  </section>
                ))}
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="rounded-2xl bg-[#24365e] p-2">
                    <p className="text-lg font-black">{g.served}</p>
                    <p className="text-[11px] leading-snug text-[#a3b3d6]">{t.statServed}</p>
                  </div>
                  <div className="rounded-2xl bg-[#24365e] p-2">
                    <p className="text-lg font-black">x{g.bestCombo}</p>
                    <p className="text-[11px] leading-snug text-[#a3b3d6]">{t.statCombo}</p>
                  </div>
                  <div className="rounded-2xl bg-[#24365e] p-2">
                    <p className="text-lg font-black">{fmt(g.totalEarned)}</p>
                    <p className="text-[11px] leading-snug text-[#a3b3d6]">{t.statEarned}</p>
                  </div>
                  <div className="rounded-2xl bg-[#24365e] p-2">
                    <p className="text-lg font-black">★{g.prestige}</p>
                    <p className="text-[11px] leading-snug text-[#a3b3d6]">{t.statPrestige}</p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={t.langBtn}
                  onClick={() => setPanel("language")}
                  className="chunky w-full rounded-full bg-[#24365e] py-2 text-sm font-bold ring-1 ring-[#f0b84a]/50"
                >
                  {t.langBtn}：{(LANGS.find((l) => l.id === lang) as (typeof LANGS)[number]).label}
                </button>
                <button
                  type="button"
                  aria-label={t.helpClose}
                  onClick={() => setPanel("none")}
                  className="chunky w-full rounded-full bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] py-2.5 text-sm font-black text-[#4a3419]"
                >
                  {t.helpClose}
                </button>
                <button
                  type="button"
                  aria-label={resetArmed ? t.resetConfirmAria : t.resetAria}
                  onClick={doReset}
                  className={`w-full rounded-full py-2 text-sm font-bold ${
                    resetArmed ? "bg-[#ff6b6b] text-white" : "bg-[#33477a] text-[#a3b3d6]"
                  }`}
                >
                  {resetArmed ? t.resetConfirm : t.resetBtn}
                </button>
              </div>
            )}

            {panel === "language" && (
              <div className="space-y-2">
                <p className="text-sm font-bold text-[#a3b3d6]">{t.langDesc}</p>
                {LANGS.map((l) => {
                  const active = lang === l.id;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      aria-label={l.label}
                      aria-pressed={active}
                      onClick={() => doSetLanguage(l.id)}
                      className={`chunky flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 ${
                        active
                          ? "bg-gradient-to-b from-[#f7efdc] to-[#f3e3bc] text-[#4a3419] ring-[#f0b84a]"
                          : "bg-[#24365e] ring-[#33477a]/70"
                      }`}
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-black ${
                          active ? "bg-[#e4572e] text-white" : "bg-[#2a3c66] text-[#f0b84a]"
                        }`}
                      >
                        {l.short}
                      </span>
                      <span className="flex-1 text-base font-black">{l.label}</span>
                      {active && <span className="text-lg font-black text-[#e4572e]">✓</span>}
                    </button>
                  );
                })}
              </div>
            )}

            {panel === "path" && pathOrder && plan && (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <svg viewBox="-6.5 -6.5 13 13" className="h-16 w-16 shrink-0" aria-hidden="true">
                    <SushiShape tier={plan.target} />
                  </svg>
                  <div className="min-w-0">
                    {pathCustomer && (
                      <p className="font-black leading-tight">
                        {t.pathWho(
                          pathCustomer.kind === "vip" ? t.whoVip
                            : pathCustomer.kind === "critic" ? t.whoCritic
                            : pathCustomer.kind === "regular" ? t.whoRegular
                            : pathCustomer.kind === "cat" ? t.whoCat : t.whoGuest,
                          tierName(plan.target),
                        )}
                      </p>
                    )}
                    <p className="mt-0.5 text-sm font-bold leading-snug text-[#a3b3d6]">
                      {pathCustomer?.state === "eating"
                        ? t.pathEating
                        : plan.onBelt
                          ? t.pathOnBelt
                          : plan.canMergeTier !== null
                            ? t.pathCanMerge(tierName(plan.canMergeTier), tierName(plan.canMergeTier + 1))
                            : t.pathNeedAdd(plan.missingEquiv, tierName(plan.base))}
                    </p>
                  </div>
                </div>

                <p className="text-xs font-bold leading-relaxed text-[#a3b3d6]">
                  {plan.target === plan.base ? t.pathTier1Note : `${t.pathChainNote} ${t.pathAltNote}`}
                </p>

                <div>
                  {plan.rows.map((row, i) => (
                    <div key={row.tier}>
                      {i > 0 && (
                        <p className="py-1 text-center text-[11px] font-black text-[#f0b84a]">
                          ↓ {t.pathMergeStep(fmt(mergeCost(row.tier - 1)))}
                        </p>
                      )}
                      <div
                        className={`flex items-center gap-3 rounded-2xl px-3 py-1.5 ring-1 ${
                          row.tier === plan.target
                            ? "bg-gradient-to-b from-[#f7efdc] to-[#f3e3bc] text-[#4a3419] ring-[#f0b84a]"
                            : "bg-[#24365e] ring-[#33477a]/60"
                        }`}
                      >
                        <svg viewBox="-6.5 -6.5 13 13" className="h-11 w-11 shrink-0" aria-hidden="true">
                          <SushiShape tier={row.tier} />
                        </svg>
                        <span className="min-w-0 flex-1">
                          <span className="block font-black leading-tight">
                            {tierName(row.tier)}
                            <span className={`ml-1.5 text-[11px] font-bold ${row.tier === plan.target ? "text-[#8a6d3b]" : "text-[#a3b3d6]"}`}>
                              Tier {row.tier}
                            </span>
                            {row.tier === plan.target && (
                              <span className="ml-1.5 rounded-sm bg-[#e4572e] px-1.5 py-px text-[10px] font-black text-white">
                                {t.pathTargetBadge}
                              </span>
                            )}
                          </span>
                          <span className={`block text-xs font-bold ${row.tier === plan.target ? "text-[#8a6d3b]" : "text-[#a3b3d6]"}`}>
                            {t.pathNeedHave(row.need, row.have)}
                          </span>
                        </span>
                        {row.have >= row.need && (
                          <span className="shrink-0 text-lg font-black text-[#2fae9c]" aria-hidden="true">✓</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {!plan.onBelt && plan.target > plan.base && (
                  <div className="rounded-2xl bg-[#24365e] px-3 py-2.5 ring-1 ring-[#33477a]/60">
                    <div className="flex items-baseline justify-between gap-2 text-sm font-black">
                      <span>{t.pathEquiv(plan.equivHave, plan.equivNeed, tierName(plan.base))}</span>
                      <span className="shrink-0 text-[#f0b84a]">
                        {plan.blocked ? t.beltFull : t.pathEstCost(fmt(plan.estCost))}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#16213a]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#2fae9c] to-[#3ec6a7] transition-[width] duration-300"
                        style={{ width: `${(plan.equivHave / plan.equivNeed) * 100}%` }}
                      />
                    </div>
                  </div>
                )}

                {!plan.onBelt && pathCustomer?.state !== "eating" && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-label={t.addAria("", fmt(aCost), g.sushi.length)}
                      disabled={g.coins < cheapestSpawnCost(g) || g.sushi.length >= beltCap(g)}
                      onClick={doAddSushi}
                      className={`chunky rounded-2xl bg-gradient-to-b from-[#ff7a4d] to-[#e4572e] px-3 py-2.5 text-left text-white ${
                        plan.canMergeTier === null && g.coins >= aCost && g.sushi.length < beltCap(g) ? "rec-glow" : ""
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-black">{t.addTitle}</span>
                        <span className="rounded-md bg-[#f0b84a] px-1.5 py-px text-xs font-black tabular-nums text-[#4a3419]">
                          ~{fmt(aCost)}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[11px] font-bold text-white/85">
                        {g.sushi.length >= beltCap(g) ? t.beltFull : t.addSub(tierName(menuBaseTier(g)), g.sushi.length, beltCap(g))}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={
                        pair && pair.kind === "sushi" && pair.tier < plan.target
                          ? t.mergeAria("", tierName(pair.tier), tierName(pair.tier + 1), fmt(mCost))
                          : pair
                            ? t.pathMergeOther(itemName(pair.kind, pair.tier), itemName(pair.kind, pair.tier + 1))
                            : t.mergeNoneAria
                      }
                      disabled={!pair || pair.kind !== "sushi" || pair.tier >= plan.target || g.coins < mCost}
                      onClick={doMerge}
                      className={`chunky rounded-2xl bg-gradient-to-b from-[#a987dd] to-[#8e6cc8] px-3 py-2.5 text-left text-white ${
                        plan.canMergeTier !== null && g.coins >= mCost ? "rec-glow" : ""
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-black">{t.mergeTitle}</span>
                        <span className="rounded-md bg-[#f0b84a] px-1.5 py-px text-xs font-black tabular-nums text-[#4a3419]">
                          {pair && pair.kind === "sushi" && pair.tier < plan.target ? fmt(mCost) : "—"}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[11px] font-bold text-white/85">
                        {pair && pair.kind === "sushi" && pair.tier < plan.target
                          ? t.mergeSub(tierName(pair.tier), tierName(pair.tier + 1))
                          : pair
                            ? t.pathMergeOther(itemName(pair.kind, pair.tier), itemName(pair.kind, pair.tier + 1))
                            : t.mergeNone}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {panel === "reviews" && (() => {
              const lv = repLevel(g);
              const def = REP_LEVELS[lv] as RepLevelDef;
              const nextDef = REP_LEVELS[lv + 1] as RepLevelDef | undefined;
              const dailyQuests = reviewDailyQuests(g.rep.daily.date);
              const todayAvg =
                g.rep.daily.total > 0
                  ? (g.rep.daily.stars / g.rep.daily.total).toFixed(1)
                  : "—";
              const repliesLeft = Math.max(
                0,
                REPLY_DAILY_MAX - g.rep.daily.replies,
              );
              const praiseRows = TIERS.map((_, i) => i + 1)
                .filter(
                  (tier) =>
                    (g.rep.praiseByTier[tier] ?? 0) > 0 ||
                    g.rep.signature.includes(tier),
                )
                .sort(
                  (a, b) =>
                    (g.rep.praiseByTier[b] ?? 0) / signatureNeed(b) -
                    (g.rep.praiseByTier[a] ?? 0) / signatureNeed(a),
                )
                .slice(0, 4);
              const renderQuest = (q: ReviewQuestDef, standing: boolean) => {
                const [cur, target] = q.progress(g);
                const done = cur >= target;
                const claimed = standing
                  ? g.rep.questClaimed.includes(q.id)
                  : g.rep.daily.claimed.includes(q.id);
                const failed = !claimed && (q.failed?.(g) ?? false);
                return (
                  <div
                    key={q.id}
                    className={`flex flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-2xl p-3 ring-1 ${
                      done && !claimed
                        ? "bg-gradient-to-b from-[#f7efdc] to-[#f3e3bc] text-[#4a3419] ring-[#f0b84a]"
                        : "bg-[#24365e] ring-[#33477a]/60"
                    } ${claimed ? "opacity-70" : ""}`}
                  >
                    <div className="min-w-[8rem] flex-1">
                      <p className="font-black leading-tight">
                        <span
                          className={`mr-1.5 rounded-sm px-1.5 py-px text-[10px] font-black text-white ${
                            standing ? "bg-[#8e6cc8]" : "bg-[#e4572e]"
                          }`}
                        >
                          {standing ? t.questStandingTag : t.questDailyTag}
                        </span>
                        {lt(q.names)}
                      </p>
                      <p
                        className={`text-xs font-bold ${done && !claimed ? "text-[#8a6d3b]" : "text-[#a3b3d6]"}`}
                      >
                        {t.questReward(fmt(reviewQuestReward(g, q)), q.tokens)}
                        ・{fmt(Math.min(cur, target))} / {fmt(target)}
                        {failed && (
                          <span className="text-[#ff8a5c]">・{t.questFailed}</span>
                        )}
                      </p>
                      <div
                        className={`mt-1.5 h-2 overflow-hidden rounded-full ${done && !claimed ? "bg-[#e3d3a8]" : "bg-[#16213a]"}`}
                      >
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#e8a91c] to-[#ffd97a]"
                          style={{
                            width: `${Math.min(100, (cur / target) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                    {claimed ? (
                      <span className="max-w-full shrink-0 rounded-full bg-[#2bb3a3]/20 px-3 py-1.5 text-center text-sm font-black leading-snug text-[#3ec6a7]">
                        {t.questClaimed}
                      </span>
                    ) : (
                      <button
                        type="button"
                        aria-label={`${lt(q.names)} ${t.questReward(fmt(reviewQuestReward(g, q)), q.tokens)}`}
                        disabled={!done}
                        onClick={() => doClaimReviewQuest(q, standing)}
                        className={`chunky max-w-full shrink-0 rounded-full px-3 py-1.5 text-center text-sm font-black leading-snug ${
                          done
                            ? "bg-[#e4572e] text-white"
                            : "bg-[#33477a] text-[#a3b3d6]"
                        }`}
                      >
                        {done
                          ? `${t.questClaim} ${fmt(reviewQuestReward(g, q))}`
                          : fmt(reviewQuestReward(g, q))}
                      </button>
                    )}
                  </div>
                );
              };
              return (
                <div className="space-y-2">
                  <p className="text-sm font-bold leading-relaxed text-[#a3b3d6]">
                    {t.reviewsIntro}
                  </p>
                  {/* 口碑等級 */}
                  <div className="rounded-2xl bg-gradient-to-b from-[#f7efdc] to-[#f3e3bc] p-3 text-[#4a3419] ring-1 ring-[#f0b84a]">
                    <p className="text-xs font-black text-[#8a6d3b]">
                      {t.repLevelTitle}
                    </p>
                    <p className="text-lg font-black leading-tight">
                      {repLevelName(lv)}
                      {g.reviewStats.count > 0 && (
                        <span className="ml-2 text-sm font-black text-[#8a6d3b]">
                          {t.reviewsAvg(
                            reviewAvg(g).toFixed(1),
                            g.reviewStats.count,
                          )}
                        </span>
                      )}
                    </p>
                    {g.reviewStats.count === 0 && (
                      <p className="mt-0.5 text-xs font-black text-[#8a6d3b]">
                        {t.reviewsEmpty}
                      </p>
                    )}
                    {g.reviewStats.count > 0 && (
                      <p className="mt-0.5 text-xs font-black text-[#8a6d3b]">
                        {t.reviewsEffect(
                          `${reviewMult(g) >= 1 ? "+" : ""}${((reviewMult(g) - 1) * 100).toFixed(1)}`,
                        )}
                        ・
                        {t.reviewsPatience(
                          `${reviewPatienceMult(g) >= 1 ? "+" : ""}${((reviewPatienceMult(g) - 1) * 100).toFixed(1)}`,
                        )}
                        ・
                        {t.repVipCritic(
                          (def.vip * 100).toFixed(1),
                          (def.critic * 100).toFixed(1),
                        )}
                      </p>
                    )}
                    {nextDef ? (
                      <>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e3d3a8]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#e8a91c] to-[#ffd97a]"
                            style={{
                              width: `${Math.min(100, (g.reviewStats.count / nextDef.minCount) * 100)}%`,
                            }}
                          />
                        </div>
                        <p className="mt-1 text-[11px] font-black text-[#8a6d3b]">
                          {t.repNext(
                            nextDef.minCount,
                            nextDef.minAvg.toFixed(1),
                            repLevelName(lv + 1),
                          )}
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-[11px] font-black text-[#8a6d3b]">
                        {t.repMaxLevel}
                      </p>
                    )}
                  </div>
                  {/* 爆紅進行中 */}
                  {viralActive(g) && (
                    <div className="rounded-2xl bg-gradient-to-b from-[#ff7a4d] to-[#e4572e] p-3 text-white ring-1 ring-[#ffb59a]/70">
                      <p className="font-black leading-tight">{t.viralTitle}</p>
                      <p className="mt-0.5 text-xs font-bold leading-relaxed text-white/90">
                        {t.viralDesc(
                          Math.max(
                            0,
                            Math.ceil((g.rep.viralUntilTs - Date.now()) / 1000),
                          ),
                          VIRAL_NEED_SERVED,
                        )}
                      </p>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/25">
                        <div
                          className="h-full rounded-full bg-[#ffd97a]"
                          style={{
                            width: `${Math.min(100, (Math.max(0, g.served - g.rep.viralServedStart) / VIRAL_NEED_SERVED) * 100)}%`,
                          }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] font-black">
                        {t.viralChip(
                          Math.max(
                            0,
                            Math.ceil((g.rep.viralUntilTs - Date.now()) / 1000),
                          ),
                          Math.max(0, g.served - g.rep.viralServedStart),
                          VIRAL_NEED_SERVED,
                        )}
                      </p>
                    </div>
                  )}
                  {/* 口碑點數兌換 */}
                  <div className="rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60">
                    <p className="font-black leading-tight text-[#f0b84a]">
                      {t.repPoints(g.rep.points)}
                    </p>
                    <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#a3b3d6]">
                      {t.repPointsDesc}
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ["sushi coins", t.exchangeTokens(POINT_COST_TOKENS, POINT_GAIN_TOKENS), POINT_COST_TOKENS],
                          ["boost", t.exchangeBoost(POINT_COST_BOOST), POINT_COST_BOOST],
                          ["gen", t.exchangeGen(POINT_COST_GEN), POINT_COST_GEN],
                        ] as ["sushi coins" | "boost" | "gen", string, number][]
                      ).map(([kind, label, cost]) => (
                        <button
                          key={kind}
                          type="button"
                          aria-label={label}
                          onClick={() => doExchangePoints(kind)}
                          className={`chunky rounded-xl px-2 py-2 text-xs font-black leading-tight ${
                            g.rep.points >= cost
                              ? "bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] text-[#4a3419]"
                              : "bg-[#33477a] text-[#a3b3d6]"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* 評語任務 */}
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
                    <p className="font-black">{t.reviewQuestsTitle}</p>
                    <p className="text-[11px] font-bold text-[#a3b3d6]">
                      {t.todayReviewStats(
                        g.rep.daily.total,
                        todayAvg,
                        g.rep.daily.five,
                      )}
                    </p>
                  </div>
                  {dailyQuests.map((q) => renderQuest(q, false))}
                  {REVIEW_STANDING_QUESTS.map((q) => renderQuest(q, true))}
                  {/* 招牌菜認證 */}
                  <div className="rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60">
                    <p className="font-black leading-tight">{t.signatureTitle}</p>
                    <p className="mt-0.5 text-xs font-bold leading-relaxed text-[#a3b3d6]">
                      {t.signatureDesc}
                    </p>
                    {praiseRows.length === 0 ? (
                      <p className="mt-2 text-xs font-bold text-[#a3b3d6]">
                        {t.signatureNone}
                      </p>
                    ) : (
                      <div className="mt-2 space-y-1.5">
                        {praiseRows.map((tier) => {
                          const praise = g.rep.praiseByTier[tier] ?? 0;
                          const need = signatureNeed(tier);
                          const certified = g.rep.signature.includes(tier);
                          return (
                            <div key={tier} className="flex items-center gap-2">
                              <svg
                                viewBox="-8 -8 16 16"
                                className="h-9 w-9 shrink-0"
                                aria-hidden="true"
                              >
                                <SushiShape tier={tier} />
                              </svg>
                              <div className="min-w-0 flex-1">
                                <p className="flex flex-wrap items-center gap-1.5 text-sm font-black leading-tight">
                                  {tierName(tier)}
                                  {certified && (
                                    <span className="rounded-full bg-[#c98a1b] px-2 py-px text-[10px] font-black text-white">
                                      {t.signatureBadge}
                                    </span>
                                  )}
                                  <span className="text-[11px] font-bold text-[#a3b3d6]">
                                    {t.signatureProgress(
                                      Math.min(praise, need),
                                      need,
                                    )}
                                  </span>
                                </p>
                                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#16213a]">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#c98a1b] to-[#ffd97a]"
                                    style={{
                                      width: `${Math.min(100, (praise / need) * 100)}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <p className="pt-1 text-[11px] font-bold text-[#a3b3d6]">
                    {t.replyLeft(repliesLeft, REPLY_DAILY_MAX)}
                  </p>
                  {/* 點評卡 + 回覆 */}
                  {g.reviews.map((r) => {
                    const guest = r.guestId ? guestDef(r.guestId) : undefined;
                    return (
                      <div
                        key={r.id}
                        className="rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black text-white"
                            style={{
                              background: guest
                                ? guest.color
                                : r.kind === "cat" ? "#e08a3c"
                                : r.kind === "vip" ? "#c9a227"
                                : "#33508c",
                            }}
                            aria-hidden="true"
                          >
                            {reviewName(r).slice(0, 1)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-black leading-tight">
                              {reviewName(r)}
                              <span className="ml-2 text-[11px] font-bold text-[#f0b84a]">
                                {r.kind === "vip" ? t.whoVip
                                  : r.kind === "critic" ? t.whoCritic
                                  : r.kind === "regular" ? t.whoRegular
                                  : r.kind === "cat" ? t.whoCat
                                  : t.whoGuest}
                              </span>
                              {r.viral && (
                                <span className="ml-1.5 rounded-full bg-[#e4572e] px-1.5 py-px text-[10px] font-black text-white">
                                  {t.viralBadge}
                                </span>
                              )}
                              {(r.replyDelta ?? 0) > 0 && (
                                <span className="ml-1.5 rounded-full bg-[#2bb3a3] px-1.5 py-px text-[10px] font-black text-white">
                                  +{r.replyDelta}★
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] font-bold text-[#a3b3d6]">
                              {r.outcome === "ate" ? t.reviewAte(tierName(r.tier)) : t.reviewLeft(tierName(r.tier))}
                              ・
                              {new Date(r.at).toLocaleDateString(lang)}
                            </p>
                          </div>
                          <span
                            className="shrink-0 text-sm font-black tracking-tight text-[#f0b84a]"
                            aria-label={`★${r.stars}`}
                          >
                            {"★".repeat(r.stars)}
                            <span className="text-[#33477a]">{"★".repeat(5 - r.stars)}</span>
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm font-bold leading-relaxed text-[#dbe6ff]">
                          {reviewText(r)}
                        </p>
                        {r.replyKind ? (
                          <div className="mt-2 space-y-1.5">
                            <p className="ml-6 rounded-2xl rounded-br-md bg-gradient-to-b from-[#ff7a4d] to-[#e4572e] px-3 py-2 text-[13px] font-bold leading-relaxed text-white">
                              {replyBossText(r)}
                            </p>
                            <p className="mr-6 rounded-2xl rounded-bl-md bg-[#2a3c66] px-3 py-2 text-[13px] font-bold leading-relaxed text-[#f2ead9] ring-1 ring-[#33477a]/70">
                              {replyGuestText(r)}
                            </p>
                          </div>
                        ) : repliesLeft > 0 ? (
                          <div className="mt-2 grid grid-cols-3 gap-1.5">
                            {(
                              [
                                ["apology", t.replyApology],
                                ["thanks", t.replyThanks],
                                ["tea", t.replyTea],
                              ] as [ReviewReplyKind, string][]
                            ).map(([kind, label]) => {
                              const cost = replyCost(kind);
                              return (
                                <button
                                  key={kind}
                                  type="button"
                                  aria-label={`${label} ${cost > 0 ? t.replyCost(fmt(cost)) : t.replyFree}`}
                                  onClick={() => doReplyReview(r, kind)}
                                  className={`chunky rounded-xl px-1.5 py-1.5 text-xs font-black leading-tight ring-1 ${
                                    cost === 0 || g.coins >= cost
                                      ? "bg-[#2a3c66] ring-[#f0b84a]/60"
                                      : "bg-[#33477a] text-[#a3b3d6] ring-transparent"
                                  }`}
                                >
                                  {label}
                                  <span className="block text-[10px] font-bold opacity-80">
                                    {cost > 0 ? t.replyCost(fmt(cost)) : t.replyFree}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ) : null}
                        {guest && (
                          <button
                            type="button"
                            aria-label={t.chatTitle(lt(guest.names))}
                            onClick={() => openChat(guest)}
                            className="chunky mt-2 rounded-full bg-[#2a3c66] px-3.5 py-1 text-xs font-black ring-1 ring-[#f0b84a]/60"
                          >
                            {t.chatBtn}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {panel === "chat" && chatGuestId && guestDef(chatGuestId) && (() => {
              const guest = guestDef(chatGuestId) as GuestDef;
              const mem = regularMemory(g, guest.id);
              const specialTier =
                g.specials.date === todayKey() && g.specials.tiers.length > 0
                  ? (g.specials.tiers[0] as number)
                  : 0;
              const tpl = CHAT_TEMPLATES[LANG];
              const choices: { id: ChatChoice; label: string }[] = [
                ...(specialTier > 0
                  ? [{
                      id: "special" as ChatChoice,
                      label: tpl.choiceSpecial.replaceAll("{sushi}", tierName(specialTier)),
                    }]
                  : []),
                {
                  id: "favorite" as ChatChoice,
                  label: tpl.choiceFavorite.replaceAll("{sushi}", tierName(guest.favorite)),
                },
                { id: "small" as ChatChoice, label: tpl.choiceSmall },
                { id: "review" as ChatChoice, label: tpl.choiceReview },
              ];
              return (
                <div className="space-y-3">
                  <div className="flex items-center gap-3 rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60">
                    <span
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl font-black text-white"
                      style={{ background: guest.color }}
                      aria-hidden="true"
                    >
                      {lt(guest.names).slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-black leading-tight">{lt(guest.names)}</p>
                      <p className="text-[11px] font-bold text-[#a3b3d6]">
                        {t.guestFavorite(tierName(guest.favorite))}・
                        {t.guestVisits(g.guests[guest.id] ?? 0)}
                        {mem.lastTier > 0 && <>・{t.chatLastAte(tierName(mem.lastTier))}</>}
                        {mem.recommendedTier > 0 && (
                          <>・{t.chatRecommended(tierName(mem.recommendedTier))}</>
                        )}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="shrink-0 text-[11px] font-black text-[#f28bb4]">
                          {t.chatAffinity(mem.affinity)}
                        </span>
                        <span className="h-1.5 min-w-10 flex-1 overflow-hidden rounded-full bg-[#16213a]">
                          <span
                            className="block h-full rounded-full bg-gradient-to-r from-[#f28bb4] to-[#e4572e] transition-[width] duration-300"
                            style={{ width: `${mem.affinity}%` }}
                          />
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2" aria-live="polite">
                    {chatLog.map((msg, i) => (
                      <div
                        key={i}
                        className={`flex ${msg.from === "player" ? "justify-end" : "justify-start"}`}
                      >
                        <p
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm font-bold leading-relaxed ${
                            msg.from === "player"
                              ? "rounded-br-md bg-gradient-to-b from-[#ff7a4d] to-[#e4572e] text-white"
                              : "rounded-bl-md bg-[#2a3c66] text-[#f2ead9] ring-1 ring-[#33477a]/70"
                          }`}
                        >
                          {msg.text}
                        </p>
                      </div>
                    ))}
                  </div>
                  {chatReward.length > 0 && (
                    <p className="rounded-xl bg-gradient-to-b from-[#f7efdc] to-[#f3e3bc] px-3 py-2 text-center text-sm font-black text-[#4a3419] ring-1 ring-[#f0b84a]">
                      {chatReward.join("・")}
                    </p>
                  )}
                  {!chatDone ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {choices.map((choice) => (
                        <button
                          key={choice.id}
                          type="button"
                          aria-label={choice.label}
                          onClick={() => doChatChoice(choice.id)}
                          className="chunky rounded-2xl bg-gradient-to-b from-[#2c4472] to-[#24365e] px-3.5 py-2.5 text-left text-sm font-black ring-1 ring-[#3d5a94]/80"
                        >
                          {choice.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-label={t.chatAgain}
                        onClick={() => openChat(guest)}
                        className="chunky rounded-full bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] py-2.5 text-sm font-black text-white"
                      >
                        {t.chatAgain}
                      </button>
                      <button
                        type="button"
                        aria-label={t.chatBack}
                        onClick={() => setPanel("guests")}
                        className="chunky rounded-full bg-[#33477a] py-2.5 text-sm font-black"
                      >
                        {t.chatBack}
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {panel === "atelier" && (
              <div className="space-y-3">
                <p className="text-sm font-bold leading-relaxed text-[#a3b3d6]">
                  {t.genIntro}
                </p>
                <p className="text-xs font-bold text-[#f0b84a]">
                  {t.genFreeHint}
                  {g.rep.freeGen > 0 && <>・{t.genFreeSave(g.rep.freeGen)}</>}
                </p>
                <div>
                  <p className="mb-1.5 text-[13px] font-black text-[#f0b84a]">{t.genSlotHint}</p>
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={t.genTitle}>
                    {GEN_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        aria-label={lt(GEN_SLOT_NAMES[slot])}
                        aria-pressed={effGenSlot === slot}
                        onClick={() => {
                          setGenSlot(slot);
                          setGenSlotManual(true);
                          playSfx("click");
                        }}
                        className={`chunky rounded-xl py-2 text-sm font-black ring-1 ${
                          effGenSlot === slot
                            ? "bg-gradient-to-b from-[#fdf6e3] to-[#f3e3bc] text-[#4a3419] ring-[#f0b84a]"
                            : "bg-[#24365e] ring-[#33477a]/60"
                        }`}
                      >
                        {lt(GEN_SLOT_NAMES[slot])}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="gen-prompt" className="mb-1.5 block text-[13px] font-black text-[#f0b84a]">
                    {t.genPromptLabel}
                  </label>
                  <input
                    id="gen-prompt"
                    value={genPrompt}
                    maxLength={60}
                    onChange={(e) => {
                      setGenPrompt(e.target.value);
                      setGenSlotManual(false);
                      setGenNameTouched(false);
                    }}
                    placeholder={t.genPromptPlaceholder}
                    aria-label={t.genPromptLabel}
                    className="w-full select-text rounded-full bg-[#16213a] px-4 py-2.5 text-sm font-bold text-[#f2ead9] ring-1 ring-[#33477a] placeholder:text-[#7d90ba] focus:outline-none focus:ring-[#f0b84a]"
                  />
                  <p className="mb-1.5 mt-2.5 text-[11px] font-black text-[#a3b3d6]">{t.genExamples}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {t.genExampleList.map((example) => (
                      <button
                        key={example}
                        type="button"
                        aria-label={example}
                        onClick={() => {
                          setGenPrompt(example);
                          setGenSlotManual(false);
                          setGenNameTouched(false);
                          playSfx("click");
                        }}
                        className="chunky rounded-full bg-[#2a3c66] px-3 py-1.5 text-xs font-black ring-1 ring-[#33477a]/70"
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                </div>
                {genPreview && (
                  <div className="rounded-2xl bg-[#24365e] p-3 ring-1 ring-[#33477a]/60">
                    <div className="flex items-center gap-3">
                      <div className="flex shrink-0 items-center justify-center rounded-2xl bg-[#16213a] p-1.5 ring-1 ring-[#33477a]/60">
                        {renderGenPreview(genPreview, "h-24 w-24")}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-black text-[#a3b3d6]">{t.genPreview}</p>
                        <p className="truncate font-black leading-tight">
                          {genNameTouched && genName.trim()
                            ? genName.trim()
                            : autoLookName(genPreview)}
                        </p>
                        <p className="mt-1 text-[11px] font-black text-[#a3b3d6]">{t.genDetected}</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {[
                            lt(GEN_SLOT_NAMES[genPreview.slot]),
                            lt(paletteDef(genPreview.theme).names),
                            lt(ACCESSORY_NAMES[genPreview.accessory]),
                            lt(PATTERN_NAMES[genPreview.pattern]),
                          ].map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-[#16213a] px-2 py-0.5 text-[11px] font-black text-[#f0b84a] ring-1 ring-[#33477a]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                        <div className="mt-2 flex gap-1" aria-hidden="true">
                          {[
                            genPreview.palette.primary,
                            genPreview.palette.secondary,
                            genPreview.palette.accent,
                            genPreview.palette.dark,
                            genPreview.palette.light,
                          ].map((color) => (
                            <span
                              key={color}
                              className="h-5 w-5 rounded-full ring-1 ring-white/30"
                              style={{ background: color }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                    <label htmlFor="gen-name" className="mb-1.5 mt-3 block text-[13px] font-black text-[#f0b84a]">
                      {t.genNameLabel}
                    </label>
                    <input
                      id="gen-name"
                      value={genNameTouched ? genName : autoLookName(genPreview)}
                      maxLength={16}
                      onChange={(e) => {
                        setGenName(e.target.value);
                        setGenNameTouched(true);
                      }}
                      placeholder={t.genNamePlaceholder}
                      aria-label={t.genNameLabel}
                      className="w-full select-text rounded-full bg-[#16213a] px-4 py-2 text-sm font-bold text-[#f2ead9] ring-1 ring-[#33477a] placeholder:text-[#7d90ba] focus:outline-none focus:ring-[#f0b84a]"
                    />
                    {genPreviewOwned ? (
                      <button
                        type="button"
                        aria-label={t.genAlreadyOwned}
                        onClick={() => doGenerateLook("sushi coins")}
                        className="chunky mt-3 w-full rounded-full bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] py-2.5 font-black text-white"
                      >
                        {t.genAlreadyOwned}
                      </button>
                    ) : (
                      <div className="mt-3 space-y-2">
                        {g.rep.freeGen > 0 && (
                          <button
                            type="button"
                            aria-label={t.genFreeSave(g.rep.freeGen)}
                            onClick={() => doGenerateLook("free")}
                            className="chunky w-full rounded-full bg-gradient-to-b from-[#2fae9c] to-[#1e7d6f] py-2.5 text-sm font-black text-white"
                          >
                            {t.genFreeSave(g.rep.freeGen)}
                          </button>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          aria-label={t.genSaveTokens(GEN_COST_TOKENS)}
                          onClick={() => doGenerateLook("sushi coins")}
                          className={`chunky rounded-full py-2.5 text-sm font-black ${
                            g.tokens >= GEN_COST_TOKENS
                              ? "bg-gradient-to-b from-[#ffd97a] to-[#f0b84a] text-[#4a3419]"
                              : "bg-[#33477a] text-[#a3b3d6]"
                          }`}
                        >
                          {t.genSaveTokens(GEN_COST_TOKENS)}
                        </button>
                        <button
                          type="button"
                          aria-label={t.genSaveCoins(fmt(genCostCoins(g.prestige)))}
                          onClick={() => doGenerateLook("coins")}
                          className={`chunky rounded-full py-2.5 text-sm font-black ${
                            g.coins >= genCostCoins(g.prestige)
                              ? "bg-gradient-to-b from-[#ff7a4d] to-[#e4572e] text-white"
                              : "bg-[#33477a] text-[#a3b3d6]"
                          }`}
                        >
                          {t.genSaveCoins(fmt(genCostCoins(g.prestige)))}
                        </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                <p className="text-sm font-black">
                  {t.genCollection} · {t.genCount(g.genLooks.length)}
                </p>
                {g.genLooks.length === 0 ? (
                  <p className="rounded-2xl bg-[#24365e] p-3 text-sm font-bold text-[#a3b3d6] ring-1 ring-[#33477a]/60">
                    {t.genCollectionEmpty}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {g.genLooks.map((look) => {
                      const equipped = g.genEquipped[look.slot] === look.id;
                      return (
                        <div
                          key={look.id}
                          className={`rounded-2xl p-3 ring-1 ${
                            equipped
                              ? "bg-gradient-to-b from-[#f7efdc] to-[#f3e3bc] text-[#4a3419] ring-[#f0b84a]"
                              : "bg-[#24365e] ring-[#33477a]/60"
                          }`}
                        >
                          <div className="flex items-center justify-center">
                            {renderGenPreview(look, "h-20 w-20")}
                          </div>
                          <p className="mt-1 truncate text-sm font-black leading-tight">
                            {look.name || autoLookName(look)}
                          </p>
                          <p
                            className={`truncate text-[11px] font-bold ${
                              equipped ? "text-[#8a6d3b]" : "text-[#a3b3d6]"
                            }`}
                          >
                            {lt(GEN_SLOT_NAMES[look.slot])}・{look.prompt}
                          </p>
                          <div className="mt-2 flex gap-1.5">
                            <button
                              type="button"
                              aria-label={`${look.name || autoLookName(look)} ${equipped ? t.genEquipped : t.genEquip}`}
                              disabled={equipped}
                              onClick={() => doEquipGen(look)}
                              className={`chunky min-w-0 flex-1 rounded-full py-1.5 text-[13px] font-black ${
                                equipped
                                  ? "bg-[#2bb3a3] text-white"
                                  : "bg-[#2fae9c] text-white"
                              }`}
                            >
                              {equipped ? t.genEquipped : t.genEquip}
                            </button>
                            <button
                              type="button"
                              aria-label={`${look.name || autoLookName(look)} ${genDeleteArmed === look.id ? t.genDeleteConfirm : t.genDelete}`}
                              onClick={() => doDeleteGen(look)}
                              className={`chunky shrink-0 rounded-full px-3 py-1.5 text-[13px] font-black ${
                                genDeleteArmed === look.id
                                  ? "bg-[#e4572e] text-white"
                                  : equipped
                                    ? "bg-[#d9c48f] text-[#8a6d3b]"
                                    : "bg-[#33477a] text-[#a3b3d6]"
                              }`}
                            >
                              {genDeleteArmed === look.id ? t.genDeleteConfirm : t.genDelete}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {panel === "tasks" && <p className="mb-2 mt-3 font-black">{t.achievementsTitle}</p>}
            {(panel === "achievements" || panel === "tasks") && (
              <div className="space-y-2">
                <p className="text-sm font-bold text-[#a3b3d6]">{t.achIntro}</p>
                {ACHIEVEMENTS.map((a) => {
                  const [cur, target] = a.progress(g);
                  const done = cur >= target;
                  const claimed = g.claimed.includes(a.id);
                  return (
                    <div
                      key={a.id}
                      className={`flex flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-2xl p-3 ring-1 ${
                        done && !claimed
                          ? "bg-gradient-to-b from-[#f7efdc] to-[#f3e3bc] text-[#4a3419] ring-[#f0b84a]"
                          : "bg-[#24365e] ring-[#33477a]/60"
                      } ${claimed ? "opacity-70" : ""}`}
                    >
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-black ${
                          claimed
                            ? "bg-[#2bb3a3] text-white"
                            : done
                              ? "bg-[#e4572e] text-white"
                              : "bg-[#2a3c66] text-[#a3b3d6]"
                        }`}
                        aria-hidden="true"
                      >
                        {claimed ? "✓" : "★"}
                      </span>
                      <div className="min-w-[8rem] flex-1">
                        <p className="font-black leading-tight">{lt(a.names)}</p>
                        <p className={`text-xs font-bold leading-snug ${done && !claimed ? "text-[#8a6d3b]" : "text-[#a3b3d6]"}`}>
                          {lt(a.descs)}・{t.questReward(fmt(a.reward), a.tokens ?? 0)}・{t.achProgress(fmt(cur), fmt(target))}
                        </p>
                        <div className={`mt-1.5 h-2 overflow-hidden rounded-full ${done && !claimed ? "bg-[#e3d3a8]" : "bg-[#16213a]"}`}>
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#e8a91c] to-[#ffd97a]"
                            style={{ width: `${Math.min(100, (cur / target) * 100)}%` }}
                          />
                        </div>
                      </div>
                      {claimed ? (
                        <span className="max-w-full shrink-0 rounded-full bg-[#2bb3a3]/20 px-3 py-1.5 text-center text-sm font-black leading-snug text-[#3ec6a7]">
                          {t.achClaimed}
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label={`${lt(a.names)} ${t.questReward(fmt(a.reward), a.tokens ?? 0)}`}
                          disabled={!done}
                          onClick={() => doClaimAchievement(a)}
                          className={`chunky max-w-full shrink-0 rounded-full px-3 py-1.5 text-center text-sm font-black leading-snug ${
                            done
                              ? "bg-[#e4572e] text-white"
                              : "bg-[#33477a] text-[#a3b3d6]"
                          }`}
                        >
                          {done ? `${t.achClaim} ${fmt(a.reward)}` : fmt(a.reward)}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}

/* 錯誤邊界：渲染出錯不白屏，存檔保留在裝置上，重新載入即可 */
class GameErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    const t = S();
    return (
      <div className="floor-checker flex min-h-dvh items-center justify-center px-6">
        <div className="w-full max-w-xs rounded-3xl bg-[#1e2c4d] p-5 text-center shadow-xl">
          <p className="text-lg font-black">{t.errorTitle}</p>
          <p className="mt-2 text-sm font-bold leading-relaxed text-[#a3b3d6]">
            {t.errorDesc}
          </p>
          <button
            type="button"
            aria-label={t.errorReload}
            onClick={() => window.location.reload()}
            className="chunky mt-4 w-full rounded-full bg-[#e4572e] py-2.5 font-black text-white"
          >
            {t.errorReload}
          </button>
        </div>
      </div>
    );
  }
}

export function App() {
  return (
    <GameErrorBoundary>
      <GameApp />
    </GameErrorBoundary>
  );
}
