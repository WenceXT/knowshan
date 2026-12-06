export type PetMood =
  | "calm"
  | "happy"
  | "sly"
  | "listening"
  | "sleepy"
  | "night_owl"
  | "sleeping";

export type TouchZone = "crown" | "cheek" | "body" | "nose";

export type TouchReactionId =
  | "crown_nuzzle"
  | "crown_nod"
  | "cheek_tilt_squint"
  | "cheek_puff_shy"
  | "body_fluff_shake"
  | "body_happy_hop"
  | "nose_wrinkle_blink"
  | "feeding_happy"
  | "publish_celebrate";

export type SnowballCreationMode = "ask" | "answer" | "post";
export type PostSubFormat = "article" | "pin";

export interface PersonaProfile {
  nickname: string;
  mbti: string;
  roleTag: string;
  zhihuInterests: string[];
  oauthConnected: boolean;
  zhihuStats: {
    browsedCount: number;
    savedCount: number;
    publishedCount: number;
    silentDays: number;
  };
  mirrorTrait: string;
  speakingStyle: string;
}

export interface AccessoryItem {
  id: string;
  name: string;
  icon: string;
  costExp: number;
  description: string;
  slot: "neck" | "eyes" | "head" | "hand";
}

export interface PetState {
  name: string;
  mood: PetMood;
  energy: number;
  hasDarkCircles: boolean;
  exp: number;
  level: number;
  touchXpDate: string;
  dailyTouchXp: number;
  codfishCount: number;
  snowballProgress: number;
  unlockedItems: string[];
  equippedItems: string[];
  lastSyncAt: string;
  statusMessage: string;
}

export interface WhisperEntry {
  id: string;
  createdAt: string;
  source: "hardware_nose" | "web_diary";
  rawText: string;
  emotionTag: string;
  emotionColor: string;
  structuredSummary: string;
  corePainPoint: string;
  hiddenValue: string;
  bubbleQuestion?: string;
  matchedQuestionIds: string[];
}

export interface ZhihuQuestion {
  id: string;
  title: string;
  bubblePrompt?: string;
  topic: string;
  followers: number;
  views: string;
  matchScore: number;
  matchReason: string;
  zhidaInsight: string;
  zhihuSearchUrl: string;
  zhihuQuestionUrl?: string;
  isLiveZhihu?: boolean;
  keywords: string[];
}

export interface ChatMessage {
  id: string;
  sessionId?: string;
  role: "kanshan" | "user";
  content: string;
  inputType?: "text" | "voice";
  source?: "web" | "doll";
  audioUrl?: string;
  durationSec?: number;
  voiceRecordId?: string;
  createdAt: string;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  source: "web" | "doll" | "mixed";
  allowForCreation: boolean;
  linkedVoiceId?: string;
  messages: ChatMessage[];
}

export interface DollVoiceRecord {
  id: string;
  transcript: string;
  durationSec: number;
  audioUrl?: string;
  entrySource?: "nose" | "burrow";
  sourceLabel: string;
  createdAt: string;
  linkedSessionId?: string;
  allowForCreation: boolean;
}

/**
 * 用户历史旧想法条目（来自之前的语音倾诉或与刘看山的冒泡/树洞对话，由 AI 预先整理好结构）
 */
export interface MemoryIdeaItem {
  id: string;
  sourceType: "voice" | "dialogue";
  sourceLabel: string; // 例如：「昨晚 23:42 的玩偶鼻头语音」或「树洞冒泡对话：第一份实习怎么选」
  createdAt: string;
  originalText: string; // 原文快照（可直接在面板展开回看，也可跳转对应树洞会话）
  linkedSessionId?: string;
  linkedVoiceId?: string;
  // AI 预先整理好的想法卡片内容
  organizedTitle: string;
  organizedSummary: string;
  organizedPoints: string[];
  matchedQuestionId: string;
  draftContent: string; // 脱敏后的预填回答草稿
  rawDraftContent: string; // 未脱敏草稿
  redactedTerms: string[];
}

/**
 * 左下角按时间节奏生长出来的待处理小雪球（最多堆 3 颗）
 * - 点「先放着」：雪球继续留在左下角
 * - 点「不用了」：雪球消失，但关联的 memoryId 不进已发列表，后续还会被重新随机捞出
 * - 点「去发帖」并确认发布成功：雪球消失 + 拿经验值 + 宠物开心
 */
export interface CornerSnowball {
  id: string;
  memoryId: string;
  spawnedAt: string;
  isUnread: boolean;
  editedDraft?: string;
  anonymous?: boolean; // 默认 true（默认匿名）
  desensitized?: boolean; // 默认 true
}

export interface HoardedItem {
  id: string;
  itemName: string;
  emoji: string;
  postTitle: string;
  author: string;
  upvotes: string;
  excerpt: string;
  reason: string;
  zhihuUrl: string;
  unlockedByWhisper?: boolean;
}

export interface PublishedAnswer {
  id: string;
  memoryId?: string;
  questionId: string;
  questionTitle: string;
  zhihuUrl?: string;
  content: string;
  isAnonymous: boolean;
  desensitized: boolean;
  redactedTerms: string[];
  createdAt: string;
  upvotes: number;
  warmComments: { author: string; avatar: string; text: string; time: string }[];
}

// 兼容旧类型导出
export interface SnowballDraftBundle {
  sourceLabel: string;
  sourceSessionId?: string;
  redactedTerms: string[];
  askTitle: string;
  askDetail: string;
  askTopics: string[];
  matchedQuestion: ZhihuQuestion;
  alternateQuestions: ZhihuQuestion[];
  answerDraft: string;
  answerDraftRaw: string;
  postTitle: string;
  articleBody: string;
  articleBodyRaw: string;
  pinBody: string;
  pinBodyRaw: string;
}

export type DiaryWeather = "晴" | "落雪" | "大风" | "极夜";

/**
 * 「另一个我」第一人称代写短日记（一天最多一篇，严格私密，不进雪球池、无一键发帖）
 */
export interface DiaryEntry {
  id: string;
  date: string; // YYYY-MM-DD（按北京时间自然日）
  weather: DiaryWeather;
  paragraphs: string[]; // 第一人称「我」短句段落（100-250字，或 1-2 句留白）
  isQuiet?: boolean; // true = 「一句留白」（这天很安静）
  isFavorited?: boolean;
  isUnread?: boolean;
  notMineCount?: number;
  supplements?: string[]; // 用户通过「补充一句」追加的真实句子
  sourceSummary?: string; // 生成依据的当日真实对话/语音锚点
  createdAt: string;
}

/**
 * 历史手写旧本子迁移来的用户亲笔记录（独立存放在「我的手记」，标注「我写的」，不混入代写日记）
 */
export interface HandwrittenNote {
  id: string;
  createdAt: string;
  content: string;
}

export interface KnowShanStore {
  schemaVersion?: number;
  persona: PersonaProfile;
  pet: PetState;
  whispers: WhisperEntry[];
  questions: ZhihuQuestion[];
  activeQuestionId: string;
  dialogues: Record<string, ChatMessage[]>;
  chatSessions: ChatSession[];
  activeSessionId: string;
  dollVoiceRecords: DollVoiceRecord[];
  // 旧想法记忆池 + 左下角定时生长的雪球队列（最多 3 颗）
  memoryPool: MemoryIdeaItem[];
  cornerSnowballs: CornerSnowball[];
  publishedMemoryIds: string[];
  hoardedItems: HoardedItem[];
  publishedAnswers: PublishedAnswer[];
  // 「日记」模块状态
  diaries?: DiaryEntry[];
  deletedDiaryDates?: string[];
  diaryDislikedHints?: string[];
  handwrittenNotes?: HandwrittenNote[];
  diaryReminderEnabled?: boolean;
}
