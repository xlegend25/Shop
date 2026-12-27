/** digit_map: 10 different letters for digits 0..9. Codes may repeat; the barcode number is the identity. */
export const validMap = (map: string) => /^[A-Z]{10}$/.test(map) && new Set(map).size === 10;

export function encode(qty: number, costPaise: number, map: string): string | null {
  if (!validMap(map) || !Number.isInteger(qty) || qty < 1 || costPaise < 100 || costPaise % 100 !== 0) return null;
  return `${qty}-${[...String(costPaise / 100)].map((d) => map[+d]).join('')}`;
}
export function decode(code: string, map: string): { qty: number; costPaise: number } | null {
  const m = /^([1-9]\d*)-([A-Z]+)$/.exec(code.trim().toUpperCase());
  if (!m || !validMap(map)) return null;
  const digits = [...m[2]].map((c) => map.indexOf(c));
  return digits.includes(-1) ? null : { qty: +m[1], costPaise: Number(digits.join('')) * 100 };
}
