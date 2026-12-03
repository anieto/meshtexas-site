# MeshTexas redesign plan

Updated December 2, 2026. Implementation is in progress on `codex/redesign-preview`. A local working preview includes the shared design, homepage, Communities search, Get Started, Observers, Coverage, and Community Support. Hosting at the new subdomain and production promotion are pending.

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

Recommended arrangement is a dedicated redesign branch in the existing Cloudflare Pages project, with `new.meshtexas.org` attached to that branch's preview alias. `preview.meshtexas.org` is an acceptable alternative. The hostname has yet to be configured or verified.

Cloudflare supports a custom domain for a branch through a proxied CNAME targeting the actual branch alias after its first successful deployment. Confirm the Pages project, branch deployment settings, DNS, and certificate status in the account before configuring it.

Preview setup must cover the following items.

- Add a small preview notice and a feedback path.
- Explicitly configure preview database/storage bindings and email handling. Identify test submissions and use test records for private workflows.
- Verify Turnstile hostname authorization and server-side validation.
- Configure and verify authentication/access for the preview hostname and private APIs. Decide whether general reviewers need an invitation.
- Set search-engine exclusion and verify actual responses for static pages and Pages Functions. The current article proxy removes upstream `X-Robots-Tag`, so article responses need explicit checking.
- Check Ghost-generated links, redirects, cookies/member behavior, feeds, and canonical URLs on the preview host.
- Verify search indexing and host-specific metadata. Avoid publishing preview-only URLs into production navigation or content.
- Keep an identifiable deployment for review and document the production promotion and rollback procedure before launch.

References used during planning are [Cloudflare custom branch domains](https://developers.cloudflare.com/pages/how-to/custom-branch-aliases/), [preview deployment behavior](https://developers.cloudflare.com/pages/configuration/preview-deployments/), [Pages bindings](https://developers.cloudflare.com/pages/functions/bindings/), and [Turnstile hostname management](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/).

## Integration work to include

- Keep the existing Astro/content architecture where it supports the redesign.
- Test Ghost's layout markers and CSS against the new header/footer, including outage fallback behavior.
- Check analyzer-backed Node Check and regional deep links through their normal entry points.
- Review the existing Access JWT verification finding before exposing private preview workflows. Validate expected issuer, audience, and expiry with the actual Access configuration.
- Handle malformed form bodies and partial failures with useful errors. Preserve existing data and avoid duplicate or inconsistent updates on retries.
- Inventory legacy URLs and section anchors, then implement deliberate redirects for changed paths.
- Verify registry retirement dependencies and remove Decap-specific credentials/configuration only after confirming their use.
- Verify build behavior for Ghost outages and incomplete search indexing.

## Delivery sequence

1. Resolve support ownership, Discord entry points, regional hosting scope, and preview access. Inspect NodeScope's Monaspace Neon implementation.
2. Prepare a dedicated redesign branch and shared typography, colors, navigation, footer, and responsive layouts.
3. Implement the homepage, Communities, observer onboarding, and Community Support using existing verified content.
4. Apply the design to guides, Node Check, hosting, articles, search, and supporting pages. Complete Decap and registry retirement with dependency handling.
5. Configure the branch preview and custom hostname. Verify forms, admin access, Ghost, search, deep links, and failure states in the deployed environment.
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
- Should the preview be publicly shareable or limited to invited reviewers?
- What should visitors see at the retired registry URL, and what registry data should be retained for private records?

## Design references

Use the approachable explanation and contribution paths of [Comchan](https://comchan.net/) and the regional directory and operator guidance of [New England Mesh](https://newenglandme.sh/) as guidance. Earlier references include NodakMesh, CascadiaMesh, Eastern US MeshCore, and Mesh101. Preserve MeshTexas's identity and verify technical claims for the Texas network.

The initial implementation uses the existing email contact for deployment and organizing questions. The homepage uses an actual dated analyzer screenshot. Private host data/schema is retained while public registry APIs and Decap are retired. Preview writes are rejected and preview responses receive noindex headers. DNS and remote deployment settings have yet to be configured.
