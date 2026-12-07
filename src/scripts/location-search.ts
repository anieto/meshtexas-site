import {createGeography, findLocations, locationLabel, communityLocationHref, geographicQuery} from '../lib/community-search.mjs';
let geography: Promise<ReturnType<typeof createGeography>> | undefined;
function loadGeography() {
  if (!geography) geography = import('../data/texas-geography.json')
    .then(data => createGeography(data.default.records))
    .catch(error => { geography = undefined; throw error; });
  return geography;
}
for (const panel of document.querySelectorAll<HTMLElement>('[data-location-search]')) {
  const container = document.querySelector(panel.dataset.searchTarget!);
  if (!container) continue;
  const links = panel.querySelector<HTMLElement>('[data-location-links]')!;
  const status = panel.querySelector<HTMLElement>('[data-location-status]')!;
  let revision = 0;
  let timer: ReturnType<typeof setTimeout>;
  container.addEventListener('input', event => {
    if (!(event.target instanceof HTMLInputElement)) return;
    const query = geographicQuery(event.target.value.replace(/"/g, ''));
    const request = ++revision;
    clearTimeout(timer);
    links.replaceChildren(); panel.hidden = true;
    if (query.length < 3) return;
    timer = setTimeout(async () => {
      try {
        const index = await loadGeography();
        if (request !== revision) return;
        const found = findLocations(query, index);
        const locations = found.exact.length ? found.exact : found.suggestions;
        if (!locations.length) return;
        for (const location of locations) {
          const link = document.createElement('a');
          link.className = 'btn btn-secondary btn-small';
          link.href = communityLocationHref(location);
          link.textContent = locationLabel(location, index);
          links.append(link);
        }
        status.textContent = `${locations.length} matching Texas location${locations.length === 1 ? '' : 's'}`;
        // Keep locations near the input, ahead of the ordinary page results.
        container.querySelector('.pagefind-ui__drawer')?.before(panel);
        panel.hidden = false;
      } catch {
        if (request !== revision) return;
        status.textContent = 'Location lookup is unavailable. Browse the community directory instead.';
        const link = document.createElement('a'); link.href = '/communities/'; link.textContent = 'Find your community'; links.append(link); panel.hidden = false;
      }
    }, 150);
  });
  // Pagefind's Clear button may update its input without emitting input.
  container.addEventListener('click', event => {
    if ((event.target as Element).closest('.pagefind-ui__search-clear')) {
      revision++; clearTimeout(timer); links.replaceChildren(); panel.hidden = true;
    }
  });
}
