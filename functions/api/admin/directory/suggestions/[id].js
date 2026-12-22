// Admin: approve or reject a public suggestion. Approving an add or edit is done
// by saving the entry in the admin form first; this records the decision.
// Either way the suggester's email, the rate-limit hash and the suggestion's copy
// of any guest password are deleted (an approved password lives on the entry).
import { getAccessEmail } from '../../../../_shared/access.js';
import { json } from '../../../../_shared/directory.js';

export async function onRequestPost({ request, env, params }) {
  const email = await getAccessEmail(request, env);
  if (!email) return json({ error: 'Unauthorized' }, 401);
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: 'Not found' }, 404);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const decision = body?.decision === 'approve' ? 'approved' : body?.decision === 'reject' ? 'rejected' : null;
  if (!decision) return json({ error: 'Choose approve or reject.' }, 400);

  const row = await env.REPEATERS_DB.prepare(
    `UPDATE directory_suggestions
       SET status = ?, resolved_by = ?, resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
           submitter_email = NULL, client_hash = NULL, guest_password = NULL
     WHERE id = ? AND status = 'pending' RETURNING id, status`,
  ).bind(decision, email, id).first();
  return row ? json(row) : json({ error: 'That suggestion was already handled.' }, 409);
}
