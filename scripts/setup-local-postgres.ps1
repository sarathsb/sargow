# Sets up local Windows PostgreSQL for Vidhyamithru (.env credentials).
# Usage:
#   $env:PGPASSWORD = 'YOUR_postgres_superuser_password'
#   powershell -File scripts/setup-local-postgres.ps1
# Or:
#   powershell -File scripts/setup-local-postgres.ps1 -PostgresPassword 'YOUR_PASSWORD'

param(
  [string]$PostgresPassword = $env:PGPASSWORD,
  [string]$PostgresUser = 'postgres',
  [string]$HostName = '127.0.0.1',
  [int]$Port = 5432,
  [string]$PsqlPath = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path $PsqlPath)) {
  throw "psql not found at $PsqlPath. Install PostgreSQL or update -PsqlPath."
}

if ([string]::IsNullOrWhiteSpace($PostgresPassword)) {
  throw @"
Postgres superuser password is required.

Your API uses:
  postgresql://vidhyamithru:vidhyamithru@localhost:5432/vidhyamithru

But Windows service postgresql-x64-18 is bound to port 5432 (Docker is not running).
Create the app role/DB with:

  `$env:PGPASSWORD = 'YOUR_postgres_password'
  powershell -File scripts/setup-local-postgres.ps1

Then:
  npm run db:setup
  npm run dev:api
"@
}

$env:PGPASSWORD = $PostgresPassword

function Invoke-Psql([string]$Database, [string]$Sql) {
  & $PsqlPath -v ON_ERROR_STOP=1 -U $PostgresUser -h $HostName -p $Port -d $Database -c $Sql
  if ($LASTEXITCODE -ne 0) { throw "psql failed for: $Sql" }
}

Write-Host "Ensuring role vidhyamithru..."
Invoke-Psql 'postgres' @"
DO `$`$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'vidhyamithru') THEN
    CREATE ROLE vidhyamithru LOGIN PASSWORD 'vidhyamithru';
  ELSE
    ALTER ROLE vidhyamithru WITH LOGIN PASSWORD 'vidhyamithru';
  END IF;
END
`$`$;
"@

$dbExists = & $PsqlPath -U $PostgresUser -h $HostName -p $Port -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='vidhyamithru'"
if ($dbExists -ne '1') {
  Write-Host "Creating database vidhyamithru..."
  Invoke-Psql 'postgres' "CREATE DATABASE vidhyamithru OWNER vidhyamithru;"
} else {
  Write-Host "Database vidhyamithru already exists."
  Invoke-Psql 'postgres' "ALTER DATABASE vidhyamithru OWNER TO vidhyamithru;"
}

Invoke-Psql 'vidhyamithru' "GRANT ALL ON SCHEMA public TO vidhyamithru;"
Invoke-Psql 'vidhyamithru' "ALTER SCHEMA public OWNER TO vidhyamithru;"

Write-Host "Local Postgres is ready for DATABASE_URL in apps/api/.env"
Write-Host "Next: npm run db:setup"
