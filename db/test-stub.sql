create role anon; create role authenticated; create schema extensions; create extension pgcrypto schema extensions;
create schema vault; create table vault.secrets(id uuid primary key default gen_random_uuid(), name text, secret text, description text);
create view vault.decrypted_secrets as select id,name,secret decrypted_secret from vault.secrets;
create function vault.create_secret(s text, n text default null, d text default '') returns uuid language sql as $$ insert into vault.secrets(name,secret,description) values(n,s,d) returning id $$;
create function vault.update_secret(i uuid, s text) returns void language sql as $$ update vault.secrets set secret=s where id=i $$;
create schema net; create table net.calls(at timestamptz default now()); create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls default values; select 1::bigint $$;
create schema cron; create table cron.job_run_details(end_time timestamptz); create function cron.schedule(a text,b text,c text) returns bigint language sql as $$ select 1::bigint $$;
