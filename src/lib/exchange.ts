export const exchangeDifference = (oldPaid: number, newTotal: number) =>
  ({ pay: Math.max(0, newTotal - oldPaid), surplus: Math.max(0, oldPaid - newTotal) });
