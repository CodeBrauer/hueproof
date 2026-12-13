"use client";

import { ChevronDown } from "lucide-react";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ContrastMethod } from "@/components/analysis/contrast-method";
import { Panel } from "@/components/panel";
import { SwatchLabel } from "@/components/swatch-label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCopy } from "@/hooks/use-copy";
import { useLocale, useT } from "@/i18n/context";
import { contrastValue, formatContrast, readableOn, type ContrastMode } from "@/lib/color/contrast";
import { displayHex } from "@/lib/color/hex";
import { MAX_COLORS, type PaletteColor } from "@/lib/color/types";
import { colorScale } from "@/lib/color/variations";
import { paletteActions } from "@/lib/palette-store";

interface ScalesPanelProps {
  colors: PaletteColor[];
  nameOf: (color: PaletteColor) => string;
  mode: ContrastMode;
  onModeChange: (mode: ContrastMode) => void;
}

type Cell = { row: number; step: number };

/** Arrow keys move between swatches like in a grid; Home and End jump within a row. */
const MOVES: Record<string, (cell: Cell, last: Cell) => Cell> = {
  ArrowLeft: ({ row, step }) => ({ row, step: step - 1 }),
  ArrowRight: ({ row, step }) => ({ row, step: step + 1 }),
  ArrowUp: ({ row, step }) => ({ row: row - 1, step }),
  ArrowDown: ({ row, step }) => ({ row: row + 1, step }),
  Home: ({ row }) => ({ row, step: 0 }),
  End: ({ row }, last) => ({ row, step: last.step }),
};

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

export function ScalesPanel({ colors, nameOf, mode, onModeChange }: ScalesPanelProps) {
  const t = useT();
  const locale = useLocale();
  const copy = useCopy();
  const rows = useMemo(() => colors.map((color) => ({ color, steps: colorScale(color.hex) })), [colors]);
  const table = useRef<HTMLTableElement>(null);
  // One swatch is in the tab order; the arrow keys move between the others.
  const [focusable, setFocusable] = useState<Cell>({ row: 0, step: 0 });
  const last: Cell = { row: rows.length - 1, step: rows[0].steps.length - 1 };
  const active: Cell = { row: clamp(focusable.row, last.row), step: clamp(focusable.step, last.step) };

  function onSwatchKeyDown(event: KeyboardEvent<HTMLButtonElement>, cell: Cell) {
    const move = MOVES[event.key];
    if (!move || event.altKey || event.ctrlKey || event.metaKey) return;
    // Also keeps the menu trigger from opening on ArrowDown.
    event.preventDefault();
    const next = move(cell, last);
    const target = { row: clamp(next.row, last.row), step: clamp(next.step, last.step) };
    setFocusable(target);
    table.current?.querySelector<HTMLButtonElement>(`[data-cell="${target.row}-${target.step}"]`)?.focus();
  }
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const backgrounds = [
    { hex: "#ffffff", label: t.scales.onWhite },
    { hex: "#000000", label: t.scales.onBlack },
  ];

  return (
    <>
      <ContrastMethod mode={mode} onChange={onModeChange} />
      <Panel wide title={t.scales.title} description={t.scales.description}>
        <div className="overflow-x-auto">
          <table ref={table} className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">{t.scales.title}</caption>
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th scope="col" className="px-2 pb-2">{t.scales.color}</th>
                {rows[0].steps.map(({ lightness }) => (
                  <th scope="col" key={lightness} className="px-2 pb-2 font-medium">
                    {percent.format(lightness)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ color, steps }, row) => (
                <tr key={color.id} className="border-t border-border align-top">
                  <th scope="row" className="min-w-28 max-w-36 px-2 py-3 font-medium">
                    <SwatchLabel hex={color.hex} className="w-full">{nameOf(color)}</SwatchLabel>
                    <span className="block text-xs text-muted-foreground">#{displayHex(color.hex)}</span>
                  </th>
                  {steps.map(({ hex, lightness }, step) => {
                    const label = `#${displayHex(hex)}`;
                    return (
                      <td key={lightness} className="min-w-28 px-1 py-2">
                        <DropdownMenu modal={false}>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              data-cell={`${row}-${step}`}
                              tabIndex={row === active.row && step === active.step ? 0 : -1}
                              onFocus={() => setFocusable({ row, step })}
                              onKeyDown={(event) => onSwatchKeyDown(event, { row, step })}
                              className="flex min-h-10 w-full items-center justify-between gap-1 rounded-lg px-2 font-medium hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current"
                              style={{ backgroundColor: hex, color: readableOn(hex) }}
                            >
                              {label}
                              <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            <DropdownMenuLabel>{label}</DropdownMenuLabel>
                            <DropdownMenuItem onSelect={() => copy(label)}>{t.drawer.copyHex}</DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={colors.length >= MAX_COLORS}
                              onSelect={() => paletteActions.insertAfter(color.id, hex)}
                            >
                              {t.drawer.addToPalette}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        <dl className="mt-1 grid gap-y-0.5 px-1 text-[11px] whitespace-nowrap text-muted-foreground">
                          {backgrounds.map(({ hex: background, label }) => (
                            <div key={background} className="flex justify-between gap-1">
                              <dt>{label}</dt>
                              <dd className="font-medium tabular-nums">
                                {t.decimal(formatContrast(mode, contrastValue(mode, hex, background)))}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
