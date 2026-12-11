-- Hardening against Supabase's permissive defaults.
--
-- Supabase grants API roles privileges on every new table, sequence and
-- function in the public schema. The migrations above lock each object down
-- explicitly; this closes what is left and tightens the defaults for objects
-- created by later migrations. The test suite fails if anything slips through.

revoke all on all sequences in schema public from anon, authenticated, public;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon;
