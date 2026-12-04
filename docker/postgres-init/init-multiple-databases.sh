#!/bin/bash
set -e

# Automatically create ragent_db if it does not already exist
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    SELECT 'CREATE DATABASE ragent_db'
    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'ragent_db')\gexec
    GRANT ALL PRIVILEGES ON DATABASE ragent_db TO $POSTGRES_USER;
EOSQL
