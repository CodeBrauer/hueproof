import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { beforeAll, describe, expect, it } from "vitest";
import { wcagRatio } from "../../src/lib/color/contrast";
import { DEFAULT_PALETTE } from "../../src/lib/color/types";
import { LIVE_SITE_URL } from "../../src/lib/site";
import { createServer } from "./server";

const [gold, white, emerald, red, mint] = DEFAULT_PALETTE.map((color) => color.hex);
const palette = [gold, white, emerald, red, mint].map((hex) => ({ hex }));
const GRAY_ON_WHITE = { text: "#777777", background: "#ffffff" };

let client: Client;

beforeAll(async () => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createServer().connect(serverTransport);
  client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(clientTransport);
});

/* eslint-disable @typescript-eslint/no-explicit-any -- tool results are checked field by field */
async function call(name: string, args: Record<string, unknown>): Promise<any> {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError, `${name} failed: ${JSON.stringify(result.content)}`).toBeFalsy();
  return result.structuredContent;
}

async function callError(name: string, args: Record<string, unknown>): Promise<string> {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError, `${name} should reject ${JSON.stringify(args)}`).toBe(true);
  return (result.content as { text: string }[])[0].text;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

describe("server", () => {
  it("tells the agent when to use it", () => {
    expect(client.getInstructions()).toContain("check_contrast");
  });

  it("offers read-only tools whose hex inputs are plain strings", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "analyze_palette",
      "check_contrast",
      "color_info",
      "fix_contrast",
      "simulate_vision",
    ]);
    expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);
    const colorInfo = tools.find((tool) => tool.name === "color_info")!;
    expect(colorInfo.inputSchema.properties?.color).toMatchObject({ type: "string" });
  });

  it("offers the example workflows as prompts", async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts.map((prompt) => prompt.name).sort()).toEqual([
      "audit-project-colors",
      "chart-palette",
      "review-palette",
    ]);
    const { messages } = await client.getPrompt({ name: "review-palette", arguments: { colors: "#1d4ed8, #f8fafc" } });
    expect(messages[0].content).toMatchObject({ type: "text", text: expect.stringContaining("#1d4ed8, #f8fafc") });
  });
});

describe("check_contrast", () => {
  it("reports both methods with the level reached", async () => {
    const { pairs } = await call("check_contrast", { pairs: [{ text: "#000000", background: "#ffffff" }] });
    expect(pairs[0].wcag).toEqual({ contrast: "21.00:1", level: "enhanced" });
    expect(pairs[0].apca.level).toBe("enhanced");
  });

  it("suggests fixes on both sides for a near miss", async () => {
    const { pairs } = await call("check_contrast", { pairs: [GRAY_ON_WHITE] });
    const { wcag } = pairs[0];
    expect(wcag).toMatchObject({ contrast: "4.47:1", level: "large-text" });
    expect(wcag.nearMiss).toMatchObject({ level: "body-text", threshold: "4.5:1" });
    expect(wcagRatio(wcag.nearMiss.adjustText.hex, GRAY_ON_WHITE.background)).toBeGreaterThanOrEqual(4.5);
    expect(wcag.nearMiss.adjustText.lightnessChange, "gray text gets darker").toBeLessThan(0);
  });

  it("accepts short, uppercase and padded hex codes", async () => {
    const { pairs } = await call("check_contrast", { pairs: [{ text: " #FFF ", background: "000" }] });
    expect(pairs[0]).toMatchObject({ text: "#ffffff", background: "#000000" });
  });

  it.each(["red", "#12345", "", "#ggg"])("rejects %j as a color", async (input) => {
    expect(await callError("check_contrast", { pairs: [{ text: input, background: "#ffffff" }] })).toContain(
      "is not a hex color",
    );
  });

  it("needs at least one pair", async () => {
    await callError("check_contrast", { pairs: [] });
  });
});

describe("analyze_palette", () => {
  it("finds the confusable pair of the reference palette and fixes it", async () => {
    const { colorVision } = await call("analyze_palette", { colors: palette });
    const confusable = colorVision.pairs.filter((pair: { category: string }) => pair.category === "confusable");
    expect(confusable).toHaveLength(1);
    expect(confusable[0]).toMatchObject({ a: 2, b: 3 });
    expect(confusable[0].fixes.map((fix: { adjust: number }) => fix.adjust).sort()).toEqual([2, 3]);
    expect(colorVision.largestSafeSet).toHaveLength(4);
  });

  it("never adjusts a locked color", async () => {
    const colors = palette.map((color, index) => ({ ...color, locked: index === 3 }));
    const { colorVision } = await call("analyze_palette", { colors });
    const confusable = colorVision.pairs.find((pair: { category: string }) => pair.category === "confusable");
    expect(confusable.fixes.map((fix: { adjust: number }) => fix.adjust)).toEqual([2]);
  });

  it("rates every pair and links to the palette with the given names", async () => {
    const colors = palette.map((color, index) => ({ ...color, name: index === 0 ? "gold, warm" : undefined }));
    const result = await call("analyze_palette", { colors });
    expect(result.contrast).toHaveLength(10);
    expect(result.link).toBe(`${LIVE_SITE_URL}/#d5ac85-f5e9d9-132c29-751729-7a8f6e&n=gold%20warm,,,,`);
    expect(result.colors[0].name).toBe("gold warm");
    expect(result.colors[1].name, "unnamed colors get the closest listed name").toEqual(expect.any(String));
    const shares = result.temperature.warm + result.temperature.neutral + result.temperature.cool;
    expect(shares).toBeCloseTo(1, 1);
  });

  it("needs at least two colors", async () => {
    await callError("analyze_palette", { colors: [{ hex: gold }] });
  });
});

describe("fix_contrast", () => {
  it("changes nothing when the pair already passes", async () => {
    const result = await call("fix_contrast", { text: "#000000", background: "#ffffff" });
    expect(result).toMatchObject({ method: "wcag", level: "body-text", passes: true, adjustText: null });
  });

  it("reaches the requested APCA level on either side", async () => {
    const result = await call("fix_contrast", { ...GRAY_ON_WHITE, method: "apca", level: "body-text" });
    expect(result.passes).toBe(false);
    expect(result.threshold).toBe("Lc 75");
    for (const side of [result.adjustText, result.adjustBackground]) {
      if (side === null) continue;
      expect(Number(side.contrast.replace("Lc ", ""))).toBeGreaterThanOrEqual(75);
    }
    expect(result.adjustText, "darker gray text reaches Lc 75 on white").not.toBeNull();
  });

  it("returns null for a side that no lightness can fix", async () => {
    const result = await call("fix_contrast", { text: "#777777", background: "#808080", level: "enhanced" });
    expect(result.adjustBackground, "no gray background gives #777777 text 7:1").toBeNull();
  });
});

describe("simulate_vision and color_info", () => {
  it("simulates every vision type in the order given", async () => {
    const { visions } = await call("simulate_vision", { colors: [red, emerald] });
    expect(visions).toHaveLength(8);
    expect(visions[0]).toEqual({ vision: "normal", group: "typical", colors: [red, emerald] });
    const [gray] = visions.find((vision: { vision: string }) => vision.vision === "achromatopsia").colors;
    expect(gray.slice(1, 3).repeat(3), "achromatopsia gives a gray").toBe(gray.slice(1));
  });

  it("describes a single color", async () => {
    const result = await call("color_info", { color: emerald });
    expect(result.name).toEqual(expect.any(String));
    expect(result.readableText.hex).toBe("#ffffff");
    expect(result.formats.map((format: { id: string }) => format.id)).toContain("oklch");
    expect(result.harmonies.complementary).toHaveLength(2);
  });
});
