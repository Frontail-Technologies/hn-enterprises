"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { parseTypedDate, typedDateText } from "@/lib/date-input";
import { cn } from "@/lib/utils";

interface DatePickerProps {
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

const START = new Date(2000, 0);
const END = new Date(new Date().getFullYear() + 5, 11);

/**
 * A date, typed (30/12/2026, 30-12-26, 30122026, 30 Dec 2026...) or picked from the calendar
 * (month and year dropdowns, to reach old dates quickly). The value is yyyy-MM-dd; emptying the
 * box clears it. A date that can't be read is not kept: the box goes back to the last good one.
 */
export function DatePicker({ value, onChange, placeholder = "dd/mm/yyyy", className }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(() => typedDateText(value));
  const [editing, setEditing] = useState(false);
  const selectedDate = value && /^\d{4}-\d{2}-\d{2}/.test(value) ? parseISO(value.slice(0, 10)) : undefined;

  // Changed from outside (form reset, another field): show it, unless the user is typing.
  const [shownValue, setShownValue] = useState(value);
  if (value !== shownValue && !editing) {
    setShownValue(value);
    setText(typedDateText(value));
  }

  const commit = () => {
    setEditing(false);
    const typed = text.trim();
    if (!typed) {
      if (value) onChange("");
      return;
    }
    const parsed = parseTypedDate(typed);
    if (!parsed) {
      toast.warning(`Couldn't read "${typed}" as a date. Type it as dd/mm/yyyy, e.g. 30/12/2026.`);
      setText(typedDateText(value));
      return;
    }
    setText(typedDateText(parsed));
    if (parsed !== value?.slice(0, 10)) onChange(parsed);
  };

  return (
    <div
      data-field-picker=""
      className={cn(
        "flex h-8 w-full min-w-0 items-center rounded-lg border border-input bg-card text-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
        className,
      )}
    >
      <input
        type="text"
        autoComplete="off"
        value={text}
        placeholder={placeholder}
        onFocus={() => setEditing(true)}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          }
          if (event.key === "ArrowDown" && event.altKey) setOpen(true);
        }}
        className="h-full min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:text-muted-foreground"
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label="Open calendar"
              className="flex h-full shrink-0 items-center px-2 text-muted-foreground hover:text-foreground"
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
              setText(typedDateText(picked));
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
