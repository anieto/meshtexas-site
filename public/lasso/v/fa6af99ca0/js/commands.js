/**
 * The text console's command list: what people can type, in plain words.
 *
 * Checked against the MeshCore source, v1.19.0: which role answers each
 * command, its limits, and `since`, the first release that has it (compared
 * release by release from v1.9.0). It covers what people are likely to use,
 * not everything; the page links MeshCore's full reference. Review it when a
 * MeshCore release changes CommonCLI.cpp, CommonRadioPrefs.cpp,
 * CommonGpsPrefs.cpp or a role's MyMesh.cpp.
 *
 * A command is [text, type, options]:
 *   type     'read'    only looks
 *            'change'  changes a setting, sends something or restarts
 *   value    what to add after the text, shown as a placeholder
 *   hint     help shown under the box once the command is in it
 *   since    first MeshCore version, when newer than 1.9
 *   roomSince  the same for room servers, when it differs
 */

import { versionAtLeast } from './configure.js';

const read = (text, o = {}) => ({ text, type: 'read', ...o });
const change = (text, o = {}) => ({ text, type: 'change', ...o });
const item = (title, about, commands, o = {}) => ({ title, about, commands, ...o });

const onOff = 'Finish it with on or off.';

/** Repeaters and room servers. `role` limits an item to one of them. */
const SERVER = [
  { name: 'Status', items: [
    item('Firmware and board', 'What it runs, and on what.', [read('ver'), read('board')]),
    item('Battery and uptime', 'Battery voltage, seconds since it started, and error flags.', [read('stats-core', { since: '1.10.0' })]),
    item('Power source', 'Battery, USB and charging, on boards that can tell.', [read('power', { since: '1.17.0' })]),
    item('Signal and airtime', 'Noise floor, the last signal it heard, and time spent sending.', [read('stats-radio', { since: '1.10.0' })]),
    item('Packet counts', 'How many packets it has received and sent.', [read('stats-packets', { since: '1.10.0' }), change('clear stats', { hint: 'Sets the counters back to zero.' })]),
    item('Neighbors', 'The latest 8 repeaters it heard directly: key, seconds ago, signal × 4.', [read('neighbors')], { role: 'repeater' }),
    item('Look for neighbors', 'Asks repeaters in direct range to answer. Check neighbors a minute later.', [change('discover.neighbors', { since: '1.14.0' })], { role: 'repeater' }),
    item('Clock', 'The time it thinks it is, in UTC.', [read('clock'), change('time ', { value: 'seconds', now: true, hint: "Filled in with this computer's time. The clock can only be moved forward." })]),
  ] },
  { name: 'Name and place', items: [
    item('Name', 'What everyone on the mesh sees.', [read('get name'), change('set name ', { value: 'name', hint: 'Add the new name, up to 31 characters (23 if it shares a location).' })]),
    item('Latitude', 'For maps. Anyone on the mesh can see it once it is in an advert.', [read('get lat'), change('set lat ', { value: 'degrees', hint: 'Add degrees, for example: set lat 30.2747' })]),
    item('Longitude', 'In Texas this is always a negative number.', [read('get lon'), change('set lon ', { value: 'degrees', hint: 'Add degrees, for example: set lon -97.7404' })]),
    item('Owner info', 'A public note on who runs it. Anyone in range can read it.', [read('get owner.info', { since: '1.12.0' }), change('set owner.info ', { value: 'text', since: '1.12.0', hint: 'Add up to 119 characters. Use | for a new line.' })]),
  ] },
  { name: 'Radio', items: [
    item('Radio settings', 'Frequency, bandwidth, spreading factor, coding rate. They must match your mesh.', [read('get radio'), change('set radio ', { value: 'freq,bw,sf,cr', hint: 'For MeshTexas: set radio 910.525,62.5,7,5. Needs a reboot. With other settings it stops hearing the mesh.' })]),
    item('Try settings for a while', 'Goes back by itself after the time you give.', [change('tempradio ', { value: 'freq,bw,sf,cr,minutes', hint: 'For example, 10 minutes: tempradio 910.525,62.5,7,5,10' })]),
    item('Transmit power', 'In dBm. Stay within what your board and antenna allow.', [read('get tx'), change('set tx ', { value: 'dBm', hint: 'Add a number, for example: set tx 20. Many boards go to 22, but some have a lower limit.' })]),
    item('Receive boost', 'Hears weaker signals for a little more power.', [read('get radio.rxgain', { since: '1.14.1' }), change('set radio.rxgain ', { value: 'on/off', since: '1.14.1', hint: onOff })]),
  ] },
  { name: 'Adverts', items: [
    item('Send an advert now', 'Announces this node to the whole mesh.', [change('advert', { hint: 'Uses airtime on every repeater, so send it once and wait.' })]),
    item('Advert nearby only', 'Reaches only nodes in direct range.', [change('advert.zerohop', { since: '1.14.0' })]),
    item('Mesh-wide advert timer', 'How often it announces itself to everyone.', [read('get flood.advert.interval'), change('set flood.advert.interval ', { value: 'hours', hint: 'Add 3 to 168 hours, or 0 to turn it off.' })]),
    item('Nearby advert timer', 'How often it announces itself to direct neighbors.', [read('get advert.interval'), change('set advert.interval ', { value: 'minutes', hint: 'Add 60 to 240 minutes, or 0 to turn it off.' })]),
  ] },
  { name: 'Routing', items: [
    item('Repeating', 'Whether it passes on other people’s messages.', [read('get repeat'), change('set repeat ', { value: 'on/off', hint: 'Finish it with on or off. When off, it no longer helps the mesh.' })], { role: 'repeater' }),
    item('Path hash size', 'How many bytes identify it in a path. MeshTexas uses 2 (mode 1).', [read('get path.hash.mode', { since: '1.14.0' }), change('set path.hash.mode ', { value: '0-2', since: '1.14.0', hint: '0 is 1 byte, 1 is 2 bytes (MeshTexas), 2 is 3 bytes.' })]),
    item('Hop limit', 'How far it passes on messages sent to everyone.', [read('get flood.max'), change('set flood.max ', { value: '0-64', hint: 'Add the most hops a message may have made, 0 to 64.' })], { role: 'repeater' }),
    item('Hop limit for adverts', 'The same, for adverts only.', [read('get flood.max.advert', { since: '1.16.0' }), change('set flood.max.advert ', { value: '0-64', since: '1.16.0', hint: 'Add 0 to 64. The firmware default is 8.' })], { role: 'repeater' }),
    item('Hop limit without a region', 'The same, for messages with no region scope.', [read('get flood.max.unscoped', { since: '1.16.0' }), change('set flood.max.unscoped ', { value: '0-64', since: '1.16.0', hint: 'Add 0 to 64.' })], { role: 'repeater' }),
    item('Loop protection', 'Drops messages that keep coming back around.', [read('get loop.detect', { since: '1.14.0' }), change('set loop.detect ', { value: 'level', since: '1.14.0', hint: 'Finish it with off, minimal, moderate or strict.' })], { role: 'repeater' }),
    item('Listen before sending', 'Waits if someone else is already sending.', [read('get cad', { since: '1.17.0' }), change('set cad ', { value: 'on/off', since: '1.17.0', hint: onOff })]),
    item('Airtime limit', 'The most time it may spend sending, in percent.', [read('get dutycycle', { since: '1.15.0' }), change('set dutycycle ', { value: '1-100', since: '1.15.0', hint: 'Add a percentage, 1 to 100.' })]),
  ] },
  { name: 'Regions', since: '1.10.0', roomSince: '1.15.0', items: [
    item('Show regions', 'The region tree. F means it passes that region on.', [read('region')]),
    item('Add a region', 'Then allow it, and save.', [change('region put ', { value: 'name', hint: 'Add the region name, in lower case. It is lost on a restart until you send region save.' })]),
    item('Allow or block a region', 'Use * for messages with no region.', [change('region allowf ', { value: 'name', hint: 'Add the region name, then send region save to keep it.' }), change('region denyf ', { value: 'name', hint: 'Add the region name, then send region save to keep it. Blocking * stops ordinary messages with no region.' })]),
    item('Remove a region', 'Remove the regions inside it first.', [change('region remove ', { value: 'name', hint: 'Add the region name, then send region save to keep it.' })]),
    item('Save regions', 'Keeps region changes after a restart.', [change('region save')]),
  ] },
  { name: 'Access', items: [
    item('Admin password', 'Needed to manage it over the mesh. The reply shows the new one.', [change('password ', { value: 'new password', hint: 'Add the new password, up to 15 characters. It is shown on screen.' })]),
    item('Guest password', 'For people who may log in but not change settings.', [read('get guest.password'), change('set guest.password ', { value: 'password', hint: 'Add the new guest password, up to 15 characters.' })], { role: 'repeater' }),
    item('Room password', 'For people who may read and post.', [read('get guest.password'), change('set guest.password ', { value: 'password', hint: 'Add the new room password, up to 15 characters.' })], { role: 'room' }),
    item('Who has access', 'Saved users, by public key, and their level.', [read('get acl')]),
    item('Guests may read', 'Lets people read posts without a password.', [read('get allow.read.only'), change('set allow.read.only ', { value: 'on/off', hint: onOff })], { role: 'room' }),
    item('Public key', 'The address other nodes know it by. Safe to share.', [read('get public.key')]),
  ] },
  { name: 'Room', role: 'room', items: [
    item('Post a message', 'Posts to the room as the room server itself.', [change('room.post ', { value: 'message', since: '1.17.0', hint: 'Add your message. Everyone in the room gets it.' })]),
  ] },
  { name: 'Packet log', items: [
    item('Record packets', 'Saves what it hears to its own storage.', [change('log start'), change('log stop')]),
    item('Show the log', 'Prints everything recorded. Can be long.', [read('log')]),
    item('Delete the log', 'Frees the space. Settings are not touched.', [change('log erase')]),
  ] },
  { name: 'Restart', items: [
    item('Restart', 'Takes a few seconds. Settings are kept.', [change('reboot', { hint: 'The page disconnects. Connect again after about 10 seconds.' })]),
    item('Sleep between packets', 'Saves battery, on boards that support it.', [read('powersaving', { since: '1.12.0' }), change('powersaving ', { value: 'on/off', since: '1.12.0', hint: onOff })], { role: 'repeater' }),
  ] },
  { name: 'Careful', careful: true, items: [
    item('Turn it off', 'It stays off until someone is there to turn it on.', [change('poweroff', { since: '1.14.1' })]),
    item('Update over the air', 'Waits for new firmware, and does nothing else meanwhile.', [change('start ota')]),
    item('Show the private key', 'To keep a copy, Back up a radio on the first screen is safer.', [read('get prv.key')]),
    item('Erase everything', 'Settings, users and identity. Cannot be undone.', [change('erase')]),
  ] },
];

/** agessaman's MQTT Observer firmware, added to the lists above. */
const OBSERVER = { name: 'Observer', items: [
  item('Broker status', 'Whether each broker slot is connected.', [read('get mqtt.status')]),
  item('Region code', 'The three-letter code its reports are filed under.', [read('get mqtt.iata'), change('set mqtt.iata ', { value: 'code', hint: 'Add three letters, for example: set mqtt.iata AUS. All broker connections restart.' })]),
] };

/** Companions take commands from 1.18, so `since` is only for newer ones. */
const COMPANION = [
  { name: 'Status', items: [
    item('Firmware and board', 'What it runs, and on what.', [read('ver'), read('board')]),
  ] },
  { name: 'Name', items: [
    item('Name', 'What everyone on the mesh sees.', [read('get name'), change('set name ', { value: 'name', hint: 'Add the new name, up to 31 characters (23 if you share a location).' })]),
    item('Bluetooth name', 'What your phone shows when pairing.', [read('get ble.name', { since: '1.19.0' }), change('set ble.name ', { value: 'name', since: '1.19.0', hint: 'Add the new name. Needs a reboot.' })]),
    item('Bluetooth PIN', 'The code your phone asks for when pairing.', [change('set pin ', { value: 'PIN', hint: 'Add six digits. You may have to pair your phone again.' })]),
    item('Time zone', 'For the clock on its screen. In hours from UTC.', [read('get tz.offset'), change('set tz.offset ', { value: 'hours', hint: 'In most of Texas: set tz.offset -6 in winter, -5 in summer.' })]),
  ] },
  { name: 'Radio', items: [
    item('Radio settings', 'Frequency, bandwidth, spreading factor, coding rate. They must match your mesh.', [read('get radio'), change('set radio ', { value: 'freq,bw,sf,cr', hint: 'For MeshTexas: set radio 910.525,62.5,7,5. Needs a reboot. With other settings you stop hearing the mesh.' })]),
    item('Transmit power', 'In dBm. Stay within what your board and antenna allow.', [read('get tx'), change('set tx ', { value: 'dBm', hint: 'Add a number, for example: set tx 20. Many boards go to 22, but some have a lower limit.' })]),
    item('Receive boost', 'Hears weaker signals for a little more power.', [read('get radio.rxgain'), change('set radio.rxgain ', { value: 'on/off', hint: onOff })]),
    item('Path hash size', 'How many bytes identify you in a path. MeshTexas uses 2 (mode 1).', [read('get path.hash.mode'), change('set path.hash.mode ', { value: '0-2', hint: '0 is 1 byte, 1 is 2 bytes (MeshTexas), 2 is 3 bytes.' })]),
    item('Listen before sending', 'Waits if someone else is already sending.', [read('get cad'), change('set cad ', { value: 'on/off', hint: onOff })]),
  ] },
  { name: 'GPS', items: [
    item('GPS', 'For radios with a GPS receiver.', [read('gps'), change('gps ', { value: 'on/off', hint: onOff })]),
    item('Last position', 'Where it last got a fix, and how long ago.', [read('gps fix', { since: '1.19.0' })]),
    item('Set the clock from GPS', 'Needs a fix first.', [change('gps sync', { since: '1.19.0' })]),
  ] },
  { name: 'Device', items: [
    item('Buzzer', 'For radios that have one.', [read('get buzzer', { since: '1.19.0' }), change('set buzzer ', { value: 'on/off', since: '1.19.0', hint: onOff })]),
    item('Restart', 'Takes a few seconds. Settings are kept.', [change('reboot', { hint: 'The page disconnects. Connect again after about 10 seconds.' })]),
  ] },
  { name: 'Careful', careful: true, items: [
    item('Turn it off', 'You need to be at the radio to turn it on again.', [change('poweroff')]),
  ] },
];

/**
 * The groups for one radio. Each command gets `needs`, the MeshCore version it
 * wants when the radio's is older; an unknown version hides nothing.
 * @param {{kind: string, role?: string, version?: string, observer?: boolean}} radio
 */
export function commandsFor({ kind, role = '', version = '', observer = false }) {
  const server = kind === 'repeater';
  const room = server && /room/i.test(role);
  const fits = (x) => !x.role || (x.role === 'room') === room;
  const groups = (server ? SERVER : COMPANION).filter(fits);
  if (server && observer) groups.splice(1, 0, OBSERVER);
  const first = (x) => (room && x.roomSince) || x.since || '';
  return groups.map((g) => ({
    name: g.name,
    careful: Boolean(g.careful),
    items: g.items.filter(fits).map((i) => ({
      ...i,
      commands: i.commands.map((c) => {
        const since = first(c) || first(g);
        return { ...c, needs: since && version && !versionAtLeast(version, since) ? since.replace(/\.0$/, '') : '' };
      }),
    })),
  }));
}

/** Items matching a search, still grouped. Every word has to appear somewhere. */
export function searchCommands(groups, query) {
  const words = String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return groups;
  return groups
    .map((g) => ({ ...g, items: g.items.filter((i) => {
      const text = `${g.name} ${i.title} ${i.about} ${i.commands.map((c) => c.text).join(' ')}`.toLowerCase();
      return words.every((w) => text.includes(w));
    }) }))
    .filter((g) => g.items.length);
}

/** What goes in the box when a command is picked. */
export const fillFor = (command, now = Date.now()) => (command.now ? `${command.text}${Math.floor(now / 1000)}` : command.text);

/** The listed command someone is typing: the longest one their text starts with, or null. */
export function matchCommand(groups, typed) {
  const text = String(typed ?? '').replace(/^\s+/, '');
  let best = null;
  for (const c of groups.flatMap((g) => g.items.flatMap((i) => i.commands))) {
    const hit = c.value ? text.startsWith(c.text) : text.trimEnd() === c.text;
    if (hit && (!best || c.text.length > best.text.length)) best = c;
  }
  return best;
}

/** "set tx" with nothing after it: say what is missing instead of sending it. */
export function missingValue(groups, typed) {
  const text = String(typed ?? '').trim();
  const all = groups.flatMap((g) => g.items.flatMap((i) => i.commands));
  if (all.some((c) => !c.value && c.text === text)) return '';
  const c = all.find((x) => x.value && x.text.trim() === text);
  return c ? `That command needs something after it. ${c.hint ?? ''}`.trim() : '';
}

