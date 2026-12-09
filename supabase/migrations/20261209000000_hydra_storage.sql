create table if not exists public.hydra_cloud_data (
  user_id text not null,
  data_key text not null check (data_key in ('settings', 'ai-memory', 'robot-config')),
  value_json jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, data_key)
);

alter table public.hydra_cloud_data enable row level security;
revoke all on table public.hydra_cloud_data from anon, authenticated;
grant all on table public.hydra_cloud_data to service_role;

create table if not exists public.hydra_cloud_files (
  user_id text not null,
  file_path text not null,
  content_type text not null,
  file_size bigint not null check (file_size >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, file_path)
);

alter table public.hydra_cloud_files enable row level security;
revoke all on table public.hydra_cloud_files from anon, authenticated;
grant all on table public.hydra_cloud_files to service_role;

create or replace function public.hydra_storage_summary(p_user_id text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  with category_names(name, sort_order) as (
    values
      ('Robot Files', 1),
      ('AI Memory', 2),
      ('Projects', 3),
      ('Images', 4),
      ('Videos', 5),
      ('Audio', 6),
      ('Documents', 7),
      ('System Files', 8),
      ('Backups', 9),
      ('Trash', 10)
  ),
  files as (
    select
      file_path,
      file_size,
      content_type,
      updated_at,
      case
        when lower(file_path) like 'trash/%' then 'Trash'
        when lower(file_path) like 'ai memory/%' then 'AI Memory'
        when lower(file_path) like 'robot/%' or lower(file_path) ~ '\.(step|stp|stl|obj|3mf|gcode)$' then 'Robot Files'
        when lower(file_path) ~ '\.(html?|css|js|jsx|ts|tsx|py|java|rs|go)$' then 'Projects'
        when lower(file_path) ~ '\.(png|jpe?g|gif|webp|svg|bmp|heic)$' then 'Images'
        when lower(file_path) ~ '\.(mp4|mov|mkv|webm|avi|m4v)$' then 'Videos'
        when lower(file_path) ~ '\.(mp3|wav|ogg|m4a|aac|flac)$' then 'Audio'
        when lower(file_path) ~ '\.(zip|7z|rar|tar|gz|bz2|bak|backup)$' then 'Backups'
        when lower(file_path) ~ '\.(exe|dll|bin|so|dylib|sys)$' then 'System Files'
        else 'Documents'
      end as category
    from public.hydra_cloud_files
    where user_id = p_user_id
  ),
  usage_rows as (
    select category, file_size from files
    union all
    select
      case data_key
        when 'ai-memory' then 'AI Memory'
        when 'robot-config' then 'Robot Files'
        else 'System Files'
      end,
      octet_length(value_json::text)::bigint
    from public.hydra_cloud_data
    where user_id = p_user_id
  ),
  category_totals as (
    select category, count(*)::bigint as item_count, sum(file_size)::bigint as used_bytes
    from usage_rows
    group by category
  )
  select jsonb_build_object(
    'fileCount', (select count(*) from files),
    'usedBytes', coalesce((select sum(file_size) from usage_rows), 0),
    'categories', (
      select jsonb_agg(jsonb_build_object(
        'name', names.name,
        'itemCount', coalesce(totals.item_count, 0),
        'usedBytes', coalesce(totals.used_bytes, 0)
      ) order by names.sort_order)
      from category_names names
      left join category_totals totals on totals.category = names.name
    ),
    'recentFiles', (
      select coalesce(jsonb_agg(to_jsonb(recent)), '[]'::jsonb)
      from (
        select file_path, file_size, content_type, updated_at
        from files
        order by updated_at desc
        limit 5
      ) recent
    )
  );
$function$;

revoke all on function public.hydra_storage_summary(text) from public, anon, authenticated;
grant execute on function public.hydra_storage_summary(text) to service_role;

insert into storage.buckets (id, name, public, file_size_limit)
values ('hydra-files', 'hydra-files', false, 52428800)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit;
