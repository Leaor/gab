/**
 * Normalises a North American phone number to E.164 (+1XXXXXXXXXX).
 * Returns null when the input is not a valid 10-digit NANP number.
 */
export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let digits = input.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  if (digits.length !== 10) return null;
  // Area code and exchange cannot start with 0 or 1.
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(digits)) return null;
  return `+1${digits}`;
}

/** Formats an E.164 NANP number for display: (416) 555-0123. */
export function formatPhone(e164: string): string {
  const match = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  if (!match) return e164;
  return `(${match[1]}) ${match[2]}-${match[3]}`;
}

const CA_POSTAL = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][ -]?\d[ABCEGHJ-NPRSTV-Z]\d$/i;
const US_ZIP = /^\d{5}(-\d{4})?$/;

export function isValidPostalCode(value: string, country: "CA" | "US" = "CA"): boolean {
  return (country === "CA" ? CA_POSTAL : US_ZIP).test(value.trim());
}

/** Canonical form: "M5V 2T6" for Canada, unchanged for the US. */
export function normalizePostalCode(value: string, country: "CA" | "US" = "CA"): string {
  const trimmed = value.trim().toUpperCase();
  if (country !== "CA") return trimmed;
  const compact = trimmed.replace(/[ -]/g, "");
  return compact.length === 6 ? `${compact.slice(0, 3)} ${compact.slice(3)}` : trimmed;
}
