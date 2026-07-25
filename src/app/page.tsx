"use client";
import React, { useEffect, useRef, useState } from "react";
import type { FarmProfile, TraceStep, ChatMessage } from "@/lib/types";
import Markdown from "@/components/Markdown";
import Dashboard from "@/components/Artifacts";
import TracePanel from "@/components/TracePanel";
import BdappsPanel from "@/components/BdappsPanel";
import DiagnosePanel from "@/components/DiagnosePanel";
import {
  LANG_META,
  MODE_META,
  PRESENTATION_MODES,
  type Lang,
  type PresentationMode,
} from "@/lib/presentation/modes";

type Tab = "dashboard" | "trace" | "pay" | "scan";

const INTAKE: { key: keyof FarmProfile; label: string }[] = [
  { key: "location", label: "Location" },
  { key: "farmSizeAcres", label: "Farm size" },
  { key: "soilType", label: "Soil" },
  { key: "waterAvailability", label: "Water" },
  { key: "budgetBDT", label: "Budget" },
  { key: "targetSeason", label: "Season" },
];

const STRINGS: Record<Lang, {
  welcome: string;
  suggestions: string[];
  placeholder: string;
  send: string;
  profile: string;
  working: string;
  newFarm: string;
  intake: Record<string, string>;
}> = {
  en: {
    welcome:
      "👋 Namaskar! I'm your AgriSense advisor. Tell me about your farm — where it is, its size, soil, water, budget and the season — and I'll build a grounded, costed season plan. You can start with a suggestion below.",
    suggestions: [
      "I have 2 acres of clay-loam soil in Rangpur, rainfed, ৳65,000 budget, for the Aman monsoon season. What should I plant?",
      "I have 2 acres of loamy soil in Bogura, moderate irrigation, ৳70,000 budget, for the Rabi season. What should I plant?",
      "What if rainfall drops 30%?",
      "Compare urea suppliers for my farm.",
    ],
    placeholder: "Describe your farm or ask a question…",
    send: "Send",
    profile: "Farm profile",
    working: "Working…",
    newFarm: "+ New farm",
    intake: { location: "Location", farmSizeAcres: "Farm size", soilType: "Soil", waterAvailability: "Water", budgetBDT: "Budget", targetSeason: "Season" },
  },
  bn: {
    welcome:
      "👋 নমস্কার! আমি আপনার AgriSense পরামর্শক। আপনার খামারের কথা বলুন — কোথায়, কত জমি, মাটির ধরন, পানি, বাজেট আর মৌসুম — আমি খরচসহ একটি আবহাওয়া-সচেতন মৌসুম পরিকল্পনা তৈরি করব। নিচের যেকোনো উদাহরণ দিয়ে শুরু করতে পারেন।",
    suggestions: [
      "রংপুরে আমার ২ একর এঁটেল-দোআঁশ মাটি, বৃষ্টিনির্ভর, ৬৫,০০০ টাকা বাজেট, আমন মৌসুমের জন্য। কী ফসল লাগাবো?",
      "বগুড়ায় আমার ২ একর দোআঁশ মাটি, মাঝারি সেচ, ৭০,০০০ টাকা বাজেট, রবি মৌসুমের জন্য। কী ফসল লাগাবো?",
      "বৃষ্টি ৩০% কমলে কী হবে?",
      "আমার জন্য ইউরিয়া সরবরাহকারীদের তুলনা করুন।",
    ],
    placeholder: "আপনার খামারের কথা লিখুন বা প্রশ্ন করুন…",
    send: "পাঠান",
    profile: "খামারের তথ্য",
    working: "কাজ চলছে…",
    newFarm: "+ নতুন খামার",
    intake: { location: "অবস্থান", farmSizeAcres: "জমি", soilType: "মাটি", waterAvailability: "পানি", budgetBDT: "বাজেট", targetSeason: "মৌসুম" },
  },
  // Bilingual: English line first, Bengali underneath — the same pairing the
  // agent is told to use in its answers.
  both: {
    welcome:
      "👋 Namaskar! I'm your AgriSense advisor. Tell me about your farm — where it is, its size, soil, water, budget and the season — and I'll build a costed season plan. I will answer in English and Bangla together.\n\n👋 নমস্কার! আমি আপনার AgriSense পরামর্শক। আপনার খামারের কথা বলুন — কোথায়, কত জমি, মাটির ধরন, পানি, বাজেট আর মৌসুম — আমি খরচসহ মৌসুম পরিকল্পনা তৈরি করব। আমি ইংরেজি ও বাংলা দুই ভাষাতেই উত্তর দেব।",
    suggestions: [
      "I have 2 acres of clay-loam soil in Rangpur, rainfed, ৳65,000 budget, for the Aman monsoon season. What should I plant?",
      "রংপুরে আমার ২ একর এঁটেল-দোআঁশ মাটি, বৃষ্টিনির্ভর, ৬৫,০০০ টাকা বাজেট, আমন মৌসুমের জন্য। কী ফসল লাগাবো?",
      "What if rainfall drops 30%?",
      "আমার জন্য ইউরিয়া সরবরাহকারীদের তুলনা করুন।",
    ],
    placeholder: "Describe your farm… / আপনার খামারের কথা লিখুন…",
    send: "Send",
    profile: "Farm profile · খামারের তথ্য",
    working: "Working… / কাজ চলছে…",
    newFarm: "+ New farm",
    intake: { location: "Location", farmSizeAcres: "Farm size", soilType: "Soil", waterAvailability: "Water", budgetBDT: "Budget", targetSeason: "Season" },
  },
};

export default function Home() {
  const [farmId, setFarmId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [trace, setTrace] = useState<TraceStep[]>([]);
  const [artifacts, setArtifacts] = useState<Record<string, any>>({});
  const [profile, setProfile] = useState<FarmProfile | null>(null);
  const [missing, setMissing] = useState<string[]>(INTAKE.map((i) => i.key as string));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [health, setHealth] = useState<any>(null);
  const [liveStatus, setLiveStatus] = useState<string>("");
  const [lang, setLang] = useState<Lang>("en");
  // Presentation mode — farmer by default. Changes how answers are written and
  // which panels are shown; never changes what the agent computes.
  const [mode, setMode] = useState<PresentationMode>("farmer");
  const scrollRef = useRef<HTMLDivElement>(null);
  const t = STRINGS[lang];

  const changeLang = (l: Lang) => {
    setLang(l);
    localStorage.setItem("agrisense_lang", l);
  };

  const changeMode = (m: PresentationMode) => {
    setMode(m);
    localStorage.setItem("agrisense_mode", m);
  };

  // ── Session bootstrap (cross-session memory) ──
  useEffect(() => {
    const savedLang = localStorage.getItem("agrisense_lang");
    if (savedLang === "bn" || savedLang === "en" || savedLang === "both") setLang(savedLang);
    const savedMode = localStorage.getItem("agrisense_mode");
    if (savedMode === "farmer" || savedMode === "detailed") setMode(savedMode);
    else if (savedMode === "judge") setMode("detailed"); // retired mode → detailed
    (async () => {
      let id = localStorage.getItem("agrisense_farmId");
      if (!id) {
        const r = await fetch("/api/farm", { method: "POST" }).then((x) => x.json());
        id = r.farmId;
        localStorage.setItem("agrisense_farmId", id!);
      }
      setFarmId(id);
      // load remembered farm
      const rec = await fetch(`/api/farm?id=${id}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (rec) {
        setMessages(rec.messages || []);
        setProfile(rec.profile || null);
        if (rec.artifacts) setArtifacts(rec.artifacts);
      }
      fetch("/api/health").then((x) => x.json()).then(setHealth).catch(() => {});
    })();
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, liveStatus]);

  const send = async (text: string) => {
    if (!text.trim() || !farmId || busy) return;
    setBusy(true);
    setInput("");
    setMessages((m) => [...m, { role: "user", content: text }]);
    setLiveStatus("Thinking…");

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ farmId, message: text, lang, mode }),
      });
      if (!res.body) throw new Error("No response stream");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let toolCount = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          let ev: any;
          try {
            ev = JSON.parse(line);
          } catch {
            continue;
          }
          if (ev.type === "trace") {
            setTrace((t) => [...t, ev.step]);
            if (ev.step.type === "tool_call") {
              toolCount++;
              setLiveStatus(`Calling ${ev.step.tool}… (${toolCount} tool call${toolCount > 1 ? "s" : ""})`);
            }
          } else if (ev.type === "artifact") {
            setArtifacts((a) => ({ ...a, [ev.key]: ev.value }));
          } else if (ev.type === "profile") {
            setProfile(ev.profile);
            setMissing(ev.missingFields);
          } else if (ev.type === "answer") {
            setMessages((m) => [...m, { role: "assistant", content: ev.text }]);
            setLiveStatus("");
          } else if (ev.type === "error") {
            setMessages((m) => [...m, { role: "assistant", content: `⚠️ ${ev.message}` }]);
            setLiveStatus("");
          }
        }
      }
    } catch (e: any) {
      setMessages((m) => [...m, { role: "assistant", content: `⚠️ ${e?.message || e}` }]);
    } finally {
      setBusy(false);
      setLiveStatus("");
    }
  };

  const newFarm = async () => {
    const r = await fetch("/api/farm", { method: "POST" }).then((x) => x.json());
    localStorage.setItem("agrisense_farmId", r.farmId);
    setFarmId(r.farmId);
    setMessages([]);
    setTrace([]);
    setArtifacts({});
    setProfile(null);
    setMissing(INTAKE.map((i) => i.key as string));
  };

  const has = (k: keyof FarmProfile) => profile && profile[k] != null;

  return (
    <div className="flex h-screen flex-col">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-ink-800/60 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-xl">🌾</div>
          <div>
            <div className="text-sm font-extrabold leading-tight text-white">
              AgriSense <span className="text-brand-400">AI</span>
            </div>
            <div className="text-[10px] text-slate-400">team httprity · autonomous farm advisor</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Engine chips are technical detail — a farmer never needs them. */}
          {health && mode !== "farmer" && (
            <>
              <span className="chip" title="LLM reasoning">
                🧠 {health.llm.configured ? `${health.llm.provider}:${health.llm.model}` : "no key (engine mode)"}
              </span>
              <span className="chip" title="Retrieval-augmented generation">📚 {health.rag.mode} · {health.rag.chunks} chunks</span>
              <span className="chip" title="Weather">🌦️ {health.weather.provider}</span>
              <span className="chip" title="Payments">💳 bdapps {health.bdapps.mode}</span>
              {health.vision?.available && <span className="chip" title="Vision">🔬 vision</span>}
            </>
          )}

          {/* Presentation mode — how the answer is written, not what is computed. */}
          <div className="flex items-center overflow-hidden rounded-lg border border-white/10 text-xs">
            {PRESENTATION_MODES.map((m) => (
              <button
                key={m}
                onClick={() => changeMode(m)}
                title={MODE_META[m].hint}
                className={`px-2 py-1.5 font-semibold ${mode === m ? "bg-brand-500/20 text-brand-200" : "text-slate-400 hover:bg-white/5"}`}
              >
                {MODE_META[m].icon} <span className="hidden sm:inline">{lang === "bn" ? MODE_META[m].bn : MODE_META[m].en}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center overflow-hidden rounded-lg border border-white/10 text-xs" title="Language / ভাষা">
            {(["en", "bn", "both"] as Lang[]).map((l) => (
              <button
                key={l}
                onClick={() => changeLang(l)}
                title={LANG_META[l].title}
                className={`px-2 py-1.5 font-semibold ${lang === l ? "bg-brand-500/20 text-brand-200" : "text-slate-400 hover:bg-white/5"}`}
              >
                {LANG_META[l].label}
              </button>
            ))}
          </div>

          <button onClick={newFarm} className="btn-ghost !py-1.5 !text-xs">{t.newFarm}</button>
        </div>
      </header>

      {/* Body */}
      <div className="grid flex-1 grid-cols-1 gap-3 overflow-hidden p-3 lg:grid-cols-[minmax(340px,400px)_1fr]">
        {/* Left — chat */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-800/50">
          {/* intake progress */}
          <div className="border-b border-white/10 px-3 py-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="label">{t.profile}</span>
              <span className="text-[11px] text-slate-400">
                {INTAKE.filter((i) => has(i.key)).length}/6
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {INTAKE.map((i) => (
                <span
                  key={i.key as string}
                  className={`chip !py-0.5 !text-[10px] ${has(i.key) ? "border-brand-500/40 text-brand-300" : "text-slate-500"}`}
                >
                  {has(i.key) ? "✓" : "○"} {t.intake[i.key as string] || i.label}
                </span>
              ))}
            </div>
          </div>

          {/* messages */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3">
            {messages.length === 0 && (
              <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-slate-300">
                {t.welcome}
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                <div
                  className={
                    m.role === "user"
                      ? "max-w-[85%] rounded-2xl rounded-br-sm bg-brand-500 px-3 py-2 text-sm font-medium text-ink-900"
                      : "max-w-[92%] rounded-2xl rounded-bl-sm border border-white/10 bg-ink-700/60 px-3 py-2"
                  }
                >
                  {m.role === "user" ? m.content : <Markdown text={m.content} />}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-sm text-brand-300">
                <span className="h-2 w-2 animate-pulse-soft rounded-full bg-brand-400" />
                {liveStatus || t.working}
              </div>
            )}
          </div>

          {/* suggestions + input */}
          <div className="border-t border-white/10 p-2.5">
            {messages.length === 0 && (
              <div className="mb-2 flex flex-wrap gap-1">
                {t.suggestions.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => send(s)}
                    disabled={busy}
                    className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-left text-[11px] text-slate-300 hover:bg-white/10"
                  >
                    {s.length > 48 ? s.slice(0, 46) + "…" : s}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                rows={2}
                placeholder={t.placeholder}
                className="flex-1 resize-none rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand-500/50 focus:outline-none"
              />
              <button onClick={() => send(input)} disabled={busy || !input.trim()} className="btn-primary h-[42px]">
                {t.send}
              </button>
            </div>
          </div>
        </div>

        {/* Right — tabs */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-800/30">
          <div className="flex items-center gap-1 border-b border-white/10 px-2 py-1.5">
            <TabBtn active={tab === "dashboard"} onClick={() => setTab("dashboard")}>
              🌱 Dashboard
            </TabBtn>
            {/* The trace is a required capability (a judge must be able to confirm
                every number came from a real call), so it stays reachable in every
                mode — including Farmer mode. */}
            <TabBtn active={tab === "trace"} onClick={() => setTab("trace")}>
              🔍 Agent Trace {trace.length > 0 && <span className="ml-1 rounded-full bg-brand-500/30 px-1.5 text-[10px]">{trace.filter((t) => t.type === "tool_call").length}</span>}
            </TabBtn>
            <TabBtn active={tab === "pay"} onClick={() => setTab("pay")}>
              💳 bdapps Pay
            </TabBtn>
            <TabBtn active={tab === "scan"} onClick={() => setTab("scan")}>
              🔬 Leaf Scan
            </TabBtn>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            {tab === "dashboard" && <Dashboard artifacts={artifacts} mode={mode} lang={lang} />}
            {tab === "trace" && <TracePanel trace={trace} />}
            {tab === "pay" && <BdappsPanel />}
            {tab === "scan" && <DiagnosePanel visionAvailable={!!health?.vision?.available} />}
          </div>
        </div>
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
        active ? "bg-brand-500/20 text-brand-200" : "text-slate-400 hover:bg-white/5"
      }`}
    >
      {children}
    </button>
  );
}
