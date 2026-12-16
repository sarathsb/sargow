/** A hidden group's classes are not listed, searched or opened by learners. */
export const inShownGroup = () => [
  { OR: [{ level: null }, { group: { isActive: true } }] },
];
