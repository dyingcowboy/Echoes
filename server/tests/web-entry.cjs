const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');

module.exports = function runWebEntry(w, root) {
  const entry = w.document.querySelector('script[type=module]');
  assert(entry && !entry.hasAttribute('src'));
  const bundle = entry.textContent;
  assert(bundle && bundle === readFileSync(path.join(root, entry.dataset.src), 'utf8'));
  // In jsdom body.textContent includes script source, even though readers never see it.
  entry.remove();
  w.eval(bundle.replaceAll('import.meta.url', JSON.stringify(w.location.href)));
};
