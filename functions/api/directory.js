// Public channel & room directory, used by /channels and Lasso.
import { json, listedEntries, publicDirectory } from '../_shared/directory.js';

export async function onRequestGet({ env }) {
  try {
    const rows = await listedEntries(env.REPEATERS_DB);
    return json(publicDirectory(rows), 200, {
      'cache-control': 'public, max-age=300',
      'access-control-allow-origin': '*',
    });
  } catch (error) {
    console.error(error);
    return json({ error: 'Directory unavailable' }, 500);
  }
}
