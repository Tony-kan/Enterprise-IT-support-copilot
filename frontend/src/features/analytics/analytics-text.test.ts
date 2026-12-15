import { describe, expect, it } from "vitest";

import { countDelta, hours, minutes, money, share } from "./analytics-text";

describe("analytics text", () => {
  it("gives no share of nothing", () => {
    expect(share(3, 0)).toBeNull();
    expect(share(1, 3)).toBe("33%");
  });

  it("words how a count moved", () => {
    expect(countDelta({ current: 5, previous: 2 }, 30)).toBe("+3 vs prior 30 days");
    expect(countDelta({ current: 2, previous: 5 }, 7)).toBe("−3 vs prior 7 days");
    expect(countDelta({ current: 4, previous: 4 }, 7)).toBe("Same as prior 7 days");
  });

  it("reads durations in the unit that suits them", () => {
    expect(minutes(null)).toBe("—");
    expect(minutes(42.4)).toBe("42 min");
    expect(minutes(90)).toBe("1.5 h");
    expect(hours(0.5)).toBe("30 min");
    expect(hours(72)).toBe("3 days");
  });

  it("shows money in its currency, and says when it is under a cent", () => {
    expect(money("12.3456", "EUR")).toBe("€12.35");
    expect(money("0.0016", "USD")).toBe("Under US$0.01");
    expect(money("0.0000", "USD")).toBe("US$0.00");
  });
});
