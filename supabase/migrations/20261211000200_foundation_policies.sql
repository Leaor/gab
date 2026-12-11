-- Row-level security for the foundation tables. Runs after the access reference
-- data (roles and permissions) so the helpers can verify permission names.

select private.enable_reference_rls('public.role_definitions');
select private.enable_reference_rls('public.permissions');
select private.enable_reference_rls('public.role_permissions');

-- system_settings: read with settings.read, change with settings.manage. Rows are
-- created by migrations only. The automation pause switch has its own function.
select private.enable_portfolio_rls('public.system_settings', 'settings.read', 'settings.manage');

-- audit_log: readable with audit.read for the row's business; written only by triggers.
alter table public.audit_log enable row level security;
revoke all on table public.audit_log from anon, public, authenticated;
grant select on table public.audit_log to authenticated;
grant select, insert on table public.audit_log to service_role;
create policy audit_select on public.audit_log for select to authenticated
  using (
    (select authz.has_portfolio_permission('audit.read'))
    or business_id in (select authz.scoped_business_ids('audit.read'))
  );

-- profiles
alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, public, authenticated;
grant select, update on table public.profiles to authenticated;
grant all on table public.profiles to service_role;
create policy profiles_select on public.profiles for select to authenticated
  using (id in (select authz.visible_user_ids()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select authz.has_portfolio_permission('user.manage')))
  with check (id = (select auth.uid()) or (select authz.has_portfolio_permission('user.manage')));
create trigger z_profiles_set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger zz_profiles_audit after insert or update or delete on public.profiles
  for each row execute function private.audit_row_change();

-- businesses
alter table public.businesses enable row level security;
revoke all on table public.businesses from anon, public, authenticated;
grant select, insert, update on table public.businesses to authenticated;
grant all on table public.businesses to service_role;
create policy businesses_select on public.businesses for select to authenticated
  using (
    (select authz.has_portfolio_permission('business.read'))
    or id in (select authz.scoped_business_ids('business.read'))
  );
create policy businesses_insert on public.businesses for insert to authenticated
  with check ((select authz.has_portfolio_permission('business.create')));
create policy businesses_update on public.businesses for update to authenticated
  using (
    (select authz.has_portfolio_permission('business.manage'))
    or id in (select authz.scoped_business_ids('business.manage'))
  )
  with check (
    (select authz.has_portfolio_permission('business.manage'))
    or id in (select authz.scoped_business_ids('business.manage'))
  );
create trigger z_businesses_set_updated_at before update on public.businesses
  for each row execute function private.set_updated_at();
create trigger zz_businesses_audit after insert or update or delete on public.businesses
  for each row execute function private.audit_row_change();

-- memberships
alter table public.memberships enable row level security;
revoke all on table public.memberships from anon, public, authenticated;
grant select, insert, update, delete on table public.memberships to authenticated;
grant all on table public.memberships to service_role;
create policy memberships_select on public.memberships for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select authz.has_portfolio_permission('user.read'))
    or business_id in (select authz.scoped_business_ids('user.read'))
  );
create policy memberships_insert on public.memberships for insert to authenticated
  with check (
    (select authz.has_portfolio_permission('user.manage'))
    or business_id in (select authz.scoped_business_ids('user.manage'))
  );
create policy memberships_update on public.memberships for update to authenticated
  using (
    (select authz.has_portfolio_permission('user.manage'))
    or business_id in (select authz.scoped_business_ids('user.manage'))
  )
  with check (
    (select authz.has_portfolio_permission('user.manage'))
    or business_id in (select authz.scoped_business_ids('user.manage'))
  );
create policy memberships_delete on public.memberships for delete to authenticated
  using (
    (select authz.has_portfolio_permission('user.manage'))
    or business_id in (select authz.scoped_business_ids('user.manage'))
  );
create trigger z_memberships_set_updated_at before update on public.memberships
  for each row execute function private.set_updated_at();
create trigger zz_memberships_audit after insert or update or delete on public.memberships
  for each row execute function private.audit_row_change();
