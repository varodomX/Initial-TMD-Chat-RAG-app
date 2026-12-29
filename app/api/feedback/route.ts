import { NextResponse } from "next/server";
import { appendAnswerFeedback } from "@/lib/chat-log";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 150000) return NextResponse.json({ error: "ข้อมูลมีขนาดใหญ่เกินไป" }, { status: 413 });
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  if (!body || typeof body !== "object" ||
    typeof body.conversationId !== "string" || !body.conversationId || body.conversationId.length > 100 ||
    typeof body.messageId !== "string" || !body.messageId || body.messageId.length > 100 ||
    !["up", "down", null].includes(body.rating) ||
    typeof body.question !== "string" || body.question.length > 20000 ||
    typeof body.answer !== "string" || !body.answer.trim() || body.answer.length > 100000) {
    return NextResponse.json({ error: "ข้อมูลคะแนนไม่ถูกต้อง" }, { status: 400 });
  }
  try {
    await appendAnswerFeedback({
      conversationId: body.conversationId,
      messageId: body.messageId,
      rating: body.rating,
      question: body.question,
      answer: body.answer,
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "บันทึกคะแนนไม่สำเร็จ กรุณาลองอีกครั้ง" }, { status: 503 });
  }
}
