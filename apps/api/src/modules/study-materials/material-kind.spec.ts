import { MaterialKind } from '@prisma/client';
import { kindFromLegacyType } from './material-kind';

describe('kindFromLegacyType', () => {
  it.each([
    ['NOTES', MaterialKind.NOTE],
    ['note', MaterialKind.NOTE],
    ['NOTE_SHORT', MaterialKind.NOTE],
    ['TEXT', MaterialKind.NOTE],
    ['PDF', MaterialKind.PDF],
    ['pdf', MaterialKind.PDF],
    ['VIDEO', MaterialKind.VIDEO],
    ['IMAGE', MaterialKind.IMAGE],
    ['something-else', MaterialKind.PDF],
    [null, MaterialKind.PDF],
    [undefined, MaterialKind.PDF],
  ])('%s → %s', (input, expected) => {
    expect(kindFromLegacyType(input)).toBe(expected);
  });
});
