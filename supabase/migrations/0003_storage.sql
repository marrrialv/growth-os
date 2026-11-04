-- Private bucket for workspace documents. Objects live under <workspace_id>/<file>.

insert into storage.buckets (id, name, public)
values ('workspace-files', 'workspace-files', false)
on conflict (id) do nothing;

create policy workspace_files_member_access on storage.objects
  for all to authenticated
  using (
    bucket_id = 'workspace-files'
    and public.is_workspace_member(((storage.foldername(name))[1])::uuid)
  )
  with check (
    bucket_id = 'workspace-files'
    and public.is_workspace_member(((storage.foldername(name))[1])::uuid)
  );
