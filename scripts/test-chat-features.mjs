import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const loadDependency = createRequire(import.meta.url);
const scriptDirectory = fileURLToPath(new URL(".", import.meta.url));

// Load TypeScript in memory so these tests do not need another runtime dependency.
function loadModule(file, mocks = {}) {
  const code = ts.transpileModule(fs.readFileSync(path.join(scriptDirectory, "..", file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const loadedModule = { exports: {} };
  new Function("require", "module", "exports", code)(
    name => Object.hasOwn(mocks, name) ? mocks[name] : loadDependency(name), loadedModule, loadedModule.exports,
  );
  return loadedModule.exports;
}

const { readChatResponse } = loadModule("lib/chat-stream.ts");
const result = { message: { role: "assistant", content: "ทดสอบ ☁️" }, sources: [{ id: "source-a", content: "reference", metadata: {}, score: 1 }] };
function chunkedResponse(events) {
  const encoded = new TextEncoder().encode(events.map(event => JSON.stringify(event)).join("\n"));
  return new Response(new ReadableStream({
    start(controller) {
      // One-byte chunks split both JSON frames and multibyte Thai characters.
      for (const byte of encoded) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  }), { headers: { "Content-Type": "application/x-ndjson" } });
}

test("server phases and Thai text survive arbitrary stream boundaries", async () => {
  const phases = [];
  const answer = await readChatResponse(chunkedResponse([
    { type: "phase", phase: "searching" },
    { type: "phase", phase: "answering" },
    { type: "result", ...result },
  ]), phase => phases.push(phase));
  assert.deepEqual(phases, ["searching", "answering"]);
  assert.deepEqual(answer, result);
});

test("quota errors and interrupted streams never become successful answers", async () => {
  await assert.rejects(readChatResponse(chunkedResponse([{ type: "error", error: "โควตาหมด", status: 429 }]), () => {}), /โควตาหมด/);
  await assert.rejects(readChatResponse(chunkedResponse([{ type: "phase", phase: "searching" }]), () => {}), /การเชื่อมต่อขาด/);
  await assert.rejects(readChatResponse(chunkedResponse([{ type: "result", message: {} }]), () => {}), /ไม่สมบูรณ์/);
});

test("JSON compatibility handles successful and failed older servers", async () => {
  assert.deepEqual(await readChatResponse(Response.json(result), () => {}), result);
  await assert.rejects(readChatResponse(Response.json({ error: "server error" }, { status: 500 }), () => {}), /server error/);
  await assert.rejects(readChatResponse(new Response("bad gateway", { status: 502 }), () => {}), /อ่านคำตอบ/);
});

function memoryStorage() {
  const values = new Map();
  return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
function sessionModule() {
  return loadModule("lib/chat-session.ts", {
    react: { useSyncExternalStore(subscribe, getSnapshot) { const unsubscribe = subscribe(() => {}); unsubscribe(); return getSnapshot(); } },
  });
}
const user = { id: "question-a", role: "user", content: "คำถามแรก" };
const answer = { id: "answer-a", ...result.message, sources: result.sources, feedback: "up" };

test("history persists messages, sources, votes, title and the active conversation", () => {
  global.localStorage = memoryStorage();
  const sessions = sessionModule();
  let snapshot = sessions.useChatSessions();
  const firstId = snapshot.active.id;
  assert.notEqual(firstId, "draft");
  snapshot.setMessages([...snapshot.active.messages, user, answer]);
  snapshot = sessions.useChatSessions();
  assert.equal(snapshot.active.title, "คำถามแรก");
  snapshot.startNewConversation();
  snapshot = sessions.useChatSessions();
  const secondId = snapshot.active.id;
  assert.notEqual(secondId, firstId);
  snapshot.setMessages([...snapshot.active.messages, { ...user, id: "question-b", content: "คำถามที่สอง" }]);
  snapshot.openConversation(firstId);
  // A fresh module models a new browser page, with no in-memory state retained.
  snapshot = sessionModule().useChatSessions();
  assert.equal(snapshot.active.id, firstId);
  assert.equal(snapshot.conversations.length, 2);
  assert.deepEqual(snapshot.active.messages.at(-1).sources, result.sources);
  assert.equal(snapshot.active.messages.at(-1).feedback, "up");
});

test("failed local storage keeps the current chat usable and reports persistence failure", () => {
  global.localStorage = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("quota"); } };
  const sessions = sessionModule();
  let snapshot = sessions.useChatSessions();
  assert.equal(snapshot.loaded, true);
  snapshot.setMessages([...snapshot.active.messages, user]);
  snapshot = sessions.useChatSessions();
  assert.equal(snapshot.active.messages.at(-1).content, user.content);
  assert.match(snapshot.storageError, /บันทึกประวัติ/);
});

test("invalid stored conversations are ignored and history stays bounded", () => {
  const sessions = sessionModule();
  assert.deepEqual(sessions.parseSavedSessions(JSON.stringify([{ id: "bad", messages: [{ role: "system" }] }])), []);
  global.localStorage = memoryStorage();
  for (let index = 0; index < 35; index++) {
    const snapshot = sessions.useChatSessions();
    snapshot.startNewConversation();
    const fresh = sessions.useChatSessions();
    fresh.setMessages([...fresh.active.messages, { ...user, id: `question-${index}`, content: `Question ${index}` }]);
  }
  assert.equal(sessions.useChatSessions().conversations.length, 30);
  assert.equal(JSON.parse(localStorage.getItem(sessions.CHAT_STORAGE_KEY)).length, 30);
});

test("feedback API validates input and only acknowledges successful persistence", async () => {
  const writes = [];
  let fail = false;
  const api = loadModule("app/api/feedback/route.ts", {
    "@/lib/chat-log": { appendAnswerFeedback: async entry => { if (fail) throw new Error("disk full"); writes.push(entry); } },
  });
  const post = payload => api.POST(new Request("http://localhost/api/feedback", { method: "POST", body: JSON.stringify(payload) }));
  const payload = { conversationId: "conversation-a", messageId: "answer-a", rating: "up", question: "Question", answer: "Answer" };
  assert.equal((await post({ ...payload, rating: "invalid" })).status, 400);
  assert.equal((await post({ ...payload, answer: "" })).status, 400);
  assert.equal(writes.length, 0);
  assert.equal((await post(payload)).status, 200);
  assert.equal((await post({ ...payload, rating: null })).status, 200);
  assert.equal(writes.length, 2);
  assert.equal(writes[1].rating, null);
  fail = true;
  assert.equal((await post(payload)).status, 503);
});

test("feedback file persistence and storage failures are handled without touching real logs", async () => {
  const writes = [];
  let fail = false;
  const originalUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const logs = loadModule("lib/chat-log.ts", {
      "fs/promises": {
        mkdir: async () => {},
        appendFile: async (file, line) => { if (fail) throw new Error("read-only"); writes.push({ file, entry: JSON.parse(line) }); },
      },
    });
    const feedback = { conversationId: "a", messageId: "b", rating: "down", question: "q", answer: "a", createdAt: new Date().toISOString() };
    await logs.appendAnswerFeedback(feedback);
    assert.match(writes[0].file, /answer_feedback\.jsonl$/);
    assert.deepEqual(writes[0].entry, feedback);
    fail = true;
    await assert.rejects(logs.appendAnswerFeedback(feedback), /storage is unavailable/);
  } finally {
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
  }
});

test("chat endpoint emits real retrieval phases and preserves its JSON contract", async () => {
  const previousProvider = process.env.AI_PROVIDER;
  process.env.AI_PROVIDER = "extractive";
  let allowed = true;
  let searches = 0;
  try {
    const api = loadModule("app/api/chat/route.ts", {
      "@/lib/chat-log": { appendChatLog: async () => {}, getChatLogClientInfo: () => ({}) },
      "@/lib/daily-quota": { DAILY_QUESTION_LIMIT: 20, incrementDailyQuota: async () => ({ allowed }), quotaErrorMessage: () => "โควตาหมด" },
      "@/lib/openai": { chatModel: "test", fallbackChatModel: "test" },
      "@/lib/rag/retriever": { createRetriever: () => ({ search: async () => { searches++; return result.sources; } }), formatSourcesForPrompt: () => "context" },
      "@/lib/uploads": { readUploadAsDataUrl: async () => "" },
    });
    const request = accept => new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: accept },
      body: JSON.stringify({ conversationId: "test", messages: [{ role: "user", content: "อธิบายความกดอากาศ" }] }),
    });
    const json = await api.POST(request("application/json"));
    assert.equal(json.status, 200);
    assert.equal((await json.json()).sources[0].id, "source-a");
    const phases = [];
    const streamed = await readChatResponse(await api.POST(request("application/x-ndjson")), phase => phases.push(phase));
    assert.equal(streamed.sources[0].id, "source-a");
    assert.deepEqual(phases, ["searching", "answering"]);
    assert.equal(searches, 2);
    allowed = false;
    await assert.rejects(readChatResponse(await api.POST(request("application/x-ndjson")), () => {}), /โควตาหมด/);
    assert.equal(searches, 2);
  } finally {
    if (previousProvider === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previousProvider;
  }
});

test("database feedback remains durable when the local file is unavailable", async () => {
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgres://test-only.invalid/feedback";
  const queries = [];
  try {
    const logs = loadModule("lib/chat-log.ts", {
      pg: { Pool: class { async query(sql, values) { queries.push({ sql, values }); return { rows: [] }; } } },
      "fs/promises": { mkdir: async () => {}, appendFile: async () => { throw new Error("read-only"); } },
    });
    const feedback = { conversationId: "conversation-a", messageId: "answer-a", rating: "up", question: "A question", answer: "An answer", createdAt: new Date().toISOString() };
    await logs.appendAnswerFeedback(feedback);
    await logs.appendAnswerFeedback({ ...feedback, rating: null });
    assert.equal(queries.length, 3);
    assert.match(queries[1].sql, /on conflict/);
    assert(!queries[1].sql.includes(feedback.question));
    assert.equal(queries[1].values[2], "up");
    assert.equal(queries[2].values[2], null);
  } finally {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});
