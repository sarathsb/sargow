-- Creates the Vidhyamithru app role + database for local PostgreSQL.
-- Safe to re-run.

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'vidhyamithru') THEN
    CREATE ROLE vidhyamithru LOGIN PASSWORD 'vidhyamithru';
  ELSE
    ALTER ROLE vidhyamithru WITH LOGIN PASSWORD 'vidhyamithru';
  END IF;
END
$$;

SELECT 'OK role vidhyamithru' AS status;

-- Create DB if missing (cannot run CREATE DATABASE inside DO block easily across versions)
