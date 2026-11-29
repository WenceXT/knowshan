import { NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/store";
import { desensitizeAndComposeDraft, extractQuestionFromTranscript } from "@/lib/ai-engine";

export async function POST(req: Request) {
  const body = await req.json();

  // 服务端安全调用大模型整理「问题雪球」（密钥仅保存在服务端环境变量，不暴露给前端）
  if (body.action === "organize_question" || typeof body.transcript === "string") {
    const transcript = String(body.transcript || "").trim();
    const res = await extractQuestionFromTranscript(transcript);
    if (!res.ok && res.insufficient) {
      return NextResponse.json({
        status: "insufficient_material",
        message: res.errorMessage,
      });
    }
    if (!res.ok) {
      return NextResponse.json(
        { status: "error", message: res.errorMessage || "整理失败" },
        { status: 500 }
      );
    }
    return NextResponse.json({
      status: "ok",
      questionTitle: res.questionTitle,
      questionDetail: res.questionDetail,
      redactedTerms: res.redactedTerms,
      aiMode: res.aiMode,
    });
  }

  const store = readStore();
  const question =
    store.questions.find((q) => q.id === (body.questionId || store.activeQuestionId)) ||
    store.questions[0];

  if (body.action === "generate_draft") {
    const dialogue = store.dialogues[question.id] || [];
    const draft = desensitizeAndComposeDraft(question, store.whispers, dialogue, store.persona);
    return NextResponse.json({ draft, question });
  }

  if (body.action === "publish") {
    writeStore(store);
    return NextResponse.json({ store });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
