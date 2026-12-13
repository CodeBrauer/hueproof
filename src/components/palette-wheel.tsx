import { ChevronDown, CircleDot, Lock, Minus } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Field } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/context";
import { readableOn } from "@/lib/color/contrast";
import { displayHex } from "@/lib/color/hex";
import type { PaletteColor } from "@/lib/color/types";
import { HUE_TURN, rotatePaletteHues, setPaletteHarmony, toOklch, WHEEL_HARMONIES, type WheelHarmony } from "@/lib/color/wheel";
import { paletteActions } from "@/lib/palette-store";
import { cn } from "@/lib/utils";

type WheelMode = "rotate" | WheelHarmony;
type Colors = readonly PaletteColor[];
type Point = { x: number; y: number };

// SVG coordinates double as percentages for the HTML handles. The inset fits their 44 px hit areas.
const WHEEL_CENTER = 50;
const WHEEL_RADIUS = 40;
const WHEEL_RINGS = [WHEEL_RADIUS / 3, (WHEEL_RADIUS * 2) / 3, WHEEL_RADIUS];
// Culori's OKLCH chroma range covers the sRGB colors plotted here.
const MAX_CHROMA = 0.4;
const KEY_STEP = 1;
const LARGE_KEY_STEP = 10;
// A few CSS pixels filter pointer jitter and avoid an unstable angle at the origin.
const POINTER_SLOP = 3;
const DEGREES_PER_RADIAN = HUE_TURN / (2 * Math.PI);

function wheelPosition(chroma: number, hue: number) {
  const radius = (chroma / MAX_CHROMA) * WHEEL_RADIUS;
  const angle = hue / DEGREES_PER_RADIAN;
  return {
    left: `${WHEEL_CENTER + radius * Math.sin(angle)}%`,
    top: `${WHEEL_CENTER - radius * Math.cos(angle)}%`,
  };
}

function pointerAngle({ x, y }: Point): number {
  return Math.atan2(x, -y) * DEGREES_PER_RADIAN;
}

function turn(colors: Colors, index: number, delta: number, mode: WheelMode) {
  return mode === "rotate" ? rotatePaletteHues(colors, delta) : setPaletteHarmony(colors, index, delta, mode);
}

interface Drag {
  pointer: number;
  from: Colors;
  index: number;
  origin: Point;
  angle: number;
  hexes: string[];
}

interface KeyTurn {
  from: Colors;
  current: Colors;
  index: number;
  delta: number;
}

function WheelEditor({ colors }: { colors: Colors }) {
  const t = useT();
  const id = useId();
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const keys = useRef<KeyTurn | null>(null);
  const [mode, setMode] = useState<WheelMode>("rotate");
  const [preview, setPreview] = useState<Pick<Drag, "from" | "hexes"> | null>(null);
  const markers = colors.map((color, index) => {
    const hex = preview?.from === colors ? preview.hexes[index] : color.hex;
    const base = toOklch(color.hex)!;
    const { c, h } = hex === color.hex ? base : toOklch(hex)!;
    return { ...color, hex, c, h, editable: !color.locked && base.h !== undefined };
  });

  function point(event: PointerEvent): Point {
    const box = area.current!.getBoundingClientRect();
    return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
  }

  function startDrag(event: PointerEvent<HTMLSpanElement>, index: number, hue: number) {
    if (event.button !== 0 || drag.current) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const origin = point(event);
    const angle = Math.hypot(origin.x, origin.y) < POINTER_SLOP ? hue : pointerAngle(origin);
    keys.current = null;
    drag.current = { pointer: event.pointerId, from: colors, index, origin, angle, hexes: colors.map(({ hex }) => hex) };
  }

  function dragTo(event: PointerEvent): Drag | null {
    const active = drag.current;
    if (active?.pointer !== event.pointerId || active.from !== colors) return null;
    const next = point(event);
    if (Math.hypot(next.x, next.y) < POINTER_SLOP) return active;
    const moved = Math.hypot(next.x - active.origin.x, next.y - active.origin.y) >= POINTER_SLOP;
    const delta = moved ? Math.round(pointerAngle(next) - active.angle) : 0;
    active.hexes = delta % HUE_TURN === 0
      ? colors.map(({ hex }) => hex)
      : turn(colors, active.index, delta, mode);
    return active;
  }

  function stopDrag(event: PointerEvent, apply: boolean) {
    if (drag.current?.pointer !== event.pointerId) return;
    const active = apply ? dragTo(event) : null;
    drag.current = null;
    setPreview(null);
    if (active) paletteActions.applyWheelHues(active.from, active.hexes);
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    if (event.code === "Space") event.stopPropagation();
    if (drag.current || event.altKey || event.ctrlKey || event.metaKey) return;
    const previous = keys.current;
    const sequence = previous?.current === colors && previous.index === index ? previous : null;
    const from = sequence?.from ?? colors;
    const hue = toOklch(from[index].hex)!.h!;
    const currentDelta = sequence?.delta ?? 0;
    const step = event.shiftKey ? LARGE_KEY_STEP : KEY_STEP;
    let delta: number;
    switch (event.key) {
      case "ArrowUp":
      case "ArrowRight":
        delta = currentDelta + step;
        break;
      case "ArrowDown":
      case "ArrowLeft":
        delta = currentDelta - step;
        break;
      case "Home":
        delta = -hue;
        break;
      case "End":
        delta = HUE_TURN - 1 - hue;
        break;
      default:
        return;
    }
    event.preventDefault();
    // Keep unrounded input through consecutive keystrokes, especially for near-neutral colors.
    const current = paletteActions.applyWheelHues(colors, turn(from, index, delta, mode), `wheel:${colors[index].id}`);
    keys.current = current ? { from, current, index, delta } : null;
  }

  return (
    <>
      <Field label={t.wheel.mode}>
        <Segmented<WheelMode>
          label={t.wheel.mode}
          value={mode}
          className="gap-y-0 [&_button]:min-h-11"
          onChange={(next) => {
            if (drag.current) return;
            keys.current = null;
            setMode(next);
          }}
          options={[
            { value: "rotate", label: t.wheel.rotate },
            ...WHEEL_HARMONIES.map((value) => ({ value, label: t.drawer.harmonies[value] })),
          ]}
        />
      </Field>
      <div className="grid items-center gap-x-8 gap-y-3 pb-3 sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
        <div ref={area} className="relative mx-auto aspect-square w-full max-w-[260px] select-none">
          <svg viewBox="0 0 100 100" className="size-full fill-none stroke-border" aria-hidden="true">
            <path d="M50 10v80M10 50h80" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            {WHEEL_RINGS.map((radius) => (
              <circle key={radius} cx={WHEEL_CENTER} cy={WHEEL_CENTER} r={radius} strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          {markers.map(({ id: colorId, hex, c, h, editable, locked }, index) => (
            <span
              key={colorId}
              id={`${id}-${colorId}`}
              role={editable ? "slider" : undefined}
              tabIndex={editable ? 0 : undefined}
              aria-hidden={editable ? undefined : true}
              aria-label={editable ? t.wheel.color(index + 1) : undefined}
              aria-valuemin={editable ? 0 : undefined}
              aria-valuemax={editable ? HUE_TURN - 1 : undefined}
              aria-valuenow={editable ? Math.floor(h ?? 0) : undefined}
              aria-valuetext={editable ? t.wheel.hueValue(Math.floor(h ?? 0), `#${displayHex(hex)}`) : undefined}
              aria-describedby={editable ? `${id}-hint` : undefined}
              onPointerDown={editable ? (event) => startDrag(event, index, h ?? 0) : undefined}
              onPointerMove={(event) => {
                const active = dragTo(event);
                if (active) setPreview({ from: active.from, hexes: active.hexes });
              }}
              onPointerUp={(event) => stopDrag(event, true)}
              onPointerCancel={(event) => stopDrag(event, false)}
              onLostPointerCapture={(event) => stopDrag(event, false)}
              onKeyDown={editable ? (event) => onKeyDown(event, index) : undefined}
              className={cn(
                "group absolute flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center outline-none",
                editable ? "z-10 touch-none cursor-grab focus:z-20 active:cursor-grabbing" : "pointer-events-none",
              )}
              style={wheelPosition(c, h ?? 0)}
            >
              <span
                className="flex size-6 items-center justify-center rounded-full border border-background text-xs font-semibold ring-1 ring-foreground/60 group-focus:outline-2 group-focus:outline-offset-2 group-focus:outline-ring"
                style={{ backgroundColor: hex, color: readableOn(hex) }}
              >
                {locked ? <Lock className="size-3" /> : index + 1}
              </span>
            </span>
          ))}
        </div>
        <div className="space-y-2.5">
          <p id={`${id}-hint`} className="max-w-sm text-sm text-muted-foreground">{t.wheel.hint} {t.wheel.fixed}</p>
          <ul className="flex flex-wrap">
            {markers.map(({ id: colorId, hex, locked, editable }, index) => {
              const label = `#${displayHex(hex)}`;
              return (
                <li key={colorId} className="flex size-11 items-center justify-center">
                  {editable ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-full"
                      aria-label={t.wheel.selectColor(index + 1, label)}
                      onClick={() => document.getElementById(`${id}-${colorId}`)?.focus()}
                    >
                      <span className="text-sm underline underline-offset-4">{index + 1}</span>
                    </Button>
                  ) : (
                    <span
                      role="img"
                      aria-label={(locked ? t.wheel.lockedColor : t.wheel.grayColor)(index + 1, label)}
                      className="flex items-center gap-0.5 text-xs text-muted-foreground"
                    >
                      {index + 1}
                      {locked ? <Lock className="size-3" aria-hidden="true" /> : <Minus className="size-3" aria-hidden="true" />}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </>
  );
}

export function PaletteWheel({ colors }: { colors: Colors }) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-3">
      <Button variant="ghost" className="h-11" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <CircleDot aria-hidden="true" />
        {t.wheel.title}
        <ChevronDown className={cn("text-muted-foreground", open && "rotate-180")} aria-hidden="true" />
      </Button>
      <div id={id} hidden={!open}>
        {open && <WheelEditor colors={colors} />}
      </div>
    </div>
  );
}
