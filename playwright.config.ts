import { defineConfig } from "@playwright/test";

// Önce `npm run build` gerekir. Testler her zaman demo modunda çalışır.
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3100",
    channel: process.env.PW_CHANNEL ?? "chrome", // bilgisayarda kurulu Chrome; Edge için PW_CHANNEL=msedge
    viewport: { width: 1280, height: 800 },
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
    colorScheme: "light",
  },
  webServer: {
    command: "npm start -- -p 3100",
    url: "http://localhost:3100",
    env: { ANTHROPIC_API_KEY: "", GEMINI_API_KEY: "" },
  },
});
