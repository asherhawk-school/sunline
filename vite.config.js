import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { createGameServer } from './server.js';

export default defineConfig({
  base: './',
  plugins: [
    viteSingleFile(),
    {
      name: 'sunline-development-rooms',
      apply: 'serve',
      configureServer(vite) {
        const http = vite.httpServer;
        if (!http) return;
        const game = createGameServer('');
        http.on('upgrade', (req, socket, head) => {
          if (req.url === '/drive') game.server.emit('upgrade', req, socket, head);
        });
        http.on('close', () => game.stop());
      },
    },
  ],
  build: { target: 'es2022', cssCodeSplit: false, chunkSizeWarningLimit: 1500 },
});
