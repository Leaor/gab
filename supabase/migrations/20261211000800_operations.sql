-- Operations: tasks, notifications, AI agents, workflows, the approval queue,
-- integration status and the automation control plane (limits and pause switch).

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  -- null = a portfolio-level task
  business_id uuid references public.businesses (id) on delete cascade,
  title text not null check (length(btrim(title)) >= 2),
  description text,
  status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'blocked', 'done', 'cancelled')),
  priority smallint not null default 2 check (priority between 1 and 4),
  assigned_to uuid references public.profiles (id) on delete set null,
  assigned_agent text,
  due_at timestamptz,
  blocked_reason text,
  -- Engineering work is tracked in GitHub Issues; link it here when relevant.
  github_issue_number integer,
  related_table text,
  related_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  created_by_agent text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tasks_open_idx on public.tasks (business_id, status, due_at);
create index tasks_assignee_idx on public.tasks (assigned_to) where assigned_to is not null;

select private.enable_tenant_rls('public.tasks', 'task.read', 'task.manage');

-- Notifications ---------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  business_id uuid references public.businesses (id) on delete cascade,
  kind text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  title text not null,
  body text,
  link text,
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;

-- People see and dismiss their own notifications. Rows are created by trusted server code.
alter table public.notifications enable row level security;
revoke all on table public.notifications from anon, public, authenticated;
grant select, delete on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;
grant all on table public.notifications to service_role;
create policy own_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy own_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

create table public.notification_preferences (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  channel text not null check (channel in ('in_app', 'email', 'sms')),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, channel)
);

alter table public.notification_preferences enable row level security;
revoke all on table public.notification_preferences from anon, public, authenticated;
grant select, insert, update, delete on table public.notification_preferences to authenticated;
grant all on table public.notification_preferences to service_role;
create policy own_all on public.notification_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Agents and workflows --------------------------------------------------------

create table public.agents (
  key text primary key check (key ~ '^[a-z][a-z0-9-]*$'),
  name text not null,
  mission text not null,
  status text not null default 'enabled' check (status in ('enabled', 'paused', 'disabled')),
  -- Data the agent may read or change. Mirrors @dbn/core AGENTS.
  allowed_permissions text[] not null default '{}',
  -- Approval action types the agent may submit. It never performs them itself.
  proposes text[] not null default '{}',
  escalates_to text not null,
  max_runs_per_day integer not null default 12 check (max_runs_per_day >= 0),
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.automation_workflows (
  key text primary key check (key ~ '^[a-z][a-z0-9-]*$'),
  name text not null,
  description text not null,
  cadence text not null check (cadence in ('daily', 'weekly', 'monthly', 'on_demand')),
  cron text,
  agent_key text not null references public.agents (key),
  runner text not null check (runner in ('github_actions', 'claude_scheduled_task', 'worker')),
  requires text[] not null default '{}',
  -- Off until a person with automation.manage turns the workflow on.
  enabled boolean not null default false,
  max_retries integer not null default 1 check (max_retries between 0 and 5),
  implementation_status text not null default 'designed'
    check (implementation_status in ('designed', 'implemented')),
  updated_at timestamptz not null default now()
);

select private.enable_portfolio_rls('public.agents', 'agent.read', 'agent.manage');
select private.enable_portfolio_rls('public.automation_workflows', 'automation.read', 'automation.manage');

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  workflow_key text not null references public.automation_workflows (key),
  agent_key text not null references public.agents (key),
  -- null = a run that covers the whole portfolio
  business_id uuid references public.businesses (id) on delete cascade,
  status text not null default 'running'
    check (status in ('running', 'succeeded', 'failed', 'cancelled', 'awaiting_approval')),
  attempt integer not null default 1 check (attempt >= 1),
  triggered_by text not null default 'schedule' check (triggered_by in ('schedule', 'manual', 'event', 'retry')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  summary text,
  output jsonb not null default '{}'::jsonb,
  error text,
  -- AI usage cost of this run, in cents (CAD).
  cost_cents integer not null default 0 check (cost_cents >= 0),
  input_tokens bigint,
  output_tokens bigint,
  -- Link to the GitHub Actions run or Claude session that executed it.
  external_url text
);

create index automation_runs_recent_idx on public.automation_runs (workflow_key, started_at desc);
create index automation_runs_spend_idx on public.automation_runs (started_at);

-- Automation control plane ------------------------------------------------------

create function private.automation_setting(p_key text) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select s.value from public.system_settings s where s.key = p_key
$$;

create function private.automation_paused() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- Fails closed: if the setting is missing, automation is treated as paused.
  select coalesce((private.automation_setting('automation.pause') ->> 'paused')::boolean, true)
$$;

-- The backstop behind every worker: a run cannot start while automation is
-- paused, when its workflow or agent is switched off, beyond the retry limit,
-- beyond the agent's daily run allowance, or once a spending limit is reached.
create function private.guard_automation_run() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workflow public.automation_workflows;
  v_agent public.agents;
  v_daily_limit integer := coalesce((private.automation_setting('automation.daily_spend_limit_cents') #>> '{}')::integer, 0);
  v_monthly_limit integer := coalesce((private.automation_setting('automation.monthly_spend_limit_cents') #>> '{}')::integer, 0);
  v_spent bigint;
  v_runs integer;
begin
  if tg_op = 'UPDATE' then
    if new.workflow_key <> old.workflow_key or new.agent_key <> old.agent_key
       or new.attempt <> old.attempt or new.started_at <> old.started_at
       or new.business_id is distinct from old.business_id then
      raise exception 'These run fields cannot be changed' using errcode = '42501';
    end if;
    if old.status in ('succeeded', 'failed', 'cancelled') and new.status <> old.status then
      raise exception 'A finished run cannot be reopened' using errcode = '42501';
    end if;
    if new.status in ('succeeded', 'failed', 'cancelled') and new.finished_at is null then
      new.finished_at := now();
    end if;
    return new;
  end if;

  select * into v_workflow from public.automation_workflows w where w.key = new.workflow_key;
  select * into v_agent from public.agents a where a.key = new.agent_key;

  if private.automation_paused() then
    raise exception 'Automation is paused' using errcode = '55000';
  end if;
  if not v_workflow.enabled then
    raise exception 'Workflow % is not enabled', new.workflow_key using errcode = '55000';
  end if;
  if v_workflow.agent_key <> new.agent_key then
    raise exception 'Workflow % belongs to agent %', new.workflow_key, v_workflow.agent_key
      using errcode = '42501';
  end if;
  if v_agent.status <> 'enabled' then
    raise exception 'Agent % is %', new.agent_key, v_agent.status using errcode = '55000';
  end if;
  if new.attempt > v_workflow.max_retries + 1 then
    raise exception 'Retry limit reached for workflow %', new.workflow_key using errcode = '54000';
  end if;

  select count(*) into v_runs
    from public.automation_runs r
   where r.agent_key = new.agent_key and r.started_at >= date_trunc('day', now());
  if v_runs >= v_agent.max_runs_per_day then
    raise exception 'Agent % has used its % runs for today', new.agent_key, v_agent.max_runs_per_day
      using errcode = '54000';
  end if;

  select coalesce(sum(r.cost_cents), 0) into v_spent
    from public.automation_runs r where r.started_at >= date_trunc('day', now());
  if v_spent >= v_daily_limit then
    raise exception 'Daily automation spending limit reached' using errcode = '54000';
  end if;

  select coalesce(sum(r.cost_cents), 0) into v_spent
    from public.automation_runs r where r.started_at >= date_trunc('month', now());
  if v_spent >= v_monthly_limit then
    raise exception 'Monthly automation spending limit reached' using errcode = '54000';
  end if;

  new.status := 'running';
  new.started_at := now();
  new.finished_at := null;
  return new;
end
$$;

create trigger b_automation_runs_guard
  before insert or update on public.automation_runs
  for each row execute function private.guard_automation_run();

-- Runs are written by workers (service role). People read them with automation.read.
alter table public.automation_runs enable row level security;
revoke all on table public.automation_runs from anon, public, authenticated;
grant select on table public.automation_runs to authenticated;
grant select, insert, update on table public.automation_runs to service_role;
create policy tenant_select on public.automation_runs for select to authenticated
  using (
    (select authz.has_portfolio_permission('automation.read'))
    or business_id in (select authz.scoped_business_ids('automation.read'))
  );

create function public.automation_status() returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'paused', private.automation_paused(),
    'pause', private.automation_setting('automation.pause'),
    'daily_spend_limit_cents', private.automation_setting('automation.daily_spend_limit_cents'),
    'monthly_spend_limit_cents', private.automation_setting('automation.monthly_spend_limit_cents'),
    'spent_today_cents', (
      select coalesce(sum(r.cost_cents), 0) from public.automation_runs r
       where r.started_at >= date_trunc('day', now())),
    'spent_this_month_cents', (
      select coalesce(sum(r.cost_cents), 0) from public.automation_runs r
       where r.started_at >= date_trunc('month', now()))
  )
$$;

-- The global pause switch. Anyone with automation.pause can stop everything.
-- An agent may pause automation but can never resume it.
create function public.set_automation_paused(p_paused boolean, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agent text := nullif(current_setting('app.agent_key', true), '');
begin
  if p_paused is null then
    raise exception 'p_paused is required' using errcode = '22023';
  end if;
  if not private.is_trusted_context() and not authz.has_portfolio_permission('automation.pause') then
    raise exception 'Not allowed to use the automation pause switch' using errcode = '42501';
  end if;
  if v_agent is not null and not p_paused then
    raise exception 'An agent cannot resume automation' using errcode = '42501';
  end if;

  insert into public.system_settings as s (key, value, description, updated_by, updated_at)
  values (
    'automation.pause',
    jsonb_build_object('paused', p_paused, 'reason', p_reason, 'by', auth.uid(), 'agent', v_agent, 'at', now()),
    'Global automation pause switch.',
    auth.uid(),
    now()
  )
  on conflict (key) do update
    set value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at;

  return public.automation_status();
end
$$;

revoke all on function public.automation_status() from public, anon;
revoke all on function public.set_automation_paused(boolean, text) from public, anon;
grant execute on function public.automation_status() to authenticated, service_role;
grant execute on function public.set_automation_paused(boolean, text) to authenticated, service_role;

-- Approval queue ----------------------------------------------------------------

create table public.approval_action_types (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  label text not null,
  description text not null,
  required_permission text not null references public.permissions (key),
  risk text not null check (risk in ('medium', 'high'))
);

select private.enable_reference_rls('public.approval_action_types');

create table public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  -- null = a portfolio-level action
  business_id uuid references public.businesses (id) on delete cascade,
  action_type text not null references public.approval_action_types (key),
  title text not null,
  summary text not null,
  -- Exactly what will happen if approved, in a form the executor can act on.
  payload jsonb not null default '{}'::jsonb,
  requested_by_agent text references public.agents (key),
  requested_by_user uuid references public.profiles (id) on delete set null,
  run_id uuid references public.automation_runs (id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'expired', 'cancelled', 'executed', 'failed')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  expires_at timestamptz not null default (now() + interval '7 days'),
  executed_at timestamptz,
  execution_result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint approval_decision_recorded check (
    status not in ('approved', 'rejected') or decided_at is not null
  )
);

create index approval_requests_pending_idx on public.approval_requests (business_id, created_at)
  where status = 'pending';

-- Rules of the queue:
--  * Requests are created by trusted server code on behalf of an agent or person.
--  * Only a signed-in person can approve or reject, and only if they hold the
--    permission that action needs for that business. Decisions are final.
--  * Trusted code may expire or cancel pending requests and mark approved ones
--    executed or failed. It can never approve, and it cannot execute while
--    automation is paused.
create function private.guard_approval_request() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_required text;
begin
  if tg_op = 'INSERT' then
    if not private.is_trusted_context() then
      raise exception 'Approval requests are created by the platform' using errcode = '42501';
    end if;
    if new.status <> 'pending' or new.decided_by is not null or new.decided_at is not null then
      raise exception 'A new approval request must be pending' using errcode = '23514';
    end if;
    if new.requested_by_agent is null and new.requested_by_user is null then
      raise exception 'An approval request needs a requester' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.action_type <> old.action_type or new.payload <> old.payload
     or new.business_id is distinct from old.business_id
     or new.title <> old.title or new.summary <> old.summary
     or new.requested_by_agent is distinct from old.requested_by_agent
     or new.requested_by_user is distinct from old.requested_by_user then
    raise exception 'An approval request cannot be altered after it is raised' using errcode = '42501';
  end if;

  if private.is_trusted_context() then
    if new.status is distinct from old.status then
      if new.status in ('approved', 'rejected') then
        raise exception 'Only a signed-in person can approve or reject' using errcode = '42501';
      end if;
      if old.status = 'pending' and new.status in ('expired', 'cancelled') then
        null;
      elsif old.status = 'approved' and new.status in ('executed', 'failed') then
        if new.status = 'executed' and private.automation_paused() then
          raise exception 'Automation is paused' using errcode = '55000';
        end if;
        new.executed_at := now();
      else
        raise exception 'An approval request cannot move from % to %', old.status, new.status
          using errcode = '23514';
      end if;
    end if;
    new.decided_by := old.decided_by;
    new.decided_at := old.decided_at;
    new.decision_note := old.decision_note;
    return new;
  end if;

  -- A signed-in person deciding.
  if old.status <> 'pending' then
    raise exception 'This request has already been decided' using errcode = '42501';
  end if;
  if new.status not in ('approved', 'rejected') then
    raise exception 'A request can only be approved or rejected' using errcode = '42501';
  end if;
  if old.expires_at <= now() then
    raise exception 'This request has expired' using errcode = '42501';
  end if;
  if new.executed_at is distinct from old.executed_at
     or new.execution_result is distinct from old.execution_result
     or new.expires_at <> old.expires_at or new.run_id is distinct from old.run_id then
    raise exception 'Only the decision can be recorded' using errcode = '42501';
  end if;

  select t.required_permission into v_required
    from public.approval_action_types t where t.key = old.action_type;
  if v_required is null or not authz.can(old.business_id, v_required) then
    raise exception 'Deciding this request requires %', coalesce(v_required, 'a known permission')
      using errcode = '42501';
  end if;

  new.decided_by := auth.uid();
  new.decided_at := now();
  return new;
end
$$;

create trigger b_approval_requests_guard
  before insert or update on public.approval_requests
  for each row execute function private.guard_approval_request();

alter table public.approval_requests enable row level security;
revoke all on table public.approval_requests from anon, public, authenticated;
grant select on table public.approval_requests to authenticated;
grant update (status, decision_note) on table public.approval_requests to authenticated;
grant select, insert, update on table public.approval_requests to service_role;
create policy tenant_select on public.approval_requests for select to authenticated
  using (
    (select authz.has_portfolio_permission('approval.read'))
    or business_id in (select authz.scoped_business_ids('approval.read'))
  );
-- Row-level security admits anyone who can see the queue; the trigger then
-- checks the permission the specific action requires.
create policy tenant_decide on public.approval_requests for update to authenticated
  using (
    (select authz.has_portfolio_permission('approval.read'))
    or business_id in (select authz.scoped_business_ids('approval.read'))
  )
  with check (
    (select authz.has_portfolio_permission('approval.read'))
    or business_id in (select authz.scoped_business_ids('approval.read'))
  );
create trigger a_approval_requests_business_immutable before update on public.approval_requests
  for each row execute function private.prevent_business_id_change();
create trigger z_approval_requests_set_updated_at before update on public.approval_requests
  for each row execute function private.set_updated_at();
create trigger zz_approval_requests_audit after insert or update or delete on public.approval_requests
  for each row execute function private.audit_row_change();

-- Integrations --------------------------------------------------------------------
-- Connection status only. Credentials live in the hosting platform's secret
-- store or Supabase Vault; secret_ref records the name of the secret, never its value.

create table public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  -- null = a portfolio-level connection (e.g. email delivery)
  business_id uuid references public.businesses (id) on delete cascade,
  provider text not null
    check (provider in ('google_business_profile', 'google_search_console', 'google_analytics',
                        'resend', 'cloudflare', 'vercel', 'anthropic', 'github', 'other')),
  status text not null default 'not_configured'
    check (status in ('not_configured', 'connected', 'error', 'revoked')),
  account_label text,
  scopes text[] not null default '{}',
  secret_ref text,
  last_checked_at timestamptz,
  last_error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint integration_connections_unique unique nulls not distinct (business_id, provider)
);

select private.enable_tenant_rls('public.integration_connections', 'integration.read', 'integration.manage');
