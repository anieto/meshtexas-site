/**
 * Works out which board is plugged in, by asking it.
 *
 * USB alone rarely says: most nRF52 boards share Adafruit's USB ids and most
 * ESP32 boards show a generic USB chip. The firmware already on the radio
 * does know which board it was built for, so that is the answer to trust:
 *
 *   MeshCore     "board" on a repeater or room server, or the device info a
 *                companion sends: the strings in variants/<board>/*.h
 *   Meshtastic   the hardware model number in its device metadata, which most
 *                new radios can answer straight out of the box
 *   neither      the USB id, which narrows a few boards and otherwise only
 *                tells the chip family
 *
 * The result is always a suggestion. Firmware built for the wrong board gives
 * the wrong answer, so the page shows it and a person picks it.
 */

import { CompanionClient } from './companion.js';
import { RepeaterClient } from './repeater.js';
import { versionFromReply } from './version.js';

/** MeshCore's own board names (getManufacturerName, v1.19.0) to board list ids. */
const MESHCORE_NAMES = {
  'Elecrow ThinkNode-M1': ['elecrow-thinknode-m1'],
  'Elecrow ThinkNode M2': ['elecrow-thinknode-m2'],
  'Elecrow ThinkNode M3': ['elecrow-thinknode-m3'],
  'Elecrow ThinkNode M5': ['elecrow-thinknode-m5'],
  'Elecrow ThinkNode M6': ['elecrow-thinknode-m6'],
  'Elecrow ThinkNode M7': ['elecrow-thinknode-m7'],
  'GAT562 30S Mesh Kit': ['gat-iot-gat562-30s'],
  'GAT562 Mesh Tracker Pro': ['gat-iot-gat562-tracker'],
  'Heltec Wireless Paper': ['heltec-heltec-wireless-paper'],
  'Heltec T096': ['heltec-mesh-node-t096'],
  'Heltec T1': ['heltec-mesh-node-t1'],
  'Heltec MeshPocket': ['heltec-meshpocket'],
  'Heltec Mesh Solar': ['heltec-meshsolar-meshtower'],
  'Heltec Tower V2': ['heltec-meshtower-v2'],
  'Heltec T114': ['heltec-t114'],
  'Heltec V2': ['heltec-v2'],
  // The WSL3 and Wireless Tracker builds reuse the V3's board code and name.
  'Heltec V3': ['heltec-v3', 'heltec-wsl3', 'heltec-wireless-tracker'],
  'Heltec V4': ['heltec-v4', 'heltec-v4-expansion-kit-touch'],
  'Heltec V4 OLED': ['heltec-v4'],
  'Heltec V4.3 OLED': ['heltec-v4'],
  'Heltec V4 TFT': ['heltec-v4-expansion-kit-touch'],
  'Heltec V4.3 TFT': ['heltec-v4-expansion-kit-touch'],
  'Heltec E213': ['heltec-vision-master-e213'],
  'Heltec E290': ['heltec-vision-master-e290'],
  'Heltec Tracker V2': ['heltec-wireless-tracker-v2'],
  'Ikoka Nano-E22-22dBm (Xiao_nrf52)': ['ikoka-nano'],
  'Ikoka Nano-E22-30dBm (Xiao_nrf52)': ['ikoka-nano'],
  'Ikoka Nano-E22-33dBm (Xiao_nrf52)': ['ikoka-nano'],
  'Ikoka Stick-E22-22dBm (Xiao_nrf52)': ['ikoka-stick'],
  'Ikoka Stick-E22-30dBm (Xiao_nrf52)': ['ikoka-stick'],
  'Ikoka Stick-E22-33dBm (Xiao_nrf52)': ['ikoka-stick'],
  'Keepteen LT1': ['keepteen-lt1'],
  'LILYGO T-LoRa V2.1-1.6': ['lilygo-lora32-v2.1-1.6'],
  // All three share one board class.
  'LilyGo T-Beam': ['lilygo-t-beam-sx1262', 'lilygo-t-beam-1.2-sx1276', 'lilygo-t-beam-supreme-sx1262'],
  'LilyGo T-Beam 1W': ['lilygo-t-beam-1w'],
  'LilyGo T-Deck': ['lilygo-t-deck'],
  'LilyGo T-Echo': ['lilygo-t-echo'],
  'LilyGo T-Echo Card': ['lilygo-t-echo-card'],
  'LilyGo T-Echo Lite': ['lilygo-t-echo-lite'],
  'muzi works R1 Neo': ['muzi-works-r1-neo'],
  'ProMicro DIY': ['promicro-nrf52-faketec'],
  'RAK 4631': ['rak-wisblock-wismesh-rak-4631'],
  'RAK 3112': ['rak-wisblock-3112'],
  'RAK 3401': ['rak-wismesh-1w-booster-3401-13302'],
  'RAK WisMesh Tag': ['rak-wismesh-tag'],
  'Seeed SenseCAP MeshTracker X1': ['seeed-studio-sensecap-meshtracker-x1'],
  'Seeed SenseCap Solar': ['seeed-studio-sensecap-solar-node-p1'],
  'Seeed Tracker T1000-E': ['seeed-studio-sensecap-t1000-e'],
  'Seeed Wio Tracker L1': ['seeed-studio-wio-tracker-l1-pro', 'seeed-studio-wio-tracker-l1-eink'],
  'Xiao C3': ['seeed-studio-xiao-c3'],
  'Seeed Xiao-nrf52': ['seeed-studio-xiao-nrf52-wio'],
  'Xiao S3 WIO': ['seeed-studio-xiao-s3-wio'],
  'Nano G2 Ultra': ['uniteng-nano-g2-ultra'],
  'Station G2': ['uniteng-station-g2'],
  'Station G3 ESP32': ['uniteng-bq-voyage-station-g3'],
};

/** Meshtastic HardwareModel numbers (meshtastic/protobufs mesh.proto) to a name and board list ids. */
const MESHTASTIC_MODELS = {
  3: ['LilyGo LoRa32 V2.1-1.6', ['lilygo-lora32-v2.1-1.6']],
  4: ['LilyGo T-Beam', ['lilygo-t-beam-sx1262', 'lilygo-t-beam-1.2-sx1276']],
  5: ['Heltec V2', ['heltec-v2']],
  7: ['LilyGo T-Echo', ['lilygo-t-echo']],
  9: ['RAK 4631', ['rak-wisblock-wismesh-rak-4631']],
  10: ['Heltec V2.1', ['heltec-v2']],
  12: ['LilyGo T-Beam Supreme', ['lilygo-t-beam-supreme-sx1262']],
  16: ['LilyGo T3-S3', ['lilygo-t3-s3-sx126x', 'lilygo-t3-s3-sx127x']],
  18: ['Nano G2 Ultra', ['uniteng-nano-g2-ultra']],
  31: ['Station G2', ['uniteng-station-g2']],
  43: ['Heltec V3', ['heltec-v3']],
  44: ['Heltec Wireless Stick Lite V3', ['heltec-wsl3']],
  48: ['Heltec Wireless Tracker', ['heltec-wireless-tracker']],
  49: ['Heltec Wireless Paper', ['heltec-heltec-wireless-paper']],
  50: ['LilyGo T-Deck', ['lilygo-t-deck']],
  63: ['ProMicro nRF52', ['promicro-nrf52-faketec']],
  67: ['Heltec Vision Master E213', ['heltec-vision-master-e213']],
  68: ['Heltec Vision Master E290', ['heltec-vision-master-e290']],
  69: ['Heltec T114', ['heltec-t114']],
  71: ['SenseCAP T1000-E', ['seeed-studio-sensecap-t1000-e']],
  81: ['Seeed Xiao S3', ['seeed-studio-xiao-s3-wio']],
  88: ['Seeed Xiao nRF52', ['seeed-studio-xiao-nrf52-wio']],
  89: ['ThinkNode M1', ['elecrow-thinknode-m1']],
  90: ['ThinkNode M2', ['elecrow-thinknode-m2']],
  94: ['Heltec MeshPocket', ['heltec-meshpocket']],
  95: ['SenseCAP Solar Node', ['seeed-studio-sensecap-solar-node-p1']],
  99: ['Wio Tracker L1', ['seeed-studio-wio-tracker-l1-pro']],
  100: ['Wio Tracker L1 E-ink', ['seeed-studio-wio-tracker-l1-eink']],
  101: ['Muzi Works R1 Neo', ['muzi-works-r1-neo']],
  105: ['RAK WisMesh Tag', ['rak-wismesh-tag']],
  106: ['RAK 3312', ['rak-wisblock-3112']],
  107: ['ThinkNode M5', ['elecrow-thinknode-m5']],
  108: ['Heltec MeshSolar', ['heltec-meshsolar-meshtower']],
  109: ['LilyGo T-Echo Lite', ['lilygo-t-echo-lite']],
  110: ['Heltec V4', ['heltec-v4', 'heltec-v4-expansion-kit-touch']],
  113: ['Heltec Wireless Tracker V2', ['heltec-wireless-tracker-v2']],
  115: ['ThinkNode M3', ['elecrow-thinknode-m3']],
  117: ['RAK 3401', ['rak-wismesh-1w-booster-3401-13302']],
  120: ['ThinkNode M6', ['elecrow-thinknode-m6']],
  122: ['LilyGo T-Beam 1W', ['lilygo-t-beam-1w']],
  127: ['Heltec T096', ['heltec-mesh-node-t096']],
  128: ['SenseCAP MeshTracker X1', ['seeed-studio-sensecap-meshtracker-x1']],
  129: ['ThinkNode M7', ['elecrow-thinknode-m7']],
  133: ['Heltec T1', ['heltec-mesh-node-t1']],
  134: ['Station G3', ['uniteng-bq-voyage-station-g3']],
  136: ['LilyGo T-Echo Card', ['lilygo-t-echo-card']],
  139: ['Heltec MeshTower V2', ['heltec-meshtower-v2']],
};

/** USB ids only a few boards use (MeshCore boards/*.json hwids). */
const USB_BOARDS = {
  '2886:1667': ['seeed-studio-wio-tracker-l1-pro', 'seeed-studio-wio-tracker-l1-eink'],
  '2886:1668': ['seeed-studio-wio-tracker-l1-pro', 'seeed-studio-wio-tracker-l1-eink'],
  '2886:0057': ['seeed-studio-sensecap-meshtracker-x1'],
  '2886:0059': ['seeed-studio-sensecap-solar-node-p1'],
  '2886:8044': ['seeed-studio-xiao-nrf52-wio', 'ikoka-nano', 'ikoka-stick'],
  '2886:0044': ['seeed-studio-xiao-nrf52-wio', 'ikoka-nano', 'ikoka-stick'],
};

const squash = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9.]/g, '');
const BY_NAME = new Map(Object.entries(MESHCORE_NAMES).map(([k, v]) => [squash(k), v]));

/** Board ids for a name MeshCore reports. Exact names only: "Heltec V4 R8" is not a V4. */
export function boardsForName(name) {
  return BY_NAME.get(squash(name)) ?? [];
}

export function boardsForMeshtastic(model) {
  const [name, ids] = MESHTASTIC_MODELS[model] ?? [`model number ${model}`, []];
  return { name, ids };
}

export function boardsForUsb(usbId) {
  return USB_BOARDS[usbId] ?? [];
}

/** What a USB id says about the chip: 'nrf52', 'esp32' or ''. */
export function chipForUsb(usbId) {
  if (boardsForUsb(usbId).length || /^239a:/.test(usbId)) return 'nrf52';
  // Espressif's own USB, and the serial adapter chips ESP32 boards use.
  if (/^(303a:|10c4:ea60|1a86:)/.test(usbId)) return 'esp32';
  return '';
}

/** Every id this file can suggest, for checking against the board list. */
export const KNOWN_IDS = [...new Set([
  ...Object.values(MESHCORE_NAMES).flat(),
  ...Object.values(MESHTASTIC_MODELS).flatMap(([, ids]) => ids),
  ...Object.values(USB_BOARDS).flat(),
])];

// --- Meshtastic -----------------------------------------------------------------

/*
 * Meshtastic's USB API: each message is 0x94 0xc3, a big-endian u16 length,
 * then a protobuf. Asking for the config makes the radio describe itself;
 * the only fields read are FromRadio.metadata (13) and, inside it,
 * firmware_version (1) and hw_model (9).
 */
const MT_START1 = 0x94;
const MT_START2 = 0xc3;
const MT_MAX = 512;

const mtFrame = (body) => Uint8Array.from([MT_START1, MT_START2, body.length >> 8, body.length & 0xff, ...body]);

/** A run of START2 wakes a sleeping radio; then ToRadio.want_config_id (3) = 1. */
export function meshtasticHello() {
  return Uint8Array.from([...new Array(32).fill(MT_START2), ...mtFrame([0x18, 0x01])]);
}

/** ToRadio.disconnect (4) = true. */
export const meshtasticGoodbye = () => mtFrame([0x20, 0x01]);

/** The top-level fields of a protobuf message, as [number, value]; stops at anything malformed. */
function* protoFields(bytes) {
  let i = 0;
  const varint = () => {
    let value = 0;
    let scale = 1;
    for (let n = 0; n < 10 && i < bytes.length; n++) {
      const b = bytes[i++];
      value += (b & 0x7f) * scale;
      scale *= 128;
      if (!(b & 0x80)) return value;
    }
    return null;
  };
  while (i < bytes.length) {
    const key = varint();
    if (key === null) return;
    const field = Math.floor(key / 8);
    const wire = key % 8;
    if (wire === 0) {
      const v = varint();
      if (v === null) return;
      yield [field, v];
    } else if (wire === 2) {
      const len = varint();
      if (len === null || i + len > bytes.length) return;
      yield [field, bytes.subarray(i, i + len)];
      i += len;
    } else if (wire === 5) i += 4;
    else if (wire === 1) i += 8;
    else return;
  }
}

/** The device metadata in a stretch of Meshtastic serial output, or null. */
export function parseMeshtastic(bytes) {
  const data = Uint8Array.from(bytes);
  for (let i = 0; i + 4 <= data.length; i++) {
    if (data[i] !== MT_START1 || data[i + 1] !== MT_START2) continue;
    const len = (data[i + 2] << 8) | data[i + 3];
    if (!len || len > MT_MAX || i + 4 + len > data.length) continue;
    for (const [field, value] of protoFields(data.subarray(i + 4, i + 4 + len))) {
      if (field !== 13 || !(value instanceof Uint8Array)) continue;
      const out = { model: 0, version: '' };
      for (const [f, v] of protoFields(value)) {
        if (f === 9 && typeof v === 'number') out.model = v;
        if (f === 1 && v instanceof Uint8Array) out.version = new TextDecoder().decode(v);
      }
      if (out.model) return out;
    }
    i += 3 + len;
  }
  return null;
}

async function askMeshtastic(port, timeout) {
  const got = [];
  port.onBytes = (chunk) => { for (const b of chunk) got.push(b); };
  try {
    await port.write(meshtasticHello());
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 100));
      const found = parseMeshtastic(got);
      if (found) {
        await port.write(meshtasticGoodbye()).catch(() => {});
        return found;
      }
    }
    return null;
  } finally {
    port.onBytes = null;
  }
}

// --- asking ---------------------------------------------------------------------

/**
 * Asks an open MeshPort what it is. Nothing is written to the radio's settings.
 * @returns {Promise<{firmware: 'meshcore'|'meshtastic'|'', name: string, version: string, ids: string[], usbId: string, chip: string}>}
 */
export async function detectBoard(port, { onStatus = () => {}, meshtasticTimeout = 5000 } = {}) {
  const usbId = port.usbId();
  const base = { firmware: '', name: '', version: '', ids: [], usbId, chip: chipForUsb(usbId) };
  await port.settle();

  onStatus('Asking if it runs MeshCore…');
  const companion = new CompanionClient({
    sendPayload: (bytes) => port.sendFrame(bytes),
    takeFrame: () => port.takeFrame(),
    clearFrames: () => port.clearFrames(),
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const d = await companion.deviceQuery({ timeout: 1200 });
      return { ...base, firmware: 'meshcore', name: d.manufacturer, version: d.firmwareVersion, ids: boardsForName(d.manufacturer) };
    } catch { /* not a USB companion, or still starting */ }
  }

  const repeater = new RepeaterClient(port);
  try {
    await repeater.flushLine();
    await repeater.getRole({ timeout: 2000 });
    const name = await repeater.getBoard();
    return { ...base, firmware: 'meshcore', name, version: versionFromReply(await repeater.getVersion()), ids: boardsForName(name) };
  } catch { /* not a repeater or room server */ }

  onStatus('Asking if it runs Meshtastic…');
  const mt = await askMeshtastic(port, meshtasticTimeout).catch(() => null);
  if (mt) return { ...base, firmware: 'meshtastic', version: mt.version, ...boardsForMeshtastic(mt.model) };

  return { ...base, ids: boardsForUsb(usbId) };
}

/** What to tell the person about a detectBoard() result; `names` are the matching boards in the list. */
export function describeDetection(found, names) {
  const fw = found.firmware === 'meshcore' ? 'MeshCore' : 'Meshtastic';
  const running = `${fw}${found.version ? ` ${found.version}` : ''}`;
  if (found.firmware && names.length === 1) {
    return `This looks like a ${names[0]}, running ${running}. Check that against the label on the radio, then pick it:`;
  }
  if (found.firmware && names.length) {
    return `The radio runs ${running} and calls itself "${found.name}". These boards all use that name, so pick the one you have:`;
  }
  if (found.firmware) {
    return found.name
      ? `The radio runs ${running} and calls itself "${found.name}", which doesn't match one board in this list. Check its label and search below.`
      : `The radio runs ${running} but didn't say which board it is. Check its label and search below.`;
  }
  if (names.length) return "It didn't answer, but its USB id is one only these boards use. Pick the one you have:";
  const chip = { nrf52: 'Its USB id points to an nRF52 board. ', esp32: 'Its USB id points to an ESP32 board. ' }[found.chip] ?? '';
  return `${chip}It didn't answer as MeshCore or Meshtastic, so Lasso can't tell which board it is. Bluetooth companions never answer over USB, so if it might be one, ask over Bluetooth. If it's in DFU mode, unplug it, plug it back in and try again. Otherwise check the label and search below.`;
}
