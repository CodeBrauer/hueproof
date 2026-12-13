# Recipes

Short how-tos for the changes that come up most. Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and
`pnpm build` afterwards.

## Add or change an interface text

1. Add the key to `src/i18n/en.tsx`.
2. Add the same key to `src/i18n/de.tsx`. The German dictionary is typed against the English one, so
   `pnpm typecheck` fails until both match.
3. Read it with `useT()` in a client component, or `getDictionary(locale)` in a server component.

A sentence with variable parts is a function, so each language can order the words as it needs. Use
`t.decimal()` and `formatPercent()` for numbers; German uses a decimal comma.

## Add an export format

For a downloadable file, add an entry to `EXPORT_FORMATS` in `src/lib/export.ts`
(`id`, `label`, `filename`, `mimeType`, `build`).
The export dialog lists it automatically. Add a test to `src/lib/lib.test.ts`.

The two PDF options render `palette-report.tsx` inside the export dialog. Its print stylesheet puts the report in
normal page flow, keeps table rows together and repeats table headers across pages. Basic lists the palette's named
swatches, HEX, RGB and approximate CMYK values. Full adds palette-only contrast pairs (WCAG 2 once and APCA in both
text/background directions), color vision simulations and pair checks, plus temperature labels and shares.

The browser's print dialog handles the paper settings, pagination and PDF destination via `window.print()`.
HTML headings and tables keep the text selectable without a PDF dependency. A library such as pdf-lib offers direct
file download and control over page layout, with added work for fonts, text wrapping and table pagination.
When changing the report, print Basic and Full in both languages and check swatches, selectable text and page breaks.

## Add an analysis tab

1. Add the id to `AnalysisTab` and `ANALYSIS_TABS` in `src/components/palette-app.tsx`.
2. Add its headline finding to `tabStatus` there, and the texts to `tabs` and `status` in both dictionaries.
3. Build the panel in `src/components/analysis/` from `Panel` and `Field` (see [design.md](design.md)).
4. Add a `TabsPrimitive.Content` for it in `palette-app.tsx`.

Put the calculation in `src/lib/color/` with a test, not in the component.

## Add a statement to the Meaning tab

Add it to the color family in `src/data/color-meaning.json`: `claim` and optional `caveat` in both
languages, `kind` (`study`, `review` or `convention`) and at least one entry in `sources` with authors,
year, title and a working URL. Only add what a peer-reviewed publication or an official text supports,
and check the DOI.

## Cite a source in the interface

Add it to `REFERENCES` in `src/lib/references.ts` and render it with `SourceLink`.

## Change the default palette, the name or a tagline

Edit `DEFAULT_PALETTE` in `src/lib/color/types.ts` or the constants in `src/lib/site.ts`, then run
`pnpm og-image`. It rewrites `src/app/icon.svg` and the link preview image of each language in `public/og/`.

## Update the README screenshots

`docs/images/screenshot-light.png` and `-dark.png` show the default palette in English at 1440 px width,
2× pixel density, cut below the tab row. Take each from the live site with your installed Chrome, then
crop it to 1190 px height (`sips -c 1190 2880 --cropOffset 0 0 <file>` on macOS):

```bash
npx playwright screenshot --channel chrome --device "Desktop Chrome HiDPI" --viewport-size 1440,700 \
  --lang en-US --color-scheme light --wait-for-timeout 3000 \
  "https://hueproof.codebrauer.com/#d5ac85-f5e9d9-132c29-751729-7a8f6e" screenshot-light.png
```

## Add a language

See "Languages" in the [README](../README.md).

## Add a UI primitive

`pnpm exec shadcn add <name>` writes it to `src/components/ui/`. Afterwards bring it in line with
[design.md](design.md): radii from the tokens, no shadow, no filled background bands.

## Release a version

1. Set `version` in `package.json` and `mcp/package.json` in a PR titled `chore: release X.Y.Z`.
2. After the merge, tag and publish from `main`:
   `gh release create vX.Y.Z --target main --generate-notes --notes "<one-paragraph summary>"`.
   The generated notes list the merged PRs by title, which follow Conventional Commits; the summary goes
   above them.
3. Deploy with `pnpm ship`.
4. Publish the MCP server to npm with `pnpm --filter hueproof-mcp publish` (see [mcp.md](mcp.md)).
