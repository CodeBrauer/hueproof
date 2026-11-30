# MCP server

`mcp/` is the npm package `hueproof-mcp`, an MCP server over stdio that gives AI agents the checks of the site.
It is a pnpm workspace package next to the site and reuses `src/lib/color/` directly; the site itself stays a
static export. Setup, tools, prompts and example prompts are in [mcp/README.md](../mcp/README.md), which is also
the package's page on npm.

## Files

| File | Content |
| --- | --- |
| `mcp/src/server.ts` | `createServer()`: server instructions, the tools with their input schemas and descriptions |
| `mcp/src/reports.ts` | Turns the results of `src/lib/color/` into the JSON the tools return |
| `mcp/src/prompts.ts` | The prompts (`review-palette`, `audit-project-colors`, `chart-palette`) |
| `mcp/src/index.ts` | Entry point: connects the server to stdio |
| `mcp/src/server.test.ts` | Calls every tool and prompt through an in-memory client |
| `mcp/tsdown.config.ts` | Bundles the package into `mcp/dist/` |

## Rules

- **No color logic in `mcp/`.** Calculations go into `src/lib/color/` with a test, as for the site. The package
  only picks, rounds and names results, so the site and the server never disagree.
- **Tool and prompt texts are English and not translated.** Agents read them, people don't; the dictionary rule
  covers the site's interface.
- **Inputs are validated by the schemas.** Hex codes go through `normalizeHex`, names through `sanitizeName`.
- **Read-only.** Tools have no side effects, make no network requests and keep no state between calls.
- Contrast is reported as text from `formatContrast`, which truncates, so a failing 4.499 never reads as 4.5.
  Each tool returns its JSON both as `structuredContent` and as text, for clients that read only one of them.
- Thresholds in descriptions come from the constants (`CONTRAST_THRESHOLDS`, `CONFUSABLE_BELOW`, …), never typed in.

## Build and test

| Command | Purpose |
| --- | --- |
| `pnpm --filter hueproof-mcp build` | Bundles `mcp/src/` and the color code it imports into `mcp/dist/index.mjs` |
| `pnpm test` | Includes `mcp/src/server.test.ts` |

The dependencies stay regular npm dependencies, except `color-name-list`: its package is 19 MB, and bundling keeps
only the list the server reads.

To try a local build in an agent, register the built file instead of the npm package:

```bash
claude mcp add hueproof-dev -- node "$PWD/mcp/dist/index.mjs"
```

```bash
codex mcp add hueproof-dev -- node "$PWD/mcp/dist/index.mjs"
```

## Release

The package has the same version as the site. A release sets `version` in both `package.json` files, and after
the tag `pnpm --filter hueproof-mcp publish` builds and publishes the package (see "Release a version" in
[recipes.md](recipes.md)). Publishing needs an npm login with access to `hueproof-mcp`.
