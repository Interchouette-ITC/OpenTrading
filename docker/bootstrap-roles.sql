-- Copyright (c) 2026 Interchouette-ITC
-- SPDX-License-Identifier: BUSL-1.1

-- Role passwords and grants after init.sql (passwords via psql -v password_api / password_rest).
ALTER ROLE rust_api WITH PASSWORD :'password_api';
ALTER ROLE authenticator WITH PASSWORD :'password_rest';
GRANT web_user TO authenticator;
GRANT CREATE, USAGE ON SCHEMA public TO rust_api;
