import { expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

export const court = (page: Page) =>
  page.getByRole("article", { name: "Court 2 at 6:00 PM" });
export const tap = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
export async function readable(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    results.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([]);
}
