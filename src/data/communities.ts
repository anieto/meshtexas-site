export const regions = [
  {
    code: "SAT",
    name: "San Antonio",
    groups: [
      {
        name: "MeshTexas Community",
        desc: "San Antonio's local mesh community. The former STX Mesh and South Texas Mesh groups now meet here, for both MeshCore and Meshtastic.",
        area: "San Antonio and South Texas",
        multiTech: true,
        links: [{ label: "Discord", href: "https://discord.gg/MCEbb56CPa" }],
      },
    ],
  },
  {
    code: "AUS",
    name: "Austin",
    groups: [
      {
        name: "Austin Mesh",
        desc: "A large, active community building out mesh coverage across the Austin metro.",
        area: "Austin, Cedar Park, Leander, and beyond",
        multiTech: true,
        links: [
          { label: "Website", href: "https://www.austinmesh.org/" },
          { label: "Discord", href: "https://discord.gg/6a5Sv2s9bG" },
        ],
      },
    ],
  },
  {
    code: "HOU",
    name: "Houston",
    groups: [
      {
        name: "Houston Mesh",
        desc: "Volunteers building a resilient network across greater Houston.",
        area: "Houston metro",
        multiTech: true,
        links: [{ label: "Discord", href: "https://discord.gg/QmxBtkmct7" }],
      },
      {
        name: "The Woodlands Mesh Projects",
        desc: "Building a LoRa mesh backbone for The Woodlands area, reachable with inexpensive Bluetooth-connected devices.",
        area: "The Woodlands, Conroe and Montgomery County",
        links: [
          { label: "Website", href: "https://thewoodlandsmesh.net/" },
          { label: "Join", href: "https://thewoodlandsmesh.net/join/#get-involved" },
          { label: "Discord", href: "https://discord.gg/hPK5tA6m2s" },
        ],
      },
    ],
  },
  {
    code: "DFW",
    name: "Dallas–Fort Worth",
    groups: [
      {
        name: "NTXMesh",
        desc: "North Texas's regional MeshCore group. Its observers also feed DFW coverage on our map.",
        area: "Dallas–Fort Worth and North Texas",
        links: [
          { label: "Website", href: "https://ntxmesh.com/" },
          { label: "Discord", href: "https://discord.gg/nGeQ8cbSM3" },
        ],
      },
    ],
  },
  {
    code: "ACT",
    name: "Waco",
    groups: [
      {
        name: "Central Texas MeshCore",
        desc: "MeshCore operators in and around Waco.",
        area: "Waco area",
        links: [{ label: "Discord", href: "https://discord.gg/rcq3MDDZHN" }],
      },
    ],
  },
  {
    code: "SJT",
    name: "San Angelo",
    groups: [
      {
        name: "Angelo Mesh",
        desc: "San Angelo's local mesh community.",
        area: "San Angelo area",
        links: [
          { label: "Website", href: "https://angelomesh.com/" },
          { label: "Discord", href: "https://discord.gg/gz8jZjwHh3" },
        ],
      },
    ],
  },
  {
    code: "ELP",
    name: "El Paso",
    groups: [
      {
        name: "El Paso Mesh Radio Community",
        desc: "Mesh radio operators building out coverage across El Paso and the Borderland.",
        area: "El Paso area",
        multiTech: true,
        links: [{ label: "Discord", href: "https://discord.gg/62EeV343tg" }],
      },
    ],
  },
  {
    code: "TYR",
    name: "Tyler–Longview",
    groups: [
      {
        name: "Rusk County Mesh",
        desc: "A community-built MeshCore network that started in Henderson and is growing across Rusk County.",
        area: "Henderson and Rusk County",
        links: [{ label: "Website", href: "https://ruskcountymesh.com/" }],
      },
      {
        name: "ETX Mesh",
        desc: "An East Texas mesh group based around Henderson.",
        area: "Henderson area",
        links: [
          {
            label: "Facebook",
            href: "https://www.facebook.com/groups/1218766212926298",
          },
        ],
      },
    ],
  },
  {
    code: "LBB",
    name: "Lubbock",
    groups: [
      {
        name: "West Texas Pathfinders",
        desc: "A volunteer mutual aid nonprofit that runs weekly GMRS nets and uses MeshCore and amateur radio for family and neighborhood communications.",
        area: "Lubbock area",
        multiTech: true,
        links: [
          { label: "Website", href: "https://westtexaspathfinders.org/" },
          {
            label: "Facebook",
            href: "https://www.facebook.com/westtexaspathfinders",
          },
        ],
      },
      {
        name: "MeshCoreLBK",
        desc: "A new Discord for MeshCore users in Lubbock: coordinating repeater coverage, troubleshooting, and helping the local network grow.",
        area: "Lubbock area",
        links: [{ label: "Discord", href: "https://discord.gg/mzr24afFZv" }],
      },
    ],
  },
  {
    code: "AMA",
    name: "Amarillo",
    groups: [
      {
        name: "WTX Mesh",
        desc: "A hobby site with guides, maps, and live dashboards for the Panhandle. Meshtastic has been strong here for years, and MeshCore is now being built out.",
        area: "Amarillo and the Texas Panhandle",
        multiTech: true,
        links: [
          { label: "Website", href: "https://wtxmesh.net/" },
          {
            label: "Facebook",
            href: "https://www.facebook.com/groups/927409826607862/",
          },
          { label: "IRC", href: "https://web.libera.chat/##wtxmesh" },
        ],
      },
    ],
  },
  {
    code: "TXK",
    name: "Texarkana",
    groups: [
      {
        name: "Four States Mesh Radio",
        desc: "Mesh radio in the Four States area around Texarkana.",
        area: "Bowie and Cass Counties",
        links: [
          {
            label: "Facebook",
            href: "https://www.facebook.com/FourStatesMeshRadio/",
          },
        ],
      },
    ],
  },
];

export const statewide = [
  {
    name: "Comchan",
    desc: "A volunteer group building out MeshCore across Central Texas. It runs its own analyzer and a broker that brings Texas mesh data together.",
    links: [{ label: "Website", href: "https://comchan.net/" }],
  },
  {
    name: "MeshCore Texas",
    desc: "A statewide group for MeshCore users across Texas.",
    links: [
      {
        label: "Facebook",
        href: "https://www.facebook.com/groups/1675466243142688/",
      },
    ],
  },
  {
    name: "Texas MeshCore Network",
    desc: "A statewide group for MeshCore users across Texas.",
    links: [
      {
        label: "Facebook",
        href: "https://www.facebook.com/groups/1204906347939737",
      },
    ],
  },
];

// Everything renders alphabetically (region by city name, groups by name) so
// no community, including ours, gets top billing.
const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name);
regions.sort(byName);
regions.forEach((r) => r.groups.sort(byName));
statewide.sort(byName);

export const unlisted = [
  { code: "ABI", name: "Abilene" },
  { code: "CRP", name: "Corpus Christi" },
  { code: "MAF", name: "Midland–Odessa" },
  { code: "MFE", name: "McAllen" },
].sort(byName);
