import test from "node:test";
import assert from "node:assert/strict";
import {
  createInitialSnapshot,
  formatTimeAgo,
  isValidIsoDate,
  matchesIsoDate,
  normalizeIsoDate,
  matchesTimeFilter,
} from "../src/index.ts";

test("time filters distinguish Today, This Week, Last Week, This Month, and This Year", () => {
  const fixedNow = new Date(2026, 10, 28, 9, 0, 0).getTime(); // Sat Nov 28 2026
  const snap = createInitialSnapshot(fixedNow);

  const todayCount = snap.items.filter((i) => matchesTimeFilter(i, "today", fixedNow)).length;
  const thisWeekCount = snap.items.filter((i) => matchesTimeFilter(i, "this_week", fixedNow)).length;
  const lastWeekCount = snap.items.filter((i) => matchesTimeFilter(i, "last_week", fixedNow)).length;
  const thisMonthCount = snap.items.filter((i) => matchesTimeFilter(i, "this_month", fixedNow)).length;
  const thisYearCount = snap.items.filter((i) => matchesTimeFilter(i, "this_year", fixedNow)).length;

  assert.equal(todayCount, 6);
  assert.ok(thisWeekCount >= todayCount);
  assert.ok(lastWeekCount >= 2);
  assert.ok(thisMonthCount >= thisWeekCount);
  assert.equal(thisYearCount, snap.items.length);
});

test("formatTimeAgo returns 'just now' for 0s and future timestamps", () => {
  assert.equal(formatTimeAgo(10_000, 10_000), "just now");
  assert.equal(formatTimeAgo(12_000, 10_000), "just now");
  assert.equal(formatTimeAgo(10_000, 10_000 + 120_000), "2m ago");
});

test("matchesIsoDate matches by dueDate, activity date, or logged session itemIds", () => {
  const day = new Date(2026, 4, 10, 14, 0, 0).getTime();
  const base = createInitialSnapshot(day).items[0]!;
  const dueItem = { ...base, id: "it-due", dueDate: "2026-05-12", updatedAt: day, createdAt: day };
  const activeItem = { ...base, id: "it-act", dueDate: undefined, updatedAt: day, createdAt: day };
  const sessionItem = { ...base, id: "it-sess", dueDate: undefined, updatedAt: day - 86_400_000 * 5, createdAt: day - 86_400_000 * 5 };

  assert.equal(matchesIsoDate(dueItem, "2026-05-12"), true);
  assert.equal(matchesIsoDate(dueItem, "2026-05-10"), true);
  assert.equal(matchesIsoDate(activeItem, "2026-05-10"), true);
  assert.equal(matchesIsoDate(activeItem, "2026-05-11"), false);
  assert.equal(matchesIsoDate(sessionItem, "2026-05-10", new Set(["it-sess"])), true);
});

test("isValidIsoDate and normalizeIsoDate reject invalid calendar and future dates", () => {
  assert.equal(isValidIsoDate("2026-02-28"), true);
  assert.equal(isValidIsoDate("2026-02-29"), false); // 2026 is not a leap year
  assert.equal(isValidIsoDate("2024-02-29"), true); // 2024 is a leap year
  assert.equal(isValidIsoDate("2026-13-01"), false);
  assert.equal(isValidIsoDate("not-a-date"), false);
  assert.equal(normalizeIsoDate("2026-12-06", "2026-12-06"), "2026-12-06");
  assert.equal(normalizeIsoDate("2026-12-07", "2026-12-06"), null);
  assert.equal(normalizeIsoDate("2026-02-31", "2026-12-06"), null);
});
