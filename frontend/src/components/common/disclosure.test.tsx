import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { Disclosure } from "./disclosure";

describe("Disclosure", () => {
  afterEach(cleanup);

  it("starts closed and flips its label and aria-expanded", () => {
    render(
      <Disclosure showLabel="Show stores" hideLabel="Hide stores">
        <p>Store 04</p>
      </Disclosure>,
    );
    const toggle = screen.getByRole("button", { name: "Show stores" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Store 04")).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.textContent).toBe("Hide stores");
    expect(screen.getByText("Store 04")).toBeTruthy();
    expect(document.getElementById(toggle.getAttribute("aria-controls") ?? "")?.hidden).toBe(false);
  });

  it("follows its owner when controlled", () => {
    function Owner() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Disclosure showLabel="Show details" hideLabel="Hide details" open={open} onOpenChange={setOpen}>
            <p>Details</p>
          </Disclosure>
          <button type="button" onClick={() => setOpen(false)}>
            Reset
          </button>
        </>
      );
    }
    render(<Owner />);
    fireEvent.click(screen.getByRole("button", { name: "Show details" }));
    expect(screen.getByText("Details")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.queryByText("Details")).toBeNull();
    expect(screen.getByRole("button", { name: "Show details" }).getAttribute("aria-expanded")).toBe("false");
  });
});
