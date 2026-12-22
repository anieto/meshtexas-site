// Public: suggest a channel or room for the directory, or an edit or removal.
// Turnstile-protected and rate limited. Each suggestion emails the admins; the
// guest password never goes in the email. Admins review at /admin/directory.
import {
  LIMITS, REGION_NAMES, STATEWIDE, isProductionHost, json, normalizeChannelName, normalizeRegion,
} from '../_shared/directory.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PER_VISITOR_PER_HOUR = 5;
const ALL_PER_HOUR = 40;
const TURNSTILE_TEST_SECRET = '1x0000000000000000000000000000000AA'; // Cloudflare's public always-pass key

const byteLength = (s) => new TextEncoder().encode(s).length;
const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Returns { suggestion } or { error }.
function validate(body) {
  const action = ['add', 'edit', 'remove'].includes(body.action) ? body.action : null;
  if (!action) return { error: 'Choose what you are suggesting.' };
  const kind = body.kind === 'room' ? 'room' : body.kind === 'channel' ? 'channel' : null;
  if (!kind) return { error: 'Choose channel or room.' };

  const entryId = action === 'add' ? null : Number(body.entryId);
  if (action !== 'add' && !(Number.isInteger(entryId) && entryId > 0)) {
    return { error: 'Pick the entry this is about.' };
  }

  const note = clean(body.note);
  if (byteLength(note) > LIMITS.note) return { error: `Keep the note under ${LIMITS.note} characters.` };

  const email = clean(body.email);
  if (email && (!EMAIL_RE.test(email) || email.length > 200)) return { error: 'That email address doesn\u2019t look right.' };

  let name = '';
  let region = '';
  let description = '';
  let guestPassword = null;
  let consent = 0;

  if (action !== 'remove') {
    region = normalizeRegion(body.region);
    if (!region) return { error: 'Choose a region, or statewide.' };
    description = clean(body.description);
    if (!description) return { error: 'Say what the channel or room is for.' };
    if (byteLength(description) > LIMITS.description) {
      return { error: `Keep the description under ${LIMITS.description} characters.` };
    }
    if (kind === 'channel') {
      name = normalizeChannelName(body.name);
      if (!name) return { error: 'Channel names are letters, numbers, - and _ after the #, up to 31 characters.' };
    } else {
      name = clean(body.name);
      if (!name || byteLength(name) > LIMITS.name) return { error: 'Room names are 1\u201331 characters, exactly as the room shows it.' };
      guestPassword = clean(body.guestPassword) || null;
      if (guestPassword && byteLength(guestPassword) > LIMITS.password) {
        return { error: `Room passwords are at most ${LIMITS.password} characters.` };
      }
      consent = body.passwordConsent === true ? 1 : 0;
      if (guestPassword && !consent) {
        return { error: 'Confirm that you run this room or its owner agreed to publish the password.' };
      }
    }
  } else if (!note) {
    return { error: 'Tell us why it should come off the list.' };
  }

  return { suggestion: { action, kind, entryId, name, region, description, guestPassword, consent, note, email: email || null } };
}

async function verifyTurnstile(token, secret, ip) {
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret, response: token, remoteip: ip || undefined }),
    });
    return (await res.json()).success === true;
  } catch (error) {
    console.error('Turnstile check failed:', error);
    return false;
  }
}

async function sendAlert(env, s, target, origin) {
  const verb = { add: 'New', edit: 'Edit to', remove: 'Removal of' }[s.action];
  const what = s.kind === 'room' ? 'room' : 'channel';
  const label = s.action === 'add' ? s.name : (target?.name || `entry #${s.entryId}`);
  const rows = [
    ['Suggestion', `${verb} ${what}`],
    ['Name', s.action === 'remove' ? label : s.name],
    s.action === 'edit' && target && target.name !== s.name ? ['Currently', target.name] : null,
    s.action !== 'remove' ? ['Region', s.region === STATEWIDE ? 'Statewide' : `${REGION_NAMES[s.region]} (${s.region})`] : null,
    s.action !== 'remove' ? ['Description', s.description] : null,
    s.kind === 'room' && s.action !== 'remove'
      ? ['Guest password', s.guestPassword ? 'provided, owner consent confirmed (see admin page)' : 'none (open room)'] : null,
    ['Note', s.note || '(none)'],
    ['Contact', s.email ? 'email provided (see admin page)' : 'none'],
  ].filter(Boolean);
  const link = `${origin}/admin/directory/`;
  const html = `<p>A directory suggestion came in on meshtexas.org:</p><ul>${rows
    .map(([k, v]) => `<li><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</li>`).join('')}</ul>`
    + `<p><a href="${link}">Review it at ${link}</a></p>`;
  const text = `${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nReview it at ${link}`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: 'MeshTexas Directory <directory@notify.meshtexas.org>',
      to: 'admin@meshtexas.org',
      subject: `Directory suggestion: ${verb.toLowerCase()} ${what} ${label}`.slice(0, 150),
      html,
      text,
    }),
  });
  if (!res.ok) throw new Error(`Resend returned ${res.status}: ${await res.text()}`);
}

export async function onRequestPost({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const production = isProductionHost(url.hostname);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Expected a JSON object' }, 400);

  // Honeypot: a field people never see. Pretend it worked.
  if (clean(body.website)) return json({ ok: true }, 201);

  const { suggestion: s, error } = validate(body);
  if (error) return json({ error }, 400);

  const token = typeof body.turnstileToken === 'string' ? body.turnstileToken : '';
  if (!token) return json({ error: 'Please complete the verification.' }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const secret = production ? env.TURNSTILE_SECRET_KEY : TURNSTILE_TEST_SECRET;
  if (!(await verifyTurnstile(token, secret, ip))) return json({ error: 'Verification failed. Please try again.' }, 403);

  const db = env.REPEATERS_DB;
  const clientHash = await sha256Hex(`${ip}|${new Date().toISOString().slice(0, 10)}|directory`);
  try {
    // Hashes are only for the hourly limit; drop any older than a day.
    await db.prepare(
      `UPDATE directory_suggestions SET client_hash = NULL
       WHERE client_hash IS NOT NULL AND created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day')`,
    ).run();
    const recent = await db.prepare(
      `SELECT COUNT(*) AS total, SUM(client_hash = ?) AS mine FROM directory_suggestions
       WHERE created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour')`,
    ).bind(clientHash).first();
    if ((recent?.mine || 0) >= PER_VISITOR_PER_HOUR || (recent?.total || 0) >= ALL_PER_HOUR) {
      return json({ error: 'Too many suggestions right now. Please try again in an hour.' }, 429);
    }

    let target = null;
    if (s.entryId) {
      target = await db.prepare(
        `SELECT id, kind, name FROM directory_entries WHERE id = ? AND status = 'listed'`,
      ).bind(s.entryId).first();
      if (!target) return json({ error: 'That entry isn\u2019t in the directory any more.' }, 404);
      s.kind = target.kind;
      if (s.action === 'remove') s.name = target.name;
    }

    await db.prepare(
      `INSERT INTO directory_suggestions
         (action, kind, entry_id, name, region, description, guest_password, password_consent, note,
          submitter_email, client_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(s.action, s.kind, s.entryId, s.name, s.region, s.description, s.guestPassword, s.consent,
      s.note, s.email, clientHash).run();

    // Preview never emails; production sends after responding.
    if (production && env.RESEND_API_KEY) {
      waitUntil(sendAlert(env, s, target, url.origin).catch((err) =>
        console.error('Directory suggestion alert failed:', err)));
    }
  } catch (err) {
    console.error(err);
    return json({ error: 'Something went wrong saving your suggestion. Please try again.' }, 500);
  }
  return json({ ok: true }, 201);
}
