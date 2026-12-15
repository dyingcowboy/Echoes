import {readFileSync} from 'node:fs';
import {defineConfig} from 'vite';

const service = 'http://127.0.0.1:' + (process.env.ECHOES_DEV_API_PORT || '8765');
export default defineConfig({
  // One response boots the reader even if subsequent asset requests stall.
  // Keep the paths so release checks can verify the embedded bytes against Vite's output.
  plugins: [{
    name: 'echoes-inline-entry',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, {bundle}) {
        const script = /<script type="module"(?: crossorigin)? src="(\/assets\/[^"]+\.js)"><\/script>/;
        const src = html.match(script)?.[1];
        const entry = src && bundle?.[src.slice(1)];
        if (!entry || entry.type !== 'chunk' || entry.imports.length || entry.dynamicImports.length ||
            /<\/script|<!--/i.test(entry.code)) throw new Error('Expected one inline-safe entry module');
        const page = html.replace(script, '').replace(
          /<link rel="stylesheet"(?: crossorigin)? href="(\/[^"]+\.css)">/g,
          (_, href: string) => {
            const asset = bundle?.[href.slice(1)];
            const css = href === '/first-visit.css'
              ? readFileSync(new URL('./public/first-visit.css', import.meta.url), 'utf8')
              : asset?.type === 'asset' && Buffer.from(asset.source).toString('utf8');
            if (!css || /<\/style/i.test(css)) throw new Error('Cannot embed ' + href);
            return `<style data-href="${href}">${css}</style>`;
          });
        if (/<link rel="stylesheet"|<script [^>]* src=/.test(page)) throw new Error('Unexpected external entry asset');
        return page.replace('</body>', () => `<script type="module" data-src="${src}">${entry.code}</script></body>`);
      }
    }
  }],
  server: {
    host: '127.0.0.1',
    proxy: {'/health': service, '/api': service, '/initial-visit.html': service, '/initial-art': service}
  }
});
