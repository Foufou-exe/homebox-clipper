/** Lowercase and accent-free: "etagere" finds "Étagère". Moved from LocationPicker.vue (spec 014), unchanged. */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .replaceAll('œ', 'oe')
    .replaceAll('æ', 'ae')
    .replaceAll('ĳ', 'ij')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}
