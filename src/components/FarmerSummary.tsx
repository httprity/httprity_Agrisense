"use client";
import React from "react";
import { deriveFarmerSummary, hasBangla, hasEnglish, type Lang } from "@/lib/presentation/modes";

// ─────────────────────────────────────────────────────────────────────────────
// The whole plan as at most seven plain sentences. Every value is read from the
// artifacts the agent already computed — this card does no arithmetic of its own,
// so it can never disagree with the detailed dashboard.
// ─────────────────────────────────────────────────────────────────────────────

export default function FarmerSummary({
  artifacts,
  lang,
}: {
  artifacts: Record<string, any>;
  lang: Lang;
}) {
  const bullets = deriveFarmerSummary(artifacts);
  if (!bullets || bullets.length === 0) return null;

  const en = hasEnglish(lang);
  const bn = hasBangla(lang);

  return (
    <div className="card animate-fade-in border-brand-500/30 bg-brand-500/[0.07]">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-brand-200">
        <span className="text-base">🧑‍🌾</span>
        {en && <span>Your plan in short</span>}
        {en && bn && <span className="text-slate-500">·</span>}
        {bn && <span>সংক্ষেপে আপনার পরিকল্পনা</span>}
      </h3>

      <ul className="space-y-2">
        {bullets.map((b, i) => (
          <li
            key={i}
            className={`flex gap-2.5 rounded-xl border px-3 py-2 ${
              b.tone === "warn"
                ? "border-amber-500/30 bg-amber-500/10"
                : "border-white/10 bg-white/5"
            }`}
          >
            <span className="mt-0.5 text-lg leading-none">{b.icon}</span>
            <div className="min-w-0 flex-1">
              <div className="label">{en ? b.labelEn : b.labelBn}</div>
              {en && <div className="text-[15px] font-medium leading-snug text-white">{b.en}</div>}
              {bn && (
                <div className={`text-[15px] leading-snug ${en ? "mt-0.5 text-brand-100/90" : "font-medium text-white"}`}>
                  {b.bn}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-2.5 text-[11px] text-slate-400">
        {en && <span>Switch to Detailed or Judge mode for the full numbers, sources and agent trace.</span>}
        {en && bn && <br />}
        {bn && <span>সব হিসাব, তথ্যসূত্র ও বিশ্লেষণ দেখতে বিস্তারিত মোডে যান।</span>}
      </p>
    </div>
  );
}
