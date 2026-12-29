import type { ChatMessage, RagSource } from "./rag/types";

export type ChatPhase = "searching" | "answering";
export type ChatResult = { message: ChatMessage; sources: RagSource[] };

function validateResult(value: unknown): ChatResult {
  const result = value as ChatResult | undefined;
  if (!result?.message || result.message.role !== "assistant" || typeof result.message.content !== "string") {
    throw new Error("คำตอบจากเซิร์ฟเวอร์ไม่สมบูรณ์ กรุณาลองอีกครั้ง");
  }
  return { message: result.message, sources: Array.isArray(result.sources) ? result.sources : [] };
}

/** Read actual server progress; also accept JSON from older servers. */
export async function readChatResponse(response: Response, onPhase: (phase: ChatPhase) => void): Promise<ChatResult> {
  if (!response.headers.get("Content-Type")?.includes("application/x-ndjson")) {
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { throw new Error("อ่านคำตอบจากเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองอีกครั้ง"); }
    if (!response.ok) throw new Error(data.error || "ส่งข้อความไม่สำเร็จ");
    return validateResult(data);
  }
  if (!response.ok || !response.body) throw new Error("เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: ChatResult | undefined;
  const consume = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.type === "error") throw new Error(event.error || "ตอบคำถามไม่สำเร็จ");
    if (event.type === "phase" && (event.phase === "searching" || event.phase === "answering")) onPhase(event.phase);
    if (event.type === "result") result = validateResult(event);
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      lines.forEach(consume);
    }
    buffer += decoder.decode();
    consume(buffer);
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  if (!result) throw new Error("การเชื่อมต่อขาดก่อนรับคำตอบครบ กรุณาลองอีกครั้ง");
  return result;
}
