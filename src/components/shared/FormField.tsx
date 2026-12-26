"use client";

import { createContext, useContext, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Floating labels (outlined style), on for the whole app: the label sits inside the empty field
 * and moves up onto its border on focus or once there is a value. The look lives in globals.css
 * ([data-floating-field]). A field whose control is not a text box, dropdown or date (file upload,
 * checkboxes, digit boxes...) keeps its label above it. <StaticLabels> turns it off for a part.
 */
const FloatingLabelsContext = createContext(true);

export function FloatingLabels({ children }: { children: ReactNode }) {
  return <FloatingLabelsContext.Provider value>{children}</FloatingLabelsContext.Provider>;
}

export function StaticLabels({ children }: { children: ReactNode }) {
  return <FloatingLabelsContext.Provider value={false}>{children}</FloatingLabelsContext.Provider>;
}

/** The field's own control: a text box, a dropdown or a picker that sits directly in the field. */
const CONTROL = ':scope > :is(input:not([type="checkbox"], [type="radio"], [type="file"], [type="hidden"]), textarea, [data-slot="select-trigger"], [data-field-picker])';

export function FormField({
  label,
  children,
  className,
  required,
  helper,
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
  required?: boolean;
  helper?: string;
}) {
  const floating = useContext(FloatingLabelsContext);
  const id = useId();
  const field = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLLabelElement>(null);

  // Ties the <label> to the control (its own id if it has one) and gives an empty text box a blank
  // placeholder, so CSS can tell empty from filled. Only attributes React does not set are touched.
  useLayoutEffect(() => {
    if (!floating) return;
    const control = field.current?.querySelector<HTMLElement>(CONTROL);
    if (!control || !labelRef.current) return;
    if (!control.id) control.id = id;
    labelRef.current.htmlFor = control.id;
    if ((control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) && !control.getAttribute("placeholder")) control.setAttribute("placeholder", " ");
  });

  if (floating) {
    return (
      <div className={cn("space-y-1", className)}>
        <div ref={field} data-floating-field="">
          {children}
          <label ref={labelRef} data-slot="floating-label">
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
