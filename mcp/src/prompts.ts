import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";

const DEFAULT_CHART_BACKGROUND = "#ffffff";

function userMessage(text: string) {
  return { messages: [{ role: "user" as const, content: { type: "text" as const, text } }] };
}

export function registerPrompts(server: McpServer): void {
  server.registerPrompt(
    "review-palette",
    {
      title: "Review a palette",
      description: "Proof a palette for contrast and color vision, with the smallest fixes",
      argsSchema: z.object({
        colors: z.string().describe("Hex colors, separated by commas or spaces, e.g. #1d4ed8, #f8fafc, #0f172a"),
      }),
    },
    ({ colors }) =>
      userMessage(`Proof this color palette with hueProof: ${colors}

1. Call analyze_palette with these colors.
2. Tell me which pairs work as text on a background (WCAG 2 body text 4.5:1, APCA Lc 75) and which pairs are \
confusable under a color vision deficiency.
3. For each problem, suggest the smallest fix the tools return instead of inventing new colors, and say how the \
color changes.
4. End with the hueProof link so I can look at the palette.`),
  );

  server.registerPrompt(
    "audit-project-colors",
    {
      title: "Audit the project's colors",
      description: "Find the color pairs a project uses for text and check them against WCAG 2",
      argsSchema: z.object({
        scope: z.string().optional().describe("Files or folders to look at; the whole project when empty"),
      }),
    },
    ({ scope }) =>
      userMessage(`Audit the colors in ${scope || "this project"} with hueProof.

1. Find where colors are defined: CSS custom properties, the Tailwind theme, design tokens, theme files. \
Include dark mode if there is one.
2. Work out from the components which colors are used as text and icons on which backgrounds; token names alone \
are not enough.
3. Check these pairs with check_contrast. Body text needs 4.5:1, large text and UI parts 3:1 (WCAG 2 AA).
4. For each failing pair, get the smallest change with fix_contrast. Change the side that is not a brand color \
where possible.
5. Show a table with pair, current contrast, proposed color and new contrast. Apply the changes only after I agree.`),
  );

  server.registerPrompt(
    "chart-palette",
    {
      title: "Make a chart palette",
      description: "Propose chart series colors that everyone can tell apart, checked with hueProof",
      argsSchema: z.object({
        count: z.string().optional().describe("Number of series, e.g. 6"),
        background: z.string().optional().describe(`Chart background, ${DEFAULT_CHART_BACKGROUND} when empty`),
      }),
    },
    ({ count, background }) => {
      const series = count ? `${count} colors` : "colors";
      const surface = background || DEFAULT_CHART_BACKGROUND;
      return userMessage(`Propose ${series} for chart series (lines, bars, legend entries) on the background ${surface}.

1. Start from the project's existing colors, if it has any.
2. Check the series colors together with the background using analyze_palette. Each series color needs at least \
3:1 WCAG 2 contrast against the background, and no two series colors may be confusable under a color vision \
deficiency.
3. Apply the fixes the tools suggest and check again until both hold. If that many colors cannot be told apart, \
say so and suggest labels or patterns in addition to color.
4. End with the final hex codes and the hueProof link.`);
    },
  );
}
