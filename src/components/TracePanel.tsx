"use client";
import React, { useState } from "react";
import type { TraceStep } from "@/lib/types";

function typeStyle(t: TraceStep["type"], ok?: boolean) {
  switch (t) {
    case "tool_call":
      return { dot: "bg-sky-400", tag: "text-sky-300 bg-sky-500/10 border-sky-500/30", label: "TOOL CALL" };
    case "tool_result":
      return ok === false
        ? { dot: "bg-red-400", tag: "text-red-300 bg-red-500/10 border-red-500/30", label: "RESULT" }
        : { dot: "bg-brand-400", tag: "text-brand-300 bg-brand-500/10 border-brand-500/30", label: "RESULT" };
    case "llm":
      return { dot: "bg-purple-400", tag: "text-purple-300 bg-purple-500/10 border-purple-500/30", label: "LLM" };
    case "error":
      return { dot: "bg-red-400", tag: "text-red-300 bg-red-500/10 border-red-500/30", label: "ERROR" };
    default:
      return { dot: "bg-slate-400", tag: "text-slate-300 bg-white/5 border-white/10", label: "INFO" };
  }
}

function StepRow({ step }: { step: TraceStep }) {
  const [open, setOpen] = useState(false);
  const st = typeStyle(step.type, step.ok);
  const hasDetail = step.params != null || step.result != null;

  return (
    <div className="relative pl-5">
      <span className={`absolute left-0 top-2 h-2.5 w-2.5 rounded-full ${st.dot}`} />
      <div className="border-l border-white/10 pb-3 pl-3">
        <button
          onClick={() => hasDetail && setOpen(!open)}
          className={`flex w-full items-center gap-2 text-left ${hasDetail ? "cursor-pointer" : "cursor-default"}`}
        >
          <span className={`chip border ${st.tag} !px-1.5 !py-0.5 !text-[10px]`}>{st.label}</span>
          {step.tool && <span className="font-mono text-[12px] font-semibold text-white">{step.tool}</span>}
          <span className="flex-1 truncate text-[12px] text-slate-300">{step.label}</span>
          {step.durationMs != null && <span className="text-[10px] text-slate-500">{step.durationMs}ms</span>}
          {hasDetail && <span className="text-[10px] text-slate-500">{open ? "▾" : "▸"}</span>}
        </button>
        {open && hasDetail && (
          <div className="mt-1.5 space-y-1.5">
            {step.params != null && (
              <div>
                <div className="label mb-0.5">Parameters sent</div>
                <pre className="max-h-48 overflow-auto rounded-lg border border-white/10 bg-black/40 p-2 text-[11px] leading-snug text-sky-200">
                  {JSON.stringify(step.params, null, 2)}
                </pre>
              </div>
            )}
            {step.result != null && (
              <div>
                <div className="label mb-0.5">Raw values returned</div>
                <pre className="max-h-64 overflow-auto rounded-lg border border-white/10 bg-black/40 p-2 text-[11px] leading-snug text-brand-200">
                  {JSON.stringify(step.result, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function TracePanel({ trace }: { trace: TraceStep[] }) {
  const toolCalls = trace.filter((s) => s.type === "tool_call").length;
  if (trace.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center text-slate-400">
        <div className="text-4xl">🔍</div>
        <div className="max-w-xs text-sm">
          Every tool call the agent makes — the parameters it sends and the raw values it gets back — appears here,
          so you can confirm each number came from a real call, not the model&apos;s imagination.
        </div>
      </div>
    );
  }
  return (
    <div>
      <div className="mb-3 flex items-center gap-2 text-xs text-slate-400">
        <span className="chip">🛠️ {toolCalls} tool calls</span>
        <span className="chip">{trace.length} steps</span>
      </div>
      <div className="space-y-0">
        {trace.map((s) => (
          <StepRow key={s.id} step={s} />
        ))}
      </div>
    </div>
  );
}
