import { describe, expect, it } from 'vitest';
import { userListQuery } from './api';

const params = { page: 1, limit: 25, sort: null, search: '', filters: {} };

describe('userListQuery', () => {
  it('asks only for learners, so staff stay under Staff & roles', () => {
    expect(userListQuery(params).kind).toBe('learner');
  });

  it('keeps learners only when an old link asks for staff', () => {
    expect(userListQuery({ ...params, filters: { kind: 'staff' } }).kind).toBe('learner');
  });
});
