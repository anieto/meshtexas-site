-- The public Repeater Registry was retired in the Dec 2026 redesign (8c4b382).
-- Remove what people submitted to it. The request tables go entirely.
-- `repeaters` is emptied but kept: host_assets.repeater_id still references it
-- (no host record uses the link), and rebuilding host_assets isn't worth the risk.
DROP TABLE IF EXISTS edit_requests;
DROP TABLE IF EXISTS deletion_requests;
DELETE FROM repeaters;
DELETE FROM sqlite_sequence WHERE name IN ('repeaters', 'edit_requests', 'deletion_requests');
