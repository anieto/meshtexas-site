-- Houston channels, from Wayne (Houston) and checked against the analyzer's
-- HOU traffic on 12-22. #weather and #bot are already listed statewide.
-- No Houston rooms yet: owners can suggest theirs, with a password only if
-- they agree to publish it.
INSERT INTO directory_entries (kind, name, region, description, sort_order, created_by) VALUES
  ('channel', '#houston', 'HOU', 'Local chat for the Houston area.', 10, 'seed'),
  ('channel', '#alerts', 'HOU', 'Safety alerts posted by bots around Houston.', 20, 'seed'),
  ('channel', '#hamradio', 'HOU', 'Amateur radio chat.', 30, 'seed');
