-- Finance: revenue and expenses per business, plus shared infrastructure costs.

create table public.revenue_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  job_id uuid,
  customer_id uuid,
  lead_id uuid,
  description text,
  -- Amount before tax.
  amount numeric(14, 2) not null check (amount >= 0),
  tax_amount numeric(14, 2) not null default 0 check (tax_amount >= 0),
  received_on date not null,
  payment_method text
    check (payment_method in ('cash', 'cheque', 'e_transfer', 'card', 'bank_transfer', 'other')),
  invoice_number text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (job_id, business_id) references public.jobs (id, business_id) on delete set null (job_id),
  foreign key (customer_id, business_id)
    references public.customers (id, business_id) on delete set null (customer_id),
  foreign key (lead_id, business_id) references public.leads (id, business_id) on delete set null (lead_id)
);

create index revenue_entries_period_idx on public.revenue_entries (business_id, received_on);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  category text not null
    check (category in ('labour', 'subcontractor', 'disposal', 'equipment', 'fuel', 'permits',
                        'insurance', 'marketing', 'software', 'vehicle', 'office', 'other')),
  vendor text,
  description text,
  amount numeric(14, 2) not null check (amount >= 0),
  tax_amount numeric(14, 2) not null default 0 check (tax_amount >= 0),
  incurred_on date not null,
  job_id uuid,
  campaign_id uuid,
  is_recurring boolean not null default false,
  receipt_asset_id uuid,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (job_id, business_id) references public.jobs (id, business_id) on delete set null (job_id),
  foreign key (campaign_id, business_id)
    references public.marketing_campaigns (id, business_id) on delete set null (campaign_id),
  foreign key (receipt_asset_id, business_id)
    references public.media_assets (id, business_id) on delete set null (receipt_asset_id)
);

create index expenses_period_idx on public.expenses (business_id, incurred_on);

-- Costs shared by the whole portfolio: hosting, database, email, AI usage, tooling.
create table public.portfolio_expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null
    check (category in ('hosting', 'database', 'email', 'domains', 'ai_usage', 'software',
                        'professional_fees', 'other')),
  vendor text,
  description text,
  amount numeric(14, 2) not null check (amount >= 0),
  tax_amount numeric(14, 2) not null default 0 check (tax_amount >= 0),
  incurred_on date not null,
  is_recurring boolean not null default false,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

select private.enable_tenant_rls('public.revenue_entries', 'finance.read', 'finance.manage');
select private.enable_tenant_rls('public.expenses', 'finance.read', 'finance.manage');

-- portfolio_expenses has no business: a portfolio-wide membership is required.
alter table public.portfolio_expenses enable row level security;
revoke all on table public.portfolio_expenses from anon, public, authenticated;
grant select, insert, update, delete on table public.portfolio_expenses to authenticated;
grant all on table public.portfolio_expenses to service_role;
create policy portfolio_select on public.portfolio_expenses for select to authenticated
  using ((select authz.has_portfolio_permission('finance.read')));
create policy portfolio_insert on public.portfolio_expenses for insert to authenticated
  with check ((select authz.has_portfolio_permission('finance.manage')));
create policy portfolio_update on public.portfolio_expenses for update to authenticated
  using ((select authz.has_portfolio_permission('finance.manage')))
  with check ((select authz.has_portfolio_permission('finance.manage')));
create policy portfolio_delete on public.portfolio_expenses for delete to authenticated
  using ((select authz.has_portfolio_permission('finance.manage')));
create trigger z_portfolio_expenses_set_updated_at before update on public.portfolio_expenses
  for each row execute function private.set_updated_at();
create trigger zz_portfolio_expenses_audit after insert or update or delete on public.portfolio_expenses
  for each row execute function private.audit_row_change();
