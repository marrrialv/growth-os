-- Supabase grants its logged-out `anon` role access to everything new in the public schema by
-- default, and Postgres lets everyone run new functions. Nothing in Growth OS uses anon for
-- data: logged-out pages like shared reports go through the server. So anon gets nothing, here
-- and for anything added later, and privileged functions stay limited to the server.

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from public, anon;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

-- Row-level security helpers, which logged-in queries need. Revoking from public above removed
-- the route these had relied on.
grant execute on function public.is_workspace_member(uuid) to authenticated, service_role;
grant execute on function public.workspace_role(uuid) to authenticated, service_role;
grant execute on function public.can_edit_workspace(uuid) to authenticated, service_role;

-- The history of competitor readings had no read rule, so members could never see it.
create policy competitor_snapshots_read on public.competitor_snapshots for select to authenticated
  using (public.is_workspace_member(workspace_id));
