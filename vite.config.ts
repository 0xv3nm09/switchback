import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devvit } from '@devvit/start/vite';

export default defineConfig({
  plugins: [
    react(),
    devvit({
      // One complete stylesheet per page: the plugin's per-entry CSS chunking
      // drops the shared tokens chunk from the board entry's HTML, which
      // rendered the post unstyled. A single non-split sheet sidesteps it.
      client: { build: { cssCodeSplit: false } },
    }),
  ],
});
