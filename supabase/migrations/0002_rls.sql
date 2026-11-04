-- Row Level Security: workspace-level isolation, enforced in the database.

create or replace function public.is_workspace_member(ws uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = auth.uid()
  );
$$;

create or replace function public.workspace_role(ws uuid)
returns text language sql stable security definer set search_path = public as $$
  select m.role from public.workspace_members m
  where m.workspace_id = ws and m.user_id = auth.uid();
$$;

-- Workspaces are created atomically with the owner membership and a free subscription.
create or replace function public.create_workspace(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  insert into public.workspaces (name, owner_id) values (p_name, uid) returning id into new_id;
  insert into public.workspace_members (workspace_id, user_id, role) values (new_id, uid, 'owner');
  insert into public.subscriptions (workspace_id, plan, status) values (new_id, 'free', 'active');
  return new_id;
end $$;

-- Enable RLS on everything in public.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- Tables any workspace member can read and write.
do $$
declare t text;
begin
  foreach t in array array[
    'business_profiles', 'business_goals', 'projects', 'audits', 'campaigns', 'generated_assets',
    'growth_plans', 'tasks', 'recommendations', 'competitor_profiles', 'competitor_reports',
    'metrics', 'metric_snapshots', 'strategist_threads', 'strategist_messages', 'integrations',
    'uploaded_files'
  ] loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (public.is_workspace_member(workspace_id))
         with check (public.is_workspace_member(workspace_id))',
      t || '_member_all', t);
  end loop;
end $$;

-- Read-only for members. Writes go through the server with the service role, so a
-- user can never edit their own plan or usage from the client.
do $$
declare t text;
begin
  foreach t in array array['subscriptions', 'usage_ledger', 'ai_generations'] loop
    execute format(
      'create policy %I on public.%I for select to authenticated
         using (public.is_workspace_member(workspace_id))',
      t || '_member_read', t);
  end loop;
end $$;

-- Profiles: yourself, and people you share a workspace with (read only).
create policy profiles_read on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.workspace_members mine
      join public.workspace_members theirs on theirs.workspace_id = mine.workspace_id
      where mine.user_id = auth.uid() and theirs.user_id = profiles.id
    )
  );
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Workspaces.
create policy workspaces_read on public.workspaces for select to authenticated
  using (public.is_workspace_member(id));
create policy workspaces_update on public.workspaces for update to authenticated
  using (public.workspace_role(id) in ('owner', 'admin'))
  with check (public.workspace_role(id) in ('owner', 'admin'));
create policy workspaces_delete on public.workspaces for delete to authenticated
  using (owner_id = auth.uid());

-- Membership.
create policy members_read on public.workspace_members for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy members_manage on public.workspace_members for delete to authenticated
  using (
    role <> 'owner'
    and (public.workspace_role(workspace_id) in ('owner', 'admin') or user_id = auth.uid())
  );
create policy members_update on public.workspace_members for update to authenticated
  using (role <> 'owner' and public.workspace_role(workspace_id) in ('owner', 'admin'))
  with check (role <> 'owner');

-- Notifications: workspace-wide (user_id null) or addressed to you.
create policy notifications_read on public.notifications for select to authenticated
  using (public.is_workspace_member(workspace_id) and (user_id is null or user_id = auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (public.is_workspace_member(workspace_id) and (user_id is null or user_id = auth.uid()))
  with check (public.is_workspace_member(workspace_id));

-- stripe_events has RLS enabled and no policies: service role only.

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
revoke all on public.stripe_events from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
