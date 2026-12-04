import { ValidationPipe } from '@nestjs/common';
import { SaveExamChecklistDto } from './dto/exam-checklist.dto';
import {
  AdminExamChecklistController,
  ExamChecklistController,
} from './exam-checklist.controller';

const text = { en: 'Pens', ml: 'പേന' };

describe('exam-day checklist', () => {
  it('returns null sections until staff save one', async () => {
    const prisma = {
      examDayChecklist: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    await expect(
      new ExamChecklistController(prisma as never).get(),
    ).resolves.toEqual({ sections: null, updatedAt: null });
  });

  it('only lets publishers change it', () => {
    for (const method of ['get', 'save', 'reset'] as const) {
      expect(
        Reflect.getMetadata(
          'permissions',
          AdminExamChecklistController.prototype[method],
        ),
      ).toEqual(['content.publish']);
    }
  });

  it('requires both languages', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });
    const meta = { type: 'body' as const, metatype: SaveExamChecklistDto };
    await expect(
      pipe.transform({ sections: [{ title: text, items: [text] }] }, meta),
    ).resolves.toBeDefined();
    await expect(
      pipe.transform(
        { sections: [{ title: text, items: [{ en: 'Pens' }] }] },
        meta,
      ),
    ).rejects.toThrow();
  });
});
