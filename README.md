# NC Fishing Rules — Cursor / Agent Plugin (v0.1)

North Carolina inland fishing **size and creel limits** from hand-built JSON citing the [NC Wildlife Resources Commission](https://www.ncwildlife.gov/) **2026–27** regulations digest ([PDF](https://www.eregulations.com/assets/docs/guides/26NCAB_LR2.pdf), effective Aug 1, 2026 – Jul 31, 2027). **NC only.**

> **Not legal advice.** Limits can change by proclamation. Every tool response includes: *As of &lt;date&gt;. Verify with NC Wildlife Resources Commission before fishing.*

## Layout

```
plugin.json          # Cursor plugin manifest
mcp.json             # stdio MCP server (node mcp/server.js)
mcp/server.js        # Zero-dependency MCP server
lib/nc-fishing.js    # Lookup + validation logic
data/nc.json         # Regulation bundle
skills/nc-fishing-rules/SKILL.md
scripts/prove.js     # Tests
PRIVACY.md
README.md
LICENSE
```

## MCP tools

| Tool | Arguments | Purpose |
|------|-----------|---------|
| `rules_for_water` | `name`, `state` (default `NC`) | Limits for starter waterbodies or trout categories |
| `species_limits` | `species`, `state` (default `NC`) | Statewide / default-scope species limits |
| `sources` | — | Source URLs and `gaps_todo` list |

## Run tests

```bash
node scripts/prove.js
```

## Install in Cursor

Add this folder as a plugin (or symlink). The plugin loads `mcp.json` and the `nc-fishing-rules` skill.

## Data stewardship

- Do **not** add limits without a `source_url`, `source_section`, `as_of`, and `season` on each record.
- Uncertain rules go in `gaps_todo` inside `data/nc.json`, not in the live tables.

## License

[MIT](LICENSE)

Built by Michael McClanahan (@tnvolman)
