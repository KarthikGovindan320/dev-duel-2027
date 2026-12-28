import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  forbidOnly: true,
  use: {
    baseURL: process.env["ORIGIN"] ?? "http://localhost:8080",
    reducedMotion: "reduce",
    launchOptions: process.env["CHROME_PATH"]
      ? { executablePath: process.env["CHROME_PATH"] }
      : {},
  },
  projects: [
    {
      name: "light",
      use: { viewport: { width: 1440, height: 900 }, colorScheme: "light" },
    },
    {
      name: "dark",
      use: { viewport: { width: 1440, height: 900 }, colorScheme: "dark" },
    },
    {
      name: "phone",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
