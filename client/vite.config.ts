import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3018,
  },
  build: {
    // Úvodní chunk tvoří hlavně jádro antd (~520 kB, gzip ~165 kB).
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        // React zvlášť: mění se zřídka, takže zůstane v cache prohlížeče. antd necháváme
        // dělit podle stránek, aby líně načítané stránky netáhly své komponenty do úvodu.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/,
            },
          ],
        },
      },
    },
  },
});
