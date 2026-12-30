import { describe, expect, test } from "bun:test";
import { includePipeFlag, pipeTicked } from "./stock-choice";

const pipe = (over: Partial<{ qty: number; entered: boolean; included: boolean; byHand: boolean }> = {}) => ({ qty: 8, entered: false, included: false, byHand: false, ...over });

describe("20 mm pipe tick in the stock preview", () => {
  test("old customer: not ticked unless the admin ticks it", () => {
    expect(pipeTicked(pipe(), null)).toBe(false);
    expect(includePipeFlag(pipe(), null)).toBe(false);
    expect(includePipeFlag(pipe(), true)).toBe(true);
  });
  test("entered before: ticked by default, the admin can untick", () => {
    expect(includePipeFlag(pipe({ entered: true, included: true }), null)).toBe(true);
    expect(includePipeFlag(pipe({ entered: true, included: true }), false)).toBe(false);
  });
  test("bug 3: at 0 m a pipe entered before is sent as true, so the server takes the entry back", () => {
    expect(pipeTicked(pipe({ qty: 0, entered: true }), null)).toBe(false);
    expect(includePipeFlag(pipe({ qty: 0, entered: true }), null)).toBe(true);
    expect(includePipeFlag(pipe({ qty: 0, entered: true }), false)).toBe(true);
  });
  test("hand-entered: never ticked or sent", () => {
    expect(includePipeFlag(pipe({ byHand: true, included: true }), true)).toBe(false);
  });
  test("no pipe: nothing sent (server default)", () => {
    expect(includePipeFlag(null, true)).toBeUndefined();
  });
});
