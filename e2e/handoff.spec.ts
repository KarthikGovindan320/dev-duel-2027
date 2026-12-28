import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const court = (page: Page) =>
  page.getByRole("article", { name: "Court 2 at 6:00 PM" });
const tap = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
async function readable(page: Page) {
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

test("one browser can demonstrate a missed check-in", async ({ page }) => {
  await page.goto("/");
  await tap(page, "Student A");
  await court(page).getByText("Book", { exact: true }).click();
  await expect(page.getByText("Your booking")).toBeVisible();
  await readable(page);
  await tap(page, "Switch role");
  await tap(page, "Student B");
  await court(page).getByText("Join queue").click();
  await expect(page.getByText("Your queue spot")).toBeVisible();
  await tap(page, "Switch role");
  await tap(page, "Warden");
  await readable(page);
  await tap(page, "Advance +10 min");
  await expect(page.getByText(/B was promoted/)).toBeVisible();
  await tap(page, "Switch role");
  await tap(page, "Student B");
  await tap(page, "Check in");
  await expect(court(page).getByText("Checked in")).toBeVisible();
  await tap(page, "Reset demo");
  await expect(court(page).getByText("Book", { exact: true })).toBeVisible();
  await expect(page.getByRole("banner")).toContainText("Student B");
});

test("a contested court passes to the waiting phone while the winner is offline", async ({
  page,
  browser,
}) => {
  test.setTimeout(55000);
  await page.goto("/");
  await tap(page, "Warden");
  const room = page.waitForResponse("**/api/room");
  await tap(page, "Host a two-phone race");
  const { invites } = (await (await room).json()) as {
    invites: Record<"A" | "B", string>;
  };
  await expect(page.getByText("Copy link for B")).toBeVisible();
  await readable(page);
  async function join(role: "A" | "B") {
    const player = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await player.goto(
      page.url() + "#join=" + encodeURIComponent(invites[role]),
    );
    await expect(player.getByText("Choose your role")).toHaveCount(0);
    await tap(player, "Join shared court");
    await expect(court(player)).toBeVisible();
    await expect(player).toHaveURL(page.url());
    await player.reload();
    await expect(player.getByRole("banner")).toContainText("Student " + role);
    return player;
  }
  const [a, b] = await Promise.all([join("A"), join("B")]);
  try {
    await page.reload();
    await expect(page.getByText("Copy link for A")).toBeVisible();
    async function book(player: Page) {
      const response = player.waitForResponse("**/api/action");
      await court(player).getByText("Book", { exact: true }).click();
      return (await response).status();
    }
    const statuses = await Promise.all([book(a), book(b)]);
    expect(statuses.toSorted()).toEqual([201, 409]);
    const [holder, waiting] = statuses[0] === 201 ? [a, b] : [b, a];
    await expect(waiting.getByRole("alert")).toContainText(
      "Already booked. Join the queue instead.",
    );
    await court(waiting).getByText("Join queue").click();
    await expect(waiting.getByText("Your queue spot")).toBeVisible();
    await holder.context().setOffline(true);
    await expect(holder.getByText(/Connection interrupted/)).toBeVisible();
    await expect(
      waiting.getByText("Court 2 is yours. Check in now."),
    ).toBeVisible({ timeout: 26000 });
    await tap(waiting, "Check in");
    await expect(court(waiting).getByText("Checked in")).toBeVisible();
    await holder.context().setOffline(false);
    await expect(court(holder).getByText("Checked in")).toBeVisible();
    await expect(holder.getByRole("status")).toContainText(
      /You missed check-in. Court 2 passed to Student [AB]/,
    );
    await expect(
      holder.getByText(/Student [AB] missed check-in\./),
    ).toBeVisible();
    await court(page).getByText("Close slot").click();
    await page.getByLabel("Reason for closure").fill("Roof leak above the net");
    await tap(page, "Confirm closure");
    for (const player of [a, b])
      await expect(
        court(player).getByText("Roof leak above the net"),
      ).toBeVisible();
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
});

test("one tap starts an automatic handoff that survives reload", async ({
  page,
}) => {
  test.setTimeout(45000);
  await page.goto("/");
  await tap(page, "Try the 20-second handoff");
  await expect(page.getByText("Your queue spot")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Your queue spot")).toBeVisible();
  await expect(page.getByText("Queue · Student B")).toBeVisible();
  await readable(page);
  await expect(page.getByText("Court 2 is yours. Check in now.")).toBeVisible({
    timeout: 26000,
  });
  await tap(page, "Check in");
  await expect(court(page).getByText("Checked in")).toBeVisible();
  await expect(page.getByText(/Automatic timer advanced/)).toBeVisible();
  await tap(page, "Leave room");
  await page.reload();
  await expect(page.getByText("Choose your role")).toBeVisible();
});
