"use client";

import { useRef, useState, type ClipboardEvent, type FocusEvent, type KeyboardEvent } from "react";
import { format, parseISO } from "date-fns";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { parseTypedDate } from "@/lib/date-input";
import { cn } from "@/lib/utils";

interface DatePickerProps {
  value?: string;
  onChange: (value: string) => void;
  /** Read out for the box (e.g. "From"); the box itself always shows dd / mm / yyyy. */
  placeholder?: string;
  className?: string;
}

type Part = "day" | "month" | "year";
type Parts = Record<Part, string>;

const PARTS: Part[] = ["day", "month", "year"];
const LENGTH: Record<Part, number> = { day: 2, month: 2, year: 4 };
const MAX: Record<Part, number> = { day: 31, month: 12, year: 2100 };
const MIN: Record<Part, number> = { day: 1, month: 1, year: 1900 };
const HINT: Record<Part, string> = { day: "dd", month: "mm", year: "yyyy" };
const LABEL: Record<Part, string> = { day: "Day", month: "Month", year: "Year" };
const EMPTY: Parts = { day: "", month: "", year: "" };

const START = new Date(2000, 0);
const END = new Date(new Date().getFullYear() + 5, 11);

function partsOf(value: string | undefined): Parts {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  return match ? { day: match[3], month: match[2], year: match[1] } : EMPTY;
}

const isEmpty = (parts: Parts) => !parts.day && !parts.month && !parts.year;
const padded = (part: Part, text: string) => (part !== "year" && text.length === 1 ? text.padStart(2, "0") : text);

/**
 * A date in three boxes, dd / mm / yyyy (as HeroUI's date field): type the digits and the cursor
 * moves on by itself, arrow up / down step a part, Backspace goes back, a pasted date fills all
 * three. The calendar (month and year dropdowns) picks one too. The value is yyyy-MM-dd; clearing
 * the three boxes clears it. A date that doesn't exist (31 / 02) is not kept.
 */
export function DatePicker({ value, onChange, placeholder, className }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [parts, setParts] = useState<Parts>(() => partsOf(value));
  const [editing, setEditing] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const inputs = { day: useRef<HTMLInputElement>(null), month: useRef<HTMLInputElement>(null), year: useRef<HTMLInputElement>(null) };
  // The next digit typed in a part that was just entered replaces it rather than adding to it.
  const fresh = useRef(true);
  const selectedDate = value && /^\d{4}-\d{2}-\d{2}/.test(value) ? parseISO(value.slice(0, 10)) : undefined;

  // Changed from outside (form reset, another field): show it, unless the user is typing.
  const [shownValue, setShownValue] = useState(value);
  if (value !== shownValue && !editing) {
    setShownValue(value);
    setParts(partsOf(value));
    setInvalid(false);
  }

  const focus = (part: Part) => {
    const input = inputs[part].current;
    if (!input) return;
    input.focus();
    input.select();
  };

  /** Hands the date on as soon as all three parts make one (or all are cleared). */
  const update = (next: Parts) => {
    setParts(next);
    if (isEmpty(next)) {
      setInvalid(false);
      if (value) onChange("");
      return;
    }
    // Only a whole date: "3" while the day is still being typed is not the 3rd yet.
    if (next.day.length === 2 && next.month.length === 2 && next.year.length === 4) {
      const iso = parseTypedDate(`${next.day}/${next.month}/${next.year}`);
      setInvalid(!iso);
      if (iso && iso !== value?.slice(0, 10)) onChange(iso);
    }
  };

  const keyDown = (part: Part, event: KeyboardEvent<HTMLInputElement>) => {
    const index = PARTS.indexOf(part);
    const current = parts[part];
    const previous = PARTS[index - 1];
    const following = PARTS[index + 1];
    const moveOn = (text: string) => {
      fresh.current = true;
      update({ ...parts, [part]: padded(part, text) });
      if (following) focus(following);
    };

    if (/^\d$/.test(event.key)) {
      event.preventDefault();
      let text = fresh.current || current.length >= LENGTH[part] ? event.key : current + event.key;
      if (text.length > LENGTH[part]) text = event.key;
      fresh.current = false;
      // Full, or no second digit could follow (4 for the day, 2 for the month): on to the next part.
      if (part !== "year" && (text.length === LENGTH[part] || Number(text) * 10 > MAX[part])) return moveOn(text);
      update({ ...parts, [part]: text });
      return;
    }
    switch (event.key) {
      case "Backspace":
        event.preventDefault();
        if (current) {
          fresh.current = false;
          update({ ...parts, [part]: current.slice(0, -1) });
        } else if (previous) {
          fresh.current = false;
          inputs[previous].current?.focus();
        }
        return;
      case "Delete":
        event.preventDefault();
        update({ ...parts, [part]: "" });
        return;
      case "ArrowLeft":
        event.preventDefault();
        if (previous) focus(previous);
        fresh.current = true;
        return;
      case "ArrowRight":
        event.preventDefault();
        if (following) focus(following);
        fresh.current = true;
        return;
      case "ArrowUp":
      case "ArrowDown": {
        event.preventDefault();
        if (event.key === "ArrowDown" && event.altKey) return setOpen(true);
        const step = event.key === "ArrowUp" ? 1 : -1;
        const start = current ? Number(current) : part === "year" ? new Date().getFullYear() - step : step > 0 ? MIN[part] - 1 : MAX[part] + 1;
        let next = start + step;
        if (next > MAX[part]) next = MIN[part];
        if (next < MIN[part]) next = MAX[part];
        fresh.current = true;
        update({ ...parts, [part]: padded(part, String(next)) });
        return;
      }
      case "/":
      case "-":
      case ".":
      case " ":
        event.preventDefault();
        if (current) moveOn(current);
        return;
      case "Enter":
        event.preventDefault();
        box.current?.querySelector<HTMLInputElement>("input")?.blur();
        return;
      default:
        // Letters and the like don't go in; Tab, shortcuts and so on work as usual.
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) event.preventDefault();
    }
  };

  const paste = (event: ClipboardEvent<HTMLInputElement>) => {
    const iso = parseTypedDate(event.clipboardData.getData("text"));
    if (!iso) return;
    event.preventDefault();
    update(partsOf(iso));
  };

  /** Leaving the box: a part-typed or impossible date goes back to the last good one. */
  const leave = (event: FocusEvent<HTMLDivElement>) => {
    if (box.current?.contains(event.relatedTarget as Node | null)) return;
    setEditing(false);
    fresh.current = true;
    if (isEmpty(parts)) return;
    const iso = parts.day && parts.month && parts.year ? parseTypedDate(`${parts.day}/${parts.month}/${parts.year}`) : null;
    if (iso) {
      setParts(partsOf(iso));
      setInvalid(false);
      if (iso !== value?.slice(0, 10)) onChange(iso);
      return;
    }
    toast.warning(`${parts.day || "dd"}/${parts.month || "mm"}/${parts.year || "yyyy"} is not a date. Fill day, month and year, e.g. 30/12/2026.`);
    setParts(partsOf(value));
    setInvalid(false);
  };

  return (
    <div
      ref={box}
      role="group"
      aria-label={placeholder ?? "Date"}
      data-invalid={invalid || undefined}
      data-field-picker=""
      onFocus={() => setEditing(true)}
      onBlur={leave}
      onMouseDown={(event) => {
        // A click on the box (not on a part or the calendar button) starts at the first empty part.
        if ((event.target as HTMLElement).closest("input, button")) return;
        event.preventDefault();
        focus(PARTS.find((part) => !parts[part]) ?? "day");
      }}
      className={cn(
        "flex h-8 w-full min-w-0 cursor-text items-center rounded-lg border border-input bg-card pl-3 text-sm tabular-nums transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 data-[invalid]:border-destructive dark:bg-input/30",
        className,
      )}
    >
      {PARTS.map((part, index) => (
        <span key={part} className="flex items-center">
          {index ? <span className="px-1 text-muted-foreground select-none">/</span> : null}
          <input
            ref={inputs[part]}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-label={LABEL[part]}
            value={parts[part]}
            placeholder={HINT[part]}
            onFocus={(event) => {
              fresh.current = true;
              event.target.select();
            }}
            onKeyDown={(event) => keyDown(part, event)}
            onPaste={paste}
            // The app's global :focus-visible ring would draw round each part; the whole box shows focus instead.
            style={{ outline: "none" }}
            onChange={(event) => update({ ...parts, [part]: event.target.value.replace(/\D/g, "").slice(0, LENGTH[part]) })}
            className={cn(
              "rounded-sm bg-transparent p-0 text-center caret-transparent outline-none placeholder:text-muted-foreground focus:bg-primary/15 focus:text-foreground",
              part === "year" ? "w-[4.6ch]" : "w-[2.9ch]",
            )}
          />
        </span>
      ))}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label="Open calendar"
              className="ml-auto flex h-full shrink-0 items-center px-2 text-muted-foreground hover:text-foreground"
            />
          }
        >
          <CalendarBlankIcon size={15} />
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="single"
            captionLayout="dropdown"
            startMonth={START}
            endMonth={END}
            selected={selectedDate}
            defaultMonth={selectedDate}
            onSelect={(date) => {
              if (!date) return;
              const picked = format(date, "yyyy-MM-dd");
              setParts(partsOf(picked));
              setInvalid(false);
              onChange(picked);
              setOpen(false);
            }}
            autoFocus
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
