-- Levels were never raised before; set them from the XP already earned (same curve as progress/levels.ts).
UPDATE "user_xp" SET "level" = FLOOR((1 + SQRT(1 + 8 * (GREATEST("total_xp", 0) / 100.0))) / 2)::int;
