-- 022: Labels (topics) per document, suggested by AI / date range, confirmed by the user.
-- Spec: project_specs.md "Labels (topics) with suggestions" (approved 2026-12-23).

create table if not exists public.labels (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null,
  tenant_id   uuid default get_user_tenant_id(),
  name        text not null,
  color       text not null default 'purple',
  date_from   date,
  date_to     date,
  -- true while the AI proposed this label and the user hasn't accepted it yet
  proposed    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint labels_date_range check (date_from is null or date_to is null or date_from <= date_to)
);
create unique index if not exists labels_user_name_idx on public.labels (user_id, lower(name));

create table if not exists public.document_labels (
  document_id uuid not null references public.documents(id) on delete cascade,
  label_id    uuid not null references public.labels(id) on delete cascade,
  user_id     uuid not null,
  tenant_id   uuid default get_user_tenant_id(),
  status      text not null default 'suggested' check (status in ('suggested','confirmed')),
  source      text not null default 'manual' check (source in ('ai','date','manual','find')),
  created_at  timestamptz not null default now(),
  primary key (document_id, label_id)
);
create index if not exists document_labels_label_idx on public.document_labels (label_id, status);

alter table public.labels enable row level security;
alter table public.document_labels enable row level security;

drop policy if exists tenant_isolation on public.labels;
create policy tenant_isolation on public.labels for all
  using (tenant_id = get_user_tenant_id()) with check (tenant_id = get_user_tenant_id());
drop policy if exists tenant_isolation on public.document_labels;
create policy tenant_isolation on public.document_labels for all
  using (tenant_id = get_user_tenant_id()) with check (tenant_id = get_user_tenant_id());

drop trigger if exists set_tenant_id on public.labels;
create trigger set_tenant_id before insert on public.labels
  for each row execute function public.set_tenant_id_from_user();
drop trigger if exists set_tenant_id on public.document_labels;
create trigger set_tenant_id before insert on public.document_labels
  for each row execute function public.set_tenant_id_from_user();
