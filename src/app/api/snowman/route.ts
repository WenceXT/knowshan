import { NextResponse } from "next/server";
import { readStore } from "@/lib/store";
import { desensitizeAndComposeDraft } from "@/lib/ai-engine";

export async function POST(req: Request) {
  const body = await req.json();
  const store = readStore();
  const question =
    store.questions.find((q) => q.id === (body.questionId || store.activeQuestionId)) ||
    store.questions[0];

  if (body.action === "generate_draft") {
    const dialogue = store.dialogues[question.id] || [];
    const draft = desensitizeAndComposeDraft(question, store.whispers, dialogue, store.persona);
    return NextResponse.json({ draft, question });
  }

  return NextResponse.json({ store });
}
