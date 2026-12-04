SELECT 'CREATE DATABASE ragent_db'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'ragent_db')\gexec
GRANT ALL PRIVILEGES ON DATABASE ragent_db TO postgres;
