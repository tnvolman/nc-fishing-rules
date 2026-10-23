---
name: nc-fishing-rules
description: Look up North Carolina inland fishing size and creel limits by waterbody or species using the bundled 2026–27 NC Wildlife Resources Commission digest data (v0.1, NC only). Use when the user asks about NC fishing regulations, Jordan Lake, Falls Lake, Lake Norman, trout water categories, mandatory harvest reporting, or statewide species limits.
---

# NC Fishing Rules (v0.1)

Use the **nc-fishing-rules** MCP server (stdio via `mcp.json`).

## Tools

| Tool | When to use |
|------|-------------|
| `rules_for_water(name, state="NC")` | Named lake/river reach or trout category (e.g. "Lake Norman", "hatchery supported trout") |
| `species_limits(species, state="NC")` | Statewide or default-scope limit for a species |
| `sources()` | Official URLs and known data gaps |

## Required disclaimer

Every answer shown to the user **must** include the disclaimer returned by the tool (or equivalent):

> As of \<date\>. Verify with NC Wildlife Resources Commission before fishing.

Do not invent limits. If a water or species is missing, say so and suggest `sources()` for gaps.

Harvest reporting: for red drum, flounder, spotted seatrout, striped bass, and weakfish in qualifying inland/joint waters, mention mandatory reporting at https://www.deq.nc.gov/report-my-fish when relevant.

## Coverage (v0.1)

- Statewide limits for major warmwater inland game species in `data/nc.json`
- Starter waterbodies: Jordan Lake, Falls Lake (+ Neuse below dam), Lake Norman, Shearon Harris, Kerr Lake, Haw River below Jordan
- Trout **category** rules (Hatchery Supported, Delayed Harvest, Wild, Catch and Release, Special Regulation) — not per-stream maps
