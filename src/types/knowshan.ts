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
  | "crown_nuzzle" // 头顶：闭眼蹭手
  | "crown_nod" // 头顶：开心点头
  | "cheek_tilt_squint" // 脸颊：歪头眯眼
  | "cheek_puff_shy" // 脸颊：鼓脸后缩
  | "body_fluff_shake" // 身体：抖毛
  | "body_happy_hop" // 身体：小跳
  | "nose_wrinkle_blink" // 鼻子轻点：皱鼻眨眼 + 提示按住说话
  | "feeding_happy"; // 喂食：吃银鳕鱼开心反馈

export type QuestionSnowballStatus =
  | "pending_organize" // 待整理
  | "organizing" // 整理中
  | "organize_failed" // 整理失败（保留记录可重试）
  | "insufficient_material" // 素材不足（提示再说几句）
  | "pending_review" // 待审核（雪球旁显示「查看问题」）
  | "publishing" // 发布中（锁住按钮）
  | "publish_failed" // 发布失败（回到可重试状态，保留草稿，库存不变）
  | "published"; // 已发布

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
  name: string; // 独立宠物名字段（默认「刘看山」）
  mood: PetMood;
  energy: number;
  hasDarkCircles: boolean;
  exp: number; // 累计 XP
  level: number;
  touchXpDate: string; // 北京时间 YYYY-MM-DD
  dailyTouchXp: number; // 当日已获得触摸 XP（上限 20）
  codfishCount: number; // 银鳕鱼当前库存（新会话初始为 0）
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
  isSimulatedTranscript?: boolean;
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
  id: string; // 录音记录唯一 ID
  snowballId: string; // 一条记录对应一个唯一雪球 ID（重试复用）
  transcript: string;
  durationSec: number;
  audioUrl?: string;
  entrySource: "nose" | "burrow";
  isSimulatedTranscript?: boolean; // 独立标识是否为演示用模拟转写
  sourceLabel: string;
  createdAt: string;
  linkedSessionId?: string;
  allowForCreation: boolean;
}

export interface QuestionSnowball {
  id: string; // 雪球唯一 ID（奖励发放依此 ID 去重）
  recordId: string; // 关联的已保存有效录音记录 ID
  status: QuestionSnowballStatus;
  rollAnimPlayed: boolean; // 滚雪球动画播放状态（与 AI 整理结果分别跟踪）
  questionTitle: string; // 可发布的问句标题
  questionDetail: string; // 可选补充说明
  rawQuestionDetail: string; // 未脱敏补充说明
  redactedTerms: string[];
  desensitized: boolean;
  aiMode: "https_llm" | "local_faithful" | "demo_simulated"; // 独立标识整理来源
  publishMode?: "zhihu_api" | "demo_simulated"; // 独立标识发布模式
  publishedId?: string; // 发布回执 ID
  rewardClaimed: boolean; // 是否已兑换过银鳕鱼
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CodfishLedgerEntry {
  id: string;
  opId: string; // 雪球 ID（发奖）或喂食操作 ID（扣减）
  type: "publish_reward" | "feed_consume";
  delta: number; // +1 或 -1
  balanceAfter: number;
  snowballId?: string;
  note: string;
  createdAt: string;
}

export interface QaSimulationFlags {
  failNextTranscribe?: boolean;
  failNextOrganize?: boolean;
  failNextPublish?: boolean;
}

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

export interface SavedSnowballDraft {
  id: string;
  snowballId?: string;
  mode: SnowballCreationMode;
  postFormat: PostSubFormat;
  title: string;
  content: string;
  questionId?: string;
  desensitized: boolean;
  anonymousRequested: boolean;
  sourceSessionId?: string;
  updatedAt: string;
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
  snowballId?: string;
  publishedId?: string;
  publishMode?: "zhihu_api" | "demo_simulated";
  creationType?: SnowballCreationMode;
  questionId: string;
  questionTitle: string;
  content: string;
  desensitized: boolean;
  anonymousNote?: string;
  redactedTerms: string[];
  createdAt: string;
  upvotes: number;
  warmComments: { author: string; avatar: string; text: string; time: string }[];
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
  snowballs: QuestionSnowball[];
  activeSnowballId?: string;
  codfishLedger: CodfishLedgerEntry[];
  rewardedSnowballIds: string[];
  consumedFeedOpIds: string[];
  qaFlags?: QaSimulationFlags;
  savedDrafts: SavedSnowballDraft[];
  hoardedItems: HoardedItem[];
  publishedAnswers: PublishedAnswer[];
}
