/**
 * 知山 KnowShan v1.0 集中联调参数配置（对应交付文档第八节）
 * 所有时长、经验额度、奖励兑换与校验规则统一在此维护，便于联调与验收调整。
 */
export const DEMO_CONFIG = {
  // 录音与滚雪球触发参数
  LONG_PRESS_MS: 350, // 长按判定阈值：350 毫秒
  MIN_RECORD_SEC: 1.0, // 有效录音最短时长：1 秒
  MAX_RECORD_SEC: 60, // 单次录音最长时长：60 秒
  IDLE_BEFORE_ROLL_MS: 3000, // 确认保存记录后，角色连续空闲 3 秒起播滚雪球
  ROLL_ANIM_DURATION_MS: 4000, // 转身走位 + 蹲下聚雪 + 推雪球滚动变大 + 停稳起身总时长

  // 触摸经验与自然日上限（北京时间 UTC+8 零点重置）
  TOUCH_XP_PER_TAP: 2, // 每次有效轻触 +2 XP
  DAILY_TOUCH_XP_CAP: 20, // 每自然日最多获得 20 点触摸 XP
  TOUCH_COOLDOWN_MS: 300, // 连点限频保护，避免动作排队或重复结算

  // 银鳕鱼奖励与喂食消耗
  CODFISH_REWARD_PER_SNOWBALL: 1, // 每个成功发布的雪球兑换 1 条银鳕鱼
  CODFISH_FEED_COST: 1, // 每次手动喂食消耗 1 条银鳕鱼
  INITIAL_CODFISH_COUNT: 0, // 新会话初始银鳕鱼库存为 0

  // 宠物改名校验规则
  DEFAULT_PET_NAME: "刘看山",
  PET_NAME_MIN_LEN: 1,
  PET_NAME_MAX_LEN: 12,
  PET_NAME_PATTERN: /^[\u4e00-\u9fa5A-Za-z0-9]+$/,

  // 问题整理最低有效字数（去除标点与语气词后）
  MIN_MEANINGFUL_CHARS_FOR_QUESTION: 6,

  // 可选外部 HTTPS 服务地址（静态部署在 GitHub Pages 时可配置外部服务端接口，密钥仅存服务端）
  EXTERNAL_ASR_API_URL: process.env.NEXT_PUBLIC_ASR_API_URL || "",
  EXTERNAL_ORGANIZE_API_URL: process.env.NEXT_PUBLIC_AI_ORGANIZE_API_URL || "",
  EXTERNAL_ZHIHU_PUBLISH_API_URL: process.env.NEXT_PUBLIC_ZHIHU_PUBLISH_API_URL || "",
} as const;

/**
 * 获取北京时间（UTC+8）自然日字符串 YYYY-MM-DD，用于零点重置每日触摸经验额度
 */
export function getBeijingDateString(nowMs: number = Date.now()): string {
  const bjMs = nowMs + 8 * 60 * 60 * 1000;
  return new Date(bjMs).toISOString().slice(0, 10);
}

/**
 * 校验宠物名称（去掉首尾空格后 1–12 个字符，仅允许中文、字母和数字）
 */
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
      error: `名称最多 ${DEMO_CONFIG.PET_NAME_MAX_LEN} 个字符（当前 ${trimmed.length} 个）`,
    };
  }
  if (!DEMO_CONFIG.PET_NAME_PATTERN.test(trimmed)) {
    return { valid: false, trimmed, error: "仅支持中文、英文字母和数字，不支持特殊符号或空格" };
  }
  return { valid: true, trimmed };
}

/**
 * 将默认文案中的「刘看山 / 看山」动态替换为当前保存的宠物名称
 */
export function withPetName(text: string, petName?: string): string {
  const name = (petName || DEMO_CONFIG.DEFAULT_PET_NAME).trim() || DEMO_CONFIG.DEFAULT_PET_NAME;
  if (name === "刘看山") return text;
  return text.replace(/刘看山/g, name).replace(/小看山/g, name).replace(/看山/g, name);
}
