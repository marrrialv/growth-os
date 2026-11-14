-- Social Creative Studio: brand kits, uploaded and generated images, carousel projects,
-- their saved versions, and reusable templates. Files themselves live in the private
-- workspace-files bucket under <workspace_id>/creative/, covered by the existing storage rules.

create table public.creative_assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- screenshot: the user's own product. inspiration: someone else's work, used for style only.
  kind text not null check (kind in ('screenshot', 'inspiration', 'logo', 'photo', 'generated')),
  name text not null default '',
  storage_path text not null,
  mime_type text not null,
  width integer not null,
  height integer not null,
  size_bytes integer not null,
  palette text[] not null default '{}',
  description text not null default '',
  analysis jsonb,
  -- For generated images: the prompt and provider, so they're never mistaken for real screenshots.
  generation jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index creative_assets_ws_idx on public.creative_assets (workspace_id, kind, created_at desc);

create table public.brand_kits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  logo_asset_id uuid references public.creative_assets (id) on delete set null,
  colors jsonb not null default '{}'::jsonb,
  heading_font text not null default 'bricolage',
  body_font text not null default 'geist',
  visual_style text not null default 'bold',
  background_pref text not null default 'solid',
  image_pref text not null default 'screenshots',
  guidelines text not null default '',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index brand_kits_ws_idx on public.brand_kits (workspace_id);

create table public.creative_projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  source text not null check (source in ('business', 'inspiration', 'idea', 'format', 'recommendation')),
  objective text not null,
  format text not null,
  brand_kit_id uuid references public.brand_kits (id) on delete set null,
  campaign_id uuid references public.campaigns (id) on delete set null,
  recommendation_id uuid references public.recommendations (id) on delete set null,
  brief jsonb not null default '{}'::jsonb,
  concepts jsonb not null default '[]'::jsonb,
  concept jsonb,
  theme text not null default 'brand-bold',
  slides jsonb not null default '[]'::jsonb,
  caption text not null default '',
  hashtags text[] not null default '{}',
  thumbnail text not null default '',
  version integer not null default 1,
  status text not null default 'draft' check (status in ('draft', 'ready', 'archived')),
  is_fallback boolean not null default false,
  favorite boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index creative_projects_ws_idx on public.creative_projects (workspace_id, updated_at desc);
create index creative_projects_campaign_idx on public.creative_projects (campaign_id);

create table public.creative_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  project_id uuid not null references public.creative_projects (id) on delete cascade,
  version integer not null,
  slides jsonb not null,
  note text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index creative_versions_idx on public.creative_versions (project_id, version desc);

create table public.creative_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  source_project_id uuid references public.creative_projects (id) on delete set null,
  format text not null,
  theme text not null,
  -- The layout sequence and styling, without the copy, so a design can be reused for new content.
  design jsonb not null,
  favorite boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index creative_templates_ws_idx on public.creative_templates (workspace_id);

create trigger brand_kits_same_workspace before insert or update on public.brand_kits for each row
  execute function public.enforce_same_workspace('logo_asset_id', 'creative_assets');
create trigger creative_projects_same_workspace before insert or update on public.creative_projects for each row
  execute function public.enforce_same_workspace('brand_kit_id', 'brand_kits', 'campaign_id', 'campaigns', 'recommendation_id', 'recommendations');
create trigger creative_versions_same_workspace before insert or update on public.creative_versions for each row
  execute function public.enforce_same_workspace('project_id', 'creative_projects');
create trigger creative_templates_same_workspace before insert or update on public.creative_templates for each row
  execute function public.enforce_same_workspace('source_project_id', 'creative_projects');

create trigger brand_kits_updated_at before update on public.brand_kits for each row execute function public.set_updated_at();
create trigger creative_projects_updated_at before update on public.creative_projects for each row execute function public.set_updated_at();

do $$
declare t text;
begin
  foreach t in array array['creative_assets', 'brand_kits', 'creative_projects', 'creative_versions', 'creative_templates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_workspace_member(workspace_id))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_edit_workspace(workspace_id))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_edit_workspace(workspace_id)) with check (public.can_edit_workspace(workspace_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.can_edit_workspace(workspace_id))', t || '_delete', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
