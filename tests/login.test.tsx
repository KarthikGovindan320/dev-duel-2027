// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { it, expect, vi } from "vitest";
import axe from "axe-core";
import { Login } from "../src/Login.js";
it("offers all three actors by keyboard", async () => {
  const select = vi.fn();
  const user = userEvent.setup();
  const { container } = render(<Login onSelect={select} />);
  for (const actor of ["A", "B", "warden"]) {
    await user.tab();
    await user.keyboard("{Enter}");
    expect(select).toHaveBeenLastCalledWith(actor);
  }
  expect(
    (
      await axe.run(container, {
        rules: { "color-contrast": { enabled: false } },
      })
    ).violations,
  ).toEqual([]);
});
