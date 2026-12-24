/** The laying / commissioning sheet of a size in the client's Excel ("32MM LAYING", "90MM COMMISNING"…). */
export function layingSheetNames(size: string, kind: "laying" | "commissioning") {
  return kind === "laying" ? [`${size}MM LAYING`] : [`${size}MM COMMISNING`, `${size}MM COMMISSIONING`];
}
