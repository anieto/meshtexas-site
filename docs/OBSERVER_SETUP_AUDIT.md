# Observer setup audit — December 4, 2026

Reviewed `/connect/#observer` against the current upstream documentation and source. No observer hardware was reconfigured and no MQTT credentials were used.

## Confirmed corrections

- Stable agessaman Observer firmware now documents `mqttN.iata`; the rolling stable release notes explicitly include per-slot region overrides. Removed the stale beta requirement while retaining an installed-build check and update guidance.
- Firmware preset source uses `wss://mqtt.meshtexas.org:443/mqtt`. The custom firmware example now includes that endpoint. The normal `meshtexas` preset remains preferred.
- Fresh firmware uses Let’s Mesh in slots 1 and 2. Configurable slot count is not active TLS capacity: non-PSRAM hardware normally allows at most two secure slots, and classic ESP32 without PSRAM may allow one. Examples use mqtt3 with instructions to select an appropriate free/replacement slot.
- Firmware status formatter marks connected slots `(ok)`, not `mqtt1: connected`. Added link and per-slot diagnostics.
- meshcoretomqtt’s standard Linux installer uses the `mctomqtt` systemd unit. Preserved its documented per-broker `[broker.topics] iata` layout. Its current broker client uses WebSocket `/`; no unsupported path key was added.
- meshcore-packet-capture is for companion radios. Managed installs load `/etc/meshcore-packet-capture/config.d/*.toml`; `presets/` is a source of templates, not automatic runtime discovery. Preserved top-level per-broker `iata`, as supported by its config loader. Added `/mqtt` and keepalive 55 to match its bundled MeshTexas preset. Explained alternate config trees and environment precedence.
- Clarified remote admin via a companion radio, backup before erasure, board compatibility, and existing-install prerequisites. Removed the ready-to-copy example RF frequency/power so it is not mistaken for a statewide setting.
- Consolidated the 19 region codes into one shared list. Their area labels describe reporting areas, not guaranteed radio coverage.
- Verification checks the observer’s own reporting, rather than assuming a node appearing on the map proves successful onboarding.

## Sources

- https://github.com/agessaman/MeshCore/blob/observer-firmware/MQTT_IMPLEMENTATION.md
- https://github.com/agessaman/MeshCore/releases/tag/observer-mqtt-latest
- https://github.com/agessaman/MeshCore/blob/observer-firmware/src/helpers/MQTTPresets.h
- https://github.com/agessaman/MeshCore/blob/observer-firmware/src/helpers/bridges/MQTTBridge.cpp
- https://github.com/Cisien/meshcoretomqtt#readme
- https://github.com/Cisien/meshcoretomqtt/blob/main/bridge/broker_client.py
- https://github.com/agessaman/meshcore-packet-capture#readme
- https://github.com/agessaman/meshcore-packet-capture/blob/main/presets/meshtexas.toml
- https://github.com/agessaman/meshcore-packet-capture/blob/main/src/meshcore_packet_capture/config_loader.py

## Validation and limits

Preview build passed. Parsed all four complete broker snippets with Python tomllib; verified expected hostname, port, JWT audience and TLS settings. Browser checks covered the three method tabs and a 390px layout without horizontal overflow. Checked one shared region list and retained the recently added HOU reporting towns. Hardware flashing, OTA, radio reception, actual MQTT publishing, and each possible custom service installation were not exercised. Those still need an operator/device smoke test; documentation/source verification is not end-to-end hardware validation.
