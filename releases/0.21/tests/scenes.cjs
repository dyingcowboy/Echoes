const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const file = path.resolve(process.argv[2] || path.join(root, 'Echoes-Web-0.21.html'));
const md = fs.readFileSync(file.replace('-Web-', '-PRD-').replace(/\.html$/, '.md'), 'utf8');
const ids = Array.from(md.matchAll(/^\| ([A-Z]\d\d) \|/gm), match => match[1]);
async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 880 } });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(pathToFileURL(file).href);
      const embedded = await page.locator('#brief10 tr[data-id]').evaluateAll(rows => rows.map(r => r.dataset.id));
      assert.deepEqual(embedded, ids);
      assert.equal(new Set(ids).size, ids.length);
      for (const id of ids) {
        await page.locator('#dock10').click();
        await page.locator('#reviewBody10 [data-scene="' + id + '"]').click();
        assert.equal(await page.locator('#code10').textContent(), id);
        assert.ok((await page.locator('main').innerText()).trim(), id);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (overflow > 1) throw Error(id + ' overflow ' + overflow + ' at ' + width);
      }
      assert.deepEqual(errors, []);
      console.log(width, ids.length, 'scenes passed');
      await page.close();
    }
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
