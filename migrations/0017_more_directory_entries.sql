-- Bot and weather channels, and SA Mesh RS listed with the guest password its
-- owner (MeshTexas) chose to publish.
INSERT INTO directory_entries (kind, name, region, description, sort_order, created_by) VALUES
  ('channel', '#bot', 'TX',
   'Bot commands from anywhere in Texas: try !ping, !path or !help and a nearby bot answers.', 20, 'seed'),
  ('channel', '#weather', 'TX',
   'Weather reports and National Weather Service alerts from bots around the state.', 30, 'seed'),
  ('channel', '#jokes', 'SAT',
   'Ask MeshTexasBot for a joke with !joke.', 40, 'seed');

UPDATE directory_entries
   SET status = 'listed', guest_password = 'hello', updated_by = 'seed',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE kind = 'room' AND public_key = '4d936a062daf3b0b115ca205791cae78287bed46d084f5dcaf4093f153cbc7aa';
