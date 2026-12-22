// Admin: list every directory entry (listed and hidden) plus pending
// suggestions, and add entries. Any signed-in Access admin may use it.
import { getAccessEmail } from '../../../_shared/access.js';
import { json, rowToEntry, validateEntry } from '../../../_shared/directory.js';

export async function onRequestGet({ request, env }) {
  const email = await getAccessEmail(request, env);
  if (!email) return json({ error: 'Unauthorized' }, 401);
  try {
    const db = env.REPEATERS_DB;
    const [entries, suggestions] = await Promise.all([
      db.prepare(
        `SELECT * FROM directory_entries
         ORDER BY CASE region WHEN 'TX' THEN 0 ELSE 1 END, region, kind, sort_order, name`,
      ).all(),
      db.prepare(
        `SELECT * FROM directory_suggestions WHERE status = 'pending' ORDER BY created_at`,
      ).all(),
    ]);
    return json({
      entries: entries.results.map(rowToEntry),
      suggestions: suggestions.results,
      admin: email,
    });
  } catch (error) {
    console.error(error);
    return json({ error: 'Failed to load the directory' }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  const email = await getAccessEmail(request, env);
  if (!email) return json({ error: 'Unauthorized' }, 401);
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
      `INSERT INTO directory_entries
         (kind, name, region, description, public_key, guest_password, status, sort_order, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
    )
      .bind(entry.kind, entry.name, entry.region, entry.description, entry.publicKey,
        entry.guestPassword, entry.status, entry.sortOrder, email)
      .first();
    return json(rowToEntry(row), 201);
  } catch (err) {
    if (String(err).includes('UNIQUE')) {
      return json({ error: `${entry.kind === 'room' ? 'That room' : entry.name} is already in the directory.` }, 409);
    }
    console.error(err);
    return json({ error: 'Failed to add the entry' }, 500);
  }
}
