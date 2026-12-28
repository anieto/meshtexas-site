/**
 * MeshCore repeater / room-server client (text CLI over USB serial).
 *
 * Repeater firmware has no companion binary protocol; it exposes the
 * CommonCLI command set instead. Every command answers with a single
 * "  -> <reply>" line, which MeshPort.takeCliReply() extracts.
 */

// Every reply this app depends on begins "OK"/"ok", sometimes parenthesised
// ("(OK - stats reset)"). Errors are varied: "Error, bad chars",
// "ERR: ...", "(ERR: clock cannot go backwards)", "Unknown command",
// "gps toggle not found", so success is the thing to match, not failure.
const SUCCESS = /^\(?\s*ok\b/i;

/**
 * The exact CLI line for one region. Exported because the configure step
 * quotes these commands before sending them, and a preview that drifts from
 * what is actually written is worse than no preview at all.
 */
export function regionPutLine({ name, parent = '' }) {
  return parent ? `region put ${name} ${parent}` : `region put ${name}`;
}

/**
 * Every line the region step sends, in order. Firmware 1.14.x and older only
 * floods a region after `region allowf`, so `legacy` adds one after each put.
 */
export function regionLines(regions, { legacy = false } = {}) {
  return [
    ...regions.flatMap((r) => [regionPutLine(r), ...(legacy ? [`region allowf ${r.name}`] : [])]),
    'region save',
  ];
}

/**
 * The admin password the firmware will accept: 1-15 characters (it keeps 15
 * and silently cuts the rest), on one line. Returns a reason, or '' if fine.
 */
export function adminPasswordProblem(password) {
  if (!password) return 'Enter a password.';
  if ([...password].length !== password.length || new TextEncoder().encode(password).length > 15) {
    return 'Use at most 15 plain characters.';
  }
  if (/[\r\n]/.test(password) || password !== password.trim()) return 'No line breaks or leading or trailing spaces.';
  if (password === 'password') return 'Pick something other than the default.';
  return '';
}

/**
 * Owner info (firmware 1.12+): char owner_info[120] in CommonCLI.h, so 119
 * bytes of text. The CLI turns each '|' into a line break, so line breaks
 * typed here go over the wire as '|'. Anyone can read it: repeaters and
 * room servers answer an anonymous owner request without a login.
 */
export const OWNER_INFO_MAX_BYTES = 119;

/** The text as the CLI wants it: one line, '|' between lines, trimmed. */
export function ownerInfoLine(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .join('|')
    .replace(/^\|+|\|+$/g, '')
    .trim();
}

export function ownerInfoBytes(text) {
  return new TextEncoder().encode(ownerInfoLine(text)).length;
}

export function ownerInfoProblem(text) {
  const n = ownerInfoBytes(text);
  if (n > OWNER_INFO_MAX_BYTES) return `Owner info can be at most ${OWNER_INFO_MAX_BYTES} characters; this is ${n}. Emoji and accented letters count as more than one.`;
  return '';
}

export class RepeaterClient {
  constructor(port) {
    this.port = port;
  }

  /** Sends one CLI command and resolves with its reply line. */
  async send(command, { timeout = 5000 } = {}) {
    this.port.clearAll();
    await this.port.sendLine(command);

    const deadline = Date.now() + timeout;
    for (;;) {
      const reply = this.port.takeCliReply();
      if (reply !== null) return reply;
      if (Date.now() > deadline) {
        throw new Error(`the radio did not answer "${command}"`);
      }
      await new Promise((r) => setTimeout(r, 20));
    }
  }

  /** Like send(), but anything other than an OK reply is a thrown failure. */
  async command(cmd, label, { timeout } = {}) {
    const reply = await this.send(cmd, timeout ? { timeout } : undefined);
    if (!SUCCESS.test(reply)) throw new Error(`${label}: ${reply}`);
    return reply;
  }

  /**
   * The firmware's line buffer keeps every byte it has seen until a '\r'
   * arrives, so bytes from a failed companion probe would prefix the first
   * real command. An empty line flushes them; the "Unknown command" reply
   * (or silence, if the buffer was already clean) is discarded.
   */
  async flushLine() {
    try {
      await this.send('', { timeout: 700 });
    } catch {
      // Nothing buffered; no reply is the good case.
    }
  }

  /** Probe used to detect CLI firmware. Replies look like "> repeater". */
  async getRole({ timeout = 1500 } = {}) {
    const reply = await this.send('get role', { timeout });
    const match = reply.match(/^>\s*(\S.*)$/);
    if (!match) throw new Error(`unexpected reply to "get role": ${reply}`);
    return match[1].trim();
  }

  /** The node's current name ("get name" replies "> <name>"), or '' if it won't say. */
  async getName() {
    try {
      const reply = await this.send('get name', { timeout: 2000 });
      return (reply.match(/^>\s*(.*)$/)?.[1] ?? '').trim();
    } catch {
      return '';
    }
  }

  /** The node's public key as lowercase hex ("get public.key" replies "> <64 hex>"), or ''. */
  async getPublicKey() {
    try {
      const reply = await this.send('get public.key', { timeout: 2000 });
      return (reply.match(/^>\s*([0-9a-fA-F]{64})/)?.[1] ?? '').toLowerCase();
    } catch {
      return '';
    }
  }

  /** The board's maker and model, from the "board" command (e.g. "Heltec T096"), or ''. */
  async getBoard() {
    try {
      const reply = await this.send('board', { timeout: 2000 });
      const text = reply.replace(/^>\s*/, '').trim();
      return /unknown|not found|err/i.test(text) ? '' : text;
    } catch {
      return '';
    }
  }

  async getVersion() {
    try {
      return await this.send('ver', { timeout: 2000 });
    } catch {
      return '';
    }
  }

  /**
   * The repeater's identity, for a backup before anything is changed. Serial
   * only (the firmware refuses it over the air). Reply is "> <128 hex>".
   */
  async getPrivateKey() {
    const reply = await this.send('get prv.key');
    const match = reply.match(/^>\s*([0-9a-fA-F]{128})\s*$/);
    if (!match) throw new Error(`unexpected reply to "get prv.key": ${reply.slice(0, 40)}`);
    return match[1].toLowerCase();
  }

  /**
   * The owner info with its line breaks back, '' when empty, or null when
   * this firmware has no such setting (older than 1.12).
   */
  async getOwnerInfo() {
    let reply;
    try {
      reply = await this.send('get owner.info', { timeout: 2000 });
    } catch {
      return null;
    }
    const m = reply.match(/^>\s?(.*)$/s);
    return m ? m[1].replace(/\|/g, '\n').trim() : null;
  }

  setOwnerInfo(text) {
    const line = ownerInfoLine(text);
    if (!line) return Promise.reject(new Error('Owner info is empty'));
    if (new TextEncoder().encode(line).length > OWNER_INFO_MAX_BYTES) return Promise.reject(new Error(ownerInfoProblem(text)));
    return this.command(`set owner.info ${line}`, 'Set owner info');
  }

  /**
   * A few settings as the radio reports them, for the backup file. Best
   * effort: a setting this firmware doesn't know is left out.
   */
  async getSettingsSnapshot() {
    const rows = [];
    for (const [label, key] of [['Radio (MHz,BW,SF,CR)', 'radio'], ['Transmit power (dBm)', 'tx'], ['Latitude', 'lat'], ['Longitude', 'lon'], ['Owner info', 'owner.info']]) {
      try {
        const reply = await this.send(`get ${key}`, { timeout: 2000 });
        const m = reply.match(/^>\s*(.+)$/);
        if (m) rows.push([label, m[1].trim()]);
      } catch { /* left out */ }
    }
    return rows;
  }

  /**
   * Puts a saved key back. The firmware answers with the public key it
   * will use after a reboot; that is returned so it can be checked.
   */
  async setPrivateKey(hex) {
    if (!/^[0-9a-f]{128}$/i.test(hex)) throw new Error('Restore: the key is not 128 hex characters');
    const reply = await this.send(`set prv.key ${hex.toLowerCase()}`);
    const m = reply.match(/New pubkey:\s*([0-9a-fA-F]{64})/);
    if (!m) throw new Error(/bad key/i.test(reply) ? 'the radio rejected the key as invalid' : `Restore: ${reply.slice(0, 60)}`);
    return m[1].toLowerCase();
  }

  setName(name) {
    return this.command(`set name ${name}`, 'Set node name');
  }

  /** CommonCLI takes all four radio parameters as one comma-separated value. */
  setRadio({ freqMHz, bwKHz, sf, cr }) {
    return this.command(`set radio ${freqMHz},${bwKHz},${sf},${cr}`, 'Set radio parameters');
  }

  setTxPower(dbm) {
    return this.command(`set tx ${dbm}`, 'Set transmit power');
  }

  setPathHashMode(mode) {
    return this.command(`set path.hash.mode ${mode}`, 'Set path hash mode');
  }

  /**
   * Regions this repeater already re-transmits for.
   *
   * The exact shape of `region list allowed` output is not something to rely
   * on, so this parse is deliberately loose and its result is only ever shown
   * to a person: nothing branches on it. A surprise in the format costs a
   * slightly odd message, never a wrong write.
   */
  async listRegions() {
    const reply = await this.send('region list allowed');
    if (/not found|unknown command/i.test(reply)) throw new Error('Unknown command');
    return reply
      .split(/[\r\n]+/)
      .map((line) => line.replace(/^\s*->\s*/, '').trim())
      .filter((line) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(line));
  }

  /** Adds one region, optionally naming the parent it nests under. */
  putRegion(name, parent = '') {
    return this.command(regionPutLine({ name, parent }), `Add region ${name}`);
  }

  /**
   * Changes the admin password. The firmware answers "password now: <it>",
   * echoing it back, so the reply is checked here and never passed on: an
   * error names the problem, not the password.
   */
  async setAdminPassword(password) {
    const problem = adminPasswordProblem(password);
    if (problem) throw new Error(`Admin password: ${problem}`);
    const reply = await this.send(`password ${password}`);
    if (reply.startsWith('password now: ')) {
      if (reply.slice(14) !== password) throw new Error('Admin password: the radio saved something different; set it again by hand');
      return;
    }
    if (/must differ/i.test(reply)) throw new Error('Admin password: it has to differ from the guest and read-only passwords');
    throw new Error('Admin password: the radio did not confirm the change');
  }

  // --- agessaman MQTT Observer firmware -----------------------------------

  /**
   * The shared MQTT region code ("> AUS", "> not set"), or null when the
   * firmware has no such setting, which is how stock MeshCore answers. Used
   * to tell an observer from a plain repeater.
   */
  async getObserverIata({ timeout = 1500 } = {}) {
    let reply;
    try {
      reply = await this.send('get mqtt.iata', { timeout });
    } catch {
      return null;
    }
    const m = reply.match(/^>\s*(.*)$/);
    return m ? m[1].trim() : null;
  }

  /** The preset in one of the six broker slots ("> meshtexas"), '' when empty. */
  async getMqttSlotPreset(slot) {
    const reply = await this.send(`get mqtt${slot}.preset`);
    const m = reply.match(/^>\s*(.*)$/);
    if (!m) throw new Error(`Read broker slot ${slot}: ${reply}`);
    return m[1].trim();
  }

  /** The firmware takes the rest of the line, spaces included (31 bytes max). */
  setWifiSsid(ssid) {
    if (!ssid || /[\r\n]/.test(ssid) || new TextEncoder().encode(ssid).length > 31) {
      return Promise.reject(new Error('Wi-Fi network: 1 to 31 characters, on one line'));
    }
    return this.command(`set wifi.ssid ${ssid}`, 'Set Wi-Fi network');
  }

  /**
   * The reply never contains the password, but the error text must not
   * either, so a failure names the setting and the radio's answer only.
   */
  async setWifiPassword(password) {
    if (!password || /[\r\n]/.test(password) || new TextEncoder().encode(password).length > 63) {
      throw new Error('Wi-Fi password: up to 63 characters, on one line');
    }
    const reply = await this.send(`set wifi.pwd ${password}`);
    if (!SUCCESS.test(reply)) throw new Error(`Set Wi-Fi password: ${reply.split(password).join('…')}`);
    return reply;
  }

  /** Exactly three letters or digits; the firmware upper-cases it. */
  setMqttIata(code) {
    if (!/^[A-Za-z0-9]{3}$/.test(code)) return Promise.reject(new Error('Region code: three letters or digits'));
    // The firmware restarts every broker connection before it answers,
    // which takes a while when it's online.
    return this.command(`set mqtt.iata ${code.toUpperCase()}`, 'Set region code', { timeout: 20000 });
  }

  /**
   * Puts a preset in a slot. The OK reply can carry a warning, such as
   * "(won't connect: 2-slot limit on this hardware)", so it is returned.
   */
  setMqttSlotPreset(slot, preset) {
    return this.command(`set mqtt${slot}.preset ${preset}`, `Set broker slot ${slot}`, { timeout: 20000 }); // restarts that slot's connection first
  }

  /** Lets one region flood; only needed on firmware 1.14.x and older. */
  allowRegionFlood(name) {
    return this.command(`region allowf ${name}`, `Allow flood on ${name}`);
  }

  /** Regions live in RAM until this writes them to flash. */
  saveRegions() {
    return this.command('region save', 'Save regions');
  }

  /** Whole-mesh re-announcement, in hours. Firmware accepts 0 (off) or 3-168. */
  setFloodAdvertInterval(hours) {
    return this.command(`set flood.advert.interval ${hours}`, 'Set flood advert interval');
  }

  /** Neighbours-only re-announcement, in minutes. Firmware accepts 0 (off) or 60-240. */
  setZeroHopAdvertInterval(minutes) {
    return this.command(`set advert.interval ${minutes}`, 'Set zero-hop advert interval');
  }

  /** Boards without GPS support reply "gps toggle not found" or "Unknown command". */
  async setGps(enabled) {
    try {
      return await this.command(enabled ? 'gps on' : 'gps off', 'Set GPS');
    } catch (err) {
      if (/not found|unknown command/i.test(err.message)) throw new Error('Set GPS: this board has no GPS receiver');
      throw err;
    }
  }

  /**
   * Whether adverts carry a position: "share" uses the live GPS fix, "prefs"
   * the manually set lat/lon, "none" nothing. Turning GPS on does not change
   * this by itself.
   */
  setAdvertLocationPolicy(policy) {
    return this.command(`gps advert ${policy}`, 'Share position in adverts');
  }

  /** The saved position adverts carry when advert.loc is prefs. Values as plain decimals. */
  async setLocation(lat, lon) {
    await this.command(`set lat ${lat}`, 'Set latitude');
    await this.command(`set lon ${lon}`, 'Set longitude');
  }

  /**
   * What adverts carry: "prefs" (saved lat/lon), "share" (live GPS fix) or
   * "none". Newer firmware takes "set advert.loc"; older builds only had
   * "gps advert", which exists only on boards with GPS support.
   */
  async setAdvertLocation(policy) {
    try {
      return await this.command(`set advert.loc ${policy}`, 'Set what adverts carry');
    } catch (err) {
      if (!/unknown|not found|err/i.test(err.message)) throw err;
      return this.setAdvertLocationPolicy(policy);
    }
  }

  setTime(epochSeconds) {
    return this.command(`time ${epochSeconds}`, 'Sync clock');
  }

  /**
   * Wipes the radio's storage with the serial-only "erase" command, then
   * reboots it, because erase alone leaves the old settings running in
   * memory. The firmware answers "File system erase: OK" or "...: Err".
   */
  async factoryReset() {
    const reply = await this.send('erase', { timeout: 20000 });
    if (!/erase:\s*OK/i.test(reply)) throw new Error(`Factory reset: ${reply}`);
    await this.reboot();
    return 'ok';
  }

  /** The radio reboots without replying, so this is fire-and-forget. */
  async reboot() {
    await this.port.sendLine('reboot');
  }
}
