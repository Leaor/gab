-- Growth: Google Business Profiles, SEO, content, competitors, monitoring and campaigns.
-- Every profile recorded here must be a genuine, eligible business the partners
-- are authorised to manage. Publishing to Google always passes the approval queue.

create table public.gbp_profiles (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses (id) on delete cascade,
  -- api: managed through the Google Business Profile APIs. manual: API access not
  -- yet granted; follow docs/runbooks/gbp-manual-workflows.md.
  management_mode text not null default 'manual' check (management_mode in ('api', 'manual')),
  connection_status text not null default 'not_connected'
    check (connection_status in ('not_connected', 'connected', 'error', 'revoked')),
  google_account_name text,
  google_location_name text unique,
  place_id text,
  maps_url text,
  title text,
  primary_category text,
  additional_categories text[] not null default '{}',
  listed_phone text,
  listed_website text,
  listed_address jsonb,
  listed_service_areas jsonb,
  listed_hours jsonb,
  verification_status text not null default 'unknown'
    check (verification_status in ('unknown', 'unverified', 'pending', 'verified', 'suspended', 'disabled')),
  health_score integer check (health_score between 0 and 100),
  health_issues jsonb not null default '[]'::jsonb,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);

create table public.gbp_reviews (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  gbp_profile_id uuid not null,
  google_review_id text not null unique,
  reviewer_name text,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  reviewed_at timestamptz not null,
  reply_text text,
  reply_updated_at timestamptz,
  needs_attention boolean generated always as (rating <= 3 and reply_text is null) stored,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (gbp_profile_id, business_id)
    references public.gbp_profiles (id, business_id) on delete cascade
);

create index gbp_reviews_recent_idx on public.gbp_reviews (business_id, reviewed_at desc);

-- Replies are drafted (by a person or the GBP agent) and published only after approval.
create table public.gbp_review_reply_drafts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  review_id uuid not null,
  draft_text text not null,
  status text not null default 'draft'
    check (status in ('draft', 'pending_approval', 'approved', 'published', 'rejected')),
  drafted_by uuid references public.profiles (id) on delete set null,
  drafted_by_agent text,
  approval_request_id uuid,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (review_id, business_id) references public.gbp_reviews (id, business_id) on delete cascade
);

create table public.gbp_posts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  gbp_profile_id uuid not null,
  topic_type text not null default 'standard' check (topic_type in ('standard', 'event', 'offer')),
  summary text not null check (length(summary) <= 1500),
  call_to_action text,
  call_to_action_url text,
  media_asset_id uuid,
  status text not null default 'draft'
    check (status in ('draft', 'pending_approval', 'approved', 'published', 'failed', 'archived')),
  scheduled_for timestamptz,
  published_at timestamptz,
  google_post_name text,
  approval_request_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  created_by_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (gbp_profile_id, business_id)
    references public.gbp_profiles (id, business_id) on delete cascade,
  foreign key (media_asset_id, business_id)
    references public.media_assets (id, business_id) on delete set null (media_asset_id)
);

create table public.gbp_metrics_daily (
  business_id uuid not null references public.businesses (id) on delete cascade,
  gbp_profile_id uuid not null,
  metric_date date not null,
  -- Google's metric names, e.g. WEBSITE_CLICKS, CALL_CLICKS, BUSINESS_DIRECTION_REQUESTS.
  metric text not null,
  value bigint not null default 0,
  primary key (gbp_profile_id, metric_date, metric),
  foreign key (gbp_profile_id, business_id)
    references public.gbp_profiles (id, business_id) on delete cascade
);

-- Publishing to Google needs gbp.publish; drafting needs only gbp.manage.
create function private.guard_gbp_publication() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_trusted_operator() then
    return new;
  end if;
  if new.status in ('approved', 'published')
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and not authz.can(new.business_id, 'gbp.publish') then
    raise exception 'Approving or publishing to Google requires gbp.publish' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger b_gbp_posts_guard
  before insert or update on public.gbp_posts
  for each row execute function private.guard_gbp_publication();

create trigger b_gbp_review_reply_drafts_guard
  before insert or update on public.gbp_review_reply_drafts
  for each row execute function private.guard_gbp_publication();

-- SEO -----------------------------------------------------------------------

create table public.seo_keywords (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  keyword text not null check (length(btrim(keyword)) >= 2),
  -- Search location the ranking is measured for, e.g. "Toronto, ON".
  location text not null default '',
  intent text check (intent in ('transactional', 'commercial', 'informational', 'navigational')),
  service_key text references public.service_catalog (key),
  priority smallint not null default 2 check (priority between 1 and 3),
  is_tracked boolean not null default true,
  target_page_id uuid,
  monthly_search_volume integer check (monthly_search_volume >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (target_page_id, business_id)
    references public.site_pages (id, business_id) on delete set null (target_page_id)
);

create unique index seo_keywords_unique on public.seo_keywords (business_id, lower(keyword), lower(location));

create table public.seo_keyword_rankings (
  business_id uuid not null references public.businesses (id) on delete cascade,
  keyword_id uuid not null,
  checked_on date not null,
  source text not null check (source in ('search_console', 'manual', 'rank_tracker')),
  position numeric(6, 2) check (position > 0),
  url text,
  impressions integer,
  clicks integer,
  primary key (keyword_id, checked_on, source),
  foreign key (keyword_id, business_id) references public.seo_keywords (id, business_id) on delete cascade
);

create table public.search_console_daily (
  business_id uuid not null references public.businesses (id) on delete cascade,
  site_id uuid not null,
  metric_date date not null,
  dimension text not null check (dimension in ('site', 'query', 'page')),
  dimension_value text not null default '',
  clicks integer not null default 0,
  impressions integer not null default 0,
  ctr numeric(7, 6),
  position numeric(6, 2),
  primary key (site_id, metric_date, dimension, dimension_value),
  foreign key (site_id, business_id) references public.sites (id, business_id) on delete cascade
);

create table public.analytics_daily (
  business_id uuid not null references public.businesses (id) on delete cascade,
  site_id uuid not null,
  metric_date date not null,
  channel text not null default 'all',
  sessions integer not null default 0,
  users integer not null default 0,
  page_views integer not null default 0,
  conversions integer not null default 0,
  primary key (site_id, metric_date, channel),
  foreign key (site_id, business_id) references public.sites (id, business_id) on delete cascade
);

create table public.seo_audits (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  site_id uuid,
  kind text not null check (kind in ('technical', 'content', 'local', 'performance', 'links')),
  score integer check (score between 0 and 100),
  summary jsonb not null default '{}'::jsonb,
  run_id uuid,
  run_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (site_id, business_id) references public.sites (id, business_id) on delete set null (site_id)
);

create table public.seo_issues (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  audit_id uuid,
  page_path text,
  severity text not null check (severity in ('critical', 'high', 'medium', 'low')),
  code text not null,
  message text not null,
  status text not null default 'open' check (status in ('open', 'fixed', 'ignored')),
  first_seen_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (audit_id, business_id) references public.seo_audits (id, business_id) on delete set null (audit_id)
);

create index seo_issues_open_idx on public.seo_issues (business_id, severity) where status = 'open';

create table public.seo_scorecards (
  business_id uuid not null references public.businesses (id) on delete cascade,
  period_start date not null,
  overall_score integer not null check (overall_score between 0 and 100),
  technical_score integer check (technical_score between 0 and 100),
  content_score integer check (content_score between 0 and 100),
  local_score integer check (local_score between 0 and 100),
  performance_score integer check (performance_score between 0 and 100),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (business_id, period_start)
);

-- Name, address and phone as listed on third-party directories.
create table public.citations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  directory text not null,
  listing_url text,
  listed_name text,
  listed_address text,
  listed_phone text,
  status text not null default 'unknown'
    check (status in ('unknown', 'consistent', 'inconsistent', 'missing', 'pending')),
  last_checked_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, directory)
);

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null
    check (kind in ('article', 'service_description', 'faq', 'page_copy', 'gbp_post', 'email', 'other')),
  title text not null,
  brief text,
  body_markdown text,
  target_keyword_id uuid,
  status text not null default 'idea'
    check (status in ('idea', 'proposed', 'drafting', 'in_review', 'approved', 'published', 'rejected')),
  -- What real service, job or question this piece is grounded in.
  grounding_notes text,
  author_id uuid references public.profiles (id) on delete set null,
  generated_by_agent text,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  published_page_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (target_keyword_id, business_id)
    references public.seo_keywords (id, business_id) on delete set null (target_keyword_id),
  foreign key (published_page_id, business_id)
    references public.site_pages (id, business_id) on delete set null (published_page_id)
);

create function private.guard_content_approval() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_trusted_operator() then
    return new;
  end if;
  if new.status in ('approved', 'published')
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    if not authz.can(new.business_id, 'content.publish') then
      raise exception 'Approving or publishing content requires content.publish' using errcode = '42501';
    end if;
    if new.status = 'approved' then
      new.approved_by := auth.uid();
      new.approved_at := now();
    end if;
  elsif tg_op = 'UPDATE' then
    new.approved_by := old.approved_by;
    new.approved_at := old.approved_at;
  else
    new.approved_by := null;
    new.approved_at := null;
  end if;
  return new;
end
$$;

create trigger b_content_items_guard
  before insert or update on public.content_items
  for each row execute function private.guard_content_approval();

-- Competitors: public information only.
create table public.competitors (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  website text,
  maps_url text,
  cities text[] not null default '{}',
  notes text,
  is_tracked boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, name)
);

create table public.competitor_snapshots (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  competitor_id uuid not null,
  captured_at timestamptz not null default now(),
  source_url text,
  data jsonb not null default '{}'::jsonb,
  changes_summary text,
  run_id uuid,
  foreign key (competitor_id, business_id)
    references public.competitors (id, business_id) on delete cascade
);

create index competitor_snapshots_idx on public.competitor_snapshots (competitor_id, captured_at desc);

-- Results of automated checks: uptime, form tests, performance, certificates, links.
create table public.site_checks (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  site_id uuid not null,
  check_type text not null
    check (check_type in ('uptime', 'form_test', 'performance', 'certificate', 'broken_links', 'indexing')),
  status text not null check (status in ('ok', 'warn', 'fail')),
  response_ms integer,
  details jsonb not null default '{}'::jsonb,
  run_id uuid,
  checked_at timestamptz not null default now(),
  foreign key (site_id, business_id) references public.sites (id, business_id) on delete cascade
);

create index site_checks_recent_idx on public.site_checks (site_id, check_type, checked_at desc);

create table public.marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  channel text not null
    check (channel in ('google_ads', 'local_services_ads', 'meta_ads', 'seo', 'email', 'print', 'referral', 'other')),
  status text not null default 'planned'
    check (status in ('planned', 'pending_approval', 'active', 'paused', 'completed', 'cancelled')),
  budget numeric(12, 2) check (budget >= 0),
  spend_to_date numeric(12, 2) not null default 0 check (spend_to_date >= 0),
  start_date date,
  end_date date,
  target_services text[] not null default '{}',
  target_areas text[] not null default '{}',
  tracking jsonb not null default '{}'::jsonb,
  notes text,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  check (end_date is null or start_date is null or end_date >= start_date)
);

-- Starting a campaign commits money: it needs finance.approve_spend.
create function private.guard_campaign_activation() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_trusted_operator() then
    return new;
  end if;
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active') then
    if not authz.can(new.business_id, 'finance.approve_spend') then
      raise exception 'Activating a campaign requires finance.approve_spend' using errcode = '42501';
    end if;
    new.approved_by := auth.uid();
    new.approved_at := now();
  elsif tg_op = 'UPDATE' then
    if new.budget is distinct from old.budget and old.status = 'active'
       and not authz.can(new.business_id, 'finance.approve_spend') then
      raise exception 'Changing the budget of an active campaign requires finance.approve_spend'
        using errcode = '42501';
    end if;
    new.approved_by := old.approved_by;
    new.approved_at := old.approved_at;
  else
    new.approved_by := null;
    new.approved_at := null;
  end if;
  return new;
end
$$;

create trigger b_marketing_campaigns_guard
  before insert or update on public.marketing_campaigns
  for each row execute function private.guard_campaign_activation();

select private.enable_tenant_rls('public.gbp_profiles', 'gbp.read', 'gbp.manage');
select private.enable_tenant_rls('public.gbp_reviews', 'gbp.read', 'gbp.manage');
select private.enable_tenant_rls('public.gbp_review_reply_drafts', 'gbp.read', 'gbp.manage');
select private.enable_tenant_rls('public.gbp_posts', 'gbp.read', 'gbp.manage');
select private.enable_tenant_rls('public.gbp_metrics_daily', 'gbp.read', 'gbp.manage', false);
select private.enable_tenant_rls('public.seo_keywords', 'seo.read', 'seo.manage');
select private.enable_tenant_rls('public.seo_keyword_rankings', 'seo.read', 'seo.manage', false);
select private.enable_tenant_rls('public.search_console_daily', 'seo.read', 'seo.manage', false);
select private.enable_tenant_rls('public.analytics_daily', 'seo.read', 'seo.manage', false);
select private.enable_tenant_rls('public.seo_audits', 'seo.read', 'seo.manage', false);
select private.enable_tenant_rls('public.seo_issues', 'seo.read', 'seo.manage', false);
select private.enable_tenant_rls('public.seo_scorecards', 'seo.read', 'seo.manage', false);
select private.enable_tenant_rls('public.citations', 'seo.read', 'seo.manage');
select private.enable_tenant_rls('public.content_items', 'content.read', 'content.manage');
select private.enable_tenant_rls('public.competitors', 'seo.read', 'seo.manage');
select private.enable_tenant_rls('public.competitor_snapshots', 'seo.read', 'seo.manage', false);
select private.enable_tenant_rls('public.site_checks', 'website.read', 'website.manage', false);
select private.enable_tenant_rls('public.marketing_campaigns', 'campaign.read', 'campaign.manage');
