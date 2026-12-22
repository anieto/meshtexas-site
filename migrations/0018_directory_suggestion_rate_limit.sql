-- Rate limiting for public directory suggestions. client_hash is SHA-256 of the
-- visitor's IP and the UTC date, never the IP itself. It is cleared when the
-- suggestion is resolved and after one day regardless.
ALTER TABLE directory_suggestions ADD COLUMN client_hash TEXT;
CREATE INDEX idx_directory_suggestions_client ON directory_suggestions(client_hash, created_at);
