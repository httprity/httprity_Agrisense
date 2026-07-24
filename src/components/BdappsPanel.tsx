"use client";
import React, { useEffect, useState } from "react";
import { taka } from "./Artifacts";

// NOTE: no application credentials live in the browser. The full CaaS flow runs
// server-side at /api/bdapps/checkout using env credentials; this panel only
// shows the balance, the cart, and the returned (masked) request/response log.

interface Item {
  name: string;
  quantity: number;
  unit: string;
  unitPriceBdt: number;
}
interface Step {
  step: string;
  endpoint: string;
  request: any;
  response: any;
  ok: boolean;
  retryNote?: string;
}

const DEFAULT_ITEMS: Item[] = [
  { name: "Urea", quantity: 50, unit: "kg", unitPriceBdt: 27 },
  { name: "TSP", quantity: 20, unit: "kg", unitPriceBdt: 27 },
  { name: "Certified Seed", quantity: 10, unit: "kg", unitPriceBdt: 55 },
];

async function post(path: string, body: any) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

export default function BdappsPanel() {
  const [balance, setBalance] = useState<string | null>(null);
  const [subscriber, setSubscriber] = useState<string>("—");
  const [items] = useState<Item[]>(DEFAULT_ITEMS);
  const [steps, setSteps] = useState<Step[]>([]);
  const [receipt, setReceipt] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = items.reduce((s, i) => s + i.quantity * i.unitPriceBdt, 0);

  const refreshBalance = async () => {
    const state = await fetch("/api/bdapps/state").then((x) => x.json());
    const subs = state.subscribers ? Object.values(state.subscribers) : [];
    const first: any = subs[0];
    if (first) {
      setBalance(String(first.balanceBdt));
      setSubscriber(first.msisdn);
    }
  };

  useEffect(() => {
    refreshBalance();
  }, []);

  const runCheckout = async () => {
    setRunning(true);
    setSteps([]);
    setReceipt(null);
    setError(null);
    try {
      // Entire flow runs server-side — no credentials in the browser.
      const result = await post("/api/bdapps/checkout", { items });
      setSteps(result.steps || []);
      if (result.success) {
        setReceipt(result.receipt);
        if (result.receipt?.balanceAfterBdt) setBalance(result.receipt.balanceAfterBdt);
      } else {
        setError(result.error || "Checkout failed");
        await refreshBalance();
      }
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setRunning(false);
    }
  };

  const reset = async () => {
    await post("/api/bdapps/state", { balanceBdt: 5000 });
    setSteps([]);
    setReceipt(null);
    setError(null);
    await refreshBalance();
  };

  return (
    <div className="space-y-3">
      <div className="card">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-brand-200">
            💳 bdapps CaaS — <span className="font-normal">bdapps-compatible simulator</span>
            <span className="chip !text-[10px]">SANDBOX</span>
          </h3>
          <button onClick={reset} className="btn-ghost !py-1 !text-xs">Reset balance</button>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <div className="label">Operator balance</div>
            <div className="text-lg font-bold text-brand-300">{balance != null ? taka(Number(balance)) : "…"}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <div className="label">Subscriber</div>
            <div className="truncate font-mono text-xs text-slate-200">{subscriber}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <div className="label">Cart total</div>
            <div className="text-lg font-bold text-white">{taka(total)}</div>
          </div>
        </div>

        <div className="mt-2 space-y-1">
          {items.map((it, i) => (
            <div key={i} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm">
              <span>{it.name} — {it.quantity} {it.unit} × {taka(it.unitPriceBdt)}</span>
              <span className="font-semibold">{taka(it.quantity * it.unitPriceBdt)}</span>
            </div>
          ))}
        </div>

        <button onClick={runCheckout} disabled={running} className="btn-primary mt-3 w-full">
          {running ? "Processing…" : `Pay ${taka(total)} via bdapps CaaS`}
        </button>
        <p className="mt-1 text-[11px] text-slate-500">
          Runs the full flow server-side: Query Balance → Payment Instruments → Request OTP → Verify OTP → Direct Debit.
          Credentials stay on the server; the OTP is masked (delivered by SMS in production).
        </p>
      </div>

      {steps.map((s, i) => (
        <div key={i} className="card">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-sm font-semibold text-white">{s.step}</span>
            <span className={`chip !text-[10px] ${s.ok ? "text-brand-300" : "text-red-300"}`}>
              {s.response?.statusCode} {s.ok ? "✓" : "✕"}
            </span>
          </div>
          <div className="font-mono text-[10px] text-slate-500">POST {s.endpoint}</div>
          {s.retryNote && (
            <div className="mt-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-200">
              🔁 {s.retryNote}
            </div>
          )}
          <div className="mt-1 grid gap-1.5 md:grid-cols-2">
            <div>
              <div className="label mb-0.5">Request →</div>
              <pre className="max-h-40 overflow-auto rounded-lg border border-white/10 bg-black/40 p-2 text-[10px] text-sky-200">
                {JSON.stringify(s.request, null, 2)}
              </pre>
            </div>
            <div>
              <div className="label mb-0.5">← Response</div>
              <pre className="max-h-40 overflow-auto rounded-lg border border-white/10 bg-black/40 p-2 text-[10px] text-brand-200">
                {JSON.stringify(s.response, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      ))}

      {error && <div className="card border-red-500/30 text-sm text-red-300">⚠️ {error}</div>}

      {receipt && (
        <div className="card border-brand-500/40 bg-brand-500/5">
          <h3 className="mb-2 text-sm font-bold text-brand-200">🧾 Payment Receipt</h3>
          <div className="space-y-1 text-sm">
            <div className="kv"><span className="text-slate-400">Status</span><span className="font-semibold text-brand-300">{receipt.statusCode} · Success</span></div>
            <div className="kv"><span className="text-slate-400">External Trx ID</span><span className="font-mono text-xs">{receipt.externalTrxId}</span></div>
            <div className="kv"><span className="text-slate-400">Internal Trx ID</span><span className="font-mono text-xs">{receipt.internalTrxId}</span></div>
            <div className="kv"><span className="text-slate-400">Reference ID</span><span className="font-mono text-xs">{receipt.referenceId}</span></div>
            <div className="kv"><span className="text-slate-400">Timestamp</span><span className="font-mono text-xs">{receipt.timeStamp}</span></div>
            <div className="kv"><span className="text-slate-400">Amount charged</span><span className="font-bold">{taka(receipt.totalBdt)}</span></div>
            <div className="kv"><span className="text-slate-400">Balance after</span><span className="font-bold text-brand-300">{taka(Number(receipt.balanceAfterBdt))}</span></div>
          </div>
        </div>
      )}
    </div>
  );
}
