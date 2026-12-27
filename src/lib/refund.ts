/** Same rounding as create_return: partial returns add up to exactly the amount paid. */
export const returnValue = (netPaise: number, sold: number, already: number, qty: number) =>
  Math.round((netPaise * (already + qty)) / sold) - Math.round((netPaise * already) / sold);
