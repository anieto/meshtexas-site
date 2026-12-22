-- Starting directory: the channels already published in known-channels.json,
-- plus SA Mesh RS. The room stays hidden until its guest-password listing is
-- decided (open, or a password the owner agrees to publish).

INSERT INTO directory_entries (kind, name, region, description, sort_order, created_by) VALUES
  ('channel', '#meshtexas', 'TX',
   'Statewide MeshTexas chat: network news, questions and meeting other Texas mesh users', 10, 'seed'),
  ('channel', '#satmesh', 'SAT',
   'San Antonio region chat covering the city and surrounding towns, the same area as the SAT region here', 10, 'seed'),
  ('channel', '#sanantonio', 'SAT',
   'San Antonio city chat for local mesh users', 20, 'seed'),
  ('channel', '#sabot', 'SAT',
   'San Antonio bot channel: try commands like !ping or !help here to get useful information back.', 30, 'seed');

INSERT INTO directory_entries (kind, name, region, description, public_key, status, sort_order, created_by) VALUES
  ('room', 'SA Mesh RS', 'SAT',
   'San Antonio room server: a shared message board that keeps posts for people who were offline.',
   '4d936a062daf3b0b115ca205791cae78287bed46d084f5dcaf4093f153cbc7aa', 'hidden', 10, 'seed');
