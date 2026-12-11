-- Websites: one site per business, its domains and pages, and the two functions
-- the public website engine is allowed to call.

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses (id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'preview', 'published', 'paused')),
  -- Design tokens that make the site visually its own: palette, type, shape, layout variants.
  theme jsonb not null default '{}'::jsonb,
  -- Navigation, feature flags and public identifiers (analytics measurement id,
  -- verification tags). Never secrets: this is sent to browsers.
  settings jsonb not null default '{}'::jsonb,
  seo_defaults jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  published_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);

create table public.domains (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  site_id uuid,
  -- Stored without "www." and in lower case; see normalizeHostname in @dbn/core.
  hostname text not null unique
    check (hostname = lower(hostname)
           and hostname ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
           and hostname !~ '^www\.'),
  is_primary boolean not null default false,
  purpose text not null default 'website' check (purpose in ('website', 'redirect', 'email', 'parked')),
  registrar text,
  registered_on date,
  expires_on date,
  auto_renew boolean,
  dns_provider text,
  dns_status text not null default 'unknown' check (dns_status in ('unknown', 'pending', 'active', 'error')),
  ssl_status text not null default 'unknown' check (ssl_status in ('unknown', 'pending', 'active', 'error')),
  verified_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (site_id, business_id)
    references public.sites (id, business_id) on delete set null (site_id)
);

create index domains_business_idx on public.domains (business_id);
create unique index domains_one_primary_per_site on public.domains (site_id) where is_primary;

create table public.site_pages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  site_id uuid not null,
  path text not null check (path ~ '^/([a-z0-9-]+(/[a-z0-9-]+)*)?$'),
  page_type text not null
    check (page_type in ('home', 'about', 'service', 'service_area', 'portfolio', 'quote',
                         'contact', 'faq', 'blog_index', 'blog_post', 'privacy', 'terms', 'custom')),
  service_key text references public.service_catalog (key),
  title text not null,
  meta_title text,
  meta_description text,
  -- Ordered content sections rendered by the website engine.
  content jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'in_review', 'published', 'archived')),
  noindex boolean not null default false,
  published_at timestamptz,
  published_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, path),
  unique (id, business_id),
  foreign key (site_id, business_id) references public.sites (id, business_id) on delete cascade
);

create index site_pages_published_idx on public.site_pages (site_id) where status = 'published';

-- Anything that is public, or is about to become public, needs website.publish.
-- Drafts only need website.manage (enforced by row-level security).
create function private.guard_publication() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_touches_public boolean;
begin
  if private.is_trusted_operator() then
    if tg_op = 'DELETE' then
      return old;
    end if;
    if new.status = 'published' and new.published_at is null then
      new.published_at := now();
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.status = 'published' and not authz.can(old.business_id, 'website.publish') then
      raise exception 'Removing published content requires website.publish' using errcode = '42501';
    end if;
    return old;
  end if;

  v_touches_public := new.status = 'published' or (tg_op = 'UPDATE' and old.status = 'published');

  if v_touches_public then
    if not authz.can(new.business_id, 'website.publish') then
      raise exception 'Publishing or changing published content requires website.publish'
        using errcode = '42501';
    end if;
  end if;

  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    new.published_at := now();
    new.published_by := auth.uid();
  elsif tg_op = 'UPDATE' then
    new.published_at := old.published_at;
    new.published_by := old.published_by;
  else
    new.published_at := null;
    new.published_by := null;
  end if;

  return new;
end
$$;

create trigger b_sites_guard_publication
  before insert or update or delete on public.sites
  for each row execute function private.guard_publication();

create trigger b_site_pages_guard_publication
  before insert or update or delete on public.site_pages
  for each row execute function private.guard_publication();

select private.enable_tenant_rls('public.sites', 'website.read', 'website.manage');
select private.enable_tenant_rls('public.site_pages', 'website.read', 'website.manage');
select private.enable_tenant_rls('public.domains', 'domain.read', 'domain.manage');

-- ---------------------------------------------------------------------------
-- Public read access for the website engine
-- ---------------------------------------------------------------------------
-- The engine holds only the anonymous key. These two functions are the only
-- way it can read, and they return only what a live website shows anyway.

create function public.get_public_site(p_hostname text) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'site', jsonb_build_object(
      'id', s.id,
      'theme', s.theme,
      'settings', s.settings,
      'seo_defaults', s.seo_defaults,
      'published_at', s.published_at
    ),
    'primary_hostname', (
      select pd.hostname from public.domains pd
       where pd.site_id = s.id and pd.is_primary and pd.purpose = 'website'
    ),
    'business', jsonb_build_object(
      'name', b.name,
      'slug', b.slug,
      'description', b.description,
      'year_established', b.year_established,
      'phone', b.phone,
      'email', b.email,
      'timezone', b.timezone,
      'brand', b.brand,
      'location_type', b.location_type,
      -- A service-area business does not publish its street address.
      'address', case
        when b.location_type in ('storefront', 'hybrid') then jsonb_build_object(
          'line1', b.address_line1, 'line2', b.address_line2, 'city', b.city,
          'province', b.province, 'postal_code', b.postal_code, 'country', b.country)
        else jsonb_build_object('city', b.city, 'province', b.province, 'country', b.country)
      end,
      -- True only while a liability policy on file is in force, so sites never claim cover that lapsed.
      'insured', exists (
        select 1 from public.business_insurance bi
         where bi.business_id = b.id
           and bi.coverage_type = 'general_liability'
           and bi.expiry_date >= current_date
      )
    ),
    'hours', coalesce((
      select jsonb_agg(jsonb_build_object(
               'day', h.day_of_week, 'closed', h.is_closed, 'opens', h.opens, 'closes', h.closes)
             order by h.day_of_week)
        from public.business_hours h where h.business_id = b.id), '[]'::jsonb),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
               'key', sc.key, 'name', sc.name, 'slug', sc.slug, 'category', sc.category,
               'summary', sc.summary, 'description', bs.description,
               'price_note', bs.price_note, 'featured', bs.is_featured)
             order by bs.sort_order, sc.sort_order)
        from public.business_services bs
        join public.service_catalog sc on sc.key = bs.service_key
       where bs.business_id = b.id), '[]'::jsonb),
    'service_areas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'name', sa.name, 'kind', sa.kind, 'province', sa.province, 'primary', sa.is_primary)
             order by sa.is_primary desc, sa.name)
        from public.service_areas sa where sa.business_id = b.id), '[]'::jsonb),
    'social', coalesce((
      select jsonb_agg(jsonb_build_object('platform', so.platform, 'url', so.url) order by so.platform)
        from public.business_social_accounts so where so.business_id = b.id), '[]'::jsonb),
    'pages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'path', p.path, 'page_type', p.page_type, 'title', p.title,
               'service_key', p.service_key, 'noindex', p.noindex, 'updated_at', p.updated_at)
             order by p.path)
        from public.site_pages p where p.site_id = s.id and p.status = 'published'), '[]'::jsonb)
  )
    from public.domains d
    join public.sites s on s.id = d.site_id
    join public.businesses b on b.id = s.business_id
   where d.hostname = lower(p_hostname)
     and d.purpose = 'website'
     and s.status = 'published'
     and b.status = 'active'
$$;

create function public.get_public_page(p_hostname text, p_path text) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'path', p.path,
    'page_type', p.page_type,
    'service_key', p.service_key,
    'title', p.title,
    'meta_title', p.meta_title,
    'meta_description', p.meta_description,
    'content', p.content,
    'noindex', p.noindex,
    'published_at', p.published_at,
    'updated_at', p.updated_at
  )
    from public.domains d
    join public.sites s on s.id = d.site_id
    join public.businesses b on b.id = s.business_id
    join public.site_pages p on p.site_id = s.id
   where d.hostname = lower(p_hostname)
     and d.purpose = 'website'
     and s.status = 'published'
     and b.status = 'active'
     and p.status = 'published'
     and p.path = p_path
$$;

revoke all on function public.get_public_site(text) from public;
revoke all on function public.get_public_page(text, text) from public;
grant execute on function public.get_public_site(text) to anon, authenticated, service_role;
grant execute on function public.get_public_page(text, text) to anon, authenticated, service_role;
