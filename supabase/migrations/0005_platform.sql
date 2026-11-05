-- Growth OS platform evolution: roles, integrity, knowledge, execution, automation,
-- integrations, collaboration and billing foundations.

-- Roles ----------------------------------------------------------------------

alter table public.workspace_members drop constraint workspace_members_role_check;
alter table public.workspace_members add constraint workspace_members_role_check
  check (role in ('owner', 'admin', 'manager', 'member', 'viewer'));

create or replace function public.can_edit_workspace(ws uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = auth.uid() and m.role <> 'viewer'
  );
$$;

-- Workspaces can only be created by the server, which enforces plan limits first.
drop function public.create_workspace(text);
create function public.create_workspace(p_name text, p_owner uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  insert into public.workspaces (name, owner_id) values (p_name, p_owner) returning id into new_id;
  insert into public.workspace_members (workspace_id, user_id, role) values (new_id, p_owner, 'owner');
  insert into public.subscriptions (workspace_id, plan, status) values (new_id, 'free', 'active');
  return new_id;
end $$;
revoke all on function public.create_workspace(text, uuid) from public, authenticated;
grant execute on function public.create_workspace(text, uuid) to service_role;

-- Atomic usage and rate limits -----------------------------------------------

create function public.reserve_credits(p_workspace uuid, p_user uuid, p_workflow text, p_credits integer, p_allowance integer, p_period date)
returns uuid language plpgsql security definer set search_path = public as $$
declare used integer; new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_workspace::text, 0));
  select coalesce(sum(credits), 0) into used from public.usage_ledger
    where workspace_id = p_workspace and period_month = p_period;
  if used + p_credits > p_allowance then return null; end if;
  insert into public.usage_ledger (workspace_id, user_id, workflow, credits, period_month)
    values (p_workspace, p_user, p_workflow, p_credits, p_period) returning id into new_id;
  return new_id;
end $$;
revoke all on function public.reserve_credits(uuid, uuid, text, integer, integer, date) from public, authenticated;
grant execute on function public.reserve_credits(uuid, uuid, text, integer, integer, date) to service_role;

create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 0
);
alter table public.rate_limits enable row level security;

create function public.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare current_hits integer;
begin
  insert into public.rate_limits (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when public.rate_limits.window_start < now() - make_interval(secs => p_window_seconds) then 1 else public.rate_limits.hits + 1 end,
    window_start = case when public.rate_limits.window_start < now() - make_interval(secs => p_window_seconds) then now() else public.rate_limits.window_start end
  returning hits into current_hits;
  return current_hits <= p_limit;
end $$;
revoke all on function public.hit_rate_limit(text, integer, integer) from public, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;

-- Invitations and sharing ----------------------------------------------------

create table public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('admin', 'manager', 'member', 'viewer')),
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index workspace_invites_ws_idx on public.workspace_invites (workspace_id);

create table public.report_shares (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  entity_type text not null check (entity_type in ('audit', 'competitor_report', 'asset')),
  entity_id uuid not null,
  token_hash text not null unique,
  created_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index report_shares_ws_idx on public.report_shares (workspace_id, entity_type, entity_id);

-- Activity and comments ------------------------------------------------------

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  actor_label text not null default '',
  action text not null,
  entity_type text not null default '',
  entity_id uuid,
  summary text not null,
  href text,
  created_at timestamptz not null default now()
);
create index activity_log_ws_idx on public.activity_log (workspace_id, created_at desc);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  author_id uuid references auth.users (id) on delete set null,
  author_label text not null default '',
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index comments_entity_idx on public.comments (workspace_id, entity_type, entity_id, created_at);

-- Knowledge and decisions ----------------------------------------------------

create table public.knowledge_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  category text not null check (category in (
    'business_model', 'products', 'revenue_model', 'audience', 'segments', 'positioning', 'brand',
    'competitors', 'acquisition', 'funnel', 'pricing', 'customer_journey', 'retention', 'goals',
    'performance', 'constraints', 'other')),
  statement text not null check (char_length(statement) between 1 and 2000),
  evidence text not null check (evidence in ('verified', 'reported', 'observed', 'estimate', 'hypothesis', 'recommendation')),
  confidence text not null default 'medium' check (confidence in ('low', 'medium', 'high')),
  source_type text not null check (source_type in ('website', 'document', 'csv', 'integration', 'manual', 'conversation', 'decision', 'audit', 'metric', 'profile')),
  source_label text not null default '',
  source_ref text not null default '',
  dedupe_key text,
  observed_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active', 'outdated', 'rejected')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, dedupe_key)
);
create index knowledge_items_ws_idx on public.knowledge_items (workspace_id, status, category);

create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null,
  decision text not null default '',
  rationale text not null default '',
  status text not null default 'active' check (status in ('active', 'revisit', 'reversed')),
  thread_id uuid references public.strategist_threads (id) on delete set null,
  recommendation_id uuid references public.recommendations (id) on delete set null,
  revisit_on date,
  decided_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index decisions_ws_idx on public.decisions (workspace_id, created_at desc);

-- Execution ------------------------------------------------------------------

alter table public.tasks
  add column assignee_id uuid references auth.users (id) on delete set null,
  add column recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekly', 'monthly')),
  add column recommendation_id uuid references public.recommendations (id) on delete set null,
  add column experiment_id uuid;
create index tasks_assignee_idx on public.tasks (assignee_id);

create table public.task_dependencies (
  task_id uuid not null references public.tasks (id) on delete cascade,
  depends_on_id uuid not null references public.tasks (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, depends_on_id),
  check (task_id <> depends_on_id)
);
create index task_dependencies_on_idx on public.task_dependencies (depends_on_id);

alter table public.projects add column target_date date;

create table public.experiments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  problem text not null default '',
  hypothesis text not null default '',
  proposed_change text not null default '',
  expected_impact text not null default '',
  confidence text not null default 'medium' check (confidence in ('low', 'medium', 'high')),
  measurement text not null default '',
  metric_id uuid references public.metrics (id) on delete set null,
  status text not null default 'idea' check (status in ('idea', 'planned', 'running', 'completed', 'abandoned')),
  start_date date,
  end_date date,
  baseline_value double precision,
  result_value double precision,
  sample_notes text not null default '',
  outcome text check (outcome in ('improved', 'worse', 'inconclusive')),
  result_summary text not null default '',
  source_module text not null default 'general',
  recommendation_id uuid references public.recommendations (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- An outcome can only be recorded alongside a measured result.
  check (outcome is null or result_value is not null or outcome = 'inconclusive')
);
create index experiments_ws_idx on public.experiments (workspace_id, status);

alter table public.tasks add constraint tasks_experiment_fk foreign key (experiment_id) references public.experiments (id) on delete set null;

-- Brand and campaigns --------------------------------------------------------

create table public.brand_profiles (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  voice text not null default '',
  tone_do text[] not null default '{}',
  tone_dont text[] not null default '{}',
  words_to_use text[] not null default '{}',
  words_to_avoid text[] not null default '{}',
  guidelines text not null default '',
  updated_at timestamptz not null default now()
);

create table public.personas (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  description text not null default '',
  goals text not null default '',
  frustrations text not null default '',
  where_they_are text not null default '',
  evidence text not null default 'hypothesis' check (evidence in ('verified', 'reported', 'estimate', 'hypothesis')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index personas_ws_idx on public.personas (workspace_id);

alter table public.campaigns
  add column channels text[] not null default '{}',
  add column budget text not null default '',
  add column kpis text not null default '',
  add column persona_id uuid references public.personas (id) on delete set null,
  add column metric_id uuid references public.metrics (id) on delete set null,
  add column results_summary text not null default '';

alter table public.generated_assets
  add column approval text not null default 'draft' check (approval in ('draft', 'in_review', 'approved')),
  add column version integer not null default 1;
alter table public.generated_assets drop constraint generated_assets_module_check;
alter table public.generated_assets add constraint generated_assets_module_check
  check (module in ('marketing', 'pricing', 'retention', 'conversion', 'analytics', 'content', 'launch', 'campaign'));

create table public.asset_versions (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.generated_assets (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  version integer not null,
  title text not null,
  content jsonb not null,
  note text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (asset_id, version)
);

-- AI experience --------------------------------------------------------------

create table public.ai_feedback (
  generation_id uuid not null references public.ai_generations (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  rating text not null check (rating in ('up', 'down')),
  note text not null default '',
  created_at timestamptz not null default now(),
  primary key (generation_id, user_id)
);

create table public.prompt_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  module text not null,
  name text not null,
  inputs jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index prompt_templates_ws_idx on public.prompt_templates (workspace_id, module);

-- Analytics ------------------------------------------------------------------

alter table public.metrics
  add column source text not null default 'manual',
  add column is_custom boolean not null default false,
  add column description text not null default '',
  add column alert_below double precision,
  add column alert_above double precision;
alter table public.metric_snapshots add column source text not null default 'manual';

-- Competitors ----------------------------------------------------------------

create table public.competitor_snapshots (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  competitor_id uuid not null references public.competitor_profiles (id) on delete cascade,
  facts jsonb not null,
  fingerprint text not null,
  changes jsonb not null default '[]'::jsonb,
  source_url text not null,
  created_at timestamptz not null default now()
);
create index competitor_snapshots_idx on public.competitor_snapshots (competitor_id, created_at desc);

-- Integrations ---------------------------------------------------------------

alter table public.integrations
  drop constraint integrations_status_check,
  add constraint integrations_status_check check (status in ('interested', 'connected', 'error', 'disconnected', 'syncing')),
  add column account_label text not null default '',
  add column last_sync_at timestamptz,
  add column last_error text not null default '',
  add column connected_by uuid references auth.users (id) on delete set null;

-- Credentials live apart from the row members can read. Service role only, encrypted by the app.
create table public.integration_secrets (
  integration_id uuid primary key references public.integrations (id) on delete cascade,
  ciphertext text not null,
  updated_at timestamptz not null default now()
);

create table public.integration_sync_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  integration_id uuid not null references public.integrations (id) on delete cascade,
  status text not null check (status in ('running', 'succeeded', 'failed')),
  records integer not null default 0,
  error text not null default '',
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index integration_sync_runs_idx on public.integration_sync_runs (integration_id, started_at desc);

-- Automation -----------------------------------------------------------------

create table public.automation_rules (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  trigger_type text not null,
  conditions jsonb not null default '{}'::jsonb,
  action_type text not null,
  action_config jsonb not null default '{}'::jsonb,
  requires_approval boolean not null default false,
  schedule text check (schedule in ('daily', 'weekly', 'monthly')),
  enabled boolean not null default true,
  last_fired_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index automation_rules_ws_idx on public.automation_rules (workspace_id, enabled, trigger_type);

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  rule_id uuid not null references public.automation_rules (id) on delete cascade,
  status text not null check (status in ('awaiting_approval', 'running', 'succeeded', 'failed', 'retrying', 'rejected')),
  dedupe_key text not null,
  summary text not null default '',
  payload jsonb not null default '{}'::jsonb,
  result text not null default '',
  error text not null default '',
  attempts integer not null default 0,
  next_attempt_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (rule_id, dedupe_key)
);
create index automation_runs_ws_idx on public.automation_runs (workspace_id, created_at desc);
create index automation_runs_retry_idx on public.automation_runs (status, next_attempt_at);

-- Billing --------------------------------------------------------------------

alter table public.subscriptions add column trial_ends_at timestamptz, add column payment_failed_at timestamptz;

-- Same-workspace enforcement -------------------------------------------------

-- RLS checks a row's own workspace_id, not the rows it points to. This trigger makes
-- sure a reference can never reach into another workspace, however a row is written.
create function public.enforce_same_workspace()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  i integer := 0;
  ref_value text;
  ref_workspace uuid;
begin
  while i < tg_nargs loop
    ref_value := to_jsonb(new) ->> tg_argv[i];
    if ref_value is not null then
      execute format('select workspace_id from public.%I where id = $1', tg_argv[i + 1]) into ref_workspace using ref_value::uuid;
      if ref_workspace is distinct from new.workspace_id then
        raise exception 'Reference % does not belong to this workspace', tg_argv[i] using errcode = '23514';
      end if;
    end if;
    i := i + 2;
  end loop;
  return new;
end $$;

create trigger tasks_same_workspace before insert or update on public.tasks for each row
  execute function public.enforce_same_workspace('project_id', 'projects', 'plan_id', 'growth_plans', 'recommendation_id', 'recommendations', 'experiment_id', 'experiments');
create trigger assets_same_workspace before insert or update on public.generated_assets for each row
  execute function public.enforce_same_workspace('campaign_id', 'campaigns');
create trigger plans_same_workspace before insert or update on public.growth_plans for each row
  execute function public.enforce_same_workspace('project_id', 'projects');
create trigger recs_same_workspace before insert or update on public.recommendations for each row
  execute function public.enforce_same_workspace('task_id', 'tasks');
create trigger goals_same_workspace before insert or update on public.business_goals for each row
  execute function public.enforce_same_workspace('metric_id', 'metrics');
create trigger snapshots_same_workspace before insert or update on public.metric_snapshots for each row
  execute function public.enforce_same_workspace('metric_id', 'metrics');
create trigger messages_same_workspace before insert or update on public.strategist_messages for each row
  execute function public.enforce_same_workspace('thread_id', 'strategist_threads');
create trigger dependencies_same_workspace before insert or update on public.task_dependencies for each row
  execute function public.enforce_same_workspace('task_id', 'tasks', 'depends_on_id', 'tasks');
create trigger experiments_same_workspace before insert or update on public.experiments for each row
  execute function public.enforce_same_workspace('metric_id', 'metrics', 'recommendation_id', 'recommendations');
create trigger decisions_same_workspace before insert or update on public.decisions for each row
  execute function public.enforce_same_workspace('thread_id', 'strategist_threads', 'recommendation_id', 'recommendations');
create trigger campaigns_same_workspace before insert or update on public.campaigns for each row
  execute function public.enforce_same_workspace('persona_id', 'personas', 'metric_id', 'metrics');
create trigger versions_same_workspace before insert or update on public.asset_versions for each row
  execute function public.enforce_same_workspace('asset_id', 'generated_assets');
create trigger competitor_snapshots_same_workspace before insert or update on public.competitor_snapshots for each row
  execute function public.enforce_same_workspace('competitor_id', 'competitor_profiles');

-- updated_at -----------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['knowledge_items', 'decisions', 'experiments', 'brand_profiles', 'personas', 'automation_rules'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- RLS ------------------------------------------------------------------------

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> '_migrations' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- Members read; everyone except viewers writes.
do $$
declare t text;
begin
  foreach t in array array[
    'business_profiles', 'business_goals', 'projects', 'audits', 'campaigns', 'generated_assets',
    'growth_plans', 'tasks', 'recommendations', 'competitor_profiles', 'competitor_reports',
    'metrics', 'metric_snapshots', 'strategist_threads', 'strategist_messages', 'integrations',
    'uploaded_files'
  ] loop
    execute format('drop policy %I on public.%I', t || '_member_all', t);
  end loop;
  foreach t in array array[
    'business_profiles', 'business_goals', 'projects', 'audits', 'campaigns', 'generated_assets',
    'growth_plans', 'tasks', 'recommendations', 'competitor_profiles', 'competitor_reports',
    'metrics', 'metric_snapshots', 'strategist_threads', 'strategist_messages', 'integrations',
    'uploaded_files', 'comments', 'knowledge_items', 'decisions', 'task_dependencies', 'experiments',
    'brand_profiles', 'personas', 'asset_versions', 'prompt_templates', 'automation_rules'
  ] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_workspace_member(workspace_id))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_edit_workspace(workspace_id))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_edit_workspace(workspace_id)) with check (public.can_edit_workspace(workspace_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.can_edit_workspace(workspace_id))', t || '_delete', t);
  end loop;
end $$;

-- Read-only for members; the server writes these.
do $$
declare t text;
begin
  foreach t in array array['activity_log', 'automation_runs', 'integration_sync_runs'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_workspace_member(workspace_id))', t || '_read', t);
  end loop;
end $$;

create policy ai_feedback_read on public.ai_feedback for select to authenticated using (public.is_workspace_member(workspace_id));
create policy ai_feedback_write on public.ai_feedback for all to authenticated
  using (user_id = auth.uid() and public.is_workspace_member(workspace_id))
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id));

-- Only people who manage the workspace see its invites and share links.
create policy invites_manage on public.workspace_invites for all to authenticated
  using (public.workspace_role(workspace_id) in ('owner', 'admin'))
  with check (public.workspace_role(workspace_id) in ('owner', 'admin'));
create policy shares_read on public.report_shares for select to authenticated using (public.is_workspace_member(workspace_id));
create policy shares_write on public.report_shares for all to authenticated
  using (public.can_edit_workspace(workspace_id)) with check (public.can_edit_workspace(workspace_id));

-- Storage follows the same rule: viewers read, others write.
drop policy workspace_files_member_access on storage.objects;
create policy workspace_files_read on storage.objects for select to authenticated
  using (bucket_id = 'workspace-files' and public.is_workspace_member(((storage.foldername(name))[1])::uuid));
create policy workspace_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'workspace-files' and public.can_edit_workspace(((storage.foldername(name))[1])::uuid));
create policy workspace_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'workspace-files' and public.can_edit_workspace(((storage.foldername(name))[1])::uuid));

-- rate_limits and integration_secrets have RLS and no policies: service role only.

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
revoke all on public.rate_limits, public.integration_secrets from authenticated;
revoke all on public.stripe_events from authenticated;
revoke execute on function public.enforce_same_workspace() from public, authenticated;
grant execute on function public.can_edit_workspace(uuid) to authenticated, service_role;
