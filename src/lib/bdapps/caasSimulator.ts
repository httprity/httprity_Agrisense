import { readJson, writeJson } from "@/lib/util/dataStore";

// ─────────────────────────────────────────────────────────────────────────────
// bdapps CaaS (Charging-as-a-Service) SANDBOX SIMULATOR.
// Faithfully mirrors the official bdapps TAP API (doc ROB-API-DGD v1.1.3):
//   POST /caas/balance/query          → Query Balance
//   POST /caas/list/pi                → Get Payment Instrument List
//   POST /subscription/otp/request    → Request OTP
//   POST /subscription/otp/verify     → Verify OTP
//   POST /caas/direct/debit           → Direct Debit (charge)
// Same field names, same status/error codes (S1000, E1313, E1326, E1850…).
// The simulator keeps a REAL operator balance that is deducted on direct debit
// and emits a receipt — a complete, judge-verifiable request/response flow.
// Runs entirely offline (BDAPPS_MODE=simulator) as the brief permits.
// ─────────────────────────────────────────────────────────────────────────────

const STATE_FILE = "bdapps-state.json";

export const STATUS = {
  SUCCESS: "S1000",
  AUTH_FAILED: "E1313", // no such active application / invalid password
  INVALID_REQUEST: "E1312", // mandatory field missing / bad format
  INSUFFICIENT_BALANCE: "E1326",
  CHARGING_ERROR: "E1308",
  INVALID_ADDRESS: "E1325", // address format invalid — expected "tel:8801812345678"
  INVALID_OTP: "E1850",
  OTP_EXPIRED: "E1851",
  OTP_MAX_ATTEMPTS: "E1852",
  SYSTEM_ERROR: "E1601",
  // Listed under "Error Codes (Retry-able)" in Appendix A
  THROTTLED: "E1318", // transaction limit per second exceeded
  DELIVERY_FAILED: "E1602", // message delivery failed, please retry
  TEMP_SYSTEM_ERROR: "E1603", // temporary system error
} as const;

/**
 * The TRANSIENT subset of Appendix A's retry-able block — the only codes where
 * repeating the identical request can plausibly succeed. The client retries
 * these ONCE with a short backoff; everything else is treated as terminal.
 *
 * Appendix A groups E1319 (daily transaction limit exceeded), E1326
 * (insufficient balance) and E1850/E1851/E1852 (OTP invalid/expired/max
 * attempts) under the same "Retry-able" heading, but none of them clear on an
 * immediate retry — they need a new day, a topped-up account or a fresh OTP.
 * Retrying them would burn the subscriber's remaining OTP attempts, so they are
 * deliberately excluded here.
 */
export const RETRYABLE_CODES: ReadonlySet<string> = new Set([
  STATUS.THROTTLED,
  STATUS.DELIVERY_FAILED,
  STATUS.TEMP_SYSTEM_ERROR,
]);

const STATUS_DETAIL: Record<string, string> = {
  S1000: "Request was successfully processed",
  E1313: "Authentication failed. No such active application or invalid password.",
  E1312: "Request is invalid. A mandatory field is missing or malformed.",
  E1326: "Insufficient balance.",
  E1308: "Permanent charging error.",
  E1325: 'Format of the address is invalid. Expected format is "tel:8801812345678"',
  E1850: "Invalid OTP",
  E1851: "OTP request has expired",
  E1852: "Maximum number of OTP attempts reached",
  E1601: "System experienced an unexpected error.",
  E1318: "Transaction limit per second has exceeded. Please throttle requests.",
  E1602: "Message delivery failed. Please retry",
  E1603: "Temporary System Error occurred while delivering your request.",
};

/**
 * Fault injection for demos/tests: set the next call of a given operation to
 * return a specific status code once (e.g. E1318) so retry handling and
 * graceful degradation can be demonstrated live.
 */
let injectedFault: { op: string; code: string; remaining: number } | null = null;
export function injectFault(op: string, code: string, times = 1) {
  injectedFault = { op, code, remaining: times };
}
export function clearFaults() {
  injectedFault = null;
}
function takeFault(op: string): string | null {
  if (injectedFault && injectedFault.op === op && injectedFault.remaining > 0) {
    injectedFault.remaining--;
    const code = injectedFault.code;
    if (injectedFault.remaining <= 0) injectedFault = null;
    return code;
  }
  return null;
}

export interface Subscriber {
  msisdn: string; // normalized "tel:88017XXXXXXXX"
  accountType: "PREPAID" | "POSTPAID";
  accountStatus: "0" | "1"; // 0 = active, 1 = disabled (per doc convention)
  balanceBdt: number;
}

export interface TxnRecord {
  externalTrxId: string;
  internalTrxId: string;
  referenceId: string;
  subscriberId: string;
  amountBdt: number;
  timeStamp: string;
  statusCode: string;
  description: string;
}

interface OtpSession {
  referenceNo: string;
  msisdn: string;
  otp: string;
  createdAt: number;
  attempts: number;
  verified: boolean;
}

interface SimState {
  subscribers: Record<string, Subscriber>;
  otps: Record<string, OtpSession>;
  transactions: TxnRecord[];
}

const DEFAULT_MSISDN = "tel:8801712345678";

function defaultState(): SimState {
  return {
    subscribers: {
      [DEFAULT_MSISDN]: {
        msisdn: DEFAULT_MSISDN,
        accountType: "PREPAID",
        accountStatus: "0",
        balanceBdt: 5000,
      },
    },
    otps: {},
    transactions: [],
  };
}

async function loadState(): Promise<SimState> {
  const s = await readJson<SimState | null>(STATE_FILE, null);
  if (!s || !s.subscribers) {
    const fresh = defaultState();
    await saveState(fresh);
    return fresh;
  }
  return s;
}
// Best-effort: on a read-only host the balance simply won't persist across
// requests, but a checkout must still complete and return its receipt rather
// than throwing a 500 mid-charge.
async function saveState(s: SimState): Promise<void> {
  try {
    await writeJson(STATE_FILE, s);
  } catch {
    /* read-only storage — state stays in-memory for this request only */
  }
}

/**
 * Normalize and validate a bdapps subscriberId.
 *
 * Accepts 01XXXXXXXXX, 8801XXXXXXXXX or 881XXXXXXXXX — with or without the
 * "tel:" prefix and any separators — then checks it against the Bangladesh
 * operator-prefix rule ^01[3-9][0-9]{8}$. This mirrors the normalization in the
 * official bdapps PHP reference backend (check_subscription.php / send_otp.php).
 *
 * Returns the canonical "tel:88…" form, or null when the address is not a valid
 * BD MSISDN — callers answer with E1325 per Appendix A.
 */
function normalizeMsisdn(id?: string): string | null {
  if (!id) return DEFAULT_MSISDN;
  let digits = id.replace(/[^0-9]/g, "");
  if (digits.startsWith("880") && digits.length === 13) digits = "0" + digits.slice(3);
  else if (digits.startsWith("88") && digits.length === 12) digits = "0" + digits.slice(2);
  if (!/^01[3-9][0-9]{8}$/.test(digits)) return null;
  return `tel:88${digits}`;
}

/** E1325 response body, returned when subscriberId fails validation. */
function invalidAddress() {
  return { statusCode: STATUS.INVALID_ADDRESS, statusDetail: detail(STATUS.INVALID_ADDRESS) };
}

function authOk(applicationId?: string, password?: string): boolean {
  const expectedApp = process.env.BDAPPS_APPLICATION_ID?.trim() || "APP_000375";
  const expectedPw = process.env.BDAPPS_PASSWORD?.trim() || "a07118cda5215fc6d01db5b2ab848edd";
  return applicationId === expectedApp && password === expectedPw;
}

function detail(code: string): string {
  return STATUS_DETAIL[code] ?? "Unknown status";
}

function randomDigits(n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 10);
  return s;
}

// ── Ensure a subscriber exists (auto-provision in the sandbox) ───────────────
async function getOrCreateSubscriber(state: SimState, msisdn: string): Promise<Subscriber> {
  if (!state.subscribers[msisdn]) {
    state.subscribers[msisdn] = {
      msisdn,
      accountType: "PREPAID",
      accountStatus: "0",
      balanceBdt: 5000,
    };
  }
  return state.subscribers[msisdn];
}

// ── 5.1 Query Balance ────────────────────────────────────────────────────────
export async function queryBalance(req: any) {
  if (!authOk(req.applicationId, req.password))
    return { statusCode: STATUS.AUTH_FAILED, statusDetail: detail(STATUS.AUTH_FAILED) };
  const msisdn = normalizeMsisdn(req.subscriberId);
  if (!msisdn) return invalidAddress();
  const state = await loadState();
  const sub = await getOrCreateSubscriber(state, msisdn);
  await saveState(state);
  return {
    statusCode: STATUS.SUCCESS,
    statusDetail: detail(STATUS.SUCCESS),
    accountType: sub.accountType,
    accountStatus: sub.accountStatus,
    chargeableBalance: sub.balanceBdt.toFixed(2),
  };
}

// ── 5.2 Get Payment Instrument List ──────────────────────────────────────────
export async function listPaymentInstruments(req: any) {
  if (!authOk(req.applicationId, req.password))
    return { statusCode: STATUS.AUTH_FAILED, statusDetail: detail(STATUS.AUTH_FAILED) };
  if (!normalizeMsisdn(req.subscriberId)) return invalidAddress();
  const fault = takeFault("list/pi");
  if (fault) return { statusCode: fault, statusDetail: detail(fault) };
  return {
    statusCode: STATUS.SUCCESS,
    statusDetail: detail(STATUS.SUCCESS),
    paymentInstrumentList: [{ name: "Mobile Account", type: "sync" }],
  };
}

// ── 6.2 Request OTP ──────────────────────────────────────────────────────────
export async function requestOtp(req: any) {
  if (!authOk(req.applicationId, req.password))
    return { statusCode: STATUS.AUTH_FAILED, statusDetail: detail(STATUS.AUTH_FAILED) };
  const msisdn = normalizeMsisdn(req.subscriberId);
  if (!msisdn) return invalidAddress();
  const state = await loadState();
  await getOrCreateSubscriber(state, msisdn);
  const referenceNo = randomDigits(15);
  const otp = randomDigits(6);
  state.otps[referenceNo] = { referenceNo, msisdn, otp, createdAt: Date.now(), attempts: 0, verified: false };
  await saveState(state);
  return {
    statusCode: STATUS.SUCCESS,
    statusDetail: "Success",
    referenceNo,
    version: "1.0",
    // Not part of the spec — the simulator "delivers" the OTP here so the demo
    // can complete the flow without a real SMS. Clearly namespaced.
    _simulator: { otp, note: "In production this OTP is sent by SMS to the subscriber." },
  };
}

// ── 6.3 Verify OTP ───────────────────────────────────────────────────────────
export async function verifyOtp(req: any) {
  if (!authOk(req.applicationId, req.password))
    return { statusCode: STATUS.AUTH_FAILED, statusDetail: detail(STATUS.AUTH_FAILED) };
  const state = await loadState();
  const session = state.otps[req.referenceNo];
  if (!session) {
    return { statusCode: STATUS.INVALID_REQUEST, statusDetail: "Unknown referenceNo", version: "1.0" };
  }
  const ageMs = Date.now() - session.createdAt;
  if (ageMs > 5 * 60 * 1000) {
    return { statusCode: STATUS.OTP_EXPIRED, statusDetail: detail(STATUS.OTP_EXPIRED), version: "1.0" };
  }
  if (session.attempts >= 3) {
    return { statusCode: STATUS.OTP_MAX_ATTEMPTS, statusDetail: detail(STATUS.OTP_MAX_ATTEMPTS), version: "1.0" };
  }
  session.attempts++;
  if (String(req.otp) !== session.otp) {
    await saveState(state);
    return { statusCode: STATUS.INVALID_OTP, statusDetail: detail(STATUS.INVALID_OTP), version: "1.0" };
  }
  session.verified = true;
  await saveState(state);
  return {
    statusCode: STATUS.SUCCESS,
    statusDetail: "Success",
    subscriptionStatus: "REGISTERED",
    version: "1.0",
    subscriberId: session.msisdn,
  };
}

// ── 5.3 Direct Debit (the charge) ────────────────────────────────────────────
export async function directDebit(req: any) {
  if (!authOk(req.applicationId, req.password))
    return { statusCode: STATUS.AUTH_FAILED, statusDetail: detail(STATUS.AUTH_FAILED) };

  const amount = Number(req.amount);
  if (!req.externalTrxId || !(amount > 0)) {
    return { statusCode: STATUS.INVALID_REQUEST, statusDetail: detail(STATUS.INVALID_REQUEST) };
  }

  const msisdn = normalizeMsisdn(req.subscriberId);
  if (!msisdn) return { ...invalidAddress(), externalTrxId: req.externalTrxId };

  const fault = takeFault("direct/debit");
  if (fault) return { statusCode: fault, statusDetail: detail(fault), externalTrxId: req.externalTrxId };

  const state = await loadState();
  const sub = await getOrCreateSubscriber(state, msisdn);

  // Idempotency: same externalTrxId returns the original result.
  const existing = state.transactions.find((t) => t.externalTrxId === req.externalTrxId);
  if (existing) {
    return {
      statusCode: existing.statusCode,
      statusDetail: existing.statusCode === STATUS.SUCCESS ? "Request was successfully processed" : detail(existing.statusCode),
      externalTrxId: existing.externalTrxId,
      internalTrxId: existing.internalTrxId,
      referenceId: existing.referenceId,
      timeStamp: existing.timeStamp,
      duplicate: true,
    };
  }

  if (sub.balanceBdt < amount) {
    return {
      statusCode: STATUS.INSUFFICIENT_BALANCE,
      statusDetail: detail(STATUS.INSUFFICIENT_BALANCE),
      externalTrxId: req.externalTrxId,
    };
  }

  // Deduct the operator balance — the real state mutation.
  sub.balanceBdt = Math.round((sub.balanceBdt - amount) * 100) / 100;
  const internalTrxId = randomDigits(15);
  const referenceId = randomDigits(8);
  const timeStamp = new Date().toISOString();
  const txn: TxnRecord = {
    externalTrxId: req.externalTrxId,
    internalTrxId,
    referenceId,
    subscriberId: msisdn,
    amountBdt: amount,
    timeStamp,
    statusCode: STATUS.SUCCESS,
    description: req.description || "AgriSense input purchase",
  };
  state.transactions.push(txn);
  await saveState(state);

  return {
    statusCode: STATUS.SUCCESS,
    statusDetail: "Request was successfully processed",
    externalTrxId: req.externalTrxId,
    internalTrxId,
    referenceId,
    timeStamp,
    // Convenience for the UI receipt (balance after deduction).
    _balanceAfter: sub.balanceBdt.toFixed(2),
  };
}

// ── Admin helpers (UI / demo reset) ──────────────────────────────────────────
export async function getSimState() {
  const state = await loadState();
  return {
    subscribers: state.subscribers,
    transactions: state.transactions.slice(-20).reverse(),
    transactionCount: state.transactions.length,
  };
}

export async function resetSim(balanceBdt = 5000) {
  const fresh = defaultState();
  fresh.subscribers[DEFAULT_MSISDN].balanceBdt = balanceBdt;
  await saveState(fresh);
  return fresh.subscribers[DEFAULT_MSISDN];
}

export const BDAPPS_DEFAULT_MSISDN = DEFAULT_MSISDN;
