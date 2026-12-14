import { describe, expect, it } from "vitest";

import { audienceSummary, dayLabel, fileSize } from "./knowledge-text";

describe("audienceSummary", () => {
  it("names who may read a document", () => {
    expect(audienceSummary({ visibility: "everyone", departments: [], roles: [] })).toBe("Everyone");
    expect(
      audienceSummary({
        visibility: "restricted",
        departments: [{ id: "1", name: "Finance and Accounting" }],
        roles: ["it_technician"],
      }),
    ).toBe("Finance and Accounting, IT technicians");
  });

  it("says plainly when nobody but administrators can", () => {
    expect(audienceSummary({ visibility: "restricted", departments: [], roles: [] })).toBe("IT administrators only");
  });
});

describe("fileSize and dayLabel", () => {
  it("read like people write them", () => {
    expect(fileSize(900)).toBe("900 B");
    expect(fileSize(320_000)).toBe("313 KB");
    expect(fileSize(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(dayLabel("2027-06-30")).toBe("30 Jun 2027");
    expect(dayLabel(null)).toBeNull();
  });
});
