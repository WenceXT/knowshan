/**
 * 知山 KnowShan 核心体验参数配置
 * - 待机玩雪/滚雪球/堆雪人为纯背景氛围，与左下角雪球解耦
 * - 左下角雪球按时间节奏生长（Demo 默认 60 秒一颗，最多堆 3 颗），从用户旧想法池随机捞取并预先由 AI 整理
 */
export const DEMO_CONFIG = {
  // 左下角待发帖雪球生长节奏
  FIRST_CORNER_SNOWBALL_DELAY_MS: 3200, // 首次打开页面 3.2 秒后轻柔长出第 1 颗，直观呈现出现动画与微提示
  CORNER_SNOWBALL_INTERVAL_MS: 60_000, // Demo 节奏：每 1 分钟（60 秒）自动长出 1 颗雪球
  MAX_CORNER_SNOWBALLS: 3, // 左下角最多同时堆 3 颗，超过则暂停生长等待用户处理

  // 发帖激励与日常互动参数
  PUBLISH_EXP_REWARD: 120, // 发布成功获得 +120 经验值
  CODFISH_REWARD_PER_SNOWBALL: 1, // 顺带赠送 1 条小银鳕鱼供日常喂食互动
  CODFISH_FEED_COST: 1,

  // 触摸互动与录音参数
  LONG_PRESS_MS: 350,
  MIN_RECORD_SEC: 1.0,
  MAX_RECORD_SEC: 60,
  TOUCH_XP_PER_TAP: 2,
  DAILY_TOUCH_XP_CAP: 20,
  TOUCH_COOLDOWN_MS: 280,

  // 宠物名称默认与校验
  DEFAULT_PET_NAME: "刘看山",
  PET_NAME_MIN_LEN: 1,
  PET_NAME_MAX_LEN: 12,
  PET_NAME_PATTERN: /^[\u4e00-\u9fa5A-Za-z0-9]+$/,

  EXTERNAL_ASR_API_URL: process.env.NEXT_PUBLIC_ASR_API_URL || "",
} as const;

export function getBeijingDateString(nowMs: number = Date.now()): string {
  const bjMs = nowMs + 8 * 60 * 60 * 1000;
  return new Date(bjMs).toISOString().slice(0, 10);
}

export function validatePetName(raw: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (trimmed.length < DEMO_CONFIG.PET_NAME_MIN_LEN) {
    return { valid: false, trimmed, error: "宠物名称不能为空，请输入 1–12 个字符" };
  }
  if (trimmed.length > DEMO_CONFIG.PET_NAME_MAX_LEN) {
    return {
      valid: false,
      trimmed,
      error: `名称最多 ${DEMO_CONFIG.PET_NAME_MAX_LEN} 个字符`,
    };
  }
  if (!DEMO_CONFIG.PET_NAME_PATTERN.test(trimmed)) {
    return { valid: false, trimmed, error: "仅支持中文、英文字母和数字" };
  }
  return { valid: true, trimmed };
}

export function withPetName(text: string, petName?: string): string {
  const name = (petName || DEMO_CONFIG.DEFAULT_PET_NAME).trim() || DEMO_CONFIG.DEFAULT_PET_NAME;
  if (name === "刘看山") return text;
  return text.replace(/刘看山/g, name).replace(/小看山/g, name).replace(/看山/g, name);
}
