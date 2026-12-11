-- Business profile: what a business offers, where and when it operates, its
-- insurance, media and onboarding progress.

create table public.service_catalog (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  name text not null,
  category text not null check (category in ('structural', 'interior', 'specialty', 'site')),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  summary text not null,
  sort_order integer not null default 0
);

select private.enable_reference_rls('public.service_catalog');

-- Convention used from here on: a table that other business-owned tables point
-- at declares unique (id, business_id), and children reference both columns.
-- A child row can then never point at a parent in another business.

create table public.business_services (
  business_id uuid not null references public.businesses (id) on delete cascade,
  service_key text not null references public.service_catalog (key),
  -- The business's own wording for this service. Feeds its website page.
  description text,
  price_note text,
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (business_id, service_key)
);

create table public.service_areas (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(btrim(name)) >= 2),
  kind text not null default 'city' check (kind in ('city', 'neighbourhood', 'region')),
  province text not null default 'ON',
  is_primary boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index service_areas_name_key on public.service_areas (business_id, lower(name));
create unique index service_areas_one_primary on public.service_areas (business_id) where is_primary;

create table public.business_hours (
  business_id uuid not null references public.businesses (id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  is_closed boolean not null default false,
  opens time,
  closes time,
  updated_at timestamptz not null default now(),
  primary key (business_id, day_of_week),
  check (is_closed or (opens is not null and closes is not null))
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null
    check (kind in ('logo', 'project_photo', 'team_photo', 'certificate', 'document', 'other')),
  bucket text not null,
  path text not null,
  mime_type text,
  size_bytes bigint check (size_bytes >= 0),
  width integer,
  height integer,
  alt_text text,
  caption text,
  -- Project photos must be of this business's own work before they are published.
  is_own_work boolean not null default false,
  taken_on date,
  service_key text references public.service_catalog (key),
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket, path),
  unique (id, business_id)
);

create index media_assets_business_idx on public.media_assets (business_id, kind);

create table public.business_insurance (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  coverage_type text not null default 'general_liability'
    check (coverage_type in ('general_liability', 'wsib', 'auto', 'equipment', 'umbrella', 'other')),
  insurer text not null,
  policy_number text not null,
  coverage_amount numeric(14, 2) check (coverage_amount >= 0),
  effective_date date,
  expiry_date date not null,
  certificate_asset_id uuid,
  verified_by uuid references public.profiles (id) on delete set null,
  verified_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (certificate_asset_id, business_id)
    references public.media_assets (id, business_id) on delete set null (certificate_asset_id)
);

create index business_insurance_expiry_idx on public.business_insurance (business_id, expiry_date);

create table public.business_social_accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  platform text not null
    check (platform in ('facebook', 'instagram', 'linkedin', 'youtube', 'tiktok', 'x', 'other')),
  url text not null check (url ~ '^https://'),
  handle text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, platform, url)
);

-- Raw answers from the onboarding wizard, one row per step. On launch approval
-- the application copies them into the structured tables above.
create table public.onboarding_steps (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  step_key text not null,
  status text not null default 'not_started'
    check (status in ('not_started', 'incomplete', 'complete')),
  data jsonb not null default '{}'::jsonb,
  issues jsonb not null default '[]'::jsonb,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, step_key)
);

select private.enable_tenant_rls('public.business_services', 'business.read', 'business.manage');
select private.enable_tenant_rls('public.service_areas', 'business.read', 'business.manage');
select private.enable_tenant_rls('public.business_hours', 'business.read', 'business.manage');
select private.enable_tenant_rls('public.business_insurance', 'business.read', 'business.manage');
select private.enable_tenant_rls('public.business_social_accounts', 'business.read', 'business.manage');
select private.enable_tenant_rls('public.onboarding_steps', 'business.read', 'business.manage');
select private.enable_tenant_rls('public.media_assets', 'media.read', 'media.manage');
