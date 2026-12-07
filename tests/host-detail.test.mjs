import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeHostDetail } from '../src/lib/host-detail.mjs';
class Element {
  constructor(tag, document) {
    this.tag = tag; this.ownerDocument = document; this.children = [];
    this.dataset = {}; this.attributes = {}; this.classes = new Set();
    this.classList = { toggle: (name, on) => on ? this.classes.add(name) : this.classes.delete(name) };
  }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this); this.parent = null; }
  appendChild(child) { child.remove(); this.children.push(child); child.parent = this; }
  after(child) { child.remove(); const p = this.parent; p.children.splice(p.children.indexOf(this) + 1, 0, child); child.parent = p; }
  setAttribute(k, v) { this.attributes[k] = v; }
  querySelectorAll(selector) {
    const key = { '[data-host-id]': 'hostId', '[data-host-detail-row]': 'hostDetailRow', '[data-host-details]': 'hostDetails' }[selector];
    return this.children.flatMap(c => [...(key in c.dataset ? [c] : []), ...c.querySelectorAll(selector)]);
  }
  querySelector(s) { return this.querySelectorAll(s)[0]; }
}
function fixture() {
  const doc = { createElement: tag => new Element(tag, doc) };
  const tbody = doc.createElement('tbody'), panel = doc.createElement('div'); panel.id = 'hosts-detail-panel';
  const rows = [1, 2, 3].map(id => {
    const row = doc.createElement('tr'); row.dataset.hostId = String(id);
    const button = doc.createElement('button'); button.dataset.hostDetails = ''; row.appendChild(button); tbody.appendChild(row); return row;
  });
  return { tbody, panel, rows };
}
test('details appear immediately after selected row with accessible toggle state', () => {
  const {tbody, panel, rows} = fixture();
  assert.equal(placeHostDetail(tbody, panel, 2), true);
  assert.equal(tbody.children[1], rows[1]);
  assert.equal(tbody.children[2].children[0].children[0], panel);
  assert.equal(tbody.children[3], rows[2]);
  assert.equal(rows[1].children[0].attributes['aria-expanded'], 'true');
  assert.equal(rows[1].children[0].textContent, 'Hide details');
  assert.ok(rows[1].classes.has('host-asset-selected'));
});
test('switching, rerendering and closing retain one panel without orphan details', () => {
  const {tbody, panel, rows} = fixture();
  placeHostDetail(tbody, panel, 1); placeHostDetail(tbody, panel, 3); placeHostDetail(tbody, panel, 3);
  assert.equal(tbody.querySelectorAll('[data-host-detail-row]').length, 1);
  assert.equal(tbody.children[3].children[0].children[0], panel);
  assert.equal(rows[0].children[0].attributes['aria-expanded'], 'false');
  assert.equal(placeHostDetail(tbody, panel, null), false);
  assert.equal(tbody.children.length, 3);
  assert.equal(rows[2].children[0].textContent, 'Details');
});
test('filtering the selected record out clears expansion', () => {
  const {tbody, panel, rows} = fixture(); placeHostDetail(tbody, panel, 2); rows[1].remove();
  assert.equal(placeHostDetail(tbody, panel, 2), false);
  assert.equal(tbody.querySelectorAll('[data-host-detail-row]').length, 0);
  assert.equal(panel.parent, null);
});
