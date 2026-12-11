import { describe, expect, it } from "vitest";

import { midSentence } from "./text";

describe("midSentence", () => {
  it("lower-cases the first letter", () => {
    expect(midSentence("Done, still not working")).toBe("done, still not working");
    expect(midSentence("Every 2 hours")).toBe("every 2 hours");
  });

  it("keeps the pronoun I", () => {
    expect(midSentence("I’ve entered the code")).toBe("I’ve entered the code");
    expect(midSentence("I don’t have that number")).toBe("I don’t have that number");
  });

  it("keeps acronyms", () => {
    expect(midSentence("IT team only")).toBe("IT team only");
    expect(midSentence("POS Platform")).toBe("POS Platform");
  });

  it("does not mistake a capitalised word for an acronym", () => {
    expect(midSentence("Italian menu")).toBe("italian menu");
  });
});
