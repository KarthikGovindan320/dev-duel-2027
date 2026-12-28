import { test, expect, type Page, type Browser } from "@playwright/test";
import { court, tap, readable } from "./controls.js";

async function start(desk: Page) {
  await desk.goto("/");
  await tap(desk, "Try the 5:30 list");
  await expect(desk.getByText("4 players, 3 slots")).toBeVisible();
}

async function clock(desk: Page, times: string[]) {
  for (const time of times) {
    await tap(desk, "Advance +10 min");
    await expect(desk.locator(".clock")).toContainText(time);
  }
}

async function post(desk: Page) {
  await tap(desk, "Post 5:30 results");
  await expect(desk.getByText("Players booked")).toBeVisible();
  const table = desk.getByRole("table");
  for (const [player, first, posted] of [
    ["Student A", "6 PM", "7 PM"],
    ["Mira", "7 PM", "8 PM"],
    ["Student B", "None", "6 PM"],
    ["Dev", "None", "Standby 6 PM"],
  ] as const) {
    const row = table.getByRole("row").filter({ hasText: player });
    await expect(row.getByRole("cell")).toHaveText([first, posted]);
  }
}

test("one posting seats three players and keeps its receipt when standby checks in", async ({
  page,
}) => {
  await start(page);
  await readable(page);
  await expect(page.getByText("Open for booking")).toHaveCount(0);
  await post(page);
  await expect(page.locator(".evening-score strong")).toHaveText(["2", "3"]);
  await expect(
    page.getByText(/Student B asked for 6 PM before Dev/),
  ).toBeInViewport({ ratio: 1 });
  const results = page.locator(".evening-results td:last-child");
  const colors = await results.evaluateAll((cells) =>
    cells.map((cell) => getComputedStyle(cell).backgroundColor),
  );
  expect(colors[0]).not.toBe(colors[3]);
  await readable(page);
  await clock(page, ["5:40", "5:50", "6:00", "6:10"]);
  await expect(
    page.getByText("Court 2 now · Dev · check in before 6:20 PM"),
  ).toBeInViewport({ ratio: 1 });
  await tap(page, "Check in Dev");
  await expect(page.getByText("Dev is checked in.")).toBeVisible();
  await expect(court(page)).toContainText("Checked in");
  await page.reload();
  await expect(page.getByText("Dev · 6 PM · Checked in")).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "Student B" }),
  ).toContainText("6 PM");
  await readable(page);
  await tap(page, "Replay sample");
  await page.getByText("Close an hour before posting").click();
  await page.getByRole("button", { name: "Close slot" }).last().click();
  await page.getByLabel("Reason for closure").fill("Lights out after eight");
  await tap(page, "Confirm closure");
  await expect(page.getByText("4 players, 2 slots")).toBeVisible();
  await tap(page, "Post 5:30 results");
  await expect(page.getByText("Closed at posting · 8 PM")).toBeVisible();
  await expect(page.locator(".evening-score strong")).toHaveText(["2", "2"]);
});

async function join(browser: Browser, origin: string, token: string) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  await phone.goto(origin + "#join=" + encodeURIComponent(token));
  await tap(phone, "Join shared court");
  await expect(phone.getByText("When can you play?")).toBeVisible();
  await expect(
    phone.getByRole("button", { name: "Book", exact: true }),
  ).toHaveCount(0);
  return phone;
}

async function request(phone: Page, hours: string[]) {
  for (const name of hours) await phone.getByRole("checkbox", { name }).check();
  await tap(phone, "Request hours");
  await expect(phone.getByText("Your hours were updated.")).toBeVisible();
}

test("signed students and walk-ins make a fresh list, including a phone offline at posting", async ({
  page,
  browser,
}) => {
  test.setTimeout(48000);
  await start(page);
  const created = page.waitForResponse("**/api/host");
  await tap(page, "Host a new list");
  const { invites } = (await (await created).json()) as {
    invites: Record<"A" | "B", string>;
  };
  await expect(page.getByText("0 players, 3 slots")).toBeVisible();
  await readable(page);
  const [a, b] = await Promise.all([
    join(browser, page.url(), invites.A),
    join(browser, page.url(), invites.B),
  ]);
  try {
    await request(a, ["6 PM", "7 PM"]);
    await readable(a);
    await expect(page.getByText("1 player, 3 slots")).toBeVisible();
    await page.getByText("Manage walk-ins").click();
    const mira = page.getByRole("group", { name: "Mira" });
    await mira.getByLabel("7 PM").check();
    await mira.getByLabel("8 PM").check();
    await tap(page, "Save Mira’s hours");
    await expect(b.getByRole("row").filter({ hasText: "Mira" })).toBeVisible();
    await request(b, ["6 PM"]);
    await expect(page.getByText("3 players, 3 slots")).toBeVisible();
    await b.context().setOffline(true);
    await page.getByRole("group", { name: "Dev" }).getByLabel("6 PM").check();
    await tap(page, "Save Dev’s hours");
    await expect(page.getByText("4 players, 3 slots")).toBeVisible();
    await expect(b.getByRole("alert")).toContainText("Connection interrupted");
    await post(page);
    await expect(a.getByText("You got 7 PM")).toBeVisible();
    await b.context().setOffline(false);
    await expect(b.getByText("You got 6 PM")).toBeVisible();
    await expect(b.getByText(/Check-in opens at 6:00 PM/)).toBeVisible();
    await b.reload();
    await expect(b.getByText("You got 6 PM")).toBeVisible();
    await readable(b);
    await clock(page, ["5:40", "5:50", "6:00"]);
    await expect(
      b.getByRole("button", { name: "Check in", exact: true }),
    ).toBeInViewport();
    await tap(b, "Check in");
    await expect(court(page)).toContainText("Checked in");
    await expect(court(a)).toContainText("Checked in");
    await expect(
      page.getByRole("listitem").filter({ hasText: "Student B checked in." }),
    ).toHaveCount(1);
  } finally {
    await Promise.all([a.context().close(), b.context().close()]);
  }
});
