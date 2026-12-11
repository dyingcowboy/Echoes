import {defineConfig} from 'vite';

const service = 'http://127.0.0.1:8765';
export default defineConfig({
  server: {
    host: '127.0.0.1',
    proxy: {'/api': service, '/initial-visit.html': service, '/initial-art': service}
  }
});
