import type { EducationLevel } from '@prisma/client';

/**
 * The classes the learner app shows on Home and Learn, mirrored from
 * apps/mobile/lib/core/catalog/education_catalog.dart (app-catalog.spec.ts
 * fails if the two drift apart). A class goes live in the app when an exam
 * with its slug exists and is PUBLISHED. Kerala school classes come in an
 * English-medium (`-en`) and a Malayalam-medium (`-ml`) version.
 */
export type CatalogTrack = { base: string; en: string; ml: string };
export type CatalogLevel = { code: EducationLevel; en: string; ml: string; mediums: boolean; tracks: CatalogTrack[] };

const kerala = (code: string, en: string, ml: string): CatalogTrack => ({ base: `ker-scert-${code}`, en, ml });
const hse = (year: string, stream: string, en: string, ml: string): CatalogTrack => ({ base: `ker-hse-${year}-${stream}`, en, ml });
const cls = (n: number) => kerala(String(n), `Class ${n}`, `ക്ലാസ് ${n}`);

export const APP_CATALOG: CatalogLevel[] = [
  { code: 'KG', en: 'Kindergarten', ml: 'കിന്റർഗാർട്ടൻ', mediums: true, tracks: [kerala('lkg', 'LKG', 'എൽ.കെ.ജി'), kerala('ukg', 'UKG', 'യു.കെ.ജി')] },
  { code: 'LP', en: 'Lower Primary', ml: 'ലോവർ പ്രൈമറി', mediums: true, tracks: [1, 2, 3, 4].map(cls) },
  { code: 'UP', en: 'Upper Primary', ml: 'അപ്പർ പ്രൈമറി', mediums: true, tracks: [5, 6, 7].map(cls) },
  { code: 'HS', en: 'High School', ml: 'ഹൈസ്കൂൾ', mediums: true, tracks: [8, 9, 10].map(cls) },
  {
    code: 'HSS', en: 'Higher Secondary', ml: 'ഹയർ സെക്കൻഡറി', mediums: true,
    tracks: [
      hse('1', 'science', 'Plus One Science', 'പ്ലസ് വൺ സയൻസ്'),
      hse('1', 'commerce', 'Plus One Commerce', 'പ്ലസ് വൺ കൊമേഴ്സ്'),
      hse('1', 'humanities', 'Plus One Humanities', 'പ്ലസ് വൺ ഹ്യുമാനിറ്റീസ്'),
      hse('2', 'science', 'Plus Two Science', 'പ്ലസ് ടു സയൻസ്'),
      hse('2', 'commerce', 'Plus Two Commerce', 'പ്ലസ് ടു കൊമേഴ്സ്'),
      hse('2', 'humanities', 'Plus Two Humanities', 'പ്ലസ് ടു ഹ്യുമാനിറ്റീസ്'),
    ],
  },
  {
    code: 'UG', en: 'Undergraduate', ml: 'ബിരുദം', mediums: false,
    tracks: [
      { base: 'ug-ba', en: 'B.A.', ml: 'ബി.എ' },
      { base: 'ug-bsc', en: 'B.Sc.', ml: 'ബി.എസ്‌സി' },
      { base: 'ug-bcom', en: 'B.Com.', ml: 'ബി.കോം' },
      { base: 'ug-bba', en: 'BBA', ml: 'ബി.ബി.എ' },
      { base: 'ug-bca', en: 'BCA', ml: 'ബി.സി.എ' },
      { base: 'ug-btech', en: 'B.Tech', ml: 'ബി.ടെക്' },
    ],
  },
  {
    code: 'PG', en: 'Postgraduate', ml: 'ബിരുദാനന്തര ബിരുദം', mediums: false,
    tracks: [
      { base: 'pg-ma', en: 'M.A.', ml: 'എം.എ' },
      { base: 'pg-msc', en: 'M.Sc.', ml: 'എം.എസ്‌സി' },
      { base: 'pg-mcom', en: 'M.Com.', ml: 'എം.കോം' },
      { base: 'pg-mba', en: 'MBA', ml: 'എം.ബി.എ' },
      { base: 'pg-mca', en: 'MCA', ml: 'എം.സി.എ' },
    ],
  },
  {
    code: 'SKILL', en: 'Skills and languages', ml: 'നൈപുണ്യവും ഭാഷകളും', mediums: false,
    tracks: [
      { base: 'skill-english-grammar', en: 'English grammar', ml: 'ഇംഗ്ലീഷ് വ്യാകരണം' },
      { base: 'skill-spoken-english', en: 'Spoken English', ml: 'സ്പോക്കൺ ഇംഗ്ലീഷ്' },
      { base: 'skill-german-a1', en: 'German A1', ml: 'ജർമ്മൻ A1' },
    ],
  },
];

export type CatalogClass = {
  slug: string;
  level: EducationLevel;
  medium: 'en' | 'ml' | null;
  name: { en: string; ml: string };
};

/** Every exam slug the app can show, with the name to create it under. */
export function catalogClasses(): CatalogClass[] {
  return APP_CATALOG.flatMap((lvl) =>
    lvl.tracks.flatMap((t): CatalogClass[] =>
      lvl.mediums
        ? (['en', 'ml'] as const).map((m) => ({
            slug: `${t.base}-${m}`,
            level: lvl.code,
            medium: m,
            name: m === 'en' ? { en: `${t.en} (English medium)`, ml: `${t.ml} (ഇംഗ്ലീഷ് മീഡിയം)` } : { en: `${t.en} (Malayalam medium)`, ml: `${t.ml} (മലയാളം മീഡിയം)` },
          }))
        : [{ slug: t.base, level: lvl.code, medium: null, name: { en: t.en, ml: t.ml } }],
    ),
  );
}
