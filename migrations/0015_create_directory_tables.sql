-- Channel & room directory used by /channels, /settings and Lasso.
-- Region codes are checked in code against src/data/observer-regions.mjs
-- ("TX" = statewide), not with a CHECK constraint, so adding a region never
-- needs a table rebuild.

CREATE TABLE directory_entries (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  kind             TEXT NOT NULL CHECK (kind IN ('channel', 'room')),
  name             TEXT NOT NULL,            -- channel: '#name' in lowercase; room: display name
  region           TEXT NOT NULL,            -- IATA code, or 'TX' for statewide
  description      TEXT NOT NULL DEFAULT '',
  public_key       TEXT,                     -- room only: 64 hex characters
  guest_password   TEXT,                     -- room only: published with the owner's OK; NULL = open room
  status           TEXT NOT NULL DEFAULT 'listed' CHECK (status IN ('listed', 'hidden')),
  sort_order       INTEGER NOT NULL DEFAULT 0,
  last_active_at   TEXT,                     -- last channel message / room advert the analyzer saw
  last_checked_at  TEXT,
  created_by       TEXT NOT NULL,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by       TEXT,
  updated_at       TEXT,
  CHECK (kind = 'room' OR (public_key IS NULL AND guest_password IS NULL)),
  CHECK (kind = 'channel' OR public_key IS NOT NULL)
);

-- Each channel and each room (by public key) is listed at most once.
CREATE UNIQUE INDEX idx_directory_channel_name ON directory_entries(name) WHERE kind = 'channel';
CREATE UNIQUE INDEX idx_directory_room_key ON directory_entries(public_key) WHERE kind = 'room';
CREATE INDEX idx_directory_region ON directory_entries(region, status);

-- Public suggestions: additions, edits and removals, reviewed in /admin/directory.
CREATE TABLE directory_suggestions (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  action            TEXT NOT NULL CHECK (action IN ('add', 'edit', 'remove')),
  kind              TEXT NOT NULL CHECK (kind IN ('channel', 'room')),
  entry_id          INTEGER REFERENCES directory_entries(id) ON DELETE SET NULL,  -- edit/remove target
  name              TEXT NOT NULL DEFAULT '',
  region            TEXT NOT NULL DEFAULT '',
  description       TEXT NOT NULL DEFAULT '',
  guest_password    TEXT,
  password_consent  INTEGER NOT NULL DEFAULT 0,  -- "I run this room or the owner agreed"
  note              TEXT NOT NULL DEFAULT '',
  submitter_email   TEXT,                        -- cleared when the suggestion is resolved
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  resolved_by       TEXT,
  resolved_at       TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_directory_suggestions_status ON directory_suggestions(status, created_at);
