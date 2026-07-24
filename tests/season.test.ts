import test from "node:test";
import assert from "node:assert/strict";
import {
  nextSowingDate,
  seasonClimate,
  withinForecastHorizon,
  seasonSowingDate,
} from "../src/lib/domain/season";

// Guards the season-correctness fixes: sowing is a WINDOW (inside → today;
// ahead → window opening; passed → next year), and all dates are UTC date-only
// so Dhaka (+6) formatting never shifts a day.

const iso = (d: Date) => d.toISOString().slice(0, 10);

test("Rabi crops sow in the winter window, not in July", () => {
  const july = new Date("2026-07-24T12:00:00");
  const wheat = nextSowingDate("wheat", "Rabi (winter / dry)", july);
  const potato = nextSowingDate("potato", "Rabi (winter / dry)", july);
  const boro = nextSowingDate("boro-rice", "Rabi (winter / dry)", july);
  assert.equal(wheat.getUTCMonth(), 10, "wheat window opens in November (BBS §1.8 p.24)");
  assert.equal(potato.getUTCMonth(), 8, "potato window opens mid-September (BBS §1.8 p.24)");
  assert.equal(boro.getUTCMonth(), 11, "boro transplant window opens in December (BBS §1.8 p.24)");
  for (const d of [wheat, potato, boro]) assert.notEqual(d.getUTCMonth(), 6);
});

test("inside the window → sow now, not next year (reviewer cases)", () => {
  // Aman requested on July 24 — farmer is INSIDE the mid-Jun–mid-Aug window.
  const aman = nextSowingDate("aman-rice", "Kharif-2 (Aman / monsoon)", new Date("2026-07-24T12:00:00"));
  assert.equal(iso(aman), "2026-07-24", "Aman on Jul 24 sows immediately, same year");

  // Wheat requested on Nov 20 — still inside Nov 1 – Dec 10.
  const wheat = nextSowingDate("wheat", "Rabi (winter / dry)", new Date("2026-11-20T12:00:00"));
  assert.equal(iso(wheat), "2026-11-20", "Wheat on Nov 20 sows immediately");

  // Boro requested on Jan 10 — inside the Dec–Jan window that began last month.
  const boro = nextSowingDate("boro-rice", "Rabi (winter / dry)", new Date("2027-01-10T12:00:00"));
  assert.equal(iso(boro), "2027-01-10", "Boro on Jan 10 transplants immediately (window wraps the year)");

  // Mustard in late October — inside Oct 10 – Nov 15.
  const mustard = nextSowingDate("mustard", "Rabi (winter / dry)", new Date("2026-10-25T12:00:00"));
  assert.equal(iso(mustard), "2026-10-25", "Mustard on Oct 25 sows immediately");
});

test("window ahead → opens this year; window passed → next year", () => {
  // From January, Kharif windows are ahead in the SAME year (BBS §1.8: Aman
  // HYV transplant "Late June to Mid-August"; Aus "Mid-March to Mid-April").
  const jan = new Date("2026-01-10T12:00:00");
  assert.equal(iso(nextSowingDate("aman-rice", "Kharif-2 (Aman / monsoon)", jan)), "2026-06-20");
  assert.equal(iso(nextSowingDate("aus-rice", "Kharif-1 (Aus / pre-monsoon)", jan)), "2026-03-15");

  // From late December, mustard's Oct–Nov window has passed → next October.
  const dec = new Date("2026-12-20T12:00:00");
  const mustard = nextSowingDate("mustard", "Rabi (winter / dry)", dec);
  assert.equal(mustard.getUTCFullYear(), 2027);
  assert.equal(mustard.getUTCMonth(), 9); // October
});

test("Bangladesh timezone formatting: ISO date never shifts a day", () => {
  // Local wall-clock components are pinned to UTC midnight, so serialising
  // through toISOString() (as the UI does) keeps the same calendar day.
  const wheat = nextSowingDate("wheat", "Rabi (winter / dry)", new Date(2026, 6, 24, 1, 30)); // local 01:30
  assert.equal(iso(wheat), "2026-11-01", "window opening is Nov 1, not Oct 31");
  const inside = nextSowingDate("wheat", "Rabi (winter / dry)", new Date(2026, 10, 20, 23, 45)); // local 23:45
  assert.equal(iso(inside), "2026-11-20", "sow-today date matches the farmer's calendar day");
});

test("seasonal climate norms are winter-cool for Rabi and warm-wet for monsoon", () => {
  const rabi = seasonClimate("Rabi (winter / dry)");
  const aman = seasonClimate("Kharif-2 (Aman / monsoon)");
  assert.ok(rabi.avgTMaxC < aman.avgTMaxC);
  assert.ok(rabi.weeklyRainMm < aman.weeklyRainMm);
});

test("forecast horizon detection", () => {
  const now = new Date("2026-07-24T12:00:00");
  assert.equal(withinForecastHorizon(new Date("2026-07-28"), now), true);
  assert.equal(withinForecastHorizon(new Date("2026-11-05"), now), false);
  // a Rabi sowing date from July is well beyond the horizon → seasonal norms used
  assert.equal(withinForecastHorizon(seasonSowingDate("Rabi (winter / dry)", now), now), false);
  // but an Aman sowing date from July IS within the horizon (sow today) → live forecast used
  assert.equal(withinForecastHorizon(seasonSowingDate("Kharif-2 (Aman / monsoon)", now), now), true);
});
