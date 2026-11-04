-- Beginner support and two new kinds of saved work: content plans and launch paths.

alter table public.business_profiles
  add column marketing_experience text not null default 'experienced'
  check (marketing_experience in ('beginner', 'experienced'));

alter table public.generated_assets drop constraint generated_assets_module_check;
alter table public.generated_assets add constraint generated_assets_module_check
  check (module in ('marketing', 'pricing', 'retention', 'conversion', 'analytics', 'content', 'launch'));
