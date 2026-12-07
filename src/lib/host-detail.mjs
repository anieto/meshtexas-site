// Move the existing detail panel rather than duplicating it or its listeners.
export function placeHostDetail(tbody, panel, expandedId) {
  panel.remove();
  tbody.querySelector('[data-host-detail-row]')?.remove();
  let selected = null;
  for (const row of tbody.querySelectorAll('[data-host-id]')) {
    const open = String(expandedId) === row.dataset.hostId;
    row.classList.toggle('host-asset-selected', open);
    const button = row.querySelector('[data-host-details]');
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-controls', panel.id);
    button.textContent = open ? 'Hide details' : 'Details';
    if (open) selected = row;
  }
  if (!selected) return false;
  const detailRow = tbody.ownerDocument.createElement('tr');
  detailRow.dataset.hostDetailRow = '';
  const cell = tbody.ownerDocument.createElement('td');
  cell.colSpan = 8;
  cell.appendChild(panel);
  detailRow.appendChild(cell);
  selected.after(detailRow);
  return true;
}
