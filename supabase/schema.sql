begin;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  prompt text not null,
  theme text not null default 'minimal-modern',
  status text not null default 'idle' check (status in ('idle', 'generating', 'ready', 'error')),
  current_snapshot_id uuid,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'agent')),
  agent_name text check (agent_name in ('mike', 'emma', 'bob', 'alex')),
  kind text not null default 'text' check (kind in ('text', 'plan', 'architecture', 'code_summary', 'error')),
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  version integer not null,
  summary text not null default '',
  files jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists messages_project_created_at_idx
  on public.messages (project_id, created_at);

create unique index if not exists snapshots_project_version_idx
  on public.snapshots (project_id, version desc);

create or replace function public.set_project_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_project_updated_at();

create or replace function public.create_project_snapshot(
  p_project_id uuid,
  p_summary text,
  p_files jsonb
)
returns setof public.snapshots
language plpgsql
set search_path = ''
as $$
declare
  saved_snapshot public.snapshots;
  next_version integer;
begin
  -- Serialize snapshot creation for this project until the transaction commits.
  perform 1 from public.projects where id = p_project_id for update;
  if not found then
    raise exception 'Project not found' using errcode = 'P0002';
  end if;

  select coalesce(max(version), 0) + 1 into next_version
  from public.snapshots where project_id = p_project_id;

  insert into public.snapshots (project_id, version, summary, files)
  values (p_project_id, next_version, p_summary, p_files)
  returning * into saved_snapshot;

  update public.projects
  set current_snapshot_id = saved_snapshot.id
  where id = p_project_id;

  return next saved_snapshot;
end;
$$;

-- The app requires no login. Its server accesses these tables with service_role.
alter table public.projects disable row level security;
alter table public.messages disable row level security;
alter table public.snapshots disable row level security;

revoke all on table public.projects, public.messages, public.snapshots from public, anon, authenticated;
grant select, insert, update, delete on table public.projects, public.messages, public.snapshots to service_role;
revoke execute on function public.create_project_snapshot(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_project_snapshot(uuid, text, jsonb) to service_role;

commit;
