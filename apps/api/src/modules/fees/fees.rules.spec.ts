describe('fee installment split rules', () => {
  function splitInstallments(netInPaise: number, count: number) {
    const n = Math.max(1, count);
    const base = Math.floor(netInPaise / n);
    const remainder = netInPaise - base * n;
    return Array.from(
      { length: n },
      (_, i) => base + (i === n - 1 ? remainder : 0),
    );
  }

  it('splits evenly when divisible', () => {
    expect(splitInstallments(30000, 3)).toEqual([10000, 10000, 10000]);
  });

  it('puts remainder on last installment', () => {
    expect(splitInstallments(10001, 3)).toEqual([3333, 3333, 3335]);
  });

  it('treats single installment as full net', () => {
    expect(splitInstallments(50000, 1)).toEqual([50000]);
  });
});

describe('fee overdue pending amount', () => {
  it('computes remaining for overdue installment', () => {
    const amount = 10000;
    const paid = 2500;
    expect(Math.max(0, amount - paid)).toBe(7500);
  });
});
