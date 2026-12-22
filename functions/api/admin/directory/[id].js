// Admin: edit or delete one directory entry.
import { getAccessEmail } from '../../../_shared/access.js';
import { json, rowToEntry, validateEntry } from '../../../_shared/directory.js';

function entryId(params) {
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function onRequestPut({ request, env, params }) {
  const email = await getAccessEmail(request, env);
  if (!email) return json({ error: 'Unauthorized' }, 401);
  const id = entryId(params);
  if (!id) return json({ error: 'Not found' }, 404);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const { entry, error } = validateEntry(body);
  if (error) return json({ error }, 400);
  try {
    const row = await env.REPEATERS_DB.prepare(
      `UPDATE directory_entries SET kind = ?, name = ?, region = ?, description = ?, public_key = ?,
         guest_password = ?, status = ?, sort_order = ?, updated_by = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ? RETURNING *`,
    )
      .bind(entry.kind, entry.name, entry.region, entry.description, entry.publicKey,
        entry.guestPassword, entry.status, entry.sortOrder, email, id)
      .first();
    if (!row) return json({ error: 'Not found' }, 404);
    return json(rowToEntry(row));
  } catch (err) {
    if (String(err).includes('UNIQUE')) return json({ error: 'Another entry already uses that name or key.' }, 409);
    console.error(err);
    return json({ error: 'Failed to save the entry' }, 500);
  }
}

export async function onRequestDelete({ request, env, params }) {
  const email = await getAccessEmail(request, env);
  if (!email) return json({ error: 'Unauthorized' }, 401);
  const id = entryId(params);
  if (!id) return json({ error: 'Not found' }, 404);
  const { meta } = await env.REPEATERS_DB.prepare('DELETE FROM directory_entries WHERE id = ?').bind(id).run();
  return meta.changes ? json({ ok: true }) : json({ error: 'Not found' }, 404);
}
