const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(value: number) {
  if (value < 20) return ONES[value];
  const ones = value % 10;
  return ones ? `${TENS[Math.floor(value / 10)]}-${ONES[ones]}` : TENS[Math.floor(value / 10)];
}

function belowThousand(value: number) {
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  return [hundreds ? `${ONES[hundreds]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}

/** A whole number in Indian words: crore, lakh, thousand ("Fifty-Nine Lakh Sixty-Four Thousand Six Hundred Eleven"). */
export function indianWords(value: number): string {
  const whole = Math.floor(Math.abs(value));
  if (whole === 0) return "Zero";
  const crore = Math.floor(whole / 10_000_000);
  const lakh = Math.floor((whole % 10_000_000) / 100_000);
  const thousand = Math.floor((whole % 100_000) / 1000);
  const rest = whole % 1000;
  return [
    crore ? `${crore >= 1000 ? indianWords(crore) : belowThousand(crore)} Crore` : "",
    lakh ? `${belowHundred(lakh)} Lakh` : "",
    thousand ? `${belowHundred(thousand)} Thousand` : "",
    rest ? belowThousand(rest) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** "Rupees Sixty-One Lakh Twenty Thousand Two Hundred Ten and Three Paise Only". */
export function rupeesInWords(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const paise = Math.round((rounded - Math.floor(rounded)) * 100);
  return `Rupees ${indianWords(rounded)}${paise ? ` and ${belowHundred(paise)} Paise` : ""} Only`;
}
