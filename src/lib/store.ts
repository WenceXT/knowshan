import fs from "fs";
import path from "path";
import { KnowShanStore } from "@/types/knowshan";
import { createInitialStore } from "@/lib/seed";
import { DEMO_CONFIG, getBeijingDateString } from "@/lib/demo-config";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "store.json");

function ensureV11Store(rawObj: Partial<KnowShanStore>): KnowShanStore {
  const fresh = createInitialStore();
  if (rawObj.schemaVersion !== 11) {
    if (rawObj.persona?.nickname) fresh.persona.nickname = rawObj.persona.nickname;
    if (rawObj.persona?.mbti) fresh.persona.mbti = rawObj.persona.mbti;
    if (typeof rawObj.pet?.exp === "number") {
      fresh.pet.exp = rawObj.pet.exp;
      fresh.pet.level = Math.floor(fresh.pet.exp / 120) + 1;
    }
    if (typeof rawObj.pet?.name === "string" && rawObj.pet.name.trim()) {
      fresh.pet.name = rawObj.pet.name.trim();
    }
    return fresh;
  }

  const s = rawObj as KnowShanStore;
  const todayBj = getBeijingDateString();
  if (!s.pet.name) s.pet.name = DEMO_CONFIG.DEFAULT_PET_NAME;
  if (s.pet.touchXpDate !== todayBj) {
    s.pet.touchXpDate = todayBj;
    s.pet.dailyTouchXp = 0;
  }
  return s;
}

export function readStore(): KnowShanStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      const initial = createInitialStore();
      fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, "utf-8");
    return ensureV11Store(JSON.parse(raw));
  } catch {
    return createInitialStore();
  }
}

export function writeStore(store: KnowShanStore): KnowShanStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
  } catch {
    // Graceful fallback in read-only serverless environments
  }
  return store;
}

export function resetStoreToStoryline(): KnowShanStore {
  const fresh = createInitialStore();
  return writeStore(fresh);
}
