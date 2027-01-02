/**
 * MeshCore companion-firmware client (binary frame protocol).
 *
 * Command codes and byte layouts are taken from the firmware itself
 * (MeshCore/examples/companion_radio/MyMesh.cpp) rather than from
 * meshcore.js, which lags the firmware and is missing SET_PATH_HASH_MODE.
 *
 * Works over any transport exposing sendPayload/takeFrame/clearFrames:
 * USB serial (MeshPort) or Web Bluetooth (BleTransport).
 */

export const CMD = {
  APP_START: 1,
  ADD_UPDATE_CONTACT: 9,
  SET_DEVICE_TIME: 6,
  SEND_SELF_ADVERT: 7,
  SET_ADVERT_NAME: 8,
  SET_RADIO_PARAMS: 11,
  SET_RADIO_TX_POWER: 12,
  SET_ADVERT_LATLON: 14,
  REBOOT: 19,
  DEVICE_QUERY: 22,
  EXPORT_PRIVATE_KEY: 23,
  IMPORT_PRIVATE_KEY: 24,
  GET_CONTACT_BY_KEY: 30,
  GET_CHANNEL: 31,
  SET_CHANNEL: 32,
  SET_CUSTOM_VAR: 41,
  SET_OTHER_PARAMS: 38,
  SET_PATH_HASH_MODE: 61,
  FACTORY_RESET: 51,
  RUN_CLI_COMMAND: 66, // firmware 1.18+ (protocol v14)
};

export const RESP = {
  OK: 0,
  ERR: 1,
  CONTACT: 3,
  SELF_INFO: 5,
  DEVICE_INFO: 13,
  CHANNEL_INFO: 18,
  PRIVATE_KEY: 14,
  DISABLED: 15,
  CLI_REPLY: 29,
};

/** Contact types (AdvertDataHelpers.h ADV_TYPE_*). */
export const CONTACT_TYPE = { CHAT: 1, REPEATER: 2, ROOM: 3, SENSOR: 4 };

/** ContactInfo.out_path_len for "no known route yet": the radio floods until it learns one. */
const OUT_PATH_UNKNOWN = 0xff;
const MAX_PATH_SIZE = 64;
const NAME_BYTES = 32;   // channel and contact names: char[32], NUL-terminated
const SECRET_BYTES = 16; // CMD_SET_CHANNEL: "only 128-bit supported"

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
function fromHex(text, length) {
  const clean = String(text).trim().toLowerCase();
  if (!new RegExp(`^[0-9a-f]{${length * 2}}$`).test(clean)) throw new Error(`expected ${length * 2} hex characters`);
  return Uint8Array.from(clean.match(/../g), (h) => parseInt(h, 16));
}
/** UTF-8 bytes in a fixed field, NUL-padded; the caller has already checked the length. */
function fixedString(text, size) {
  const out = new Uint8Array(size);
  const bytes = new TextEncoder().encode(text);
  if (bytes.length >= size) throw new Error(`"${text}" is longer than the radio stores (${size - 1} bytes)`);
  out.set(bytes);
  return out;
}

/** advert_loc_policy values (CommonCLI.h). */
export const ADVERT_LOC = { NONE: 0, SHARE: 1, PREFS: 2 };

const ERR_TEXT = {
  1: 'command not supported by this firmware',
  2: 'not found',
  3: 'table full',
  4: 'bad state',
  5: 'file I/O error',
  6: 'illegal argument',
};

// Highest companion protocol version this app knows how to talk.
const APP_PROTOCOL_VERSION = 10;

const isPush = (code) => code >= 0x80;

function cstr(bytes, offset, length) {
  const slice = bytes.subarray(offset, offset + length);
  const end = slice.indexOf(0);
  return new TextDecoder().decode(end === -1 ? slice : slice.subarray(0, end)).trim();
}

export class CompanionClient {
  constructor(transport) {
    this.transport = transport;
  }

  /** Sends a payload and waits for the next non-push response frame. */
  async request(payload, { timeout = 5000 } = {}) {
    this.transport.clearFrames();
    await this.transport.sendPayload(Uint8Array.from(payload));

    const deadline = Date.now() + timeout;
    for (;;) {
      const frame = this.transport.takeFrame();
      if (frame && frame.length) {
        if (isPush(frame[0])) continue; // adverts etc. arrive unsolicited
        return frame;
      }
      if (Date.now() > deadline) throw new Error('The radio did not respond in time.');
      await new Promise((r) => setTimeout(r, 20));
    }
  }

  /** Sends a payload that is expected to answer OK, and throws on ERR. */
  async command(payload, label) {
    const frame = await this.request(payload);
    if (frame[0] === RESP.OK) return;
    if (frame[0] === RESP.ERR) {
      const reason = ERR_TEXT[frame[1]] ?? `error code ${frame[1]}`;
      const err = new Error(`${label}: ${reason}`);
      err.errorCode = frame[1];
      throw err;
    }
    throw new Error(`${label}: unexpected response 0x${frame[0].toString(16)}`);
  }

  /** Identifies the device. Also the probe used to detect companion firmware. */
  async deviceQuery({ timeout = 1200 } = {}) {
    const frame = await this.request([CMD.DEVICE_QUERY, APP_PROTOCOL_VERSION], { timeout });
    if (frame[0] !== RESP.DEVICE_INFO) {
      throw new Error('Not companion firmware.');
    }
    const info = {
      protocolVersion: frame[1],
      // v3+: MAX_CONTACTS / 2 and MAX_GROUP_CHANNELS. Zero on older firmware.
      maxContacts: frame[2] * 2,
      maxChannels: frame[3],
      firmwareBuildDate: cstr(frame, 8, 12),
      manufacturer: cstr(frame, 20, 40),
      firmwareVersion: cstr(frame, 60, 20),
      // Only meaningful on the protocol versions that emit them.
      repeatEnabled: frame.length > 80 ? frame[80] === 1 : null,
      pathHashMode: frame.length > 81 ? frame[81] : null,
    };
    return info;
  }

  /** Starts an app session; the reply carries the device's current settings. */
  async appStart(appName = 'Lasso') {
    const name = new TextEncoder().encode(appName);
    const frame = await this.request([CMD.APP_START, 1, 0, 0, 0, 0, 0, 0, ...name]);
    if (frame[0] !== RESP.SELF_INFO) {
      throw new Error('Radio did not return its current settings.');
    }
    const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
    return {
      advertType: frame[1],
      txPower: frame[2],
      maxTxPower: frame[3],
      publicKey: [...frame.subarray(4, 36)].map((b) => b.toString(16).padStart(2, '0')).join(''),
      advLat: view.getInt32(36, true) / 1e6,
      advLon: view.getInt32(40, true) / 1e6,
      multiAcks: frame[44],
      advertLocPolicy: frame[45],
      telemetryModes: frame[46],
      manualAddContacts: frame[47],
      radioFreqKHz: view.getUint32(48, true),
      radioBw: view.getUint32(52, true),
      radioSf: frame[56],
      radioCr: frame[57],
      name: new TextDecoder().decode(frame.subarray(58)).replace(/\0.*$/, ''),
    };
  }

  /**
   * The 64-byte private key as 128 hex, the same form a repeater's
   * `get prv.key` gives. Official builds allow it (ENABLE_PRIVATE_KEY_EXPORT);
   * a build without it answers DISABLED.
   */
  async exportPrivateKey() {
    const frame = await this.request([CMD.EXPORT_PRIVATE_KEY]);
    if (frame[0] === RESP.DISABLED) throw new Error('this firmware was built without private key export, so Lasso cannot read the key. The MeshCore app may still be able to.');
    if (frame[0] !== RESP.PRIVATE_KEY || frame.length < 65) throw new Error(`Export key: unexpected response 0x${frame[0].toString(16)}`);
    return [...frame.subarray(1, 65)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  /** Puts a saved 64-byte key back. Takes effect at once (no reboot). */
  async importPrivateKey(hex) {
    if (!/^[0-9a-f]{128}$/i.test(hex)) throw new Error('Restore: the key is not 128 hex characters');
    const bytes = hex.match(/../g).map((b) => parseInt(b, 16));
    const frame = await this.request([CMD.IMPORT_PRIVATE_KEY, ...bytes]);
    if (frame[0] === RESP.OK) return;
    if (frame[0] === RESP.DISABLED) throw new Error('this firmware was built without private key import, so the key cannot be restored on it');
    if (frame[0] === RESP.ERR) throw new Error(frame[1] === 6 ? 'the radio could not save the key' : 'the radio rejected the key as invalid');
    throw new Error(`Restore: unexpected response 0x${frame[0].toString(16)}`);
  }

  /** Runs one text command (firmware 1.18+) and resolves with its reply. */
  async runCli(text, { timeout } = {}) {
    const frame = await this.request([CMD.RUN_CLI_COMMAND, ...new TextEncoder().encode(text)], timeout ? { timeout } : undefined);
    if (frame[0] === RESP.CLI_REPLY) return new TextDecoder().decode(frame.subarray(1)).replace(/\0.*$/s, '');
    if (frame[0] === RESP.ERR) throw new Error('This companion firmware has no text commands. They need MeshCore 1.18 or newer.');
    throw new Error(`Unexpected response 0x${frame[0].toString(16)}`);
  }

  setName(name) {
    const bytes = new TextEncoder().encode(name);
    return this.command([CMD.SET_ADVERT_NAME, ...bytes], 'Set node name');
  }

  /**
   * Wire format is freq in kHz and bandwidth in Hz, both u32 little-endian;
   * firmware divides each by 1000 into its MHz/kHz floats on arrival.
   */
  setRadio({ freqMHz, bwKHz, sf, cr }) {
    const buf = new Uint8Array(11);
    const view = new DataView(buf.buffer);
    buf[0] = CMD.SET_RADIO_PARAMS;
    view.setUint32(1, Math.round(freqMHz * 1000), true);
    view.setUint32(5, Math.round(bwKHz * 1000), true);
    buf[9] = sf;
    buf[10] = cr;
    return this.command([...buf], 'Set radio parameters');
  }

  /** The saved position adverts can carry, as degrees. */
  setLocation(lat, lon) {
    const buf = new Uint8Array(9);
    buf[0] = CMD.SET_ADVERT_LATLON;
    const v = new DataView(buf.buffer);
    v.setInt32(1, Math.round(lat * 1e6), true);
    v.setInt32(5, Math.round(lon * 1e6), true);
    return this.command([...buf], 'Set location');
  }

  setTxPower(dbm) {
    return this.command([CMD.SET_RADIO_TX_POWER, dbm & 0xff], 'Set transmit power');
  }

  /** mode 0 = 1-byte path hashes, 1 = 2-byte. Byte 1 is a reserved zero. */
  setPathHashMode(mode) {
    return this.command([CMD.SET_PATH_HASH_MODE, 0, mode], 'Set 2-byte path hashes');
  }

  async setTime(epochSeconds) {
    const buf = new Uint8Array(5);
    new DataView(buf.buffer).setUint32(1, epochSeconds, true);
    buf[0] = CMD.SET_DEVICE_TIME;
    try {
      await this.command([...buf], 'Sync clock');
    } catch (err) {
      // Firmware refuses to move the clock backwards; a GPS-synced radio can
      // legitimately be ahead of this computer.
      if (err.errorCode === 6) throw new Error("Sync clock: the radio's clock is already ahead of this computer");
      throw err;
    }
  }

  /** type 1 = flood-routed, so the whole mesh learns about this node. */
  sendFloodAdvert() {
    return this.command([CMD.SEND_SELF_ADVERT, 1], 'Send advert');
  }

  /**
   * Sets a sensor/device variable, sent as "name:value". GPS lives here on
   * companion firmware. Boards built without GPS answer ERR (illegal arg).
   */
  setCustomVar(name, value) {
    const bytes = new TextEncoder().encode(`${name}:${value}`);
    return this.command([CMD.SET_CUSTOM_VAR, ...bytes], `Set ${name}`);
  }

  async setGps(enabled) {
    try {
      await this.setCustomVar('gps', enabled ? '1' : '0');
    } catch (err) {
      if (err.errorCode === 6) throw new Error('Set GPS: this board has no GPS receiver');
      throw err;
    }
  }

  /**
   * Turning the GPS receiver on does not by itself put a position in adverts;
   * that is advert_loc_policy, set via SET_OTHER_PARAMS. The other bytes in
   * that command must be echoed back from SELF_INFO or they get reset.
   */
  setAdvertLocationPolicy(policy, selfInfo) {
    return this.command([
      CMD.SET_OTHER_PARAMS,
      selfInfo.manualAddContacts ?? 0,
      selfInfo.telemetryModes ?? 0,
      policy,
      selfInfo.multiAcks ?? 0,
    ], 'Share position in adverts');
  }

  /**
   * One channel slot, or null past the last one. An unused slot has an empty
   * name and an all-zero secret.
   */
  async getChannel(index) {
    const frame = await this.request([CMD.GET_CHANNEL, index]);
    if (frame[0] === RESP.ERR && frame[1] === 2) return null; // ERR_CODE_NOT_FOUND: no such slot
    if (frame[0] !== RESP.CHANNEL_INFO) throw new Error(`Read channel ${index}: unexpected response 0x${frame[0].toString(16)}`);
    const secret = frame.subarray(2 + NAME_BYTES, 2 + NAME_BYTES + SECRET_BYTES);
    return {
      index: frame[1],
      name: cstr(frame, 2, NAME_BYTES),
      secret: hex(secret),
      empty: cstr(frame, 2, NAME_BYTES) === '' && secret.every((b) => b === 0),
    };
  }

  /** Every slot, stopping at the first index the radio says does not exist. */
  async listChannels(max = 64) {
    const slots = [];
    for (let i = 0; i < max; i++) {
      const slot = await this.getChannel(i);
      if (!slot) break;
      slots.push(slot);
    }
    return slots;
  }

  /** Writes a channel slot: a name and its 128-bit secret (32 hex characters). */
  async setChannel(index, name, secretHex) {
    return this.command(
      [CMD.SET_CHANNEL, index, ...fixedString(name, NAME_BYTES), ...fromHex(secretHex, SECRET_BYTES)],
      `Add ${name}`,
    );
  }

  /** True when a contact with this public key is already saved on the radio. */
  async hasContact(publicKeyHex) {
    const frame = await this.request([CMD.GET_CONTACT_BY_KEY, ...fromHex(publicKeyHex, 32)]);
    if (frame[0] === RESP.CONTACT) return true;
    if (frame[0] === RESP.ERR && frame[1] === 2) return false;
    throw new Error(`Look up contact: unexpected response 0x${frame[0].toString(16)}`);
  }

  /**
   * Saves a contact by key, the way the app's "add by key" does: no route
   * yet (the radio floods until it learns one) and no advert timestamp. An
   * existing contact with the same key would be overwritten, so callers check
   * hasContact() first.
   */
  async addContact({ publicKey, name, type = CONTACT_TYPE.ROOM, now = Math.floor(Date.now() / 1000) }) {
    // The optional tail (lat, lon, lastmod) is sent so lastmod is this
    // computer's time. Left out, the radio stamps the contact with its own
    // clock, which on a freshly booted companion is far in the past, and the
    // app's "contacts changed since my last sync" download then skips it.
    const tail = new Uint8Array(12);
    new DataView(tail.buffer).setUint32(8, now, true);
    return this.command([
      CMD.ADD_UPDATE_CONTACT,
      ...fromHex(publicKey, 32),
      type,
      0,                      // flags
      OUT_PATH_UNKNOWN,
      ...new Uint8Array(MAX_PATH_SIZE),
      ...fixedString(name, NAME_BYTES),
      0, 0, 0, 0,             // last_advert_timestamp
      ...tail,                // gps_lat, gps_lon (0, 0), lastmod
    ], `Add ${name}`);
  }

  /**
   * Wipes the radio's storage (identity, contacts, channels, settings) and
   * reboots it: CMD_FACTORY_RESET followed by the word "reset".
   *
   * The firmware turns its own link off before formatting, so over Bluetooth
   * and usually over USB too the OK never arrives and the radio just drops.
   * An ERR is the only answer that means it did not happen; silence or a
   * disconnect is the normal outcome. Resolves 'ok' or 'sent'.
   */
  async factoryReset({ wait = 6000 } = {}) {
    this.transport.clearFrames();
    const bytes = new TextEncoder().encode('reset');
    await this.transport.sendPayload(Uint8Array.from([CMD.FACTORY_RESET, ...bytes]));
    const deadline = Date.now() + wait;
    for (;;) {
      const frame = this.transport.takeFrame();
      if (frame && frame.length && !isPush(frame[0])) {
        if (frame[0] === RESP.OK) return 'ok';
        if (frame[0] === RESP.ERR) {
          throw new Error(`Factory reset: ${ERR_TEXT[frame[1]] ?? `error code ${frame[1]}`}`);
        }
      }
      if (Date.now() > deadline) return 'sent';
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  /** The radio reboots without replying, so this is fire-and-forget. */
  async reboot() {
    const bytes = new TextEncoder().encode('reboot');
    await this.transport.sendPayload(Uint8Array.from([CMD.REBOOT, ...bytes]));
  }
}
