// Admin helpers backed by the MeshTexas analyzer (no CORS there, so the
// browser asks this Function):
//   GET  ?room=<name>   room servers the analyzer knows by that name
//   GET  ?unlisted=1    hashtag channels with traffic that aren't listed
//   POST                refresh last_active_at for every directory entry
import { getAccessEmail } from '../../../_shared/access.js';
import { analyzer } from '../../../_shared/analyzer.js';
import { json, normalizeChannelName } from '../../../_shared/directory.js';

const SKIP_CHANNELS = /^(public|#test.*|#private)$/i;

async function channelActivity() {
  const body = await analyzer('/channels');
  const list = Array.isArray(body) ? body : body.channels || [];
  return list.map((c) => ({
    name: c.name,
    lastActivity: c.lastActivity || null,
    messageCount: c.messageCount || 0,
  }));
}

export async function onRequestGet({ request, env }) {
  const email = await getAccessEmail(request, env);
  if (!email) return json({ error: 'Unauthorized' }, 401);
  const url = new URL(request.url);
  try {
    const room = (url.searchParams.get('room') || '').trim();
    if (room) {
      const body = await analyzer(`/nodes?search=${encodeURIComponent(room)}&role=room&limit=10`);
      const nodes = (body.nodes || []).filter((n) => n.role === 'room');
      return json({
        rooms: nodes.map((n) => ({
          name: n.name,
          publicKey: n.public_key,
          lastSeen: n.last_seen || n.last_heard || null,
          regions: n.region_placement?.regions || [],
        })),
      });
    }
    if (url.searchParams.get('unlisted')) {
      const [channels, listed] = await Promise.all([
        channelActivity(),
        env.REPEATERS_DB.prepare(`SELECT name FROM directory_entries WHERE kind = 'channel'`).all(),
      ]);
      const have = new Set(listed.results.map((r) => r.name));
      return json({
        channels: channels
          .filter((c) => c.name?.startsWith('#') && !SKIP_CHANNELS.test(c.name))
          .filter((c) => !have.has(normalizeChannelName(c.name)))
          .sort((a, b) => b.messageCount - a.messageCount),
      });
    }
    return json({ error: 'Nothing to look up' }, 400);
  } catch (error) {
    console.error(error);
    return json({ error: 'The analyzer did not answer. Try again in a minute.' }, 502);
  }
}

export async function onRequestPost({ request, env }) {
  const email = await getAccessEmail(request, env);
  if (!email) return json({ error: 'Unauthorized' }, 401);
  const db = env.REPEATERS_DB;
  try {
    const { results } = await db.prepare('SELECT id, kind, name, public_key FROM directory_entries').all();
    const channels = new Map((await channelActivity()).map((c) => [c.name.toLowerCase(), c.lastActivity]));
    const now = new Date().toISOString();
    const updates = [];
    for (const row of results) {
      let lastActive = null;
      if (row.kind === 'channel') {
        lastActive = channels.get(row.name) || null;
      } else {
        const body = await analyzer(`/nodes/${row.public_key}`, { optional: true });
        const node = body?.node;
        lastActive = node ? node.last_seen || node.last_heard || null : null;
      }
      updates.push(
        db.prepare(
          `UPDATE directory_entries SET last_active_at = COALESCE(?, last_active_at), last_checked_at = ? WHERE id = ?`,
        ).bind(lastActive, now, row.id),
      );
    }
    if (updates.length) await db.batch(updates);
    return json({ checked: updates.length, at: now });
  } catch (error) {
    console.error(error);
    return json({ error: 'The analyzer did not answer. Try again in a minute.' }, 502);
  }
}
