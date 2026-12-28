import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";

const origin = new URL(process.env.ORIGIN ?? "http://localhost:8080").origin;
const output = process.env.SHOTS ?? "reports/screenshots";
const recording = process.env.RECORD === "1";
// Keep button labels and the outcome of each tap readable in the raw clips.
const hold = (ms) => (recording ? delay(ms) : Promise.resolve());
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
await mkdir(output, { recursive: true });
const pages = new Map();
const evidence = {
  origin,
  recordedAt: new Date().toISOString(),
  frames: {},
  errors: [],
};
const visible = (page, text) => page.getByText(text, { exact: true }).waitFor();
const scenes = [];
const mark = (page, name) => {
  const { name: stream, start } = pages.get(page);
  scenes.push({ stream, name, ms: Math.round(performance.now() - start) });
};
const tap = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();

async function open(name, mobile = true) {
  const viewport = mobile
    ? { width: 390, height: 844 }
    : { width: 1440, height: 900 };
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: Number(process.env.DPR ?? 2),
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: "reduce",
    colorScheme: "light",
    ...(recording && {
      recordVideo: { dir: join(output, "clips"), size: viewport },
    }),
  });
  pages.set(page, { name, start: performance.now() });
  page.on("pageerror", (error) => evidence.errors.push(error.name));
  page.setDefaultTimeout(18_000);
  await page.goto(origin);
  await page.getByText("Choose your role").waitFor();
  return page;
}

async function snap(page, name, area) {
  await page.mouse.move(0, 0);
  if (!area) await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(() => document.fonts.ready);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    name,
  );
  const { name: stream, start } = pages.get(page);
  evidence.frames[name] = { stream, ms: Math.round(performance.now() - start) };
  await (area ?? page).screenshot({
    path: join(output, name + ".png"),
    animations: "disabled",
  });
}

async function start(desk) {
  await hold(2200);
  mark(desk, "open");
  await tap(desk, "Try the 5:30 list");
  await visible(desk, "4 players, 3 slots");
  await hold(1200);
}

async function post(desk) {
  mark(desk, "post");
  await tap(desk, "Post 5:30 results");
  await visible(desk, "Players booked");
  await visible(desk, "The 5:30 PM results are posted.");
  assert.deepEqual(
    await desk.locator(".evening-score strong").allTextContents(),
    ["2", "3"],
  );
  const winner = desk.getByRole("row").filter({ hasText: "Student B" });
  assert.deepEqual(await winner.getByRole("cell").allTextContents(), [
    "None",
    "6 PM",
  ]);
  mark(desk, "result");
}

async function advance(desk, time) {
  mark(desk, "advance to " + time);
  await tap(desk, "Advance +10 min");
  await desk.locator(".clock", { hasText: time }).waitFor();
  await hold(900);
}

async function sample(desk) {
  await start(desk);
  await snap(desk, "01-hero-desktop");
  await hold(3500);
  await post(desk);
  await snap(desk, "02-core-action-live");
  await snap(desk, "03-under-the-hood-metrics", desk.locator(".evening-sheet"));
  await hold(4700);
  await desk.reload();
  await visible(desk, "Players booked");
  await snap(desk, "receipt");
  await hold(1800);
  for (const time of ["5:40", "5:50", "6:00", "6:10"])
    await advance(desk, time);
  await visible(desk, "Court 2 now · Dev · check in before 6:20 PM");
  await snap(desk, "standby-dev");
  await hold(2600);
  mark(desk, "attend");
  await tap(desk, "Check in Dev");
  await visible(desk, "Dev is checked in.");
  await snap(desk, "checked-in-dev");
  await hold(2000);
  const log = desk.locator("#activity");
  evidence.events = await log.getByRole("listitem").allInnerTexts();
  assert(
    evidence.events.some((line) => line.includes("Student B missed check-in")),
  );
  assert(evidence.events.some((line) => line.includes("Dev was promoted")));
  await snap(desk, "activity", log);
  await desk.getByText("Group chat update").click();
  await snap(desk, "chat", desk.locator(".update"));
  await hold(2100);
}

async function accept(page, token) {
  await page.goto(origin + "/#join=" + encodeURIComponent(token));
  await page.reload();
  await visible(page, "Join shared court");
  await hold(1500);
  mark(page, "join");
  await tap(page, "Join shared court");
  await visible(page, "When can you play?");
  assert(
    page.url() === origin + "/",
    "Invitation should leave the address bar",
  );
}

async function invite(desk, a, b) {
  await start(desk);
  const pending = desk.waitForResponse("**/api/host");
  mark(desk, "invite");
  await tap(desk, "Host a new list");
  const { invites } = await (await pending).json();
  await visible(desk, "Copy link for B");
  // Only private footage contains the QR codes. Never share a live invitation.
  if (recording) await snap(desk, "invites");
  await hold(2800);
  await Promise.all([accept(a, invites.A), accept(b, invites.B)]);
  await desk.getByText("Invite two players").click();
  await visible(desk, "0 players, 3 slots");
  await snap(desk, "blank-list");
}

async function request(page, who, hours) {
  mark(page, who + " chooses");
  const player = who ? page.getByRole("group", { name: who }) : page;
  for (const name of hours) {
    await player.getByRole("checkbox", { name }).check();
    await hold(700);
  }
  await snap(
    page,
    who || (hours.length === 2 ? "04-mobile-hero" : "request-b"),
    who ? page.locator(".evening-walkins") : undefined,
  );
  await hold(1800);
  mark(page, who + " submits");
  await tap(page, who ? "Save " + who + "’s hours" : "Request hours");
  await visible(
    page,
    who ? "Desk request updated." : "Your hours were updated.",
  );
  await hold(1300);
}

async function liveList(desk, a, b) {
  await invite(desk, a, b);
  await request(a, "", ["6 PM", "7 PM"]);
  await visible(desk, "1 player, 3 slots");
  await desk.getByText("Manage walk-ins").click();
  await request(desk, "Mira", ["7 PM", "8 PM"]);
  await b.getByRole("row").filter({ hasText: "Mira" }).waitFor();
  await request(b, "", ["6 PM"]);
  await visible(desk, "3 players, 3 slots");
  await b.context().setOffline(true);
  mark(b, "offline");
  await request(desk, "Dev", ["6 PM"]);
  await visible(desk, "4 players, 3 slots");
  await desk.getByText("Manage walk-ins").click();
  await b
    .getByRole("alert")
    .filter({ hasText: "Connection interrupted" })
    .waitFor();
  await snap(b, "offline-b");
  await snap(desk, "desk-ready");
  await hold(2500);
  await post(desk);
  await snap(desk, "desk-posted");
  await visible(a, "You got 7 PM");
  await snap(a, "posted-a");
  await hold(2300);
  mark(b, "reconnect");
  await b.context().setOffline(false);
  await visible(b, "You got 6 PM");
  await snap(b, "rejoined-b");
  await hold(2500);
  await b.reload();
  await visible(b, "You got 6 PM");
  await snap(b, "posted-b");
  for (const time of ["5:40", "5:50", "6:00"]) await advance(desk, time);
  await b.getByRole("button", { name: "Check in", exact: true }).waitFor();
  await snap(b, "05-mobile-action");
  await hold(2900);
  mark(b, "attend");
  await tap(b, "Check in");
  await b
    .getByRole("article", { name: "Court 2 at 6:00 PM" })
    .getByText("Checked in")
    .waitFor();
  await snap(b, "checkin-b");
  await desk
    .getByRole("listitem")
    .filter({ hasText: "Student B checked in." })
    .waitFor();
  await snap(desk, "verified", desk.locator("#activity"));
  await hold(2100);
}

async function closure(desk) {
  await tap(desk, "Replay sample");
  await visible(desk, "4 players, 3 slots");
  await desk.getByText("Close an hour before posting").click();
  await desk.getByRole("button", { name: "Close slot" }).last().click();
  await desk
    .getByLabel("Reason for closure")
    .pressSequentially("Court lights off after eight", {
      delay: recording ? 65 : 0,
    });
  await snap(desk, "closure", desk.locator(".maintenance"));
  await hold(1700);
  await tap(desk, "Confirm closure");
  await visible(desk, "4 players, 2 slots");
  await hold(1900);
  await tap(desk, "Post 5:30 results");
  await visible(desk, "Closed at posting · 8 PM");
  assert.deepEqual(
    await desk.locator(".evening-score strong").allTextContents(),
    ["2", "2"],
  );
  await snap(desk, "reduced");
  await hold(2700);
}

try {
  const [desk, sampleDesk, a, b] = await Promise.all([
    open("host", false),
    open("solo", false),
    open("A"),
    open("B"),
  ]);
  await Promise.all([
    snap(sampleDesk, "entry-desktop"),
    snap(a, "entry-phone"),
  ]);
  await Promise.all([
    sample(sampleDesk).then(() => closure(sampleDesk)),
    liveList(desk, a, b),
  ]);
  assert.deepEqual(evidence.errors, []);
  await writeFile(
    join(output, "evidence.json"),
    JSON.stringify({ ...evidence, scenes }, null, 2) + "\n",
  );
  console.log(output, Object.keys(evidence.frames).length, "captures");
} finally {
  await Promise.all(
    [...pages].map(async ([page, { name }]) => {
      const video = page.video();
      await page.close();
      if (video) {
        await video.saveAs(join(output, name + ".webm"));
        await video.delete();
      }
    }),
  );
  await browser.close();
}
