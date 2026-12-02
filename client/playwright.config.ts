import { defineConfig, devices } from '@playwright/test';

const CLIENT_URL = 'http://localhost:3018';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: CLIENT_URL,
    trace: 'retain-on-failure',
    locale: 'cs-CZ',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
      // Multiplayer hraje víc prohlížečů proti skutečnému serveru – stačí jednou (desktop).
      testIgnore: /party\.spec\.ts/,
    },
  ],
  // Lokálně se připojí k již běžícím dev serverům, jinak je spustí.
  webServer: [
    {
      command: 'npm run dev',
      url: CLIENT_URL,
      reuseExistingServer: !process.env.CI,
    },
    {
      command:
        process.platform === 'win32'
          ? String.raw`..\server\venv\Scripts\python.exe ..\server\app.py`
          : '../server/venv/bin/python ../server/app.py',
      url: 'http://localhost:3001/api/games/competitions',
      reuseExistingServer: !process.env.CI,
    },
  ],
});
