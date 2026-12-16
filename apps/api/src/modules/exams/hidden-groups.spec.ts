import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateExamDto } from '../questions/dto/taxonomy.dto';
import { SearchService } from '../search/search.service';
import { ExamsService } from './exams.service';

const shown = [{ OR: [{ level: null }, { group: { isActive: true } }] }];

describe('hidden groups', () => {
  it('are not opened by slug', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    await new ExamsService({ exam: { findFirst } } as never).getBySlug('x');
    expect(findFirst.mock.calls[0][0].where.AND).toEqual(shown);
  });

  it('are not found by search', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new SearchService({ exam: { findMany } } as never);
    await (
      service as unknown as { searchExams(q: string, t: number): Promise<void> }
    ).searchExams('x', 5);
    expect(findMany.mock.calls[0][0].where.AND).toEqual(shown);
  });

  it('an empty group code is a validation error', async () => {
    const dto = plainToInstance(CreateExamDto, {
      slug: 'ab',
      code: 'AB',
      name: { en: 'A' },
      level: '',
    });
    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toEqual(['level']);
  });
});
