"use client";
import React, { useEffect, useState } from "react";
import { taka } from "./Artifacts";

// Demo (simulator) credentials — match the sandbox defaults. NOT real secrets.
const APP_ID = "APP_000375";
const PASSWORD = "a07118cda5215fc6d01db5b2ab848edd";
const SUBSCRIBER = "tel:8801712345678";
const maskPw = "••••••••••••••••";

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
  const [items, setItems] = useState<Item[]>(DEFAULT_ITEMS);
  const [steps, setSteps] = useState<Step[]>([]);
  const [receipt, setReceipt] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = items.reduce((s, i) => s + i.quantity * i.unitPriceBdt, 0);

  const refreshBalance = async () => {
    const r = await post("/api/bdapps/caas/balance/query", {
      applicationId: APP_ID,
      password: PASSWORD,
      subscriberId: SUBSCRIBER,
      paymentInstrumentName: "Mobile Account",
    });
    setBalance(r.chargeableBalance ?? null);
  };

  useEffect(() => {
    refreshBalance();
  }, []);

  const addStep = (s: Step) => setSteps((prev) => [...prev, s]);

  const runCheckout = async () => {
    setRunning(true);
    setSteps([]);
    setReceipt(null);
    setError(null);
    try {
      // 1) Query Balance
      const qbReq = { applicationId: APP_ID, password: PASSWORD, subscriberId: SUBSCRIBER, paymentInstrumentName: "Mobile Account" };
      const qb = await post("/api/bdapps/caas/balance/query", qbReq);
      addStep({ step: "1. Query Balance", endpoint: "/caas/balance/query", request: { ...qbReq, password: maskPw }, response: qb, ok: qb.statusCode === "S1000" });
      setBalance(qb.chargeableBalance ?? balance);

      // 2) Payment Instruments
      const piReq = { applicationId: APP_ID, password: PASSWORD, subscriberId: SUBSCRIBER, type: "all" };
      const pi = await post("/api/bdapps/caas/list/pi", piReq);
      addStep({ step: "2. Payment Instruments", endpoint: "/caas/list/pi", request: { ...piReq, password: maskPw }, response: pi, ok: pi.statusCode === "S1000" });

      // 3) Request OTP
      const otpReq = { applicationId: APP_ID, password: PASSWORD, subscriberId: SUBSCRIBER };
      const otp = await post("/api/bdapps/subscription/otp/request", otpReq);
      addStep({ step: "3. Request OTP", endpoint: "/subscription/otp/request", request: { ...otpReq, password: maskPw }, response: otp, ok: otp.statusCode === "S1000" });

      // 4) Verify OTP (simulator delivered it in _simulator.otp)
      const vReq = { applicationId: APP_ID, password: PASSWORD, referenceNo: otp.referenceNo, otp: otp?._simulator?.otp };
      const v = await post("/api/bdapps/subscription/otp/verify", vReq);
      addStep({ step: "4. Verify OTP", endpoint: "/subscription/otp/verify", request: { ...vReq, password: maskPw, otp: "••••••" }, response: v, ok: v.statusCode === "S1000" });

      // 5) Direct Debit
      const ddReq = {
        applicationId: APP_ID,
        password: PASSWORD,
        externalTrxId: `AGRI-${Date.now()}`,
        amount: total.toFixed(2),
        subscriberId: SUBSCRIBER,
        currency: "BDT",
        paymentInstrumentName: "Mobile Account",
        description: "AgriSense input purchase",
      };
      const dd = await post("/api/bdapps/caas/direct/debit", ddReq);
      addStep({ step: "5. Direct Debit (charge)", endpoint: "/caas/direct/debit", request: { ...ddReq, password: maskPw }, response: dd, ok: dd.statusCode === "S1000" });

      if (dd.statusCode === "S1000") {
        setReceipt({ ...dd, items, total });
        if (dd._balanceAfter) setBalance(dd._balanceAfter);
      } else {
        setError(dd.statusDetail || "Charge failed");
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
            💳 bdapps CaaS Payment Gateway <span className="chip !text-[10px]">SANDBOX</span>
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
            <div className="truncate font-mono text-xs text-slate-200">{SUBSCRIBER}</div>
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
          Runs the full flow: Query Balance → Payment Instruments → Request OTP → Verify OTP → Direct Debit, against the
          faithful sandbox endpoints. OTP is auto-delivered by the simulator.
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
            <div className="kv"><span className="text-slate-400">Amount charged</span><span className="font-bold">{taka(receipt.total)}</span></div>
            <div className="kv"><span className="text-slate-400">Balance after</span><span className="font-bold text-brand-300">{taka(Number(receipt._balanceAfter))}</span></div>
          </div>
        </div>
      )}
    </div>
  );
}
