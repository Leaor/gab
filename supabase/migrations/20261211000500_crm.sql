-- CRM: customers, leads and their pipeline, estimates, jobs, follow-ups, and
-- the single function through which public websites submit quote requests.

create type public.lead_stage as enum (
  'new',
  'contacted',
  'site_visit',
  'estimate_sent',
  'negotiation',
  'won',
  'scheduled',
  'completed',
  'lost'
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_type text not null default 'residential' check (customer_type in ('residential', 'commercial')),
  full_name text not null check (length(btrim(full_name)) >= 2),
  company_name text,
  email text check (email is null or email = lower(email)),
  phone text,
  address_line1 text,
  address_line2 text,
  city text,
  province text,
  postal_code text,
  country text not null default 'CA',
  notes text,
  -- Consent to be contacted about their own enquiry.
  consent_to_contact boolean not null default false,
  consent_to_contact_at timestamptz,
  -- Separate, express consent to marketing messages (CASL). Never assumed.
  marketing_consent boolean not null default false,
  marketing_consent_at timestamptz,
  marketing_consent_source text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  check (not marketing_consent or marketing_consent_at is not null)
);

create index customers_email_idx on public.customers (business_id, email);
create index customers_phone_idx on public.customers (business_id, phone);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- Short code quoted to the customer.
  reference text not null unique,
  customer_id uuid,
  site_id uuid,
  stage public.lead_stage not null default 'new',
  source text not null default 'manual'
    check (source in ('website_form', 'phone', 'google_business_profile', 'referral',
                      'paid_ads', 'repeat_customer', 'manual', 'other')),
  -- Landing page, referrer and campaign parameters captured with the request.
  attribution jsonb not null default '{}'::jsonb,
  contact_name text not null,
  contact_email text,
  contact_phone text,
  service_key text references public.service_catalog (key),
  property_type text check (property_type in ('residential', 'commercial', 'other')),
  property_address_line1 text,
  property_city text,
  property_postal_code text,
  project_description text,
  timeline text,
  preferred_contact text check (preferred_contact in ('phone', 'email', 'text')),
  estimated_value numeric(12, 2) check (estimated_value >= 0),
  assigned_to uuid references public.profiles (id) on delete set null,
  lost_reason text,
  -- Synthetic submissions from the daily form test; excluded from reporting.
  is_test boolean not null default false,
  stage_changed_at timestamptz not null default now(),
  first_contacted_at timestamptz,
  won_at timestamptz,
  completed_at timestamptz,
  lost_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (customer_id, business_id)
    references public.customers (id, business_id) on delete set null (customer_id),
  foreign key (site_id, business_id)
    references public.sites (id, business_id) on delete set null (site_id),
  constraint leads_lost_needs_reason check (stage <> 'lost' or coalesce(length(btrim(lost_reason)), 0) > 0)
);

create index leads_pipeline_idx on public.leads (business_id, stage, created_at desc);
create index leads_assigned_idx on public.leads (assigned_to) where assigned_to is not null;
create index leads_customer_idx on public.leads (customer_id);

create table public.lead_stage_history (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  lead_id uuid not null,
  from_stage public.lead_stage,
  to_stage public.lead_stage not null,
  changed_by uuid references public.profiles (id) on delete set null,
  agent_key text,
  changed_at timestamptz not null default now(),
  foreign key (lead_id, business_id) references public.leads (id, business_id) on delete cascade
);

create index lead_stage_history_lead_idx on public.lead_stage_history (lead_id, changed_at);

-- Mirrors allowedTransitions() in @dbn/core; a database test compares all 81 pairs.
create function private.lead_transition_allowed(p_from public.lead_stage, p_to public.lead_stage)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_from = p_to then false
    when p_from = 'completed' then false
    when p_from = 'lost' then p_to = 'contacted'
    when p_to = 'lost' then true
    when p_from = 'won' then p_to in ('scheduled', 'completed')
    when p_from = 'scheduled' then p_to = 'completed'
    when p_from = 'negotiation' and p_to = 'estimate_sent' then true
    else p_to > p_from and p_to <= 'won'
  end
$$;

create function private.lead_before_write() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.reference is null or new.reference = '' then
      new.reference := 'Q-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    end if;
    new.stage_changed_at := now();
    return new;
  end if;

  if new.reference <> old.reference then
    raise exception 'A lead reference cannot be changed' using errcode = '42501';
  end if;

  if new.stage is distinct from old.stage then
    if not private.lead_transition_allowed(old.stage, new.stage) then
      raise exception 'A lead cannot move from % to %', old.stage, new.stage
        using errcode = '23514';
    end if;
    new.stage_changed_at := now();
    if old.stage = 'new' and new.first_contacted_at is null and new.stage <> 'lost' then
      new.first_contacted_at := now();
    end if;
    if new.stage = 'won' then
      new.won_at := now();
    elsif new.stage = 'completed' then
      new.completed_at := now();
      new.won_at := coalesce(new.won_at, now());
    elsif new.stage = 'lost' then
      new.lost_at := now();
    elsif old.stage = 'lost' then
      new.lost_at := null;
      new.lost_reason := null;
    end if;
  end if;
  return new;
end
$$;

create function private.lead_after_stage_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.lead_stage_history (business_id, lead_id, from_stage, to_stage, changed_by, agent_key)
  values (
    new.business_id,
    new.id,
    case when tg_op = 'UPDATE' then old.stage end,
    new.stage,
    auth.uid(),
    nullif(current_setting('app.agent_key', true), '')
  );
  return null;
end
$$;

create trigger b_leads_before_write
  before insert or update on public.leads
  for each row execute function private.lead_before_write();

create trigger c_leads_stage_history_insert
  after insert on public.leads
  for each row execute function private.lead_after_stage_change();

create trigger c_leads_stage_history_update
  after update of stage on public.leads
  for each row
  when (old.stage is distinct from new.stage)
  execute function private.lead_after_stage_change();

-- Notes, calls, emails, texts and visits logged against a lead.
create table public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  lead_id uuid not null,
  kind text not null check (kind in ('note', 'call', 'email', 'sms', 'site_visit', 'system')),
  direction text check (direction in ('inbound', 'outbound')),
  subject text,
  body text,
  occurred_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  agent_key text,
  created_at timestamptz not null default now(),
  foreign key (lead_id, business_id) references public.leads (id, business_id) on delete cascade
);

create index lead_activities_lead_idx on public.lead_activities (lead_id, occurred_at desc);

create table public.lead_attachments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  lead_id uuid not null,
  bucket text not null,
  path text not null,
  file_name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes >= 0),
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (bucket, path),
  foreign key (lead_id, business_id) references public.leads (id, business_id) on delete cascade
);

create index lead_attachments_lead_idx on public.lead_attachments (lead_id);

create table public.estimates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  lead_id uuid,
  customer_id uuid,
  estimate_number text not null,
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'accepted', 'declined', 'expired', 'superseded')),
  scope_of_work text,
  terms text,
  subtotal numeric(14, 2) not null default 0 check (subtotal >= 0),
  -- Ontario HST by default; set per estimate for other jurisdictions.
  tax_rate numeric(6, 5) not null default 0.13 check (tax_rate >= 0 and tax_rate < 1),
  tax_amount numeric(14, 2) not null default 0 check (tax_amount >= 0),
  total numeric(14, 2) not null default 0 check (total >= 0),
  valid_until date,
  sent_at timestamptz,
  decided_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, estimate_number),
  unique (id, business_id),
  foreign key (lead_id, business_id)
    references public.leads (id, business_id) on delete set null (lead_id),
  foreign key (customer_id, business_id)
    references public.customers (id, business_id) on delete set null (customer_id)
);

create index estimates_lead_idx on public.estimates (lead_id);

create table public.estimate_line_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  estimate_id uuid not null,
  description text not null,
  quantity numeric(10, 2) not null default 1 check (quantity >= 0),
  unit text,
  unit_price numeric(12, 2) not null default 0,
  amount numeric(14, 2) generated always as (round(quantity * unit_price, 2)) stored,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (estimate_id, business_id) references public.estimates (id, business_id) on delete cascade
);

create index estimate_line_items_estimate_idx on public.estimate_line_items (estimate_id, sort_order);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  lead_id uuid,
  customer_id uuid,
  estimate_id uuid,
  title text not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'in_progress', 'completed', 'on_hold', 'cancelled')),
  service_key text references public.service_catalog (key),
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  actual_start timestamptz,
  actual_end timestamptz,
  site_address_line1 text,
  site_city text,
  site_postal_code text,
  permit_required boolean not null default false,
  permit_number text,
  contract_value numeric(12, 2) check (contract_value >= 0),
  crew_notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (lead_id, business_id)
    references public.leads (id, business_id) on delete set null (lead_id),
  foreign key (customer_id, business_id)
    references public.customers (id, business_id) on delete set null (customer_id),
  foreign key (estimate_id, business_id)
    references public.estimates (id, business_id) on delete set null (estimate_id),
  check (scheduled_end is null or scheduled_start is null or scheduled_end >= scheduled_start)
);

create index jobs_schedule_idx on public.jobs (business_id, scheduled_start);

create table public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  lead_id uuid not null,
  due_at timestamptz not null,
  kind text not null default 'call' check (kind in ('call', 'email', 'sms', 'site_visit', 'other')),
  note text,
  assigned_to uuid references public.profiles (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'done', 'cancelled')),
  completed_at timestamptz,
  completed_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (lead_id, business_id) references public.leads (id, business_id) on delete cascade
);

create index follow_ups_due_idx on public.follow_ups (business_id, due_at) where status = 'pending';

-- A lead belongs to the business that generated it. Sharing it with another
-- business needs an explicit request, recorded customer consent and approval.
create table public.lead_transfers (
  id uuid primary key default gen_random_uuid(),
  -- The business the lead belongs to.
  business_id uuid not null references public.businesses (id) on delete cascade,
  lead_id uuid not null,
  to_business_id uuid not null references public.businesses (id) on delete cascade,
  reason text not null,
  customer_consent boolean not null default false,
  consent_method text,
  consent_recorded_at timestamptz,
  status text not null default 'requested'
    check (status in ('requested', 'approved', 'rejected', 'completed', 'cancelled')),
  requested_by uuid references public.profiles (id) on delete set null,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  -- The copy created in the receiving business once the transfer completes.
  new_lead_id uuid references public.leads (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (lead_id, business_id) references public.leads (id, business_id) on delete cascade,
  check (to_business_id <> business_id),
  constraint lead_transfers_need_consent check (
    status not in ('approved', 'completed')
    or (customer_consent and consent_recorded_at is not null and consent_method is not null)
  )
);

create function private.guard_lead_transfer() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_trusted_operator() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'requested' then
      raise exception 'A transfer starts as a request' using errcode = '42501';
    end if;
    new.requested_by := auth.uid();
    new.decided_by := null;
    new.decided_at := null;
    new.new_lead_id := null;
    return new;
  end if;

  if new.lead_id <> old.lead_id or new.to_business_id <> old.to_business_id then
    raise exception 'A transfer cannot be re-targeted' using errcode = '42501';
  end if;
  if new.new_lead_id is distinct from old.new_lead_id or new.status = 'completed' then
    raise exception 'Only the platform completes a transfer' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if old.status <> 'requested' then
      raise exception 'This transfer has already been decided' using errcode = '42501';
    end if;
    if new.status = 'approved' then
      -- Authority over the lead, and the right to receive it in the other business.
      if not authz.can(old.business_id, 'lead.transfer')
         or not authz.can(old.to_business_id, 'lead.manage') then
        raise exception 'Approving a transfer needs lead.transfer here and lead.manage in the receiving business'
          using errcode = '42501';
      end if;
    end if;
    new.decided_by := auth.uid();
    new.decided_at := now();
  else
    new.decided_by := old.decided_by;
    new.decided_at := old.decided_at;
  end if;
  return new;
end
$$;

create trigger b_lead_transfers_guard
  before insert or update on public.lead_transfers
  for each row execute function private.guard_lead_transfer();

select private.enable_tenant_rls('public.customers', 'customer.read', 'customer.manage');
select private.enable_tenant_rls('public.leads', 'lead.read', 'lead.manage');
select private.enable_tenant_rls('public.lead_activities', 'lead.read', 'lead.manage', false);
select private.enable_tenant_rls('public.lead_attachments', 'lead.read', 'lead.manage');
select private.enable_tenant_rls('public.estimates', 'estimate.read', 'estimate.manage');
select private.enable_tenant_rls('public.estimate_line_items', 'estimate.read', 'estimate.manage');
select private.enable_tenant_rls('public.jobs', 'job.read', 'job.manage');
select private.enable_tenant_rls('public.follow_ups', 'lead.read', 'lead.manage');
select private.enable_tenant_rls('public.lead_transfers', 'lead.read', 'lead.transfer', true, false);

-- Stage history is written by the trigger above and never edited.
alter table public.lead_stage_history enable row level security;
revoke all on table public.lead_stage_history from anon, public, authenticated;
grant select on table public.lead_stage_history to authenticated;
grant select, insert on table public.lead_stage_history to service_role;
create policy tenant_select on public.lead_stage_history for select to authenticated
  using (
    (select authz.has_portfolio_permission('lead.read'))
    or business_id in (select authz.scoped_business_ids('lead.read'))
  );

-- ---------------------------------------------------------------------------
-- Public quote-request intake
-- ---------------------------------------------------------------------------
-- Websites hold only the anonymous key, which is not a secret. To stop anyone
-- with that key from writing leads directly, intake also requires a token known
-- only to the website server. The database stores its SHA-256 hash.

create table private.intake_tokens (
  id smallint primary key default 1 check (id = 1),
  token_sha256 bytea not null,
  rotated_at timestamptz not null default now()
);

-- Run by a partner from the SQL editor when setting up or rotating the token:
--   select private.set_intake_token('<long random value>');
create function private.set_intake_token(p_token text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_token is null or length(p_token) < 32 then
    raise exception 'The intake token must be at least 32 characters' using errcode = '22023';
  end if;
  insert into private.intake_tokens (id, token_sha256, rotated_at)
  values (1, sha256(convert_to(p_token, 'UTF8')), now())
  on conflict (id) do update
    set token_sha256 = excluded.token_sha256, rotated_at = excluded.rotated_at;
end
$$;

revoke all on function private.set_intake_token(text) from public;

-- Hourly counters: per site and client, and per site overall (client_key = '*').
create table private.intake_throttle (
  site_id uuid not null,
  bucket timestamptz not null,
  client_key text not null,
  hits integer not null default 0,
  primary key (site_id, bucket, client_key)
);

create function public.submit_quote_request(
  p_hostname text,
  p_intake_token text,
  p_payload jsonb,
  p_client_key text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_per_client_hourly constant integer := 5;
  c_per_site_hourly constant integer := 60;
  v_site_id uuid;
  v_business_id uuid;
  v_name text := btrim(coalesce(p_payload ->> 'name', ''));
  v_email text := nullif(lower(btrim(coalesce(p_payload ->> 'email', ''))), '');
  v_phone text := nullif(btrim(coalesce(p_payload ->> 'phone', '')), '');
  v_description text := btrim(coalesce(p_payload ->> 'description', ''));
  v_service text := nullif(p_payload ->> 'serviceKey', '');
  v_property_type text := nullif(p_payload ->> 'propertyType', '');
  v_preferred text := nullif(p_payload ->> 'preferredContact', '');
  v_marketing boolean := coalesce((p_payload ->> 'marketingConsent')::boolean, false);
  v_is_test boolean := coalesce((p_payload ->> 'isTest')::boolean, false);
  v_client text := left(coalesce(nullif(btrim(p_client_key), ''), 'unknown'), 128);
  v_bucket timestamptz := date_trunc('hour', now());
  v_hits integer;
  v_customer_id uuid;
  v_lead_id uuid;
  v_reference text;
  v_attachment jsonb;
  v_count integer := 0;
begin
  -- 1. Only the website server may submit.
  if p_intake_token is null or not exists (
    select 1 from private.intake_tokens t
     where t.token_sha256 = sha256(convert_to(p_intake_token, 'UTF8'))
  ) then
    raise exception 'Not authorised to submit quote requests' using errcode = '42501';
  end if;

  -- 2. The request belongs to the business whose live site it arrived on.
  select s.id, s.business_id into v_site_id, v_business_id
    from public.domains d
    join public.sites s on s.id = d.site_id
    join public.businesses b on b.id = s.business_id
   where d.hostname = lower(p_hostname)
     and d.purpose = 'website'
     and s.status = 'published'
     and b.status = 'active';
  if v_site_id is null then
    raise exception 'No live website for this hostname' using errcode = 'PT404';
  end if;

  -- 3. Validate. The website validates first with the shared schema; this is the backstop.
  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception 'A name is required' using errcode = '22023';
  end if;
  if v_email is null and v_phone is null then
    raise exception 'A phone number or an email address is required' using errcode = '22023';
  end if;
  if v_email is not null and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254) then
    raise exception 'The email address is not valid' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone !~ '^\+1[2-9][0-9]{2}[2-9][0-9]{6}$' then
    raise exception 'The phone number is not valid' using errcode = '22023';
  end if;
  if length(v_description) < 10 or length(v_description) > 5000 then
    raise exception 'A project description is required' using errcode = '22023';
  end if;
  if coalesce((p_payload ->> 'consentToContact')::boolean, false) is not true then
    raise exception 'Consent to be contacted is required' using errcode = '22023';
  end if;
  if v_service is not null and not exists (
    select 1 from public.business_services bs
     where bs.business_id = v_business_id and bs.service_key = v_service
  ) then
    v_service := null;
  end if;
  if v_property_type is not null and v_property_type not in ('residential', 'commercial', 'other') then
    v_property_type := null;
  end if;
  if v_preferred is not null and v_preferred not in ('phone', 'email', 'text') then
    v_preferred := null;
  end if;

  -- 4. Throttle per client and per site.
  insert into private.intake_throttle as t (site_id, bucket, client_key, hits)
  values (v_site_id, v_bucket, v_client, 1)
  on conflict (site_id, bucket, client_key) do update set hits = t.hits + 1
  returning t.hits into v_hits;
  if v_hits > c_per_client_hourly then
    raise exception 'Too many requests' using errcode = 'PT429';
  end if;

  insert into private.intake_throttle as t (site_id, bucket, client_key, hits)
  values (v_site_id, v_bucket, '*', 1)
  on conflict (site_id, bucket, client_key) do update set hits = t.hits + 1
  returning t.hits into v_hits;
  if v_hits > c_per_site_hourly then
    raise exception 'Too many requests' using errcode = 'PT429';
  end if;

  -- 5. Find or create the customer, within this business only.
  select c.id into v_customer_id
    from public.customers c
   where c.business_id = v_business_id
     and ((v_email is not null and c.email = v_email) or (v_phone is not null and c.phone = v_phone))
   order by c.created_at
   limit 1;

  if v_customer_id is null then
    insert into public.customers
      (business_id, customer_type, full_name, email, phone, address_line1, city, postal_code,
       consent_to_contact, consent_to_contact_at,
       marketing_consent, marketing_consent_at, marketing_consent_source)
    values
      (v_business_id,
       case when v_property_type = 'commercial' then 'commercial' else 'residential' end,
       v_name, v_email, v_phone,
       nullif(left(p_payload ->> 'addressLine1', 200), ''),
       nullif(left(p_payload ->> 'city', 100), ''),
       nullif(left(p_payload ->> 'postalCode', 12), ''),
       true, now(),
       v_marketing,
       case when v_marketing then now() end,
       case when v_marketing then 'website_form' end)
    returning id into v_customer_id;
  else
    -- Consent can be added by a new request, never removed by one.
    update public.customers c
       set consent_to_contact = true,
           consent_to_contact_at = coalesce(c.consent_to_contact_at, now()),
           marketing_consent = c.marketing_consent or v_marketing,
           marketing_consent_at = case
             when not c.marketing_consent and v_marketing then now() else c.marketing_consent_at end,
           marketing_consent_source = case
             when not c.marketing_consent and v_marketing then 'website_form'
             else c.marketing_consent_source end
     where c.id = v_customer_id;
  end if;

  -- 6. Create the lead.
  insert into public.leads
    (business_id, customer_id, site_id, source, attribution, contact_name, contact_email,
     contact_phone, service_key, property_type, property_address_line1, property_city,
     property_postal_code, project_description, timeline, preferred_contact, is_test)
  values
    (v_business_id, v_customer_id, v_site_id, 'website_form',
     coalesce(p_payload -> 'attribution', '{}'::jsonb),
     v_name, v_email, v_phone, v_service, v_property_type,
     nullif(left(p_payload ->> 'addressLine1', 200), ''),
     nullif(left(p_payload ->> 'city', 100), ''),
     nullif(left(p_payload ->> 'postalCode', 12), ''),
     v_description,
     nullif(left(p_payload ->> 'timeline', 40), ''),
     v_preferred,
     v_is_test)
  returning id, reference into v_lead_id, v_reference;

  -- 7. Attach uploaded photos. Paths must sit under this site's own upload prefix.
  if jsonb_typeof(p_payload -> 'attachments') = 'array' then
    for v_attachment in select * from jsonb_array_elements(p_payload -> 'attachments') loop
      v_count := v_count + 1;
      exit when v_count > 8;
      if (v_attachment ->> 'path') like v_site_id::text || '/%'
         and (v_attachment ->> 'path') !~ '\.\.' then
        insert into public.lead_attachments
          (business_id, lead_id, bucket, path, file_name, mime_type, size_bytes)
        values
          (v_business_id, v_lead_id, 'lead-uploads',
           v_attachment ->> 'path',
           left(coalesce(v_attachment ->> 'name', 'photo'), 200),
           v_attachment ->> 'mimeType',
           nullif(v_attachment ->> 'sizeBytes', '')::bigint)
        on conflict (bucket, path) do nothing;
      end if;
    end loop;
  end if;

  return jsonb_build_object('ok', true, 'reference', v_reference);
end
$$;

revoke all on function public.submit_quote_request(text, text, jsonb, text) from public;
grant execute on function public.submit_quote_request(text, text, jsonb, text)
  to anon, authenticated, service_role;
