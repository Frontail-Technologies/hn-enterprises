"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import { FormFieldControlContext } from "@/components/ui/form-field-context";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Floating labels (outlined style): the label sits inside the empty field and moves up onto its
 * border on focus or once there is a value. Turned on for a screen by wrapping it in
 * <FloatingLabels>; the look lives in globals.css ([data-floating-field]).
 */
const FloatingLabelsContext = createContext(false);

export function FloatingLabels({ children }: { children: ReactNode }) {
  return <FloatingLabelsContext.Provider value>{children}</FloatingLabelsContext.Provider>;
}

export function FormField({
  label,
  children,
  className,
  required,
  helper,
}: {
  label: string;
  children: ReactNode;
  className?: string;
  required?: boolean;
  helper?: string;
}) {
  const floating = useContext(FloatingLabelsContext);
  const id = useId();

  if (floating) {
    return (
      <div className={cn("space-y-1", className)}>
        <div data-floating-field="">
          <FormFieldControlContext.Provider value={id}>{children}</FormFieldControlContext.Provider>
          <label htmlFor={id} data-slot="floating-label">
            {label}
            {required ? <span className="ml-0.5 text-destructive">*</span> : null}
          </label>
        </div>
        {helper ? <span className="block text-xs text-muted-foreground">{helper}</span> : null}
      </div>
    );
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-xs font-medium text-foreground">
        {label}
        {required ? <span className="ml-0.5 text-destructive">*</span> : null}
      </Label>
      {children}
      {helper ? <span className="block text-xs text-muted-foreground">{helper}</span> : null}
    </div>
  );
}
