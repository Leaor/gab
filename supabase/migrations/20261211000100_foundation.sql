-- Foundation: schemas, identity, tenancy, authorisation and audit.
--
-- Security model in one paragraph: every record that belongs to a business
-- carries business_id. People get access through memberships, which are either
-- portfolio-wide (business_id is null) or scoped to one business. A membership
-- has a role; a role has permissions. Row-level security on every table asks
-- "does the caller hold permission X for this row's business?". The public
-- websites never read tables directly; they call two narrow functions.

create schema if not exists authz;
create schema if not exists private;

revoke all on schema authz from public;
revoke all on schema private from public;
-- Policies run as the calling role, so it needs to reach the authz functions.
grant usage on schema authz to authenticated, service_role;
-- Nothing is granted on schema private: it is reachable only through triggers
-- and security-definer functions.

create type public.app_role as enum (
  'owner',
  'business_partner',
  'administrator',
  'developer',
  'marketing_manager',
  'business_operator',
  'read_only'
);

-- ---------------------------------------------------------------------------
-- Utility functions
-- ---------------------------------------------------------------------------

create function private.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- True for migrations, direct administrative connections and the service role.
-- False for anything arriving through the API as a signed-in or anonymous user.
-- Reads the session's SET ROLE value, which security-definer functions do not change.
create function private.is_trusted_context() returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(nullif(current_setting('role', true), ''), 'none')
         in ('none', 'postgres', 'service_role', 'supabase_admin')
$$;

-- True for trusted code that is NOT acting for an AI agent.
-- An automation worker identifies its agent with `set local app.agent_key`.
-- Such a session is held to the rules for signed-in people in every guard that
-- protects a public, costly or access-changing action. An agent has no account
-- and so no permissions of its own, which means it can prepare a change but can
-- never publish, launch, spend or change access, whatever key the worker holds.
-- Carrying out an action a person has approved is done by trusted code with no
-- agent identity.
create function private.is_trusted_operator() returns boolean
language sql
stable
set search_path = ''
as $$
  select private.is_trusted_context()
         and nullif(current_setting('app.agent_key', true), '') is null
$$;

-- A record never moves from one business to another.
create function private.prevent_business_id_change() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.business_id is distinct from old.business_id then
    raise exception 'business_id cannot be changed on %', tg_table_name
      using errcode = '42501';
  end if;
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- System settings (created first: authorisation reads security.enforce_mfa)
-- ---------------------------------------------------------------------------

create table public.system_settings (
  key text primary key,
  value jsonb not null,
  description text not null default '',
  updated_by uuid,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Roles and permissions (reference data, changed only through migrations)
-- ---------------------------------------------------------------------------

create table public.role_definitions (
  role public.app_role primary key,
  label text not null,
  description text not null,
  scope text not null check (scope in ('portfolio', 'business', 'either')),
  rank integer not null,
  requires_mfa boolean not null default false
);

create table public.permissions (
  key text primary key,
  scope text not null check (scope in ('portfolio', 'business')),
  description text not null
);

create table public.role_permissions (
  role public.app_role not null references public.role_definitions (role) on delete cascade,
  permission text not null references public.permissions (key) on delete cascade,
  primary key (role, permission)
);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  avatar_url text,
  timezone text not null default 'America/Toronto',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function private.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.handle_user_email_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function private.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- Businesses
-- ---------------------------------------------------------------------------

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 60),
  name text not null check (length(btrim(name)) >= 2),
  legal_name text,
  structure text check (structure in ('sole_proprietorship', 'partnership', 'corporation')),
  business_number text,
  year_established integer check (year_established between 1900 and 2100),
  description text,
  status text not null default 'draft'
    check (status in ('draft', 'onboarding', 'pending_approval', 'active', 'paused', 'archived')),
  phone text,
  email text,
  address_line1 text,
  address_line2 text,
  city text,
  province text,
  postal_code text,
  country text not null default 'CA' check (country in ('CA', 'US')),
  -- storefront: customers visit. service_area: crew travels, address not public. hybrid: both.
  location_type text check (location_type in ('storefront', 'service_area', 'hybrid')),
  -- A partner's confirmation that this is the genuine operating address.
  -- Cleared automatically whenever the address changes.
  location_attested_by uuid references public.profiles (id) on delete set null,
  location_attested_at timestamptz,
  timezone text not null default 'America/Toronto',
  brand jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  launched_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A business cannot be live without a real, confirmed location and contact details.
  constraint businesses_live_requirements check (
    status <> 'active'
    or (
      location_attested_at is not null
      and location_type is not null
      and address_line1 is not null
      and city is not null
      and phone is not null
    )
  )
);

-- ---------------------------------------------------------------------------
-- Memberships
-- ---------------------------------------------------------------------------

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- null = portfolio-wide
  business_id uuid references public.businesses (id) on delete cascade,
  role public.app_role not null references public.role_definitions (role),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memberships_one_role_per_scope unique nulls not distinct (user_id, business_id)
);

create index memberships_business_idx on public.memberships (business_id);

-- ---------------------------------------------------------------------------
-- Authorisation functions
-- ---------------------------------------------------------------------------

create function authz.current_aal() returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1')
$$;

create function authz.mfa_enforced() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select (s.value #>> '{}')::boolean
       from public.system_settings s
      where s.key = 'security.enforce_mfa'),
    true
  )
$$;

-- The caller's memberships that currently count. A membership is ignored when
-- the account is deactivated, or when its role requires a second factor and
-- the session has not provided one.
create function authz.effective_memberships()
returns table (business_id uuid, role public.app_role)
language sql
stable
security definer
set search_path = ''
as $$
  select m.business_id, m.role
    from public.memberships m
    join public.role_definitions rd on rd.role = m.role
    join public.profiles p on p.id = m.user_id
   where m.user_id = (select auth.uid())
     and p.is_active
     and (
       not rd.requires_mfa
       or not authz.mfa_enforced()
       or authz.current_aal() = 'aal2'
     )
$$;

-- Does the caller hold the permission through a portfolio-wide membership?
create function authz.has_portfolio_permission(p_permission text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from authz.effective_memberships() em
      join public.role_permissions rp on rp.role = em.role
     where em.business_id is null
       and rp.permission = p_permission
  )
$$;

-- Businesses where the caller holds the permission through a business-scoped membership.
create function authz.scoped_business_ids(p_permission text) returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select em.business_id
    from authz.effective_memberships() em
    join public.role_permissions rp on rp.role = em.role
   where em.business_id is not null
     and rp.permission = p_permission
$$;

-- The single question every policy asks. A null business means portfolio scope.
create function authz.can(p_business_id uuid, p_permission text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select authz.has_portfolio_permission(p_permission)
      or (
        p_business_id is not null
        and p_business_id in (select authz.scoped_business_ids(p_permission))
      )
$$;

-- Highest role rank the given user holds anywhere (0 when they hold none).
create function authz.max_rank(p_user_id uuid) returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(max(rd.rank), 0)
    from public.memberships m
    join public.role_definitions rd on rd.role = m.role
   where m.user_id = p_user_id
$$;

-- People the caller is allowed to see: themselves, everyone (with portfolio
-- user.read), or members of businesses where the caller holds user.read.
create function authz.visible_user_ids() returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid())
  union
  select p.id
    from public.profiles p
   where authz.has_portfolio_permission('user.read')
  union
  select m.user_id
    from public.memberships m
   where m.business_id in (select authz.scoped_business_ids('user.read'))
$$;

revoke all on all functions in schema authz from public;
grant execute on all functions in schema authz to authenticated, service_role;

-- Convenience for application code.
create function public.has_permission(p_business_id uuid, p_permission text) returns boolean
language sql
stable
set search_path = ''
as $$
  select authz.can(p_business_id, p_permission)
$$;

revoke all on function public.has_permission(uuid, text) from public, anon;
grant execute on function public.has_permission(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Audit log (append-only)
-- ---------------------------------------------------------------------------

create table public.audit_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_type text not null check (actor_type in ('user', 'agent', 'system')),
  -- No foreign keys: the trail must outlive the people and records it describes.
  actor_id uuid,
  agent_key text,
  business_id uuid,
  action text not null,
  entity_table text not null,
  entity_id text,
  old_data jsonb,
  new_data jsonb,
  metadata jsonb not null default '{}'::jsonb
);

create index audit_log_business_idx on public.audit_log (business_id, occurred_at desc);
create index audit_log_entity_idx on public.audit_log (entity_table, entity_id);
create index audit_log_actor_idx on public.audit_log (actor_id, occurred_at desc);

create function private.audit_log_is_append_only() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'The audit log is append-only' using errcode = '42501';
end
$$;

create trigger audit_log_no_update_or_delete
  before update or delete on public.audit_log
  for each row execute function private.audit_log_is_append_only();

create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function private.audit_log_is_append_only();

-- Records inserts, updates and deletes. Updates store only the columns that changed.
-- An automation worker identifies its agent with: set local app.agent_key = '<key>'.
create function private.audit_row_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_old_out jsonb;
  v_new_out jsonb;
  v_actor uuid := auth.uid();
  v_agent text := nullif(current_setting('app.agent_key', true), '');
  v_business uuid;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    v_old := to_jsonb(old) - 'updated_at';
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    v_new := to_jsonb(new) - 'updated_at';
  end if;

  if tg_op = 'UPDATE' then
    if v_old = v_new then
      return null;
    end if;
    select jsonb_object_agg(n.key, n.value), jsonb_object_agg(n.key, v_old -> n.key)
      into v_new_out, v_old_out
      from jsonb_each(v_new) n
     where (v_old -> n.key) is distinct from n.value;
  else
    v_old_out := v_old;
    v_new_out := v_new;
  end if;

  if tg_table_name = 'businesses' then
    v_business := coalesce(v_new ->> 'id', v_old ->> 'id')::uuid;
  else
    v_business := nullif(coalesce(v_new ->> 'business_id', v_old ->> 'business_id'), '')::uuid;
  end if;

  insert into public.audit_log
    (actor_type, actor_id, agent_key, business_id, action, entity_table, entity_id, old_data, new_data)
  values (
    case when v_agent is not null then 'agent' when v_actor is not null then 'user' else 'system' end,
    v_actor,
    v_agent,
    v_business,
    lower(tg_op),
    tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'key', v_old ->> 'key'),
    v_old_out,
    v_new_out
  );
  return null;
end
$$;

-- ---------------------------------------------------------------------------
-- Row-level-security helpers used by every later migration
-- ---------------------------------------------------------------------------

-- Standard protection for a table with a business_id column.
--  * Rows are visible with p_read and writable with p_write for the row's business.
--  * Rows with a null business_id are portfolio-level: a portfolio-wide membership is required.
--  * anon has no access at all.
create function private.enable_tenant_rls(
  p_table regclass,
  p_read text,
  p_write text,
  p_audit boolean default true,
  p_allow_delete boolean default true
) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_name text := (select c.relname from pg_catalog.pg_class c where c.oid = p_table);
  v_read text := format(
    '((select authz.has_portfolio_permission(%L)) or business_id in (select authz.scoped_business_ids(%L)))',
    p_read, p_read);
  v_write text := format(
    '((select authz.has_portfolio_permission(%L)) or business_id in (select authz.scoped_business_ids(%L)))',
    p_write, p_write);
begin
  if not exists (select 1 from public.permissions where key = p_read) then
    raise exception 'Unknown permission %', p_read;
  end if;
  if not exists (select 1 from public.permissions where key = p_write) then
    raise exception 'Unknown permission %', p_write;
  end if;

  execute format('alter table %s enable row level security', p_table);
  execute format('revoke all on table %s from anon, public', p_table);
  execute format('grant select, insert, update, delete on table %s to authenticated', p_table);
  execute format('grant all on table %s to service_role', p_table);

  execute format('create policy tenant_select on %s for select to authenticated using %s', p_table, v_read);
  execute format('create policy tenant_insert on %s for insert to authenticated with check %s', p_table, v_write);
  execute format('create policy tenant_update on %s for update to authenticated using %s with check %s',
                 p_table, v_write, v_write);
  if p_allow_delete then
    execute format('create policy tenant_delete on %s for delete to authenticated using %s', p_table, v_write);
  else
    execute format('revoke delete on table %s from authenticated', p_table);
  end if;

  execute format(
    'create trigger %I before update on %s for each row execute function private.prevent_business_id_change()',
    'a_' || v_name || '_business_immutable', p_table);

  if exists (
    select 1 from pg_catalog.pg_attribute a
     where a.attrelid = p_table and a.attname = 'updated_at' and not a.attisdropped
  ) then
    execute format(
      'create trigger %I before update on %s for each row execute function private.set_updated_at()',
      'z_' || v_name || '_set_updated_at', p_table);
  end if;

  if p_audit then
    execute format(
      'create trigger %I after insert or update or delete on %s for each row execute function private.audit_row_change()',
      'zz_' || v_name || '_audit', p_table);
  end if;
end
$$;

-- Protection for portfolio-level tables (no business_id): a portfolio-wide membership is required.
-- Pass p_write => null for tables that are only changed by migrations or trusted server code.
create function private.enable_portfolio_rls(
  p_table regclass,
  p_read text,
  p_write text,
  p_audit boolean default true
) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_name text := (select c.relname from pg_catalog.pg_class c where c.oid = p_table);
begin
  if not exists (select 1 from public.permissions where key = p_read) then
    raise exception 'Unknown permission %', p_read;
  end if;
  if p_write is not null and not exists (select 1 from public.permissions where key = p_write) then
    raise exception 'Unknown permission %', p_write;
  end if;

  execute format('alter table %s enable row level security', p_table);
  execute format('revoke all on table %s from anon, public, authenticated', p_table);
  execute format('grant select on table %s to authenticated', p_table);
  execute format('grant all on table %s to service_role', p_table);

  execute format(
    'create policy portfolio_select on %s for select to authenticated using ((select authz.has_portfolio_permission(%L)))',
    p_table, p_read);

  if p_write is not null then
    execute format('grant update on table %s to authenticated', p_table);
    execute format(
      'create policy portfolio_update on %s for update to authenticated using ((select authz.has_portfolio_permission(%L))) with check ((select authz.has_portfolio_permission(%L)))',
      p_table, p_write, p_write);
  end if;

  if exists (
    select 1 from pg_catalog.pg_attribute a
     where a.attrelid = p_table and a.attname = 'updated_at' and not a.attisdropped
  ) then
    execute format(
      'create trigger %I before update on %s for each row execute function private.set_updated_at()',
      'z_' || v_name || '_set_updated_at', p_table);
  end if;

  if p_audit then
    execute format(
      'create trigger %I after insert or update or delete on %s for each row execute function private.audit_row_change()',
      'zz_' || v_name || '_audit', p_table);
  end if;
end
$$;

-- Reference tables every signed-in user may read and nobody may change through the API.
create function private.enable_reference_rls(p_table regclass) returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format('alter table %s enable row level security', p_table);
  execute format('revoke all on table %s from anon, public, authenticated', p_table);
  execute format('grant select on table %s to authenticated', p_table);
  execute format('grant all on table %s to service_role', p_table);
  execute format('create policy reference_select on %s for select to authenticated using (true)', p_table);
end
$$;

-- ---------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------

-- Membership rules.
--  Always: the role must be valid for the scope, and the portfolio keeps at least one owner.
--  For signed-in users: nobody changes their own access, and nobody grants or
--  removes a role at or above their own rank (owners excepted).
create function private.guard_membership() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scope text;
  v_actor uuid := auth.uid();
  v_actor_rank integer;
  v_actor_is_owner boolean;
  v_target_business uuid;
  v_role public.app_role;
  v_roles public.app_role[] := '{}';
begin
  if tg_op in ('INSERT', 'UPDATE') then
    select rd.scope into v_scope from public.role_definitions rd where rd.role = new.role;
    if v_scope is null then
      raise exception 'Role % is not defined', new.role using errcode = '23514';
    end if;
    if v_scope = 'portfolio' and new.business_id is not null then
      raise exception 'Role % can only be assigned portfolio-wide', new.role using errcode = '23514';
    end if;
    if v_scope = 'business' and new.business_id is null then
      raise exception 'Role % must be assigned to a specific business', new.role using errcode = '23514';
    end if;
  end if;

  if not private.is_trusted_operator() then
    if v_actor is null then
      raise exception 'Not authenticated' using errcode = '42501';
    end if;

    if tg_op = 'INSERT' then
      v_target_business := new.business_id;
      v_roles := array[new.role];
      if new.user_id = v_actor then
        raise exception 'You cannot change your own access' using errcode = '42501';
      end if;
      new.created_by := v_actor;
    elsif tg_op = 'UPDATE' then
      if new.user_id <> old.user_id or new.business_id is distinct from old.business_id then
        raise exception 'A membership cannot be moved to another person or business'
          using errcode = '42501';
      end if;
      v_target_business := old.business_id;
      v_roles := array[old.role, new.role];
      if old.user_id = v_actor then
        raise exception 'You cannot change your own access' using errcode = '42501';
      end if;
      new.created_by := old.created_by;
    else
      v_target_business := old.business_id;
      v_roles := array[old.role];
      if old.user_id = v_actor then
        raise exception 'You cannot change your own access' using errcode = '42501';
      end if;
    end if;

    select coalesce(max(rd.rank), 0), coalesce(bool_or(em.role = 'owner'), false)
      into v_actor_rank, v_actor_is_owner
      from authz.effective_memberships() em
      join public.role_definitions rd on rd.role = em.role
     where em.business_id is null or em.business_id = v_target_business;

    if not v_actor_is_owner then
      foreach v_role in array v_roles loop
        if v_actor_rank <= (select rd.rank from public.role_definitions rd where rd.role = v_role) then
          raise exception 'Your role cannot grant or remove the % role', v_role
            using errcode = '42501';
        end if;
      end loop;
    end if;
  end if;

  -- Checked last so that someone without the right to make the change is told
  -- so, rather than learning how many owners there are.
  if (tg_op = 'DELETE' and old.role = 'owner')
     or (tg_op = 'UPDATE' and old.role = 'owner'
         and (new.role <> 'owner' or new.user_id <> old.user_id)) then
    if not exists (
      select 1 from public.memberships m where m.role = 'owner' and m.id <> old.id
    ) then
      raise exception 'The portfolio must keep at least one owner' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$$;

create trigger a_memberships_guard
  before insert or update or delete on public.memberships
  for each row execute function private.guard_membership();

-- Profile rules for signed-in users: people edit their own contact details;
-- deactivating an account needs portfolio user.manage and a higher rank than the target.
create function private.guard_profile_update() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if private.is_trusted_operator() then
    return new;
  end if;

  if new.id <> old.id or new.email is distinct from old.email or new.created_at <> old.created_at then
    raise exception 'This profile field cannot be changed here' using errcode = '42501';
  end if;

  if new.is_active is distinct from old.is_active then
    if old.id = v_actor then
      raise exception 'You cannot change your own account status' using errcode = '42501';
    end if;
    if not authz.has_portfolio_permission('user.manage') then
      raise exception 'Not allowed to change account status' using errcode = '42501';
    end if;
    if not (
      exists (select 1 from authz.effective_memberships() em where em.role = 'owner')
      or (
        select coalesce(max(rd.rank), 0)
          from authz.effective_memberships() em
          join public.role_definitions rd on rd.role = em.role
      ) > authz.max_rank(old.id)
    ) then
      raise exception 'Your role cannot change this account' using errcode = '42501';
    end if;
  end if;

  if old.id <> v_actor and (
    new.full_name is distinct from old.full_name
    or new.phone is distinct from old.phone
    or new.avatar_url is distinct from old.avatar_url
    or new.timezone is distinct from old.timezone
  ) then
    raise exception 'Only the account holder can edit these details' using errcode = '42501';
  end if;

  return new;
end
$$;

create trigger a_profiles_guard
  before update on public.profiles
  for each row execute function private.guard_profile_update();

-- Business lifecycle rules.
--  * Changing the address clears the location attestation (always).
--  * For signed-in users: new businesses start as drafts; going live, pausing,
--    archiving and attesting the location need business.approve.
create function private.guard_business() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trusted boolean := private.is_trusted_operator();
  v_actor uuid := auth.uid();
  v_pre_launch constant text[] := array['draft', 'onboarding', 'pending_approval'];
begin
  if tg_op = 'INSERT' then
    if not v_trusted then
      if new.status not in ('draft', 'onboarding') then
        raise exception 'A new business starts as a draft' using errcode = '42501';
      end if;
      new.created_by := v_actor;
      new.approved_by := null;
      new.approved_at := null;
      new.launched_at := null;
      new.archived_at := null;
      new.location_attested_by := null;
      new.location_attested_at := null;
    end if;
    return new;
  end if;

  -- The attestation is tied to the address it was given for.
  if (new.address_line1, new.address_line2, new.city, new.province, new.postal_code, new.country, new.location_type)
     is distinct from
     (old.address_line1, old.address_line2, old.city, old.province, old.postal_code, old.country, old.location_type)
     and new.location_attested_at is not distinct from old.location_attested_at then
    new.location_attested_at := null;
    new.location_attested_by := null;
  end if;

  if v_trusted then
    return new;
  end if;

  if new.created_by is distinct from old.created_by then
    new.created_by := old.created_by;
  end if;

  -- Attesting (or re-attesting) the location.
  if new.location_attested_at is not null
     and new.location_attested_at is distinct from old.location_attested_at then
    if not authz.has_portfolio_permission('business.approve') then
      raise exception 'Only a partner can confirm the operating location' using errcode = '42501';
    end if;
    new.location_attested_at := now();
    new.location_attested_by := v_actor;
  elsif new.location_attested_at is not null then
    new.location_attested_by := old.location_attested_by;
  end if;

  if new.status is distinct from old.status then
    if not (old.status = any (v_pre_launch) and new.status = any (v_pre_launch)) then
      if not authz.has_portfolio_permission('business.approve') then
        raise exception 'Only a partner can change a business to %', new.status
          using errcode = '42501';
      end if;
    end if;
    if new.status = 'active' and old.status = any (v_pre_launch) then
      new.approved_by := v_actor;
      new.approved_at := now();
      new.launched_at := coalesce(old.launched_at, now());
    else
      new.approved_by := old.approved_by;
      new.approved_at := old.approved_at;
      new.launched_at := old.launched_at;
    end if;
    if new.status = 'archived' then
      new.archived_at := now();
    elsif old.status = 'archived' then
      new.archived_at := null;
    end if;
  else
    new.approved_by := old.approved_by;
    new.approved_at := old.approved_at;
    new.launched_at := old.launched_at;
    new.archived_at := old.archived_at;
  end if;

  return new;
end
$$;

create trigger a_businesses_guard
  before insert or update on public.businesses
  for each row execute function private.guard_business();
