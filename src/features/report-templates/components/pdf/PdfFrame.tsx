"use client";

import { useState, type ReactElement } from "react";
import { usePDF } from "@react-pdf/renderer";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";

/**
 * PDF preview that adds nothing to the browser history. react-pdf's viewer points one
 * iframe at each new PDF it makes, and every such change was a history entry, so Back
 * walked into old, already-freed PDFs ("It may have been moved, edited, or deleted").
 * Here the PDF is made once per `signature`, and a new iframe is created with the PDF
 * already in its address (a new frame's first page is not a history step).
 */
export function PdfFrame({ document, signature }: { document: ReactElement; signature: string }) {
  return <FrozenPdf key={signature} document={document} />;
}

function FrozenPdf({ document }: { document: ReactElement }) {
  const [frozen] = useState(document);
  const [instance] = usePDF({ document: frozen as never });
  // The document never changes here, so the PDF is made once; show it when it is ready.
  const url = instance.loading ? null : instance.url;

  if (instance.error) {
    return <p className="p-6 text-center text-sm text-destructive">Couldn&apos;t make the PDF: {String(instance.error)}</p>;
  }
  if (!url) {
    return (
      <div className="grid h-full min-h-[400px] place-items-center">
        <LoadingSpinner />
      </div>
    );
  }
  return <iframe key={url} src={url} title="PDF preview" className="h-full w-full border-0" />;
}
