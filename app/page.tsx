"use client";

/* eslint-disable @next/next/no-img-element */

import { type ClipboardEvent, type FormEvent, useEffect, useRef, useState } from "react";
import { useChatSessions, type SavedMessage as Message, type Feedback } from "@/lib/chat-session";
import { readChatResponse } from "@/lib/chat-stream";
import { ConnectionStatus, type RequestPhase } from "./components/connection-status";
import { WeatherMascot } from "./components/weather-mascot";
import { pickSuggestedQuestions, SUGGESTED_QUESTIONS } from "@/lib/suggested-questions";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  CloudSun,
  Copy,
  Database,
  History,
  MapPin,
  Menu,
  MessageSquare,
  Plus,
  Radio,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  Shuffle,
  Sparkles,
  ImagePlus,
  Loader2,
  Send,
  X,
} from "lucide-react";

const TOPICS = [
  { title: "ถอดรหัส SYNOP", description: "เข้าใจรหัสรายงานอากาศ", prompt: "ช่วยอธิบายรหัส SYNOP ww 62 ให้หน่อย", icon: Radio, tone: "blue" },
  { title: "รู้จักเมฆบนท้องฟ้า", description: "ชนิดเมฆและลักษณะที่สังเกตได้", prompt: "เมฆแต่ละชนิดมีลักษณะต่างกันอย่างไร", icon: CloudSun, tone: "amber" },
  { title: "ข้อมูลสถานีขอนแก่น", description: "ค้นความรู้เกี่ยวกับสถานี", prompt: "ขอข้อมูลเกี่ยวกับสถานีอุตุนิยมวิทยาขอนแก่น", icon: MapPin, tone: "mint" },
];

function QuestionSuggestions({
  onSelect,
}: {
  onSelect: (question: string) => void;
}) {
  // Keep the server and first client render identical before randomizing.
  const [questions, setQuestions] = useState(SUGGESTED_QUESTIONS.slice(0, 3));

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setQuestions(pickSuggestedQuestions());
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <section className="question-suggestions" aria-label="คำถามแนะนำ">
      <div className="suggestions-heading">
        <h3><Sparkles size={14} /> ลองถามแก่นฟ้า</h3>
        <button
          className="shuffle-questions"
          type="button"
          onClick={() => setQuestions((previous) => pickSuggestedQuestions(previous))}
        >
          <Shuffle size={14} /> สุ่มคำถามใหม่
        </button>
      </div>
      <div className="suggestion-grid" aria-live="polite" aria-atomic="true">
        {questions.map(({ question, topic }) => {
          const { title, icon: Icon, tone } = TOPICS[topic];
          return (
            <button
              className={`suggestion-card ${tone}`}
              key={question}
              type="button"
              onClick={() => onSelect(question)}
            >
              <span className="suggestion-icon"><Icon size={21} /></span>
              <ArrowUpRight className="suggestion-arrow" size={17} />
              <strong>{question}</strong>
              <span>{title}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function MessageText({ content }: { content: string }) {
  return <div className="message-text">{content.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**")
      ? <strong key={index}>{part.slice(2, -2)}</strong>
      : <span key={index}>{part}</span>,
  )}</div>;
}

const MAX_UPLOAD_IMAGE_SIDE = 1600;
const UPLOAD_IMAGE_QUALITY = 0.82;

async function optimizeImageForUpload(file: File) {
  if (!file.type.startsWith("image/") || file.type === "image/gif") {
    return file;
  }

  const imageUrl = URL.createObjectURL(file);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("อ่านรูปไม่สำเร็จ"));
      element.src = imageUrl;
    });

    const scale = Math.min(
      1,
      MAX_UPLOAD_IMAGE_SIDE / Math.max(image.naturalWidth, image.naturalHeight),
    );

    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));

    if (scale === 1 && file.size <= 1.5 * 1024 * 1024) {
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) return file;

    context.drawImage(image, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", UPLOAD_IMAGE_QUALITY),
    );

    if (!blob) return file;

    const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

async function parseJsonResponse(response: Response) {
  const text = await response.text();

  if (!text) {
    return {
      error: response.ok
        ? "เซิร์ฟเวอร์ตอบกลับว่างเปล่า"
        : `เซิร์ฟเวอร์ตอบกลับว่างเปล่า (${response.status})`,
    };
  }

  try {
    return JSON.parse(text);
  } catch {
    return {
      error: response.ok
        ? "เซิร์ฟเวอร์ตอบกลับไม่ใช่ JSON"
        : text.slice(0, 300) || `เซิร์ฟเวอร์ตอบกลับไม่ใช่ JSON (${response.status})`,
    };
  }
}

export default function Home() {
  const { active, conversations, loaded, storageError, setMessages, startNewConversation, openConversation } = useChatSessions();
  const conversationId = active.id;
  const messages = active.messages;
  const sources = [...messages].reverse().find(message => message.role === "assistant")?.sources ?? [];
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [selectedImage, setSelectedImage] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [phase, setPhase] = useState<RequestPhase>("idle");
  const isLoading = phase === "uploading" || phase === "sending" || phase === "searching" || phase === "answering";
  const requestLockRef = useRef(false);
  const [failedRequest, setFailedRequest] = useState<{ context: Message[]; replaceId?: string } | null>(null);
  const [feedbackPending, setFeedbackPending] = useState<string | null>(null);
  const feedbackLockRef = useRef(false);
  const [feedbackNotice, setFeedbackNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copyError, setCopyError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const canSubmit =
    (input.trim().length > 0 || Boolean(selectedImage)) && !isLoading && loaded;
  const sourceCount = sources.length;
  const isWelcome = messages.length === 1;

  useEffect(() => {
    if (loaded && messages.length > 1) {
      endRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        block: "end",
      });
    }
  }, [messages, isLoading, loaded]);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  function chooseTopic(prompt: string) {
    setInput(prompt);
    setMenuOpen(false);
    inputRef.current?.focus();
  }

  async function copyMessage(content: string, index: number) {
    try {
      await navigator.clipboard.writeText(content);
      setCopyError("");
      setCopiedIndex(index);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedIndex(null), 2000);
    } catch {
      setCopyError("คัดลอกไม่สำเร็จ กรุณาเลือกข้อความแล้วคัดลอกอีกครั้ง");
    }
  }

  function removeSelectedImage() {
    if (selectedImage) {
      URL.revokeObjectURL(selectedImage.previewUrl);
    }

    setSelectedImage(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function onImageSelected(file?: File) {
    if (!file || requestLockRef.current) return;

    if (!file.type.startsWith("image/")) {
      setError("กรุณาเลือกไฟล์รูปภาพ");
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      setError("ไฟล์รูปต้องไม่เกิน 8 MB");
      return;
    }

    setError("");

    void (async () => {
      try {
        const optimizedFile = await optimizeImageForUpload(file);

        removeSelectedImage();
        setSelectedImage({
          file: optimizedFile,
          previewUrl: URL.createObjectURL(optimizedFile),
        });
      } catch (caught) {
        setError(
          caught instanceof Error ? caught.message : "เตรียมรูปสำหรับอัปโหลดไม่สำเร็จ",
        );
      }
    })();
  }

  function onImagePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const imageItem = Array.from(event.clipboardData.items).find(
      (item) => item.kind === "file" && item.type.startsWith("image/"),
    );

    if (!imageItem) return;

    const file = imageItem.getAsFile();
    if (!file) return;

    event.preventDefault();

    const extension =
      file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1] || "png";
    const namedFile =
      file.name && file.name !== "image.png"
        ? file
        : new File([file], `pasted-image-${crypto.randomUUID()}.${extension}`, {
            type: file.type,
          });

    onImageSelected(namedFile);
    inputRef.current?.focus();
  }

  async function uploadSelectedImage() {
    if (!selectedImage) return undefined;

    const formData = new FormData();
    formData.append("file", selectedImage.file);

    const response = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });
    const data = await parseJsonResponse(response);

    if (!response.ok) {
      throw new Error(data.error || "อัปโหลดรูปไม่สำเร็จ");
    }

    return data.image as { name: string; url: string };
  }

  async function requestAnswer(context: Message[], replaceId?: string) {
    setPhase("sending");
    setFailedRequest({ context, replaceId });
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
      body: JSON.stringify({
        conversationId,
        // UI sources, ratings and IDs are not part of the model context.
        messages: context.map(({ role, content, imageName, imageUrl, images }) => ({ role, content, imageName, imageUrl, images })),
      }),
    });
    const data = await readChatResponse(response, setPhase);
    const answer: Message = {
      ...data.message,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      sources: data.sources,
      feedback: null,
    };
    setMessages(current => replaceId
      ? current.map(message => message.id === replaceId ? answer : message)
      : [...current, answer]);
    setFailedRequest(null);
  }

  async function sendMessage(nextInput?: string) {
    const content = (nextInput ?? input).trim();
    if ((!content && !selectedImage) || requestLockRef.current || feedbackLockRef.current || !loaded) return;
    requestLockRef.current = true;
    setPhase(selectedImage ? "uploading" : "sending");
    setError("");
    setFailedRequest(null);
    setFeedbackNotice("");
    try {
      const image = await uploadSelectedImage();
      const userMessage: Message = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        role: "user",
        content: content || "ช่วยวิเคราะห์รูปนี้ให้หน่อย",
        imageName: image?.name,
        imageUrl: image?.url,
      };
      const context = [...messages, userMessage];
      setMessages(context);
      setInput("");
      removeSelectedImage();
      await requestAnswer(context);
      setPhase("idle");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "เกิดข้อผิดพลาด");
      setPhase("error");
    } finally {
      requestLockRef.current = false;
      inputRef.current?.focus();
    }
  }

  async function retryAnswer(context: Message[], replaceId?: string) {
    if (requestLockRef.current || feedbackLockRef.current || !loaded) return;
    requestLockRef.current = true;
    setError("");
    setFeedbackNotice("");
    try {
      await requestAnswer(context, replaceId);
      setPhase("idle");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ตอบใหม่ไม่สำเร็จ");
      setPhase("error");
    } finally {
      requestLockRef.current = false;
      inputRef.current?.focus();
    }
  }

  async function rateAnswer(message: Message, index: number, rating: Exclude<Feedback, null>) {
    if (feedbackLockRef.current || requestLockRef.current) return;
    const nextRating = message.feedback === rating ? null : rating;
    const question = messages.slice(0, index).reverse().find(item => item.role === "user");
    feedbackLockRef.current = true;
    setFeedbackPending(message.id);
    setFeedbackNotice("");
    setCopyError("");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, messageId: message.id, rating: nextRating, question: question?.content || "", answer: message.content }),
      });
      const data = await parseJsonResponse(response);
      if (!response.ok || data.ok !== true) throw new Error(data.error || "บันทึกคะแนนไม่สำเร็จ");
      setMessages(current => current.map(item => item.id === message.id ? { ...item, feedback: nextRating } : item));
      setFeedbackNotice(nextRating ? "ขอบคุณสำหรับความคิดเห็นครับ บันทึกคะแนนแล้ว" : "ยกเลิกคะแนนแล้ว");
    } catch (caught) {
      setCopyError(caught instanceof Error ? caught.message : "บันทึกคะแนนไม่สำเร็จ");
    } finally {
      feedbackLockRef.current = false;
      setFeedbackPending(null);
    }
  }

  function resetConversationUi() {
    setMenuOpen(false);
    setCopiedIndex(null);
    setCopyError("");
    setFeedbackNotice("");
    setFailedRequest(null);
    setPhase("idle");
    removeSelectedImage();
    setInput("");
    setError("");
  }

  function resumeConversation(id: string) {
    if (requestLockRef.current || feedbackLockRef.current) return;
    resetConversationUi();
    openConversation(id);
    inputRef.current?.focus();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage();
  }

  function startNewChat() {
    if (requestLockRef.current || feedbackLockRef.current || !loaded) return;
    resetConversationUi();
    startNewConversation();
    inputRef.current?.focus();
  }

  return (
    <main className="weather-app">
      {menuOpen && <button className="sidebar-backdrop" aria-label="ปิดเมนู" onClick={() => setMenuOpen(false)} />}
      <aside id="chat-sidebar" className={`weather-sidebar ${menuOpen ? "is-open" : ""}`}>
        <div className="sidebar-brand">
          <span className="brand-mark"><WeatherMascot compact /></span>
          <div><span className="brand-eyebrow">THAI METEOROLOGICAL DEPARTMENT</span><h1>TMD KhonKaen<span>ผู้ช่วยอุตุนิยมวิทยา</span></h1></div>
          <button className="icon-button mobile-close" aria-label="ปิดเมนู" onClick={() => setMenuOpen(false)}><X size={19} /></button>
        </div>
        <button className="new-chat-button" onClick={startNewChat} disabled={isLoading || !!feedbackPending || !loaded} type="button"><Plus size={18} />เริ่มแชตใหม่<Plus className="new-chat-end" size={14} /></button>
        <nav className="sidebar-nav" aria-label="เมนูหลัก">
          <span className="section-label">พื้นที่ทำงาน</span>
          <button className="nav-item active" onClick={() => setMenuOpen(false)} aria-current="page"><MessageSquare size={18} />สนทนากับแก่นฟ้า<span className="nav-dot" /></button>
          <a className="nav-item" href="#recent-conversations" onClick={(event) => { event.preventDefault(); document.getElementById("recent-conversations")?.focus(); }}><History size={18} />ประวัติการสนทนา<ChevronRight size={14} /></a>
        </nav>
        <section className="recent-conversations" id="recent-conversations" tabIndex={-1} aria-label="ประวัติการสนทนา">
          <h2 className="section-label">แชตล่าสุด</h2>
          <div className="recent-chat-list">
            {conversations.filter(item => item.messages.some(message => message.role === "user")).map(item => (
              <button key={item.id} className={`recent-chat ${item.id === conversationId ? "selected" : ""}`} disabled={isLoading || !!feedbackPending} onClick={() => resumeConversation(item.id)} aria-current={item.id === conversationId ? "true" : undefined} title={item.title}>
                <MessageSquare size={14} /><span>{item.title}<time dateTime={item.updatedAt}>{new Date(item.updatedAt).toLocaleDateString("th-TH", { day: "numeric", month: "short" })}</time></span>
              </button>
            ))}
            {loaded && !conversations.some(item => item.messages.length > 1) && <p className="history-empty">เริ่มถาม แล้วแชตจะปรากฏที่นี่</p>}
          </div>
          <p className="history-device-note">เก็บ 30 แชตล่าสุดในเบราว์เซอร์นี้</p>
        </section>
        <section className="sidebar-topics">
          <h2 className="section-label">เริ่มต้นจากเรื่องที่สนใจ</h2>
          {TOPICS.map(({ title, prompt, icon: Icon }) => <button className="topic-link" key={title} onClick={() => chooseTopic(prompt)}><Icon size={17} />{title}<ChevronRight size={14} /></button>)}
        </section>
        <section className="knowledge-panel">
          <div className="knowledge-title"><span className="knowledge-icon"><BookOpen size={18} /></span><h2>ตอบจากคลังความรู้</h2></div>
          <p>ค้นเอกสารอุตุนิยมวิทยาเพื่อช่วยตอบคำถาม พร้อมแหล่งข้อมูลอ้างอิง</p>
          <div className="knowledge-status"><span className="status-dot" />{sourceCount ? `ใช้เอกสารอ้างอิง ${sourceCount} รายการ` : "ค้นข้อมูลเมื่อคุณส่งคำถาม"}</div>
        </section>
        <div className="sidebar-footer"><span className="location-icon"><MapPin size={17} /></span><div>สถานีอุตุนิยมวิทยาขอนแก่น<span>Khon Kaen, Thailand</span></div></div>
      </aside>

      <section className="weather-workspace">
        <header className="workspace-header">
          <div className="workspace-heading"><button className="icon-button menu-toggle" aria-label="เปิดเมนู" aria-expanded={menuOpen} aria-controls="chat-sidebar" onClick={() => setMenuOpen(true)}><Menu size={21} /></button><span className="header-symbol"><CloudSun size={21} /></span><div>น้องแก่นฟ้า<span>ผู้ช่วยเรื่องฟ้า ฝน และอุตุนิยมวิทยา</span></div></div>
          <div className="header-actions">
            <ConnectionStatus phase={phase} />
            <button className="icon-button mobile-new-chat" aria-label="เริ่มแชตใหม่" disabled={isLoading || !!feedbackPending || !loaded} onClick={startNewChat}><Plus size={21} /></button>
          </div>
        </header>

        <div className="conversation-scroll" role="region" aria-label="บทสนทนา" tabIndex={0}>
          <div className={`conversation-content ${isWelcome ? "welcome-content" : ""}`}>
            {isWelcome ? (
              <section className="welcome-panel">
                <div className="welcome-illustration"><span className="orbit orbit-one" /><span className="orbit orbit-two" /><span className="weather-spark spark-one">✦</span><span className="weather-spark spark-two">✧</span><WeatherMascot /><span className="illustration-tag"><CloudSun size={14} /> ถามฟ้า ถามฝน</span></div>
                <span className="welcome-eyebrow"><span /> YOUR WEATHER COMPANION</span>
                <h2>เรื่องฟ้า เรื่องฝน<br />ให้<span>แก่นฟ้า</span>ช่วยนะครับ</h2>
                <p className="welcome-description">สวัสดีครับ ผมคือน้องแก่นฟ้า ผู้ช่วยอุตุนิยมวิทยาของคุณ<br className="desktop-break" /> ถามเรื่องรหัส SYNOP ชนิดเมฆ หรือข้อมูลสถานีขอนแก่นได้เลย</p>
                <QuestionSuggestions key={conversationId} onSelect={chooseTopic} />
                <div className="welcome-tip"><ImagePlus size={15} /> แนบภาพเมฆ เพื่อให้ช่วยวิเคราะห์ได้ด้วยนะครับ</div>
              </section>
            ) : <div className="message-list" role="log" aria-label="ข้อความสนทนา" aria-live="polite" aria-relevant="additions">
              {messages.map((message, index) => <article className={`chat-message ${message.role}`} key={message.id}>
                <div className="message-avatar">{message.role === "assistant" ? <WeatherMascot compact /> : "คุณ"}</div>
                <div className="message-body"><div className="message-author">{message.role === "assistant" ? "น้องแก่นฟ้า" : "คุณ"}{message.role === "assistant" && <span>AI</span>}</div>
                  <div className="message-bubble">
                    {message.images?.length ? <div className="message-images">{message.images.map((image) => <figure key={`${image.url}-${image.name}`}><img alt={image.name} src={image.url} /><figcaption>{image.name}</figcaption></figure>)}</div> : message.imageUrl ? <img className="uploaded-image" alt={message.imageName || "รูปภาพที่แนบ"} src={message.imageUrl} /> : null}
                    <MessageText content={message.content} />
                  </div>
                  {message.role === "assistant" && index > 0 && <>
                    {message.sources?.length ? <details className="source-panel answer-sources"><summary><Database size={15} />แหล่งข้อมูลประกอบคำตอบ<span>{message.sources.length} รายการ</span><ChevronRight size={15} /></summary><div className="source-list">{message.sources.map((source, sourceIndex) => <article key={`${source.id}-${sourceIndex}`}><span className="source-number">{sourceIndex + 1}</span><div><h3>{String(source.metadata.title || source.metadata.source || source.id)}{typeof source.metadata.page === "number" ? ` · หน้า ${source.metadata.page}` : ""}</h3><p>{source.content}</p></div></article>)}</div></details> : <p className="no-sources">คำตอบนี้ไม่มีเอกสารอ้างอิงแนบมา</p>}
                    <div className="answer-actions">
                      <button className="copy-button" onClick={() => void copyMessage(message.content, index)} aria-label="คัดลอกคำตอบ">{copiedIndex === index ? <Check size={13} /> : <Copy size={13} />}{copiedIndex === index ? "คัดลอกแล้ว" : "คัดลอก"}</button>
                      <button className="copy-button retry-answer" disabled={isLoading || !!feedbackPending} onClick={() => void retryAnswer(messages.slice(0, index), message.id)}><RotateCcw size={13} />ลองตอบใหม่</button>
                      <div className="rating-buttons" aria-label="ให้คะแนนคำตอบ">
                        <button className="icon-button" aria-label="คำตอบมีประโยชน์" aria-pressed={message.feedback === "up"} disabled={isLoading || !!feedbackPending} onClick={() => void rateAnswer(message, index, "up")}><ThumbsUp size={14} /></button>
                        <button className="icon-button" aria-label="คำตอบควรปรับปรุง" aria-pressed={message.feedback === "down"} disabled={isLoading || !!feedbackPending} onClick={() => void rateAnswer(message, index, "down")}><ThumbsDown size={14} /></button>
                        {feedbackPending === message.id && <Loader2 className="animate-spin" size={13} aria-label="กำลังบันทึกคะแนน" />}
                      </div>
                    </div>
                  </>}
                  {message.role === "user" && index === messages.length - 1 && !isLoading && <button className="copy-button retry-pending" disabled={!!feedbackPending} onClick={() => void retryAnswer(messages)}><RotateCcw size={13} />ลองส่งอีกครั้ง</button>}
                </div>
              </article>)}
              {isLoading && <div className="loading-message" role="status"><Loader2 className="animate-spin" size={17} /><span>{phase === "uploading" ? "กำลังอัปโหลดรูปภาพ" : phase === "answering" ? "แก่นฟ้ากำลังเรียบเรียงคำตอบ" : phase === "searching" ? "แก่นฟ้ากำลังค้นข้อมูลอ้างอิง" : "กำลังส่งคำถามให้แก่นฟ้า"}<span className="loading-dots">...</span></span></div>}
            </div>}

            {!isWelcome && !isLoading && <QuestionSuggestions key={conversationId} onSelect={chooseTopic} />}
            <div ref={endRef} />
          </div>
        </div>

        <div className="composer-area">
          {storageError && <div className="storage-notice" role="status">{storageError}</div>}
          {feedbackNotice && <p className="feedback-notice" role="status"><Check size={13} />{feedbackNotice}</p>}
          {(error || copyError) && <div className="chat-error" role="alert"><span>{error || copyError}</span>{error && <button className="error-retry" disabled={isLoading || !!feedbackPending} onClick={() => failedRequest ? void retryAnswer(failedRequest.context, failedRequest.replaceId) : void sendMessage()}><RotateCcw size={14} />ลองอีกครั้ง</button>}</div>}
          <form className="chat-composer" onSubmit={onSubmit}>
            {selectedImage && <div className="attachment-preview"><img alt={selectedImage.file.name} src={selectedImage.previewUrl} /><div><strong>รูปภาพที่แนบ</strong><span>{selectedImage.file.name}</span></div><button aria-label="นำรูปภาพออก" className="icon-button" onClick={removeSelectedImage} type="button"><X size={17} /></button></div>}
            <textarea ref={inputRef} disabled={phase === "uploading" || !loaded} aria-label="คำถามถึงน้องแก่นฟ้า" onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void sendMessage(); } }} onPaste={onImagePaste} placeholder="วันนี้อยากรู้เรื่องอากาศอะไร ถามแก่นฟ้าได้เลย…" rows={2} value={input} />
            <div className="composer-toolbar"><input accept="image/gif,image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => onImageSelected(event.target.files?.[0])} ref={fileInputRef} type="file" /><button aria-label="แนบรูปภาพ" className="attach-button" onClick={() => fileInputRef.current?.click()} disabled={isLoading} type="button"><ImagePlus size={18} /><span>แนบรูปภาพ</span></button><span className="keyboard-hint">Enter เพื่อส่ง · Shift + Enter ขึ้นบรรทัดใหม่</span><button aria-label="ส่งข้อความ" className="send-button" disabled={!canSubmit} type="submit">{isLoading ? <Loader2 className="animate-spin" size={17} /> : <Send size={17} />}<span>ส่งข้อความ</span></button></div>
          </form>
          <p className="composer-disclaimer"><Sparkles size={12} /> แก่นฟ้าเป็นผู้ช่วย AI ควรตรวจสอบข้อมูลสำคัญกับประกาศกรมอุตุนิยมวิทยา</p>
        </div>
      </section>
    </main>
  );
}
