-- Growth OS core schema.
-- Every workspace-owned table carries workspace_id; access is enforced by RLS (0002_rls.sql).

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Identity -----------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  avatar_url text,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workspaces_owner_idx on public.workspaces (owner_id);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

-- Business context ---------------------------------------------------------

create table public.business_profiles (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces (id) on delete cascade,
  name text not null,
  website_url text,
  business_model text not null check (business_model in
    ('saas', 'ecommerce', 'digital_products', 'agency', 'creator', 'consulting', 'services', 'startup', 'other')),
  description text not null default '',
  products text not null default '',
  target_audience text not null default '',
  main_goal text not null default '',
  stage text not null default 'early' check (stage in ('idea', 'early', 'growing', 'established')),
  challenges text[] not null default '{}',
  performance_notes text not null default '',
  model_answers jsonb not null default '{}'::jsonb,
  positioning text not null default '',
  ai_summary jsonb,
  next_action jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.business_goals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null,
  description text not null default '',
  metric_key text,
  target_value double precision,
  target_date date,
  status text not null default 'active' check (status in ('active', 'achieved', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index business_goals_ws_idx on public.business_goals (workspace_id, status);

-- Execution ----------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  description text not null default '',
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_ws_idx on public.projects (workspace_id, status);

create table public.ai_generations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  workflow text not null,
  model text not null,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  is_fallback boolean not null default false,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cache_read_tokens integer not null default 0,
  cache_write_tokens integer not null default 0,
  cost_usd double precision not null default 0,
  duration_ms integer,
  error_code text,
  context_sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index ai_generations_ws_idx on public.ai_generations (workspace_id, created_at desc);

create table public.audits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  generation_id uuid references public.ai_generations (id) on delete set null,
  url text not null,
  title text not null default '',
  page_data jsonb not null default '{}'::jsonb,
  report jsonb,
  is_fallback boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index audits_ws_idx on public.audits (workspace_id, created_at desc);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  objective text not null default '',
  audience text not null default '',
  brief text not null default '',
  status text not null default 'draft' check (status in ('draft', 'active', 'completed', 'archived')),
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index campaigns_ws_idx on public.campaigns (workspace_id, created_at desc);

create table public.generated_assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  generation_id uuid references public.ai_generations (id) on delete set null,
  campaign_id uuid references public.campaigns (id) on delete set null,
  module text not null check (module in ('marketing', 'pricing', 'retention', 'conversion', 'analytics')),
  asset_type text not null,
  title text not null,
  content jsonb not null default '{}'::jsonb,
  inputs jsonb not null default '{}'::jsonb,
  is_fallback boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index generated_assets_ws_idx on public.generated_assets (workspace_id, module, created_at desc);
create index generated_assets_campaign_idx on public.generated_assets (campaign_id);

create table public.growth_plans (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  generation_id uuid references public.ai_generations (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  horizon integer not null check (horizon in (7, 30, 90)),
  title text not null,
  summary text not null default '',
  content jsonb not null default '{}'::jsonb,
  inputs jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  is_fallback boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index growth_plans_ws_idx on public.growth_plans (workspace_id, created_at desc);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  plan_id uuid references public.growth_plans (id) on delete set null,
  title text not null check (char_length(title) between 1 and 300),
  description text not null default '',
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'blocked', 'done')),
  due_date date,
  related_module text not null default 'general',
  expected_outcome text not null default '',
  notes text not null default '',
  completed_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_ws_status_idx on public.tasks (workspace_id, status);
create index tasks_ws_due_idx on public.tasks (workspace_id, due_date);
create index tasks_project_idx on public.tasks (project_id);
create index tasks_plan_idx on public.tasks (plan_id);

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  source_module text not null,
  source_id uuid,
  generation_id uuid references public.ai_generations (id) on delete set null,
  title text not null,
  what text not null default '',
  why text not null default '',
  expected_benefit text not null default '',
  steps jsonb not null default '[]'::jsonb,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  assumptions jsonb not null default '[]'::jsonb,
  success_measure text not null default '',
  related_module text not null default 'general',
  status text not null default 'open' check (status in ('open', 'converted', 'dismissed')),
  task_id uuid references public.tasks (id) on delete set null,
  is_fallback boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recommendations_ws_idx on public.recommendations (workspace_id, status, created_at desc);

-- Competitors --------------------------------------------------------------

create table public.competitor_profiles (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  website_url text not null,
  notes text not null default '',
  page_data jsonb,
  analysis jsonb,
  analyzed_at timestamptz,
  is_fallback boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index competitor_profiles_ws_idx on public.competitor_profiles (workspace_id);

create table public.competitor_reports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  generation_id uuid references public.ai_generations (id) on delete set null,
  title text not null,
  competitor_ids uuid[] not null default '{}',
  report jsonb not null default '{}'::jsonb,
  is_fallback boolean not null default false,
  created_at timestamptz not null default now()
);
create index competitor_reports_ws_idx on public.competitor_reports (workspace_id, created_at desc);

-- Analytics ----------------------------------------------------------------

create table public.metrics (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key text not null,
  label text not null,
  unit text not null default 'number' check (unit in ('number', 'currency', 'percent')),
  higher_is_better boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (workspace_id, key)
);

create table public.metric_snapshots (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  metric_id uuid not null references public.metrics (id) on delete cascade,
  period_date date not null,
  value double precision not null,
  note text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (metric_id, period_date)
);
create index metric_snapshots_ws_idx on public.metric_snapshots (workspace_id, period_date desc);

alter table public.business_goals
  add column metric_id uuid references public.metrics (id) on delete set null;

-- Strategist conversations -------------------------------------------------

create table public.strategist_threads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index strategist_threads_ws_idx on public.strategist_threads (workspace_id, updated_at desc);

create table public.strategist_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  thread_id uuid not null references public.strategist_threads (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '',
  structured jsonb,
  is_fallback boolean not null default false,
  created_at timestamptz not null default now()
);
create index strategist_messages_thread_idx on public.strategist_messages (thread_id, created_at);

-- Platform -----------------------------------------------------------------

create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  provider text not null,
  status text not null default 'interested' check (status in ('interested', 'connected', 'error', 'disconnected')),
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, provider)
);

create table public.uploaded_files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  name text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes >= 0),
  storage_path text not null,
  text_excerpt text not null default '',
  created_at timestamptz not null default now()
);
create index uploaded_files_ws_idx on public.uploaded_files (workspace_id, created_at desc);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'starter', 'pro', 'agency')),
  status text not null default 'active',
  stripe_customer_id text,
  stripe_subscription_id text unique,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_customer_idx on public.subscriptions (stripe_customer_id);

create table public.usage_ledger (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  generation_id uuid references public.ai_generations (id) on delete set null,
  workflow text not null,
  credits integer not null check (credits >= 0),
  period_month date not null,
  created_at timestamptz not null default now()
);
create index usage_ledger_ws_period_idx on public.usage_ledger (workspace_id, period_month);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  kind text not null default 'info',
  title text not null,
  body text not null default '',
  href text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_ws_idx on public.notifications (workspace_id, created_at desc);

-- Stripe webhook idempotency: one row per processed event id.
create table public.stripe_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

-- updated_at triggers ------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'workspaces', 'business_profiles', 'business_goals', 'projects', 'audits',
    'campaigns', 'generated_assets', 'growth_plans', 'tasks', 'recommendations',
    'competitor_profiles', 'strategist_threads', 'integrations', 'subscriptions'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_updated_at', t);
  end loop;
end $$;

-- Create a profile whenever an auth user is created.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
