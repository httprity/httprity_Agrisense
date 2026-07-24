"use client";
import React, { useEffect, useRef, useState } from "react";
import type { FarmProfile, TraceStep, ChatMessage } from "@/lib/types";
import Markdown from "@/components/Markdown";
import Dashboard from "@/components/Artifacts";
import TracePanel from "@/components/TracePanel";
import BdappsPanel from "@/components/BdappsPanel";
import DiagnosePanel from "@/components/DiagnosePanel";

type Tab = "dashboard" | "trace" | "pay" | "scan";

const INTAKE: { key: keyof FarmProfile; label: string }[] = [
  { key: "location", label: "Location" },
  { key: "farmSizeAcres", label: "Farm size" },
  { key: "soilType", label: "Soil" },
  { key: "waterAvailability", label: "Water" },
  { key: "budgetBDT", label: "Budget" },
  { key: "targetSeason", label: "Season" },
];

const SUGGESTIONS = [
  "I have 2 acres of loamy soil in Bogura, moderate irrigation, ৳40,000 budget, for the Rabi season. What should I plant?",
  "Make the full season plan and costs for the top crop.",
  "What if rainfall drops 30%?",
  "Compare urea suppliers for my farm.",
];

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
  const scrollRef = useRef<HTMLDivElement>(null);

  // ── Session bootstrap (cross-session memory) ──
  useEffect(() => {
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
        body: JSON.stringify({ farmId, message: text }),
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
          {health && (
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
          <button onClick={newFarm} className="btn-ghost !py-1.5 !text-xs">+ New farm</button>
        </div>
      </header>

      {/* Body */}
      <div className="grid flex-1 grid-cols-1 gap-3 overflow-hidden p-3 lg:grid-cols-[minmax(340px,400px)_1fr]">
        {/* Left — chat */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-800/50">
          {/* intake progress */}
          <div className="border-b border-white/10 px-3 py-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="label">Farm profile</span>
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
                  {has(i.key) ? "✓" : "○"} {i.label}
                </span>
              ))}
            </div>
          </div>

          {/* messages */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3">
            {messages.length === 0 && (
              <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-slate-300">
                👋 Namaskar! I&apos;m your AgriSense advisor. Tell me about your farm — where it is, its size, soil,
                water, budget and the season — and I&apos;ll build a grounded, costed season plan. You can start with a
                suggestion below.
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
                {liveStatus || "Working…"}
              </div>
            )}
          </div>

          {/* suggestions + input */}
          <div className="border-t border-white/10 p-2.5">
            {messages.length === 0 && (
              <div className="mb-2 flex flex-wrap gap-1">
                {SUGGESTIONS.map((s, i) => (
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
                placeholder="Describe your farm or ask a question…"
                className="flex-1 resize-none rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand-500/50 focus:outline-none"
              />
              <button onClick={() => send(input)} disabled={busy || !input.trim()} className="btn-primary h-[42px]">
                Send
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
            {tab === "dashboard" && <Dashboard artifacts={artifacts} />}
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
