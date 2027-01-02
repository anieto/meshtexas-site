/**
 * Builds and runs the ordered list of steps that takes a freshly flashed
 * radio to the Liberty Hill Mesh configuration.
 *
 * Each step reports progress so the UI can show exactly what was written
 * rather than a single opaque spinner. Steps marked `optional` record a
 * note and carry on; anything else aborts the run.
 */

import { planChannels } from './directory.js';
import { needsAllowFlood } from './scopes.js';
import { formatCoord } from './location.js';
import { meshcoreVersion } from './version.js';

/** Sentinel a step returns to mark itself skipped rather than done. */
export const SKIP = Symbol('skip');

export const STATUS = {
  pending: 'pending',
  running: 'running',
  done: 'done',
  skipped: 'skipped',
  failed: 'failed',
};

// CommonCLI::isValidName rejects these; the companion accepts them, but a name
// should survive reflashing a board to the other firmware.
const FORBIDDEN_NAME_CHARS = /[[\]\\:,?*]/;
// node_name[32] in firmware: 31 bytes plus terminator, truncated silently.
export const MAX_NAME_BYTES = 31;

/**
 * Returns an error message for a node name the radio would reject or mangle,
 * or null if it is fine. Counts UTF-8 bytes, not characters, because that is
 * what the firmware truncates on.
 */
export function validateNodeName(name) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) return 'Give your node a name first.';
  const bad = trimmed.match(FORBIDDEN_NAME_CHARS);
  if (bad) return `Names can't contain ${bad[0] === ' ' ? 'spaces' : `"${bad[0]}"`}. The radio rejects [ ] \\ : , ? and *.`;
  const bytes = new TextEncoder().encode(trimmed).length;
  if (bytes > MAX_NAME_BYTES) {
    return bytes === trimmed.length
      ? `That's ${bytes} characters; the radio stores at most ${MAX_NAME_BYTES}.`
      : `That's ${bytes} bytes once encoded (accented or symbol characters count for more); the radio stores at most ${MAX_NAME_BYTES}.`;
  }
  return null;
}

/** Compares dotted version strings, tolerating a leading "v" and suffixes. */
export function versionAtLeast(version, minimum) {
  const parse = (v) => (String(v).match(/\d+/g) ?? []).map(Number);
  const a = parse(meshcoreVersion(version));
  const b = parse(minimum);
  if (!a.length) return false;
  for (let i = 0; i < b.length; i++) {
    const x = a[i] ?? 0;
    if (x > b[i]) return true;
    if (x < b[i]) return false;
  }
  return true;
}

export async function runPlan(steps, onStep) {
  const results = steps.map((s) => ({ label: s.label, status: STATUS.pending, detail: '' }));
  const publish = () => onStep(results.map((r) => ({ ...r })));
  publish();

  for (let i = 0; i < steps.length; i++) {
    results[i].status = STATUS.running;
    publish();
    try {
      const detail = await steps[i].run();
      if (detail === SKIP) {
        results[i].status = STATUS.skipped;
      } else {
        results[i].status = STATUS.done;
        if (typeof detail === 'string') results[i].detail = detail;
      }
    } catch (err) {
      results[i].status = steps[i].optional ? STATUS.skipped : STATUS.failed;
      results[i].detail = err.message;
      publish();
      if (!steps[i].optional) {
        const error = new Error(`${steps[i].label} failed: ${err.message}`);
        error.results = results;
        throw error;
      }
    }
    publish();
  }
  return results;
}

/** Shared by both firmware types: name, radio, power, 2-byte paths. */
function commonSteps(client, { name, device, maxTxPower, profile }) {
  const { radio, txPowerDbm, pathHashMode, minFirmwareForPathHash } = profile;
  const power = Math.min(txPowerDbm, maxTxPower || txPowerDbm);
  const supportsPathHash =
    !device.firmwareVersion || versionAtLeast(device.firmwareVersion, minFirmwareForPathHash);

  return [
    {
      label: 'Set node name',
      run: async () => { await client.setName(name); return name; },
    },
    {
      label: `Apply ${profile.label} radio settings`,
      run: async () => { await client.setRadio(radio); return profile.summary; },
    },
    {
      label: 'Set transmit power',
      run: async () => {
        await client.setTxPower(power);
        return power < txPowerDbm ? `${power} dBm, the board's maximum` : `${power} dBm`;
      },
    },
    {
      label: `Use ${pathHashBytes(pathHashMode)}-byte path hashes`,
      optional: true,
      run: async () => {
        if (!supportsPathHash) {
          throw new Error(`needs firmware ${minFirmwareForPathHash} or newer, this radio has ${device.firmwareVersion}`);
        }
        await client.setPathHashMode(pathHashMode);
        return `path.hash.mode ${pathHashMode}`;
      },
    },
  ];
}

/** path.hash.mode 0 → 1 byte, 1 → 2 bytes. */
export const pathHashBytes = (mode) => mode + 1;

/**
 * Two firmware settings, so two visible steps: the GPS receiver itself, and
 * advert_loc_policy, which decides whether adverts carry a position at all.
 * Turning the receiver on without the policy puts nothing on the map.
 * With GPS off the policy is left alone, so a repeater with a hand-set
 * position keeps it.
 */
function gpsSteps(client, gps, { selfInfo } = {}) {
  let receiverOn = false;
  const receiver = {
    label: gps ? 'Turn on GPS receiver' : 'Turn off GPS receiver',
    optional: true,
    run: async () => {
      await client.setGps(gps);
      receiverOn = gps;
      return gps ? 'on' : 'off';
    },
  };
  if (!gps) return [receiver];

  return [
    receiver,
    {
      label: 'Share position in adverts',
      optional: true,
      run: async () => {
        // Without a working receiver the "live fix" is 0,0, the Gulf of
        // Guinea, so never enable sharing unless the receiver came on.
        if (!receiverOn) throw new Error('skipped: the GPS receiver could not be turned on');
        await (selfInfo
          ? client.setAdvertLocationPolicy(1 /* ADVERT_LOC.SHARE */, selfInfo)
          : client.setAdvertLocationPolicy('share'));
        return 'live GPS fix goes out with each advert';
      },
    },
  ];
}

const clockStep = (client) => ({
  label: 'Sync clock',
  optional: true,
  run: async () => {
    await client.setTime(Math.floor(Date.now() / 1000));
    // Shown in the person's own time zone; the radio itself keeps UTC.
    return new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  },
});

const list = (items) => items.join(', ');

/**
 * Channels and rooms the person ticked, companion firmware only.
 *
 * Channels go into empty slots only (see planChannels); a channel already on
 * the radio under its key is left where it is. Rooms are saved as contacts
 * unless one with that key is already there, so an existing room keeps its
 * learned route and login. Both are optional: a full radio or an old firmware
 * is reported, and the rest of the run carries on.
 */
function directorySteps(client, { channels = [], rooms = [], maxChannels = 0 }) {
  const steps = [];
  if (channels.length) {
    steps.push({
      label: `Add ${channels.length === 1 ? 'a channel' : `${channels.length} channels`}`,
      optional: true,
      run: async () => {
        const slots = await client.listChannels(maxChannels || 64);
        const plan = planChannels(slots, channels);
        for (const c of plan.filter((p) => p.action === 'add')) await client.setChannel(c.index, c.name, c.secret);
        const added = plan.filter((p) => p.action === 'add').map((p) => p.name);
        const present = plan.filter((p) => p.action === 'present').map((p) => p.name);
        const full = plan.filter((p) => p.action === 'full').map((p) => p.name);
        const clashes = plan.filter((p) => p.clash !== null && p.action !== 'present')
          .map((p) => `"${slots[p.clash].name}" in slot ${p.clash} has a different key than ${p.name}, so it was left alone`);
        const parts = [];
        if (added.length) parts.push(`added ${list(added)}`);
        if (present.length) parts.push(`already there: ${list(present)}`);
        if (full.length) parts.push(`no free slot for ${list(full)}`);
        parts.push(...clashes);
        if (full.length && !added.length) throw new Error(parts.join('; '));
        return parts.join('; ');
      },
    });
  }
  if (rooms.length) {
    steps.push({
      label: `Add ${rooms.length === 1 ? 'a room server' : `${rooms.length} room servers`}`,
      optional: true,
      run: async () => {
        const added = [];
        const present = [];
        for (const room of rooms) {
          if (await client.hasContact(room.publicKey)) { present.push(room.name); continue; }
          await client.addContact({ publicKey: room.publicKey, name: room.name });
          added.push(room.name);
        }
        const parts = [];
        if (added.length) parts.push(`added ${list(added)}`);
        if (present.length) parts.push(`already saved: ${list(present)}`);
        return parts.join('; ');
      },
    });
  }
  return steps;
}

/** Companion firmware. It has no advert-interval settings; it adverts on demand. */
export function planCompanion(client, { name, gps, device, selfInfo, profile, channels = [], rooms = [] }) {
  return [
    ...commonSteps(client, { name, device, maxTxPower: selfInfo.maxTxPower, profile }),
    // Clock before contacts: a room is stamped with the radio's time, and the
    // app only downloads contacts changed since its last sync.
    clockStep(client),
    ...directorySteps(client, { channels, rooms, maxChannels: device.maxChannels }),
    ...gpsSteps(client, gps, { selfInfo }),
    {
      label: 'Announce to the mesh',
      optional: true,
      run: async () => { await client.sendFloodAdvert(); return 'flood advert sent'; },
    },
  ];
}

/** Repeaters and room servers re-announce on a timer, and need a reboot. */
/**
 * Region scope, only when the operator asked for it.
 *
 * Regions decide how far this repeater forwards traffic, so the step is
 * deliberately additive: it never removes what is already there. A repeater
 * bridging two corridors carries several regions on purpose, and a setup
 * wizard is the wrong thing to be tearing that down. Anything already present
 * that we did not set is named in the result instead, for a person to judge.
 *
 * Optional, because firmware without the `region` command answers "Unknown
 * command" and that should skip the step, not fail the whole run.
 */
function regionSteps(client, regions, { legacy = false } = {}) {
  if (!regions.length) return [];
  return [{
    label: 'Set region scope',
    optional: true,
    run: async () => {
      const existing = await client.listRegions();
      for (const { name, parent } of regions) {
        await client.putRegion(name, parent);
        if (legacy) await client.allowRegionFlood(name);
      }
      await client.saveRegions();

      const set = regions.map((r) => r.name).join(', ');
      const kept = existing.filter((name) => !regions.some((r) => r.name === name));
      return kept.length ? `set ${set}; already present, left alone: ${kept.join(', ')}` : `set ${set}`;
    },
  }];
}

/** What a repeater or room server puts in its adverts; see locationSteps. */
export const LOCATION_MODES = ['keep', 'map', 'gps', 'none'];

/**
 * The "Location in adverts" choice for repeaters and room servers:
 *   keep: send nothing; whatever the radio has stays (the default)
 *   map:  GPS off, saved lat/lon, adverts carry them (advert.loc prefs)
 *   gps:  GPS on, adverts carry the live fix (advert.loc share)
 *   none: GPS off, adverts carry no position (advert.loc none)
 */
function locationSteps(client, mode, location) {
  if (mode === 'gps') return gpsSteps(client, true);
  if (mode !== 'map' && mode !== 'none') return [];
  const gpsOff = {
    label: 'Turn off GPS receiver',
    optional: true,
    run: async () => {
      try {
        await client.setGps(false);
        return 'off';
      } catch (err) {
        if (/no GPS receiver/i.test(err.message)) return SKIP;
        throw err;
      }
    },
  };
  if (mode === 'none') {
    return [gpsOff, {
      label: 'Stop sharing a location',
      run: async () => { await client.setAdvertLocation('none'); return 'adverts carry no position'; },
    }];
  }
  if (!location) throw new Error('Pick a spot on the map, or choose another location option.');
  return [gpsOff, {
    label: 'Set location',
    run: async () => {
      const lat = formatCoord(location.lat);
      const lon = formatCoord(location.lon);
      await client.setLocation(lat, lon);
      try {
        await client.setAdvertLocation('prefs');
      } catch {
        return `${lat}, ${lon} saved; this firmware would not confirm adverts carry it`;
      }
      return `${lat}, ${lon}, included in adverts`;
    },
  }];
}

/**
 * Choosing the broker slot. A slot that already has the preset is reused;
 * otherwise "free" takes the first empty one and keeps whatever else is set
 * up, and a number replaces that slot. Pure, for the tests.
 *   presets: what get mqtt1..6.preset said, in order
 */
export function chooseBrokerSlot(presets, preset, mode = 'free') {
  const existing = presets.indexOf(preset);
  if (existing >= 0) return { slot: existing + 1, reuse: true };
  if (mode !== 'free') {
    const n = Number(mode);
    if (!Number.isInteger(n) || n < 1 || n > presets.length) throw new Error(`no broker slot ${mode}`);
    return { slot: n, reuse: false, replaces: presets[n - 1] && presets[n - 1] !== 'none' ? presets[n - 1] : '' };
  }
  const free = presets.findIndex((p) => !p || p === 'none');
  if (free < 0) throw new Error('all broker slots are in use; free one (set mqttN.preset none) or pick a slot to replace');
  return { slot: free + 1, reuse: false, replaces: '' };
}

/**
 * Wi-Fi, region code and broker for the MQTT Observer firmware. The Wi-Fi
 * password goes to the radio and nowhere else: results say it was set, not
 * what it is. Wi-Fi is skipped when no network was typed, so a re-run on a
 * working observer keeps its connection.
 */
export function observerSteps(client, { ssid = '', password = '', iata, currentIata = '', preset, slotMode = 'free', networkName = 'network' }) {
  const steps = [];
  if (ssid) {
    steps.push({
      label: 'Set Wi-Fi',
      run: async () => {
        await client.setWifiSsid(ssid);
        if (password) await client.setWifiPassword(password);
        return password ? `${ssid}, password saved` : `${ssid}, no password (open network)`;
      },
    });
  }
  steps.push({
    label: 'Set observer region code',
    run: async () => {
      // Unchanged: skip it, since setting it drops every broker connection.
      if (currentIata && currentIata.toUpperCase() === iata.toUpperCase()) return `${iata.toUpperCase()}, already set`;
      await client.setMqttIata(iata);
      return iata.toUpperCase();
    },
  });
  steps.push({
    label: `Connect to the ${networkName} broker`,
    optional: true,
    run: async () => {
      const presets = [];
      for (let n = 1; n <= 6; n++) presets.push(await client.getMqttSlotPreset(n));
      const pick = chooseBrokerSlot(presets, preset, slotMode);
      if (pick.reuse) return `already set up in slot ${pick.slot}`;
      const reply = await client.setMqttSlotPreset(pick.slot, preset);
      const warning = /won't connect|inactive on this hardware/i.test(reply) ? reply.replace(/^.*?\(/, '(') : '';
      if (warning) {
        throw new Error(`saved in slot ${pick.slot}, but this board can't run that many brokers at once ${warning}. Run setup again and choose to replace slot 2.`);
      }
      return `slot ${pick.slot}${pick.replaces ? `, replacing ${pick.replaces}` : ''}`;
    },
  });
  return steps;
}

export function planRepeater(client, { name, device, profile, regions = false, adminPassword = '', ownerInfo = '', locationMode = 'keep', location = null, observer = null, onReboot = () => {} }) {
  return [
    ...commonSteps(client, { name, device, profile }),
    // Only when one was typed. Never echoed: the result says it changed, not what to.
    ...(adminPassword ? [{
      label: 'Change admin password',
      run: async () => { await client.setAdminPassword(adminPassword); return 'changed; keep it somewhere safe'; },
    }] : []),
    // Only when it was changed; anyone on the mesh can read it.
    ...(ownerInfo ? [{
      label: 'Set owner info',
      run: async () => { await client.setOwnerInfo(ownerInfo); return 'saved; anyone on the mesh can read it'; },
    }] : []),
    {
      label: 'Set advert intervals',
      run: async () => {
        await client.setFloodAdvertInterval(profile.floodAdvertHours);
        await client.setZeroHopAdvertInterval(profile.zeroHopAdvertMinutes);
        return `whole mesh every ${profile.floodAdvertHours} h, neighbors every ${profile.zeroHopAdvertMinutes} min`;
      },
    },
    // `regions` is true for the config's fixed list, or the list itself (picked by county).
    ...regionSteps(client, Array.isArray(regions) ? regions : regions ? profile.regions ?? [] : [], {
      legacy: needsAllowFlood(device?.firmwareVersion),
    }),
    ...locationSteps(client, locationMode, location),
    ...(observer ? observerSteps(client, observer) : []),
    clockStep(client),
    {
      label: 'Reboot to apply',
      optional: true,
      // Repeaters only pick up new radio parameters on restart, and an
      // "advert" issued now would be queued 1.5 s out; the reboot would
      // discard it, and it would go out on the old frequency anyway. The
      // radio sends a zero-hop advert itself ~16 s after boot.
      // onReboot runs first so the page knows the drop that follows is expected.
      run: async () => { onReboot(); await client.reboot(); return 'restarting now; it will announce itself shortly after'; },
    },
  ];
}
