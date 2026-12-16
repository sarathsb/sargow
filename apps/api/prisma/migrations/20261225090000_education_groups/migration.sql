-- Groups become data instead of the "EducationLevel" enum. Existing values are converted in place.
CREATE TYPE "GroupTab" AS ENUM ('CLASSES', 'EXAMS');

CREATE TABLE "education_groups" (
    "code" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "caption" TEXT NOT NULL DEFAULT '',
    "color" TEXT NOT NULL DEFAULT 'blue',
    "tab" "GroupTab" NOT NULL DEFAULT 'CLASSES',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "education_groups_pkey" PRIMARY KEY ("code")
);

INSERT INTO "education_groups" ("code", "name", "caption", "color", "tab", "sort_order", "is_system") VALUES
  ('KG', '{"en":"Kindergarten","ml":"കിന്റർഗാർട്ടൻ"}', 'LKG–UKG', 'orange', 'CLASSES', 0, true),
  ('LP', '{"en":"Lower Primary","ml":"ലോവർ പ്രൈമറി"}', 'Class 1–4', 'teal', 'CLASSES', 1, true),
  ('UP', '{"en":"Upper Primary","ml":"അപ്പർ പ്രൈമറി"}', 'Class 5–7', 'blue', 'CLASSES', 2, true),
  ('HS', '{"en":"High School","ml":"ഹൈസ്കൂൾ"}', 'Class 8–10', 'orange', 'CLASSES', 3, true),
  ('HSS', '{"en":"Higher Secondary","ml":"ഹയർ സെക്കൻഡറി"}', '+1 · +2', 'teal', 'CLASSES', 4, true),
  ('VHSE', '{"en":"Vocational Higher Secondary","ml":"വൊക്കേഷണൽ ഹയർ സെക്കൻഡറി"}', 'VHSE', 'blue', 'CLASSES', 5, true),
  ('UG', '{"en":"Undergraduate","ml":"ബിരുദം"}', 'Degree', 'blue', 'CLASSES', 6, true),
  ('PG', '{"en":"Postgraduate","ml":"ബിരുദാനന്തര ബിരുദം"}', 'Masters', 'orange', 'CLASSES', 7, true),
  ('COMPETITIVE', '{"en":"Competitive exams","ml":"മത്സര പരീക്ഷകൾ"}', 'PSC · SSC', 'navy', 'EXAMS', 8, true),
  ('SKILL', '{"en":"Skills & languages","ml":"കഴിവുകളും ഭാഷകളും"}', 'Languages', 'teal', 'EXAMS', 9, true);

ALTER TABLE "exams" ALTER COLUMN "level" TYPE TEXT USING "level"::text;

ALTER TABLE "teacher_profiles" ALTER COLUMN "levels" DROP DEFAULT;
ALTER TABLE "teacher_profiles" ALTER COLUMN "levels" TYPE TEXT[] USING "levels"::text[];
ALTER TABLE "teacher_profiles" ALTER COLUMN "levels" SET DEFAULT ARRAY[]::TEXT[];

DROP TYPE "EducationLevel";

ALTER TABLE "exams" ADD CONSTRAINT "exams_level_fkey" FOREIGN KEY ("level") REFERENCES "education_groups"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
