import {defineConfig} from 'vite';

const service = 'http://127.0.0.1:' + (process.env.ECHOES_DEV_API_PORT || '8765');
export default defineConfig({
  server: {
    host: '127.0.0.1',
    proxy: {'/health': service, '/api': service, '/initial-visit.html': service, '/initial-art': service}
  }
});
