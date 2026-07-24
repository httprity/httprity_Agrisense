"use client";
import React, { useRef, useState } from "react";

interface Diagnosis {
  isPlant: boolean;
  isHealthy: boolean;
  crop: string;
  disease: string;
  confidence: number;
  severity: string;
  symptoms: string[];
  treatment: string[];
  prevention: string[];
  visionModel: string;
  grounding: { title: string; source: string; text: string }[];
  disclaimer: string;
  error?: string;
}

const sevColor: Record<string, string> = {
  high: "text-red-300 bg-red-500/15 border-red-500/30",
  moderate: "text-amber-300 bg-amber-500/15 border-amber-500/30",
  low: "text-brand-300 bg-brand-500/15 border-brand-500/30",
  none: "text-brand-300 bg-brand-500/15 border-brand-500/30",
};

export default function DiagnosePanel({ visionAvailable }: { visionAvailable: boolean }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [base64, setBase64] = useState<string | null>(null);
  const [mime, setMime] = useState<string>("image/jpeg");
  const [result, setResult] = useState<Diagnosis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = (file?: File) => {
    if (!file) return;
    setResult(null);
    setError(null);
    setMime(file.type || "image/jpeg");
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setPreview(dataUrl);
      setBase64(dataUrl.split(",")[1] || "");
    };
    reader.readAsDataURL(file);
  };

  const diagnose = async () => {
    if (!base64) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mimeType: mime }),
      });
      const data = await res.json();
      if (data.error) setError(data.error);
      else setResult(data);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="card">
        <h3 className="mb-1 flex items-center gap-2 text-sm font-bold text-brand-200">
          🔬 Leaf Disease Detection <span className="chip !text-[10px]">AI vision</span>
        </h3>
        <p className="mb-2 text-[12px] text-slate-400">
          Upload a photo of an affected leaf or plant. The AI classifies the likely disease and grounds treatment advice
          in the AgriSense knowledge base.
        </p>

        {!visionAvailable && (
          <div className="mb-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[12px] text-amber-200">
            No vision model detected. Add <code>OPENAI_API_KEY</code> (gpt-4o) — or a <code>GEMINI_API_KEY</code> — to
            <code>.env.local</code> to enable image diagnosis.
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => fileRef.current?.click()} className="btn-ghost">📷 Choose leaf photo</button>
          <button onClick={diagnose} disabled={!base64 || loading || !visionAvailable} className="btn-primary">
            {loading ? "Analyzing…" : "Diagnose"}
          </button>
        </div>

        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="leaf preview" className="mt-3 max-h-56 rounded-xl border border-white/10 object-contain" />
        )}
      </div>

      {error && <div className="card border-red-500/30 text-sm text-red-300">⚠️ {error}</div>}

      {result && !result.error && (
        <div className="card animate-fade-in">
          {!result.isPlant ? (
            <div className="text-sm text-amber-300">🤔 That doesn&apos;t look like a plant/leaf. Try a clear close-up of an affected leaf.</div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-lg font-bold text-white">
                    {result.isHealthy ? "✅ Looks healthy" : `🦠 ${result.disease}`}
                  </div>
                  <div className="text-[12px] text-slate-400">Crop: {result.crop} · model {result.visionModel}</div>
                </div>
                <span className={`chip ${sevColor[result.severity] || ""}`}>
                  {result.isHealthy ? "healthy" : `${result.severity} severity`}
                </span>
              </div>

              <div className="mt-2 flex items-center gap-2">
                <span className="label">Confidence</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-brand-400" style={{ width: `${Math.round(result.confidence * 100)}%` }} />
                </div>
                <span className="text-xs font-semibold text-brand-200">{Math.round(result.confidence * 100)}%</span>
              </div>

              {result.symptoms.length > 0 && (
                <div className="mt-2">
                  <div className="label mb-0.5">Symptoms observed</div>
                  <ul className="list-disc space-y-0.5 pl-5 text-[13px] text-slate-300">
                    {result.symptoms.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}

              {result.treatment.length > 0 && (
                <div className="mt-2">
                  <div className="label mb-0.5">💊 Treatment</div>
                  <ul className="list-disc space-y-0.5 pl-5 text-[13px] text-slate-200">
                    {result.treatment.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}

              {result.prevention.length > 0 && (
                <div className="mt-2">
                  <div className="label mb-0.5">🛡️ Prevention</div>
                  <ul className="list-disc space-y-0.5 pl-5 text-[13px] text-slate-200">
                    {result.prevention.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}

              {result.grounding.length > 0 && (
                <div className="mt-2">
                  <div className="label mb-0.5">📚 Grounded in knowledge base</div>
                  {result.grounding.map((g, i) => (
                    <div key={i} className="mb-1 rounded-lg border border-white/10 bg-white/5 p-2">
                      <div className="text-[12px] font-semibold text-brand-200">{g.title}</div>
                      <div className="text-[12px] text-slate-300">{g.text}</div>
                      <div className="text-[10px] text-slate-500">— {g.source}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-2 text-[11px] text-slate-500">{result.disclaimer}</div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
