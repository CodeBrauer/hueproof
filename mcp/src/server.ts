import { McpServer, type ToolAnnotations } from "@modelcontextprotocol/server";
import * as z from "zod";
import packageJson from "../package.json" with { type: "json" };
import { CONFUSABLE_BELOW, MARGINAL_BELOW } from "../../src/lib/color/difference";
import { normalizeHex } from "../../src/lib/color/hex";
import { MAX_COLORS, MIN_COLORS } from "../../src/lib/color/types";
import { DEFICIENCY_TYPES } from "../../src/lib/color/vision";
import { registerPrompts } from "./prompts";
import {
  colorReport,
  CONTRAST_METHODS,
  contrastFix,
  contrastReport,
  describeLevels,
  paletteReport,
  TARGET_LEVELS,
  visionReport,
} from "./reports";

/** Upper bounds that keep a single tool result small enough to read. A heuristic. */
const MAX_PAIRS = 100;
const MAX_SIMULATED_COLORS = 50;

export const INSTRUCTIONS = `hueProof proofs colors for accessibility: text contrast in WCAG 2 and APCA, how colors look \
under color vision deficiencies, and the smallest lightness change that fixes a problem. Colors are hex codes.

Use the tools whenever you choose, change or review colors for an interface, a chart or a brand palette, before you \
present the colors:
- check_contrast for text on a background (WCAG 2: 4.5:1 for body text, 3:1 for large text and UI parts),
- analyze_palette for colors that are used together or have to be told apart (chart series, categories, status colors),
- fix_contrast to repair a failing pair instead of guessing a new color,
- color_info and simulate_vision for details on single colors.
Color should never be the only cue: when colors cannot be told apart, suggest labels, patterns or icons as well.
analyze_palette returns a hueProof link; share it so people can look at the palette.`;

const READ_ONLY: ToolAnnotations = { readOnlyHint: true, idempotentHint: true, openWorldHint: false };

const hexColor = z
  .string()
  .transform((value, context) => {
    const hex = normalizeHex(value);
    if (hex === null) {
      context.addIssue({ code: "custom", message: `"${value}" is not a hex color like #1a2b3c or #abc` });
      return z.NEVER;
    }
    return hex;
  })
  .describe("Hex color, #rrggbb or #rgb");

const method = z
  .enum(CONTRAST_METHODS)
  .default("wcag")
  .describe("wcag for WCAG 2 contrast ratios, apca for APCA lightness contrast");

function json(result: Record<string, unknown>) {
  return { content: [{ type: "text" as const, text: JSON.stringify(result) }], structuredContent: result };
}

export function createServer(): McpServer {
  const server = new McpServer(
    { name: "hueproof", title: "hueProof", version: packageJson.version },
    { instructions: INSTRUCTIONS },
  );

  server.registerTool(
    "check_contrast",
    {
      title: "Check text contrast",
      description:
        "Contrast of text colors on background colors in WCAG 2 and APCA, with the level each pair reaches. " +
        `WCAG 2: ${describeLevels("wcag")} (AA for large text and UI parts, AA, AAA). ` +
        `APCA: ${describeLevels("apca")} (Bronze simple mode); APCA depends on which color is the text. ` +
        "A pair just below a level gets nearMiss with the smallest lightness change of the text or the background " +
        "that reaches it.",
      inputSchema: z.object({
        pairs: z
          .array(z.object({ text: hexColor, background: hexColor }))
          .min(1)
          .max(MAX_PAIRS),
      }),
      annotations: READ_ONLY,
    },
    async ({ pairs }) => json(contrastReport(pairs)),
  );

  server.registerTool(
    "analyze_palette",
    {
      title: "Analyze a palette",
      description:
        `Proofs ${MIN_COLORS} to ${MAX_COLORS} colors that are used together or have to be told apart. Returns ` +
        "the contrast of every pair in WCAG 2 and APCA (for APCA the weaker of both polarities); pairs that are " +
        `confusable (CIEDE2000 below ${CONFUSABLE_BELOW}) or marginal (below ${MARGINAL_BELOW}) under normal ` +
        "vision or any simulated color vision deficiency, with lightness fixes for confusable pairs; the largest " +
        "set of colors without a confusable pair; the warm/cool balance; suggested interface roles; and a link " +
        "that opens the palette in hueProof. Colors are referred to by their index. Fixes never adjust locked colors.",
      inputSchema: z.object({
        colors: z
          .array(
            z.object({
              hex: hexColor,
              name: z.string().optional().describe("Name shown in hueProof; the closest listed name when empty"),
              locked: z.boolean().optional().describe("True for colors that must not change, such as brand colors"),
            }),
          )
          .min(MIN_COLORS)
          .max(MAX_COLORS),
      }),
      annotations: READ_ONLY,
    },
    async ({ colors }) => json(await paletteReport(colors)),
  );

  server.registerTool(
    "fix_contrast",
    {
      title: "Fix text contrast",
      description:
        "The smallest change in OKLCH lightness (hue and chroma kept) that makes a text/background pair reach " +
        "a contrast level, once by adjusting the text and once by adjusting the background. Prefer it to picking " +
        "a new color by hand. passes is true when the pair already reaches the level; a side is null when no " +
        "lightness reaches it.",
      inputSchema: z.object({
        text: hexColor,
        background: hexColor,
        method,
        level: z
          .enum(TARGET_LEVELS)
          .default("body-text")
          .describe(`WCAG 2: ${describeLevels("wcag")}. APCA: ${describeLevels("apca")}`),
      }),
      annotations: READ_ONLY,
    },
    async ({ text, background, method, level }) => json(contrastFix(method, text, background, level)),
  );

  server.registerTool(
    "simulate_vision",
    {
      title: "Simulate color vision deficiencies",
      description:
        "How colors appear under normal vision and under each simulated color vision deficiency " +
        `(${DEFICIENCY_TYPES.map((type) => type.id).join(", ")}), as hex codes in the order given. ` +
        "analyze_palette already checks whether colors stay distinguishable; use this to describe what people see.",
      inputSchema: z.object({ colors: z.array(hexColor).min(1).max(MAX_SIMULATED_COLORS) }),
      annotations: READ_ONLY,
    },
    async ({ colors }) => json(visionReport(colors)),
  );

  server.registerTool(
    "color_info",
    {
      title: "Describe a color",
      description:
        "Details on one color: the closest listed color name, its basic color family, warm or cool, its notations " +
        "(HEX, RGB, HSL, HWB, CMYK without a print profile, LAB, LCH, LUV, XYZ, OKLCH), black or white text " +
        "whichever reads better, shades, tints, tones and color-wheel harmonies.",
      inputSchema: z.object({ color: hexColor }),
      annotations: READ_ONLY,
    },
    async ({ color }) => json(await colorReport(color)),
  );

  registerPrompts(server);
  return server;
}
