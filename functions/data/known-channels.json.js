// /data/known-channels.json, generated from the directory. The MeshTexas
// analyzer reads this URL (CoreScope knownChannelsUrl), so the format must
// not change.
import { json, listedEntries, knownChannels } from '../_shared/directory.js';

export async function onRequestGet({ env }) {
  try {
    const rows = await listedEntries(env.REPEATERS_DB);
    return json(knownChannels(rows), 200, {
      'cache-control': 'public, max-age=300',
      'access-control-allow-origin': '*',
    });
  } catch (error) {
    console.error(error);
    return json({ error: 'Channel list unavailable' }, 500);
  }
}
