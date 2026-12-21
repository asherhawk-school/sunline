// Only used to create the self-contained macOS room launcher.
import { launch } from '../server.js';
import { execFile } from 'node:child_process';
import html from '../dist/index.html?raw';

const { server } = launch(html);
server.on('listening', () => {
  if (process.platform === 'darwin' && process.env.SUNLINE_BROWSER !== '0' && server.gameUrl) {
    execFile('/usr/bin/open', [server.gameUrl], (error) => {
      if (error) console.log('Open the game address above in your browser.');
    });
  }
});
