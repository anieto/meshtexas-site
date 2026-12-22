# MeshTexas redesign plan

Updated December 2, 2026. The redesign is deployed at `https://new.meshtexas.org` from `codex/redesign-preview` in the existing Cloudflare Pages project. It includes the shared design, animated homepage map preview, Communities search, Get Started, Observers, Coverage, Community Support, and the header search overlay. Production promotion remains pending; `meshtexas.org` continues to deploy from `main`.

## Purpose

MeshTexas will be a statewide starting point for people who want to understand MeshCore, connect with nearby people, use the network, or help expand it across Texas. It will support established local communities and help people get started where a local group has yet to form.

The site should help a visitor answer these questions quickly.

- What is MeshCore, and what can I use it for?
- Who is nearby, and where can I ask for help?
- Where have radios been heard, and what is happening on the network?
- How do I get my first radio working?
- How can I help with repeaters, hosting, observers, or organizing a group?

## Agreed direction

- Preserve the existing MeshTexas logo and blue/orange identity.
- Use Monaspace Neon, matching the NodeScope app's implementation where practical. Inspect its actual font assets, licensing, weights, and spacing before implementation. Self-host the font, provide a fallback, and check long-form reading on mobile before finalizing typography.
- Build a contemporary, handcrafted visual design with restrained spacing, clear hierarchy, and layouts fitted to each page's purpose.
- Use real installation photos, actual network views, and specific Texas community information. Generated mockups establish structure and direction, while implementation uses original assets and verified content.
- Reduce repeated cards, competing buttons, gradients, decorative circuitry, and generic marketing copy from the image mockups.
- Keep Live Map and Network Analyzer prominent throughout the site.
- Promote observer onboarding as a substantial way communities contribute to MeshTexas.
- Highlight established local groups and offer MeshTexas Discord as a welcoming place to connect, especially where no group is listed. County rooms are planned for Discord.
- Retire Decap CMS and the public Repeater Registry. Maintain guides and directory content in the repository, and continue articles through Ghost.

## Homepage

The homepage combines explanation, visible network activity, local connections, and practical ways to contribute.

1. **Meet MeshTexas.** Briefly explain the volunteer-run Texas MeshCore network. Provide Find your community and Get started actions.
2. **See the network in action.** Give a map preview substantial space near the top, with direct Live Map and Network Analyzer links. A small genuine activity feed is a later enhancement if an appropriate API and update strategy are available. Display freshness and useful quiet, loading, and unavailable states.
3. **How it works.** Show a phone paired with a companion radio, messages traveling through repeaters, and observers reporting activity online. Explain the roles in a compact illustration with a link to the fuller guide.
4. **Find people near you.** Offer regional community links, a browse/search path, and an invitation to MeshTexas Discord. Explain county rooms when they are available.
5. **Help grow the network.** Provide Deploy a repeater, Offer a site, and Connect an observer paths. Include a dedicated observer explanation covering its purpose, equipment, internet requirement, and reporting behavior.
6. **Learn from the community.** Feature useful guides, build reports, and articles. Include Node Check near setup and first-message guidance.

Use genuine observations for network previews. Mark sample content clearly during development. Explain that repeater locations, recently heard nodes, measured coverage, and propagation predictions convey different information. Explain that repeaters extend radio reach and observer reporting makes activity visible online. Radio messaging and observer internet reporting have different dependencies.

## Navigation and destinations

Primary navigation should provide Get Started, Communities, Observers, and Learn. Live Map and Network Analyzer should be easy to reach on desktop and mobile. Search remains accessible throughout. Coverage, Community Support, Articles, About, Contact, and Privacy need clear routes through the relevant menus, pages, and footer. Final labels and mobile arrangement will be tested in the preview.

| Label | Destination or purpose |
| --- | --- |
| Live Map / Watch live traffic | https://analyzer.meshtexas.org/#/live, the preferred and more-used live view |
| Network Analyzer | https://analyzer.meshtexas.org/#/home |
| Terrain & line-of-sight tools | https://livemap.meshtexas.org, linked from deployment planning |
| Coverage | Explanation of observations and coverage, regional map links, and next steps for areas with limited data |
| Communities | Searchable regional directory with group contacts and regional live-map links |
| Observers | What observers do, requirements, supported setup methods, region codes, testing, troubleshooting, and help |
| Community Support | Deployment guidance, site offers, organizing assistance, and planning resources |

## Existing content and features

| Current feature | Redesign treatment |
| --- | --- |
| Community directory | Preserve verified listings and support multiple groups per region. Add useful search and a correction/listing request path. |
| Get Started and Mesh Basics | Preserve and organize the guides into a clear learning path. Keep antennas, repeaters, room servers, glossary, protocol comparison, and privacy guidance discoverable. |
| `/connect` | Preserve its substantial observer instructions, supported setup methods, commands, and region guidance. Maintain existing section anchors or provide compatible destinations. |
| `/join` | Incorporate its community and observer onboarding guidance into the new structure. Preserve the existing URL or redirect it appropriately. |
| Node Check | Preserve lookup by node name, key, or shared contact link, observer results, live advert testing, help, and shareable URLs. Respect observer visibility limits in explanations. |
| Host a Node | Preserve residential/commercial information and the inquiry path. Clarify the geography and availability of specific hosting programs. |
| Ghost articles | Preserve articles, contributor instructions, tags/regions, feeds, images, and existing member features. Test integration with the redesigned shared header and styles. |
| Search | Preserve Pagefind search across static content and Ghost articles. Make indexing failures observable. |
| About, Contact, Privacy | Preserve project identity, commitments, contact options, and accurate data practices. |
| Private host administration | Preserve host records, equipment details, photos, authentication, and associated workflows. |
| Decap CMS | Retire CMS entry points/configuration and its dedicated OAuth integration after checking for dependencies. Content editing moves to repository changes. |
| Public Repeater Registry | Retire public listings, submissions, edits, and deletion-request workflows. Decide the old URL's destination and data retention separately. |

The private host records currently share the registry's D1 database and can reference repeater rows. Review and migrate these dependencies before removing registry schema or APIs. Retiring the registry must preserve useful private installation records and images.

## Community directory and Discord

Store directory information as structured content so the homepage, directory, and regional pages reuse the same records. Capture group name, region, area served, description, public contact links, network links, and last-reviewed date.

Support regions with multiple groups, existing activity without a listed group, and people seeking their first nearby contact. Retain local groups' own identities and communication spaces. Offer MeshTexas Discord for statewide discussion and county connections.

Explain county-based community organization alongside observer/analyzer region codes. County rooms and radio/network regions may cover different areas. Establish a review owner and a simple process for listing submissions, outdated invitations, and corrections.

## Support and observer onboarding

Community Support should offer these practical paths.

| Path | Information and follow-through |
| --- | --- |
| Request deployment help | Collect town/region, coverage goal, existing equipment, possible sites, contact information, and the assistance sought. Route to an identified volunteer or team. |
| Offer a repeater site | Collect general location, height/access and power options, and private contact details. Follow with a site assessment. |
| Start a local group | Provide organizing resources, introductions, Discord connections, and an opportunity to list the group. |
| Connect an observer | Reuse current setup instructions, explain regional configuration, verify successful reporting, and provide troubleshooting. |

Start support intake with an email-backed workflow if that meets the team's needs. Define who receives requests, how they are followed up, and what assistance is available before presenting these as working services. A tracking dashboard can follow if volume warrants it.

Clearly label San Antonio-specific Keep Texas Connected / San Antonio Radio Club installation, pricing, and subsidy details. Verify any statewide claims before publishing. Avoid response-time or installation promises the volunteer team has yet to establish.

## Content and design standards

- Explain radio roles, observer internet reporting, terrain, and local settings in plain language.
- Correct overly broad encryption claims. Explain public and hashtag channels, private channels, and direct messages accurately.
- Align privacy disclosures with form collection, public directory information, observer data, and retention practices.
- Use the original logo asset directly in implementation. Optimize real images and provide descriptive alternative text.
- Give guides readable line lengths, clear headings, code blocks, and useful next steps. Make technical instructions easy to copy where appropriate.
- Preserve light/dark theme behavior and test blue/orange contrast in both themes.
- Provide keyboard operation, visible focus, labeled inputs, usable error/success feedback, reduced-motion behavior, and layouts that work with enlarged text.
- Keep mobile navigation compact while retaining prominent access to the preferred live map.
- Keep initial page loading lightweight. Evaluate map/activity embedding for performance and mobile usefulness before adding it.

## Preview at new.meshtexas.org

The public design preview is live at `https://new.meshtexas.org`. A proxied CNAME points to `codex-redesign-preview.meshtexas-site.pages.dev` in the existing `meshtexas-site` Pages project. Pushing `codex/redesign-preview` redeploys this preview; production remains on `main`. Do not merge the redesign into `main` until production promotion is explicitly approved.

Configured preview safeguards:

- The preview notice and feedback path identify the test site.
- The `new.meshtexas.org preview admin` Cloudflare Access application covers `new.meshtexas.org/admin*` and `/api/admin*`. General reviewers can view the public site; private admin workflows require Access.
- `wrangler.jsonc` retains the production Access audience at top level. `env.preview.vars.ACCESS_AUD` uses the separate preview application's audience. Preserve both on future merges.
- Preview D1 binding `REPEATERS_DB` uses `meshtexas-repeaters-preview` (migrated and empty). Preview R2 binding `HOST_ASSETS_BUCKET` uses `meshtexas-host-assets-preview`. Preview deployments must never bind production storage.
- Middleware treats hosts other than `meshtexas.org`, `www.meshtexas.org`, and `meshtexas.net` as previews. It adds `X-Robots-Tag: noindex, nofollow` and rejects API write methods with HTTP 409. Keep these safeguards for the custom preview hostname and Pages aliases.
- The Access JWT vulnerability is resolved. Verification pins the issuer to `https://meshtexas.cloudflareaccess.com`, requires RS256, a numeric unexpired `exp`, and a matching configured `ACCESS_AUD`. If the audience is unset, authentication fails closed. Signing keys are fetched only from the pinned team host, never from a token-supplied issuer. Production has the same fix in `c1cd1bc`; retain this behavior.

Before production promotion, verify form/email delivery and Turnstile validation, authorized admin workflows, Ghost-generated links and member behavior, search indexing, redirects, and host-specific metadata on the hosted preview. Document the production promotion and rollback procedure and identify the exact approved deployment. Preview writes remain disabled during design review.

References used during planning are [Cloudflare custom branch domains](https://developers.cloudflare.com/pages/how-to/custom-branch-aliases/), [preview deployment behavior](https://developers.cloudflare.com/pages/configuration/preview-deployments/), [Pages bindings](https://developers.cloudflare.com/pages/functions/bindings/), and [Turnstile hostname management](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/).

## Integration work to include

- Keep the existing Astro/content architecture where it supports the redesign.
- Test Ghost's layout markers and CSS against the new header/footer, including outage fallback behavior.
- Check analyzer-backed Node Check and regional deep links through their normal entry points.
- The Access JWT finding is resolved: retain pinned issuer/key retrieval, RS256, required expiry, and mandatory audience validation. Verify authorized admin workflows against the separate preview Access application without weakening these checks.
- Handle malformed form bodies and partial failures with useful errors. Preserve existing data and avoid duplicate or inconsistent updates on retries.
- Inventory legacy URLs and section anchors, then implement deliberate redirects for changed paths.
- Verify registry retirement dependencies and remove Decap-specific credentials/configuration only after confirming their use.
- Verify build behavior for Ghost outages and incomplete search indexing.

## Delivery sequence

1. Resolve support ownership, Discord entry points, regional hosting scope, and preview access. Inspect NodeScope's Monaspace Neon implementation.
2. Prepare a dedicated redesign branch and shared typography, colors, navigation, footer, and responsive layouts.
3. Implement the homepage, Communities, observer onboarding, and Community Support using existing verified content.
4. Apply the design to guides, Node Check, hosting, articles, search, and supporting pages. Complete Decap and registry retirement with dependency handling.
5. Branch preview, custom hostname, preview Access application, and separate storage are configured. Complete hosted integration checks before production promotion.
6. Collect feedback from newcomers and community organizers, refine the site, and prepare the production rollout and rollback.

An initial clickable prototype is approximately 1–2 developer days. A shareable integrated pilot is approximately 5–8 developer days, depending on support intake, typography/content changes, and integration findings. A custom homepage activity feed or request-tracking system adds work. These are effort estimates rather than calendar commitments.

## Acceptance checks

- A newcomer can understand the basic radio model and find setup guidance quickly.
- A visitor can find a local group, handle multiple groups, or reach MeshTexas Discord when none is listed.
- Live Map opens the analyzer's preferred live view. Network Analyzer opens its dashboard. Planning tools have an understandable label.
- An observer operator can follow the supported instructions, select the appropriate region, and verify reporting.
- Community organizers can find deployment help, offer a site, or request organizing assistance, with a confirmed destination for each request.
- Node Check supports existing inputs, live tests, shareable URLs, and informative empty/error states.
- Guides, Ghost articles, search, feeds, images, contributor instructions, and existing bookmarks remain usable.
- Forms handle success, invalid input, failed verification, upstream errors, and retries coherently.
- Private host records and photos remain protected and usable with test data in the preview.
- Mobile layouts, keyboard navigation, contrast, enlarged text, light/dark themes, and reduced motion are checked.
- Preview pages and Function responses carry the intended indexing behavior, and metadata/redirects use the intended host.
- Feedback has been collected from at least a newcomer and a community organizer before production promotion.

## Decisions still needed

- Who receives and follows up on deployment, site-offer, and organizing requests, and what support is available statewide?
- The existing invitation `https://discord.gg/MCEbb56CPa` was confirmed for the preview. How will county-room discovery work when those rooms are created?
- What should visitors see at the retired registry URL, and what registry data should be retained for private records?

## Design references

Use the approachable explanation and contribution paths of [Comchan](https://comchan.net/) and the regional directory and operator guidance of [New England Mesh](https://newenglandme.sh/) as guidance. Earlier references include NodakMesh, CascadiaMesh, Eastern US MeshCore, and Mesh101. Preserve MeshTexas's identity and verify technical claims for the Texas network.

The implementation uses the existing email contact for deployment and organizing questions. The homepage uses a dated recording of real Analyzer packet activity as an animated WebP, with a still-image option for reduced motion. The header search overlay uses the shared Pagefind index and supports Command-K / Control-K. Private host data/schema is retained while public registry APIs and Decap are retired. The hosted preview, separate storage, Access protection, write blocking, and noindex responses are configured as described above.

## Live-site parity review — December 2, 2026

Compared the public production pages and `origin/main` with the redesign. All existing page/content source files remain, including the seven Learn guides, detailed observer setup, regional onboarding, commercial/residential hosting information, About, Contribute, Privacy, and Search. Community data matches production: 13 regional groups and three statewide groups, with their descriptions and contact links preserved.

Verified the local Pages preview serves both published Ghost articles, the announcement tag, and RSS; all seven Learn routes; residential hosting; and Node Check deep links. Checked static internal destinations and section anchors with no missing targets found. Node Check APIs, private host APIs, Ghost theme/member functionality, and the pinned Access verifier remain in the implementation; this review did not submit production forms, exercise authenticated private records, or send test messages.

Intentional omissions are Decap, the public Repeater Registry and its request workflows, and the old CT-only MeshMapper homepage link. The CT link is not being restored because a single regional external map does not match the statewide homepage focus. The two MeshTexas maps remain available with distinct Live Map and Map & Planning roles. Registry URLs retain retirement guidance, and legacy registry APIs return HTTP 410.

The remaining launch checks are real form/email delivery and Turnstile behavior, authenticated admin workflows with the correct production bindings, and Ghost sign-in/comment behavior. Preview write blocking and isolated storage remain required during review.

## Statewide Live Map entry — December 3, 2026

Revised after review: use the Analyzer's actual **All** region selection and its existing Texas-specific `fitBounds` behavior, rather than an explicit region list and fixed zoom. The first website-only approach was too wide and bypassed that framing, and was not pushed.

Analyzer change is being prepared on `codex/statewide-all-region`, based on `origin/meshtexas-production`, in the isolated CoreScope worktree. An explicit `#/live?region=all` must clear stored selection before initial requests and on SPA navigation. After region configuration and coordinate initialization settle, the existing `recenterMapToRegion(null)` frames Texas. Existing explicit viewport URLs retain precedence; normal URLs retain saved preferences. No new map bounds/configuration values are introduced.

Website links are prepared locally to use `site.liveMap` with `?region=all`. Community links use the separate `regionalLiveMap(code)` helper so they remain region-specific. Hardcoded general links in Privacy, Join, and the relevant Learn guides were also updated.

Deployment order: test/review and deploy the Analyzer change first, verify the supported All URL on the hosted Analyzer, then push the website changes to the preview branch. Do not publish website links to an unsupported All parameter. This removes the need to maintain a list of all Texas region codes in the website.

## Reviewer feedback preview and rollback — December 3, 2026

Baseline before this review: `27535f9` on `codex/redesign-preview`. Production is unchanged. The following changes are saved as independent commits, currently local only:

| Commit | Preview change | Independent rollback |
| --- | --- | --- |
| `d7ccdb7` | System proportional font for reading text; Monaspace Neon retained for headings/navigation and technical identity | Revert this commit to restore the previous typography. The experiment is isolated in `typography-preview.css` and its Layout import. |
| `74b68d5` | More separation before the desktop theme switch; decorative chat marks on Discord links; menu explains Discord; official company name in footer | Revert this commit to restore the previous header/footer presentation. |
| `8dbbb94` | Recorded status beside homepage map heading, with current activity link | Revert this commit to restore the previous map wording. |
| `8d0271a` | MeshPeaks link and brief planning context on Coverage | Revert this commit to remove this resource. |
| `dc3a73b` | Include the four existing regions without groups in directory search, accept the reported Corpus Christi spelling, and offer statewide Discord when no group matches | Revert this commit to restore the old directory filtering. |
| `462f32d` | Complete-word matching in overlay and full-page search; retain user-entered quoted phrases | Revert this commit to restore Pagefind's broader default matching. |

Use `git revert <commit>` on the preview branch for individual changes; do not reset or force-push shared history. Reverting all six restores the baseline presentation/behavior while retaining this planning record. Preview changes are reviewed locally first; a push to this branch redeploys only `new.meshtexas.org`.

Validation: preview build passed including two Ghost articles. Browser checks verified a MeshPeaks query returns the Coverage resource, an unknown compound returns no results, and both overlay and full-page search behave consistently. Directory checks verified the reported `corpse christi` query returns Corpus Christi/CRP without claiming a listed local group, and an unknown county shows Discord guidance. Homepage reviewed in light/dark and at 390px width; mobile menu opened successfully and there was no homepage horizontal overflow. These are responsive browser checks, not physical-device testing; a separate Safari pass remains due.

Remaining feedback work:

- Logo: only a flattened existing logo was found. Obtain/locate the original transparent/vector Texas outline and wordmark before replacing it. Preserve the existing artwork for rollback.
- Geographic search: all names already present in listing areas/descriptions remain searchable, and the four previously unlisted regions now participate. A complete town/county-to-group index still requires verified service-area data. Do not imply radio coverage or group membership from geographic proximity alone.
- Map: actual All-region links are prepared locally; deploy the coordinated Analyzer support before the website links. See the statewide entry section above.
- Realtime homepage embedding: no new feed or iframe was added; the existing recording is explicitly labeled. Evaluate performance and fallback behavior before a separate live-embed experiment.

Reference checks: MeshCore's own company announcement uses “MeshCore Technologies Limited” (`https://blog.meshcore.io/2026/07/04/help-us-save-meshcore`). MeshPeaks identifies itself as an RF planning tool for LoRa, MeshCore, and Meshtastic (`https://meshpeaks.com/`). New explanatory wording is written for MeshTexas rather than copied from these resources.

### Logo direction preference — December 3, 2026

The user likes the packet-in-transit concept saved as `public/images/meshtexas-logo-packet-route-preview.png`: Texas outline, a simple three-node route, and one orange packet in transit. Preserve this as a preferred option. The prior dense meshes, surrounding circular mesh, inner circular mesh, city network, and five-node network were not preferred. Do not replace the current site logo without reviewing the chosen concept in context.

Explore an original node-and-link Texas silhouette inspired by the general approach of NTXMesh (`https://ntxmesh.com/`), without copying its specific artwork. Keep the MeshTexas blue/orange identity and consider incorporating the preferred packet-route motif. Provide light and dark versions: navy structure/text on light backgrounds, pale blue/near-white structure/text on dark backgrounds, with orange accents retained. Transparent backgrounds, small-size legibility, and a simplified icon-only treatment matter for header/mobile use. The packet-route option must also receive a dark-friendly treatment if selected; navy artwork alone is unsuitable on the current dark background.

Logo clarification: the NTXMesh-inspired exploration should fill the Texas interior with connected nodes while retaining a continuous state outline—not construct only the perimeter from nodes. Latest exploration: `public/images/meshtexas-logo-filled-node-preview.png`. Packet-route concept remains separately preserved as a preferred alternative. Theme-specific colors still need finishing after selection.

Further logo clarification: use an opaque filled Texas silhouette beneath scattered dots and short mesh links, rather than an empty outline with a connected wireframe. Reference screenshot demonstrates the solid state fill plus overlay pattern. Current original blue/orange exploration: `public/images/meshtexas-logo-solid-state-mesh-preview.png`. Preserve packet-route alternative. No site logo replacement yet.

### Provisional new logo selected — December 3, 2026

User selected the solid navy Texas silhouette with scattered blue/orange dots and several longer, lightly branched chains as the conditional new logo (`public/images/meshtexas-logo-long-chains-orange-preview.png`). The animated treatment in `public/previews/logo-packet.html` is also preferred: a single orange packet cycles among three existing chains, with no pause button and a static reduced-motion state. Light mode uses navy TEXAS lettering; dark mode uses pale TEXAS lettering while preserving the navy-filled state, blue edge, and orange accents. Both treatments were reviewed in the browser preview. This supersedes earlier logo explorations as the provisional primary direction; preserve the packet-route alternative and original logo. Main-site header replacement and production promotion are not yet performed.

Create a companion stacked lockup with MESH above TEXAS to the right of the same state emblem. Match the selected emblem and retain theme-aware lettering. Review the stacked version before deciding which layout to use at each breakpoint.

### Three selected logo layouts — December 3, 2026

User confirmed these three new logos. Canonical copies and details are saved in `public/brand/meshtexas/README.md`:

1. Primary horizontal: `public/brand/meshtexas/meshtexas-primary-horizontal.png` — first selected new logo, state left / wordmark right, with the preferred alternating-packet animation and light/dark treatment demonstrated in `/previews/logo-packet`.
2. Inline alternate: `public/brand/meshtexas/meshtexas-inline-alternate.svg` — latest corrected layout in `/previews/logo-knockout`, preserving the approved emblem geometry and applying a consistent transparent mask. Uses the adjacent primary PNG as a linked source.
3. Square logo: `public/brand/meshtexas/meshtexas-square.png` — last stacked foreground-emblem version with negative-space clearance, from `meshtexas-logo-emblem-front-stacked-gap-preview.png`. Square-format design; original transparent canvas retained without distortion.

These are the selected family, superseding intervening layout experiments. Legacy website logo is preserved. Site header replacement, finalized dark variants for square/inline, production asset cleanup, and publication remain separate steps.

Logo PNG packaging: all three canonical logos now have PNG deliverables, including `public/brand/meshtexas/meshtexas-inline-alternate.png`. Verified all three have alpha channels, are non-opaque, and have fully transparent corner pixels. Primary/square backgrounds were already transparent; no background removal was needed. Keep intentional opaque navy state fill. SVG retained only as the alternate layout source.

All three selected logos now have explicit `-light.png` and `-dark.png` versions in `public/brand/meshtexas/`. Dark versions change TEXAS to pale lettering while preserving the emblem and orange accents. Exported from existing artwork/masks to avoid generative shape drift. Verified PNG alpha transparency and visually inspected each dark variant. Unsuffixed PNGs remain light-mode copies. No site header replacement or push performed.

Four-logo comparison page: `/previews/logo-review` includes primary, square/stacked, original inline (Alternative 1), and centered Lone Star inline (Alternative 2), each with downloadable light/dark PNGs. Controls toggle all animations and the theme. The two inline alternatives are adjacent (same desktop row, consecutive on mobile) for direct comparison. Main site logo remains unchanged.

## Geographic community search — December 3, 2026

Implemented locally: Census-based lookup for 1,863 Texas places and all 254 counties; clearer aliases and word-start listing matches; place choices for partial or ambiguous queries; separate nearby-group suggestions with approximate distances and a 100-mile limit. Existing contacts, map-region matches, and Discord fallback are preserved. No geographic association is treated as a confirmed service area or coverage claim.

The geographic index is bundled locally, loaded on search focus, and needs no external geocoder, API key, or device location. Source hashes and a reproducible importer are included. See `docs/COMMUNITY_SEARCH.md` for source details, anchor choices, validation, update steps, and remaining group-confirmation work. Tests and browser checks pass; this work is not pushed. The independent All-region website link change still awaits Analyzer deployment.


### Saved brand and preview archive

Brand assets, emblem experiments, logo preview pages, and the existing merchandise preview are retained on main for direct-link review. These historical notes do not change the selected production header logo. Every static HTML page under `public/previews/` uses `noindex, nofollow`; the Astro merchandise preview uses the same directive. The search index excludes the entire `previews/` directory. Public site navigation and content do not link to preview routes. Local `output/` exports remain outside Git.
