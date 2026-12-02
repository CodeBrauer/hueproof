# hueproof-mcp

An [MCP](https://modelcontextprotocol.io) server that lets AI agents proof colors while they design: text
contrast in WCAG 2 and APCA, color vision deficiencies, and the smallest lightness change that fixes a
failing pair. It brings the checks of [Hueproof](https://hueproof.codebrauer.com/) to Claude Code, Claude
Desktop, Codex, Cursor and any other MCP client.

The server runs on your machine over stdio. It makes no network requests and stores nothing. Node 20 or newer.

## Setup

Claude Code, for all your projects:

```bash
claude mcp add --scope user hueproof -- npx -y hueproof-mcp
```

Codex (CLI, IDE extension and app share the setting):

```bash
codex mcp add hueproof -- npx -y hueproof-mcp
```

Claude Desktop, Cursor and most other clients take the same command in a JSON file, for Claude Desktop in
`claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "hueproof": { "command": "npx", "args": ["-y", "hueproof-mcp"] }
  }
}
```

The server tells the agent to check colors before it presents them, so asking for a palette or a theme is
enough. To be sure, mention hueProof in the prompt.

## Tools

All tools are read-only and take hex codes (`#1a2b3c` or `#abc`).

| Tool | What it returns |
| --- | --- |
| `check_contrast` | For text/background pairs: WCAG 2 ratio and APCA Lc, the level each reaches (`large-text`, `body-text`, `enhanced`), and for a pair just below a level the smallest fix of the text or the background |
| `analyze_palette` | For 2–10 colors: contrast of every pair, pairs that are confusable or marginal under normal vision or a simulated color vision deficiency with fixes, the largest set without a confusable pair, warm/cool balance, suggested interface roles and a link that opens the palette in Hueproof. Locked colors are never adjusted |
| `fix_contrast` | The smallest OKLCH lightness change of the text and of the background that reaches a WCAG 2 or APCA level |
| `simulate_vision` | How colors appear under normal vision and seven simulated deficiencies |
| `color_info` | Closest color name, color family, warm/cool, ten notations, readable text color, shades, tints, tones, harmonies |

The levels are 3:1, 4.5:1 and 7:1 in WCAG 2 (AA for large text and UI parts, AA, AAA) and Lc 60, 75 and 90 in
APCA. How the numbers come about, and which are standards and which heuristics, is described in
[docs/color-logic.md](https://github.com/CodeBrauer/hueproof/blob/main/docs/color-logic.md).

## Prompts

Ready-made workflows. In Claude Code they are slash commands, e.g. `/mcp__hueproof__review-palette`.

| Prompt | Arguments | Does |
| --- | --- | --- |
| `review-palette` | `colors` | Proofs a palette and suggests the smallest fixes |
| `audit-project-colors` | `scope` (optional) | Finds the text/background pairs a project uses, in light and dark mode, and fixes the failing ones after you agree |
| `chart-palette` | `count`, `background` (optional) | Proposes chart series colors that everyone can tell apart |

## Example prompts

- *Check every text/background pair in `src/app/globals.css`, light and dark, with hueProof against WCAG AA and
  APCA. Apply the smallest fix for each failing pair to the tokens.*
- *I need 6 category colors for charts on white. Propose a palette, check it with hueProof for pairs that are
  confusable under any color vision deficiency, and iterate until none are left. End with the hueProof link.*
- *Our brand blue #2563eb has to stay. Which text colors reach 4.5:1 on it, and how little do I have to darken it
  so white text reaches APCA Lc 75?*
- *Read the color styles from this Figma file and proof them with hueProof.* (together with a Figma MCP server)
- *Review the color changes on this branch with hueProof before I merge.*

## License

[AGPL-3.0-or-later](https://github.com/CodeBrauer/hueproof/blob/main/LICENSE). The APCA contrast math comes from
the [`apca-w3`](https://github.com/Myndex/apca-w3) package, which has its own license: it may be used only to
check the contrast of web content, and not commercially without a separate agreement. This package's license
grants no rights to `apca-w3`. Color names come from [`color-name-list`](https://github.com/meodai/color-names)
(MIT), bundled.
