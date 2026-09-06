"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

// ─── Color math utilities (hex ↔ rgb ↔ hsv) ──────────────────────────────

interface RGB { r: number; g: number; b: number; }
interface HSV { h: number; s: number; v: number; }

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function hexToRgb(hex: string): RGB | null {
  const m = hex.replace("#", "").trim();
  const full =
    m.length === 3
      ? m.split("").map((c) => c + c).join("")
      : m;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.round(clamp(n, 0, 255)).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsv(r: number, g: number, b: number): HSV {
  const rn = r / 255,
    gn = g / 255,
    bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function hsvToRgb(h: number, s: number, v: number): RGB {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

// ─── Saved color slots ────────────────────
export const NUM_SAVED_SLOTS = 6;
export const DEFAULT_SAVED_COLORS: string[] = Array(NUM_SAVED_SLOTS).fill("#ffffff");

// ─── Saved Slots UI component ─────────────────────────────────────────────
interface SavedSlotsProps {
  slots: string[];
  selectedIndex: number | null;
  onSelect: (index: number) => void;
  onApply: (index: number) => void;
}

export function SavedSlots({
  slots,
  selectedIndex,
  onSelect,
  onApply,
}: SavedSlotsProps) {
  return (
    <div className="flex flex-col gap-1.5 mt-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
        Saved
      </span>
      <div className="grid grid-cols-6 gap-1.5">
        {slots.map((c, i) => {
          const isSelected = i === selectedIndex;
          return (
            <button
              key={i}
              type="button"
              title={`${c}${isSelected ? " (selected)" : " — click to select, double-click to apply"}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelect(i)}
              onDoubleClick={() => onApply(i)}
              className={`h-6 w-6 rounded-md border transition-transform hover:scale-110 ${
                isSelected
                  ? "border-emerald-500 ring-2 ring-emerald-500/40"
                  : "border-zinc-200 dark:border-zinc-700 hover:ring-2 hover:ring-zinc-400"
              }`}
              style={{ backgroundColor: c }}
              aria-label={`Saved color slot ${i + 1}: ${c}${isSelected ? " (selected)" : ""}`}
              aria-pressed={isSelected}
            />
          );
        })}
      </div>
    </div>
  );
}

// ─── Custom Color Picker (HSV) ────────────────────────────────────────────

interface CustomColorPickerProps {
  color: string;
  onChange: (hex: string) => void;
  onApply: (hex: string) => void;
}

export function CustomColorPicker({
  color,
  onChange,
  onApply,
}: CustomColorPickerProps) {
  const initial = hexToRgb(color) ?? { r: 234, g: 88, b: 12 };
  const [hsv, setHsv] = useState<HSV>(() =>
    rgbToHsv(initial.r, initial.g, initial.b)
  );
  const [hexInput, setHexInput] = useState<string>(color);
  const dragging = useRef(false);

  useEffect(() => {
    if (dragging.current) return;
    const rgb = hexToRgb(color);
    if (rgb) {
      setHsv(rgbToHsv(rgb.r, rgb.g, rgb.b));
      setHexInput(color);
    }
  }, [color]);
  const update = useCallback(
    (next: HSV) => {
      const { r, g, b } = hsvToRgb(next.h, next.s, next.v);
      const hex = rgbToHex(r, g, b);
      setHsv(next);
      setHexInput(hex);
      onChange(hex);
    },
    [onChange]
  );

  // ── SV (saturation/value) panel ──
  const svRef = useRef<HTMLDivElement | null>(null);

  const computeSv = useCallback(
    (clientX: number, clientY: number): HSV => {
      const el = svRef.current;
      const rect = el?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return hsv;
      const x = clamp((clientX - rect.left) / rect.width, 0, 1);
      const y = clamp((clientY - rect.top) / rect.height, 0, 1);
      return { h: hsv.h, s: x, v: 1 - y };
    },
    [hsv]
  );

  const onSvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    update(computeSv(e.clientX, e.clientY));
  };
  const onSvPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    e.preventDefault();
    update(computeSv(e.clientX, e.clientY));
  };
  const onSvPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    e.preventDefault();
    dragging.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
    update(computeSv(e.clientX, e.clientY));
  };

  // ── Hue slider ──
  const hueRef = useRef<HTMLDivElement | null>(null);

  const computeHue = useCallback(
    (clientX: number): HSV => {
      const el = hueRef.current;
      const rect = el?.getBoundingClientRect();
      if (!rect || rect.width === 0) return hsv;
      const x = clamp((clientX - rect.left) / rect.width, 0, 1);
      return { h: x * 360, s: hsv.s, v: hsv.v };
    },
    [hsv]
  );

  const onHuePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    update(computeHue(e.clientX));
  };
  const onHuePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    e.preventDefault();
    update(computeHue(e.clientX));
  };
  const onHuePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    e.preventDefault();
    dragging.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
    update(computeHue(e.clientX));
  };

  // ── HEX text input ──
  const onHexKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const rgb = hexToRgb(hexInput);
      if (rgb) {
        update(rgbToHsv(rgb.r, rgb.g, rgb.b));
      }
    }
  };
  const onHexBlur = () => {
    const rgb = hexToRgb(hexInput);
    if (rgb) {
      setHsv(rgbToHsv(rgb.r, rgb.g, rgb.b));
    } else {
      const { r, g, b } = hsvToRgb(hsv.h, hsv.s, hsv.v);
      setHexInput(rgbToHex(r, g, b));
    }
  };

  const { r: cr, g: cg, b: cb } = hsvToRgb(hsv.h, hsv.s, hsv.v);
  const currentHex = rgbToHex(cr, cg, cb);
  const pure = hsvToRgb(hsv.h, 1, 1);
  const pureHueHex = rgbToHex(pure.r, pure.g, pure.b);

  return (
    <div className="flex flex-col gap-2 w-full select-none">
      {/* Saturation/Value panel */}
      <div
        ref={svRef}
        onPointerDown={onSvPointerDown}
        onPointerMove={onSvPointerMove}
        onPointerUp={onSvPointerUp}
        className="relative h-28 w-full rounded-md cursor-crosshair touch-none overflow-hidden"
        style={{
          backgroundColor: pureHueHex,
          backgroundImage:
            "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
        }}
      >
        <div
          className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white shadow-md pointer-events-none"
          style={{
            left: `${hsv.s * 100}%`,
            top: `${(1 - hsv.v) * 100}%`,
            backgroundColor: currentHex,
          }}
        />
      </div>

      {/* Hue slider */}
      <div
        ref={hueRef}
        onPointerDown={onHuePointerDown}
        onPointerMove={onHuePointerMove}
        onPointerUp={onHuePointerUp}
        className="relative h-3 w-full rounded-full cursor-pointer touch-none"
        style={{
          background:
            "linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)",
        }}
      >
        <div
          className="absolute top-1/2 w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white shadow-md pointer-events-none"
          style={{
            left: `${(hsv.h / 360) * 100}%`,
            backgroundColor: pureHueHex,
          }}
        />
      </div>

      {/* HEX input + live preview swatch + Apply (✓) button */}
      <div className="flex items-center gap-2">
        <div
          className="h-8 w-8 shrink-0 rounded-md border border-zinc-200 dark:border-zinc-700"
          style={{ backgroundColor: currentHex }}
          aria-hidden
        />
        <input
          type="text"
          value={hexInput}
          onChange={(e) => setHexInput(e.target.value)}
          onKeyDown={onHexKeyDown}
          onBlur={onHexBlur}
          placeholder="#hex"
          maxLength={7}
          className="flex h-8 w-full min-w-0 rounded-md border border-zinc-300 dark:border-zinc-700 bg-transparent px-2 text-xs font-mono shadow-xs outline-none transition focus-visible:border-orange-400 focus-visible:ring-2 focus-visible:ring-orange-400/30"
          aria-label="Hex color"
          spellCheck={false}
          autoComplete="off"
        />
        {/* Apply. */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onApply(currentHex)}
          className="flex items-center justify-center h-8 w-8 shrink-0 rounded-md bg-emerald-500 text-white hover:bg-emerald-600 transition-colors"
          title="Apply & save to selected slot"
          aria-label="Apply color"
        >
          <Check className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
