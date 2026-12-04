import { registerDecorator, type ValidationOptions } from 'class-validator';

/** Languages content can be written in (docs/admin-redesign-plan.md D5). */
export const CONTENT_LOCALES = ['en', 'ml', 'hi'] as const;
export type ContentLocale = (typeof CONTENT_LOCALES)[number];

/**
 * Problems with a localized `{ en, ml, hi }` value, or [] when it is fine.
 * Only known languages are allowed; `requireEn` makes English mandatory
 * because learners fall back to it.
 */
export function localizedTextErrors(
  value: unknown,
  opts: { max: number; requireEn?: boolean },
): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return ['must be an object like { "en": "...", "ml": "...", "hi": "..." }'];
  }
  const errors: string[] = [];
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (!(CONTENT_LOCALES as readonly string[]).includes(k)) {
      errors.push(
        `has unknown language "${k}" (use ${CONTENT_LOCALES.join(', ')})`,
      );
    } else if (typeof v !== 'string') {
      errors.push(`.${k} must be text`);
    } else if (v.length > opts.max) {
      errors.push(`.${k} is longer than ${opts.max} characters`);
    }
  }
  const en = (value as Record<string, unknown>).en;
  if (opts.requireEn && (typeof en !== 'string' || !en.trim())) {
    errors.push('.en (English) is required');
  }
  return errors;
}

export function IsLocalizedText(
  opts: { max: number; requireEn?: boolean },
  validationOptions?: ValidationOptions,
) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isLocalizedText',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate: (value: unknown) =>
          localizedTextErrors(value, opts).length === 0,
        defaultMessage: (args) =>
          `${args?.property} ${localizedTextErrors(args?.value, opts).join('; ')}`,
      },
    });
}

/** The text in the wanted language, falling back to English, then any. */
export function pickLocalized(
  value: unknown,
  locale: ContentLocale = 'en',
): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const map = value as Record<string, unknown>;
    for (const key of [locale, 'en', ...CONTENT_LOCALES]) {
      const v = map[key];
      if (typeof v === 'string' && v.trim()) return v;
    }
  }
  return '';
}
