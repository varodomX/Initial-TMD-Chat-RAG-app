"use client";

import { useSyncExternalStore } from "react";
import type { ChatMessage, RagSource } from "./rag/types";

export type Feedback = "up" | "down" | null;
export type SavedMessage = ChatMessage & {
  id: string;
  createdAt?: string;
  sources?: RagSource[];
  feedback?: Feedback;
};
export type Conversation = {
  id: string;
  title: string;
  updatedAt: string;
  messages: SavedMessage[];
};
type SessionState = {
  conversations: Conversation[];
  activeId: string;
  loaded: boolean;
  storageError: string;
};

export const CHAT_STORAGE_KEY = "tmd-chat-sessions-v1";
const MAX_CONVERSATIONS = 30;
const welcomeMessage: SavedMessage = {
  id: "welcome",
  role: "assistant",
  content: "สวัสดีครับ ผมคือน้องแก่นฟ้า จาก TMD KhonKaen Chat ถามเรื่องอุตุนิยมวิทยา รหัส SYNOP หรือข้อมูลสถานีขอนแก่นได้เลยครับ",
};

function emptyConversation(id: string): Conversation {
  return { id, title: "แชตใหม่", updatedAt: "", messages: [{ ...welcomeMessage }] };
}

const initialState: SessionState = {
  conversations: [emptyConversation("draft")],
  activeId: "draft",
  loaded: false,
  storageError: "",
};
let state = initialState;
const listeners = new Set<() => void>();

/** Invalid or older browser data must never prevent opening a fresh chat. */
export function parseSavedSessions(raw: string | null): Conversation[] {
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  const seenIds = new Set<string>();
  return parsed.filter((item): item is Conversation => {
    if (!item || typeof item !== "object") return false;
    const conversation = item as Conversation;
    if (typeof conversation.id !== "string" || !conversation.id || seenIds.has(conversation.id) ||
      typeof conversation.title !== "string" || typeof conversation.updatedAt !== "string" ||
      !Number.isFinite(Date.parse(conversation.updatedAt)) ||
      !Array.isArray(conversation.messages) || conversation.messages.length < 2) return false;
    const valid = conversation.messages.every((message) =>
      message && typeof message.id === "string" && typeof message.content === "string" &&
      (message.role === "user" || message.role === "assistant") &&
      (message.sources === undefined || (Array.isArray(message.sources) && message.sources.every(source =>
        source && typeof source.id === "string" && typeof source.content === "string" &&
        source.metadata && typeof source.metadata === "object",
      ))) &&
      (message.images === undefined || (Array.isArray(message.images) && message.images.every(image =>
        image && typeof image.url === "string" && typeof image.name === "string",
      ))),
    );
    if (valid) seenIds.add(conversation.id);
    return valid;
  }).slice(0, MAX_CONVERSATIONS);
}

function publish() {
  for (const listener of listeners) listener();
}

function persist() {
  try {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(
      state.conversations.filter(item => item.messages.some(message => message.role === "user")),
    ));
    localStorage.setItem(`${CHAT_STORAGE_KEY}-active`, state.activeId);
    state = { ...state, storageError: "" };
  } catch {
    state = { ...state, storageError: "บันทึกประวัติในเบราว์เซอร์ไม่สำเร็จ แชตยังใช้งานได้ แต่ประวัติอาจหายเมื่อปิดหน้านี้" };
  }
  publish();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!state.loaded) {
    try {
      const saved = parseSavedSessions(localStorage.getItem(CHAT_STORAGE_KEY));
      const conversations = saved.length ? saved : [emptyConversation(crypto.randomUUID())];
      const activeId = localStorage.getItem(`${CHAT_STORAGE_KEY}-active`);
      state = {
        conversations: conversations.length ? conversations : initialState.conversations,
        activeId: conversations.find(item => item.id === activeId)?.id ?? conversations[0]?.id ?? "draft",
        loaded: true,
        storageError: "",
      };
    } catch {
      const conversation = emptyConversation(crypto.randomUUID());
      state = { conversations: [conversation], activeId: conversation.id, loaded: true, storageError: "อ่านประวัติเดิมไม่ได้ เริ่มแชตใหม่ได้ตามปกติ" };
    }
    publish();
  }
  return () => { listeners.delete(listener); };
}

function setMessages(update: SavedMessage[] | ((messages: SavedMessage[]) => SavedMessage[])) {
  const active = state.conversations.find(item => item.id === state.activeId)!;
  const messages = typeof update === "function" ? update(active.messages) : update;
  const firstQuestion = messages.find(message => message.role === "user");
  const changed = {
    ...active,
    messages,
    title: firstQuestion?.content.slice(0, 70) || "แชตใหม่",
    updatedAt: new Date().toISOString(),
  };
  state = { ...state, conversations: [changed, ...state.conversations.filter(item => item.id !== active.id)].slice(0, MAX_CONVERSATIONS) };
  persist();
}

function startNewConversation() {
  const conversation = emptyConversation(crypto.randomUUID());
  state = {
    ...state,
    activeId: conversation.id,
    conversations: [conversation, ...state.conversations.filter(item => item.messages.length > 1)].slice(0, MAX_CONVERSATIONS),
  };
  persist();
}

function openConversation(id: string) {
  if (!state.conversations.some(item => item.id === id)) return;
  state = { ...state, activeId: id };
  persist();
}

export function useChatSessions() {
  const snapshot = useSyncExternalStore(subscribe, () => state, () => initialState);
  const active = snapshot.conversations.find(item => item.id === snapshot.activeId)!;
  return { ...snapshot, active, setMessages, startNewConversation, openConversation };
}
