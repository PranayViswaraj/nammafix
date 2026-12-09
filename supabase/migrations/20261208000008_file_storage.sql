-- Private file storage inside the database, for hosts without a persistent disk. Only the API (owner connection) touches it.
create table public.app_files (
  bucket text not null check (bucket in ('booking-photos','support-attachments','technician-docs')),
  path text not null check (char_length(path) <= 200),
  content_type text not null,
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  data bytea not null,
  created_at timestamptz not null default now(),
  primary key (bucket, path)
);
alter table public.app_files enable row level security;
revoke all on public.app_files from anon, authenticated;
