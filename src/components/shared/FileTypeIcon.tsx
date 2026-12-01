/**
 * File icon like the ones on a computer: a white page with a folded corner and
 * a coloured badge with the type (PDF red, Word blue, Excel green, image
 * purple...). Drawn on a 40x48 grid. Same look as the mobile app's icon.
 */
type FileKind = { label: string; color: string };

const KINDS: Record<string, FileKind> = {
  pdf: { label: "PDF", color: "#E5252A" },
  doc: { label: "DOC", color: "#2B579A" },
  docx: { label: "DOC", color: "#2B579A" },
  xls: { label: "XLS", color: "#1D7044" },
  xlsx: { label: "XLS", color: "#1D7044" },
  csv: { label: "CSV", color: "#1D7044" },
  jpg: { label: "JPG", color: "#7C3AED" },
  jpeg: { label: "JPG", color: "#7C3AED" },
  png: { label: "PNG", color: "#0891B2" },
  webp: { label: "IMG", color: "#0891B2" },
  heic: { label: "IMG", color: "#0891B2" },
  heif: { label: "IMG", color: "#0891B2" },
  gif: { label: "GIF", color: "#0891B2" },
  zip: { label: "ZIP", color: "#B45309" },
  txt: { label: "TXT", color: "#475569" },
};

const MIME_EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "text/csv": "csv",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};

/** The type badge for a file name / URL / mime type ("FILE" when unknown). */
export function fileKind(name?: string | null, mimeType?: string | null): FileKind {
  const ext = /\.([a-z0-9]{2,5})(?:$|[?#])/i.exec(name ?? "")?.[1]?.toLowerCase();
  const fromMime = mimeType ? MIME_EXT[mimeType.toLowerCase()] : undefined;
  return KINDS[ext ?? ""] ?? KINDS[fromMime ?? ""] ?? { label: "FILE", color: "#64748B" };
}

export function FileTypeIcon({
  name,
  mimeType,
  size = 40,
  className,
}: {
  name?: string | null;
  mimeType?: string | null;
  /** Height in px; the width follows the page shape. */
  size?: number;
  className?: string;
}) {
  const kind = fileKind(name, mimeType);
  return (
    <svg
      width={Math.round(size * (40 / 48))}
      height={size}
      viewBox="0 0 40 48"
      className={className}
      role="img"
      aria-label={`${kind.label} file`}
    >
      <path d="M5 2h21l10 10v32a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth={1.5} />
      <path d="M26 2v8a2 2 0 0 0 2 2h8" fill="#E2E8F0" stroke="#CBD5E1" strokeWidth={1.5} strokeLinejoin="round" />
      <path d="M9 17h14M9 21h18" stroke="#E2E8F0" strokeWidth={2} strokeLinecap="round" />
      <rect x={0} y={26} width={30} height={13} rx={2.5} fill={kind.color} />
      <text
        x={15}
        y={35.6}
        fill="#FFFFFF"
        fontSize={kind.label.length > 3 ? 7.5 : 9}
        fontWeight={700}
        textAnchor="middle"
        fontFamily="Inter, system-ui, sans-serif"
      >
        {kind.label}
      </text>
    </svg>
  );
}
