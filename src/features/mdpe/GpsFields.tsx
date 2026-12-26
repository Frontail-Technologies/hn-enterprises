"use client";

import { useState, type ReactNode } from "react";
import { FormField } from "@/components/shared/FormField";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { gpsText, looksSwapped, parseCoordinate, parsePair, type Axis } from "./gps";

/**
 * A lat / long pair, as the HDD shot and the MDPE line take it: decimal or degrees-minutes-seconds,
 * and a "lat, long" pair pasted into either box fills both. A wrong value says what is wrong; a
 * value that reads fine is kept as a decimal (6 places).
 */
export function GpsFields({
  label,
  lat,
  lng,
  onChange,
  note,
  className,
  inputClassName,
}: {
  /** "Start" -> "Start lat" / "Start long". */
  label: string;
  lat: string;
  lng: string;
  onChange: (lat: string, lng: string) => void;
  /** Under both boxes, e.g. "From line, check on site". */
  note?: ReactNode;
  className?: string;
  inputClassName?: string;
}) {
  const swapped = looksSwapped(parseCoordinate(lat, "lat").raw ?? null, parseCoordinate(lng, "lng").raw ?? null);
  return (
    <div className={cn("contents", className)}>
      <GpsBox label={`${label} lat`} axis="lat" value={lat} swapped={swapped} className={inputClassName} onChange={(value) => onChange(value, lng)} onPair={(pair) => onChange(gpsText(pair.lat), gpsText(pair.lng))} />
      <GpsBox label={`${label} long`} axis="lng" value={lng} swapped={swapped} className={inputClassName} onChange={(value) => onChange(lat, value)} onPair={(pair) => onChange(gpsText(pair.lat), gpsText(pair.lng))} />
      {swapped ? <p className="col-span-full -mt-1 text-xs font-medium text-destructive">{label}: lat and long look swapped.</p> : null}
      {note ? <p className="col-span-full -mt-1 text-xs font-medium text-warning-foreground">{note}</p> : null}
    </div>
  );
}

function GpsBox({
  label,
  axis,
  value,
  swapped,
  className,
  onChange,
  onPair,
}: {
  label: string;
  axis: Axis;
  value: string;
  swapped: boolean;
  className?: string;
  onChange: (value: string) => void;
  onPair: (pair: { lat: number; lng: number }) => void;
}) {
  // While typing, the text stays as typed; once it reads as a DMS value it is turned into a decimal on leaving the box.
  const [focused, setFocused] = useState(false);
  const parsed = parseCoordinate(value, axis);
  // Swapped lat / long: one message for the pair (under both boxes) instead of a range error here.
  const error = !focused && value.trim() && !swapped ? parsed.error : undefined;
  return (
    <FormField label={label}>
      <Input
        className={className}
        inputMode="text"
        value={value}
        aria-invalid={error || swapped ? true : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          if (parsed.value != null && gpsText(parsed.value) !== value.trim() && !/^-?\d+(\.\d+)?$/.test(value.trim())) onChange(gpsText(parsed.value));
        }}
        onPaste={(event) => {
          const pair = parsePair(event.clipboardData.getData("text"));
          if (!pair) return;
          event.preventDefault();
          onPair(pair);
        }}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </FormField>
  );
}
