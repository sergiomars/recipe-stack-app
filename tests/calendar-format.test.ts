import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarDurationLabel } from "../lib/calendar-format";

test("displays short, exact-hour and mixed calendar durations without redundant zeros", () => {
  assert.equal(calendarDurationLabel(30), "30 Min.");
  assert.equal(calendarDurationLabel(60), "1 Std.");
  assert.equal(calendarDurationLabel(135), "2 Std. 15 Min.");
});
