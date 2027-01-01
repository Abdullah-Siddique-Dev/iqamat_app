-- Run once per server by an administrator, before the first migration.
-- psql -v owner_password=... -v api_password=... -f database/bootstrap/roles.sql
-- Passwords are arguments: never write them in this file.
\set ON_ERROR_STOP on
create role iqamat_owner login password :'owner_password';
create role iqamat_api login password :'api_password';
