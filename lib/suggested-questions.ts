export const SUGGESTED_QUESTIONS = [
  { question: "รหัส SYNOP ww 62 หมายถึงอะไร?", topic: 0 },
  { question: "เมฆคิวมูลัสกับคิวมูโลนิมบัสต่างกันอย่างไร?", topic: 1 },
  { question: "สถานีอุตุนิยมวิทยาขอนแก่นตรวจวัดอะไรบ้าง?", topic: 2 },
  { question: "ช่วยอธิบายวิธีอ่านรหัส SYNOP เบื้องต้น", topic: 0 },
  { question: "รหัส ww กับ W1W2 ใน SYNOP ต่างกันอย่างไร?", topic: 0 },
  { question: "รหัสทิศทางและความเร็วลมใน SYNOP อ่านอย่างไร?", topic: 0 },
  { question: "เมฆชนิดใดที่มักเกี่ยวข้องกับฝนฟ้าคะนอง?", topic: 1 },
  { question: "เมฆชั้นสูง ชั้นกลาง และชั้นต่ำสังเกตอย่างไร?", topic: 1 },
  { question: "เมฆเซอร์รัสมีลักษณะอย่างไร?", topic: 1 },
  { question: "ฝนเล็กน้อย ปานกลาง และหนัก แบ่งเกณฑ์อย่างไร?", topic: 2 },
  { question: "ความชื้นสัมพัทธ์กับจุดน้ำค้างต่างกันอย่างไร?", topic: 2 },
  { question: "ความกดอากาศเกี่ยวข้องกับสภาพอากาศอย่างไร?", topic: 2 },
];

export type SuggestedQuestion = (typeof SUGGESTED_QUESTIONS)[number];

export function pickSuggestedQuestions(previous: SuggestedQuestion[] = []) {
  const excluded = new Set(previous.map(({ question }) => question));
  const candidates = SUGGESTED_QUESTIONS.filter(
    ({ question }) => !excluded.has(question),
  );

  // Shuffle a copy so each refresh offers three distinct, unseen choices.
  for (let index = candidates.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [candidates[index], candidates[other]] = [candidates[other], candidates[index]];
  }

  return candidates.slice(0, 3);
}
