"use client";

/* eslint-disable @next/next/no-img-element */

import { type ClipboardEvent, type FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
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
  Shuffle,
  Sparkles,
  ImagePlus,
  Loader2,
  Send,
  X,
} from "lucide-react";

type Message = {
  role: "user" | "assistant";
  content: string;
  imageName?: string;
  imageUrl?: string;
  images?: ChatImage[];
};

type ChatImage = {
  name: string;
  url: string;
};

type Source = {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  score: number;
};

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
  const [conversationId, setConversationId] = useState(() => crypto.randomUUID());
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "สวัสดีครับ ผมคือน้องแก่นฟ้า จาก TMD KhonKaen Chat ถามเรื่องอุตุนิยมวิทยา รหัส SYNOP หรือข้อมูลสถานีขอนแก่นได้เลยครับ",
    },
  ]);
  const [sources, setSources] = useState<Source[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [selectedImage, setSelectedImage] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copyError, setCopyError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const canSubmit =
    (input.trim().length > 0 || Boolean(selectedImage)) && !isLoading;
  const sourceCount = sources.length;
  const isWelcome = messages.length === 1;

  useEffect(() => {
    if (messages.length > 1) {
      endRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        block: "end",
      });
    }
  }, [messages, isLoading]);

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
    if (!file) return;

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
        : new File([file], `pasted-image-${Date.now()}.${extension}`, {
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

  async function sendMessage(nextInput?: string) {
    const content = (nextInput ?? input).trim();
    if ((!content && !selectedImage) || isLoading) return;

    setIsLoading(true);
    setError("");

    try {
      const image = await uploadSelectedImage();
      const userMessage: Message = {
        role: "user",
        content: content || "ช่วยวิเคราะห์รูปนี้ให้หน่อย",
        imageName: image?.name,
        imageUrl: image?.url,
      };
      const nextMessages: Message[] = [...messages, userMessage];

      setMessages(nextMessages);
      setInput("");
      removeSelectedImage();

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, messages: nextMessages }),
      });
      const data = await parseJsonResponse(response);

      if (!response.ok) {
        throw new Error(data.error || "ส่งข้อความไม่สำเร็จ");
      }

      setMessages((current) => [...current, data.message]);
      setSources(data.sources ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "เกิดข้อผิดพลาด");
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage();
  }

  function startNewChat() {
    if (isLoading) return;
    setMenuOpen(false);
    setCopiedIndex(null);
    setCopyError("");
    removeSelectedImage();
    setConversationId(crypto.randomUUID());
    setMessages([
      {
        role: "assistant",
        content:
          "สวัสดีครับ ผมคือน้องแก่นฟ้า จาก TMD KhonKaen Chat ถามเรื่องอุตุนิยมวิทยา รหัส SYNOP หรือข้อมูลสถานีขอนแก่นได้เลยครับ",
      },
    ]);
    setSources([]);
    setInput("");
    setError("");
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
        <button className="new-chat-button" onClick={startNewChat} disabled={isLoading} type="button"><Plus size={18} />เริ่มแชตใหม่<Plus className="new-chat-end" size={14} /></button>
        <nav className="sidebar-nav" aria-label="เมนูหลัก">
          <span className="section-label">พื้นที่ทำงาน</span>
          <button className="nav-item active" onClick={() => setMenuOpen(false)} aria-current="page"><MessageSquare size={18} />สนทนากับแก่นฟ้า<span className="nav-dot" /></button>
          <Link className="nav-item" href="/chat_logs"><History size={18} />ประวัติการสนทนา<ArrowUpRight size={14} /></Link>
        </nav>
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
            <span className="assistant-badge" role="status">
              <span className="online-dot" aria-hidden="true" />
              <span className="online-name">น้องแก่นฟ้า</span> online
            </span>
            <button className="icon-button mobile-new-chat" aria-label="เริ่มแชตใหม่" disabled={isLoading} onClick={startNewChat}><Plus size={21} /></button>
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
              {messages.map((message, index) => <article className={`chat-message ${message.role}`} key={index}>
                <div className="message-avatar">{message.role === "assistant" ? <WeatherMascot compact /> : "คุณ"}</div>
                <div className="message-body"><div className="message-author">{message.role === "assistant" ? "น้องแก่นฟ้า" : "คุณ"}{message.role === "assistant" && <span>AI</span>}</div>
                  <div className="message-bubble">
                    {message.images?.length ? <div className="message-images">{message.images.map((image) => <figure key={`${image.url}-${image.name}`}><img alt={image.name} src={image.url} /><figcaption>{image.name}</figcaption></figure>)}</div> : message.imageUrl ? <img className="uploaded-image" alt={message.imageName || "รูปภาพที่แนบ"} src={message.imageUrl} /> : null}
                    <MessageText content={message.content} />
                  </div>
                  {message.role === "assistant" && index > 0 && <button className="copy-button" onClick={() => void copyMessage(message.content, index)} aria-label="คัดลอกคำตอบ">{copiedIndex === index ? <Check size={13} /> : <Copy size={13} />}{copiedIndex === index ? "คัดลอกแล้ว" : "คัดลอกคำตอบ"}</button>}
                </div>
              </article>)}
              {isLoading && <div className="loading-message" role="status"><Loader2 className="animate-spin" size={17} /><span>แก่นฟ้ากำลังค้นข้อมูลและเตรียมคำตอบ<span className="loading-dots">...</span></span></div>}
            </div>}
            {sourceCount > 0 && <details className="source-panel"><summary><Database size={15} />แหล่งข้อมูลประกอบคำตอบ<span>{sourceCount} รายการ</span><ChevronRight size={15} /></summary><div className="source-list">{sources.map((source, index) => <article key={`${source.id}-${index}`}><span className="source-number">{index + 1}</span><div><h3>{String(source.metadata.title || source.metadata.source || source.id)}</h3><p>{source.content}</p></div></article>)}</div></details>}
            {!isWelcome && !isLoading && <QuestionSuggestions key={conversationId} onSelect={chooseTopic} />}
            <div ref={endRef} />
          </div>
        </div>

        <div className="composer-area">
          {(error || copyError) && <div className="chat-error" role="alert">{error || copyError}</div>}
          <form className="chat-composer" onSubmit={onSubmit}>
            {selectedImage && <div className="attachment-preview"><img alt={selectedImage.file.name} src={selectedImage.previewUrl} /><div><strong>รูปภาพที่แนบ</strong><span>{selectedImage.file.name}</span></div><button aria-label="นำรูปภาพออก" className="icon-button" onClick={removeSelectedImage} type="button"><X size={17} /></button></div>}
            <textarea ref={inputRef} aria-label="คำถามถึงน้องแก่นฟ้า" onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void sendMessage(); } }} onPaste={onImagePaste} placeholder="วันนี้อยากรู้เรื่องอากาศอะไร ถามแก่นฟ้าได้เลย…" rows={2} value={input} />
            <div className="composer-toolbar"><input accept="image/gif,image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => onImageSelected(event.target.files?.[0])} ref={fileInputRef} type="file" /><button aria-label="แนบรูปภาพ" className="attach-button" onClick={() => fileInputRef.current?.click()} disabled={isLoading} type="button"><ImagePlus size={18} /><span>แนบรูปภาพ</span></button><span className="keyboard-hint">Enter เพื่อส่ง · Shift + Enter ขึ้นบรรทัดใหม่</span><button aria-label="ส่งข้อความ" className="send-button" disabled={!canSubmit} type="submit">{isLoading ? <Loader2 className="animate-spin" size={17} /> : <Send size={17} />}<span>ส่งข้อความ</span></button></div>
          </form>
          <p className="composer-disclaimer"><Sparkles size={12} /> แก่นฟ้าเป็นผู้ช่วย AI ควรตรวจสอบข้อมูลสำคัญกับประกาศกรมอุตุนิยมวิทยา</p>
        </div>
      </section>
    </main>
  );
}
