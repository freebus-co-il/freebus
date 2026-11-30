import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDateParam, serviceDateWindow } from "./window.js";

const TZ = "Asia/Jerusalem";
const hours = (ymd: number): number => {
  const w = serviceDateWindow(ymd, TZ);
  return (w.end - w.start) / 3600;
};

// Israel's clocks go forward on Friday 2026-03-27 and back on Sunday
// 2026-10-25, both at 02:00.
test("a date's window runs midnight to midnight, 23 or 25 h on DST days", () => {
  assert.equal(hours(20260824), 24);
  assert.equal(hours(20260327), 23);
  assert.equal(hours(20261025), 25);
  assert.equal(serviceDateWindow(20261025, TZ).start, Date.parse("2026-10-25T00:00:00+03:00") / 1000);
  assert.equal(serviceDateWindow(20261025, TZ).end, Date.parse("2026-10-26T00:00:00+02:00") / 1000);
});

test("only a real YYYY-MM-DD date parses", () => {
  assert.equal(parseDateParam("2026-08-24"), 20260824);
  assert.equal(parseDateParam("2026-02-30"), null);
  assert.equal(parseDateParam("2026-8-24"), null);
});
