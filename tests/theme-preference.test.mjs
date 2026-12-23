import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../src/scripts/theme-init.js', import.meta.url), 'utf8');
function setup({saved = null, dark = false, blocked = false, legacy = false} = {}) {
  const writes = [];
  const events = [];
  let changed;
  const media = {matches: dark};
  media[legacy ? 'addListener' : 'addEventListener'] = (...args) => { changed = args.at(-1); };
  const root = {dataset: {}, style: {}};
  const context = {
    window: {matchMedia: () => media},
    localStorage: {
      getItem() { if (blocked) throw Error('blocked'); return saved; },
      setItem(key, value) { if (blocked) throw Error('blocked'); writes.push([key, value]); }
    },
    document: {documentElement: root, dispatchEvent(event) { events.push(event.type); }},
    Event: class { constructor(type) { this.type = type; } }
  };
  vm.runInNewContext(source, context);
  return {root, writes, events, set: context.window.MeshTexasTheme.setPreference,
    system(dark) { media.matches = dark; changed(); }};
}
test('new visitors follow the system before paint without saving an override', () => {
  for (const dark of [false, true]) {
    const s = setup({dark});
    assert.equal(s.root.dataset.theme, dark ? 'dark' : 'light');
    assert.equal(s.root.dataset.themePreference, 'system');
    assert.equal(s.root.style.colorScheme, dark ? 'dark' : 'light');
    assert.deepEqual(s.writes, []);
  }
});
test('existing explicit preferences survive and ignore OS changes', () => {
  for (const saved of ['light', 'dark']) {
    const s = setup({saved, dark: saved !== 'dark'});
    s.system(false); s.system(true);
    assert.equal(s.root.dataset.theme, saved);
    assert.equal(s.events.length, 1);
  }
});
test('switching back to System resumes live OS updates and notifies comments', () => {
  const s = setup({saved: 'light', dark: true});
  s.set('dark');
  assert.equal(s.root.dataset.theme, 'dark');
  s.set('system');
  s.system(false);
  assert.equal(s.root.dataset.theme, 'light');
  s.system(true);
  assert.equal(s.root.dataset.theme, 'dark');
  assert.deepEqual(s.writes.at(-1), ['meshtexas-theme', 'system']);
  assert.equal(s.events.length, 5);
});
test('blocked storage and legacy media listeners still support System', () => {
  const s = setup({blocked: true, legacy: true});
  s.set('dark');
  assert.equal(s.root.dataset.theme, 'dark');
  s.set('system'); s.system(true);
  assert.equal(s.root.dataset.theme, 'dark');
});
test('invalid stored values resolve to System', () => {
  const s = setup({saved: 'invalid', dark: true});
  assert.equal(s.root.dataset.themePreference, 'system');
  assert.equal(s.root.dataset.theme, 'dark');
});
