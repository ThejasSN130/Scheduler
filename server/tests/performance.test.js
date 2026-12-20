import test from "node:test";
import assert from "node:assert/strict";
import { dailyMoneyUsed } from "../utils/performance.js";

test("adds the daily amount only when every scheduled block is complete", () => {
  assert.equal(dailyMoneyUsed(0, 0), 0);
  assert.equal(dailyMoneyUsed(3, 2), 0);
  assert.equal(dailyMoneyUsed(3, 3), 303);
});
