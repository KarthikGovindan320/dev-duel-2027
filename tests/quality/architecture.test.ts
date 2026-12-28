import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { it, expect } from "vitest";
it("keeps domain rules independent", () => {
  const files = readdirSync("src/domain", {
    recursive: true,
    encoding: "utf8",
  }).filter((f) => f.endsWith(".ts"));
  expect(files.length).toBeGreaterThan(0);
  for (const f of files)
    expect(readFileSync("src/domain/" + f, "utf8")).not.toMatch(
      /node:|react|fastify|server\/|process\.env|\bfetch\(/,
    );
});
it("keeps private files and unsafe markup out of source", () => {
  for (const file of execFileSync("git", ["ls-files", "-z"], {
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean)) {
    expect(file).not.toMatch(
      /^(\.local-docs|reports)\/|(^|\/)\.env(?!\.example$)/,
    );
    const source = readFileSync(file, "utf8");
    expect(source).not.toMatch(
      /AIza[0-9A-Za-z_-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|"private_key"\s*:/,
    );
    if (/^(src|server)\//.test(file))
      expect(source).not.toMatch(
        /dangerouslySetInnerHTML|\.innerHTML\s*=|\beval\(|new Function\(|TODO|FIXME|XXX/,
      );
    if (file.startsWith("src/")) expect(source).not.toMatch(/console\./);
  }
});
