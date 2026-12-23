export function normalizeEnrollmentCode(input: string): string | null {
  const compact = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (/^VX[A-Z0-9]{8}$/.test(compact)) return `VX-${compact.slice(2, 6)}-${compact.slice(6)}`;
  if (/^VX[A-F0-9]{24}$/.test(compact)) return `VX-${compact.slice(2)}`;
  return null;
}
