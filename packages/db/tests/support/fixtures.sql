-- Test-only fixtures. Loaded into the template database after the migrations.
-- Two live businesses (A and B) with one row in every business-owned table,
-- and one person for each role.

create schema test_fixtures;

create function test_fixtures.uid(p_label text) returns uuid
language sql immutable
as $$ select md5('user:' || p_label)::uuid $$;

create function test_fixtures.bid(p_label text) returns uuid
language sql immutable
as $$ select md5('business:' || p_label)::uuid $$;

create function test_fixtures.seed_business(p_label text, p_other_label text) returns void
language plpgsql
as $$
declare
  b uuid := test_fixtures.bid(p_label);
  other uuid := test_fixtures.bid(p_other_label);
  u uuid := test_fixtures.uid('operator_' || p_label);
  v_site uuid;
  v_page uuid;
  v_customer uuid;
  v_lead uuid;
  v_estimate uuid;
  v_job uuid;
  v_asset uuid;
  v_profile uuid;
  v_review uuid;
  v_keyword uuid;
  v_audit uuid;
  v_competitor uuid;
  v_campaign uuid;
begin
  insert into public.business_services (business_id, service_key, description, is_featured)
  values (b, 'interior_demolition', 'Strip-outs for ' || p_label, true);

  insert into public.service_areas (business_id, name, is_primary) values (b, 'Etobicoke', true);

  insert into public.business_hours (business_id, day_of_week, is_closed, opens, closes)
  values (b, 1, false, '07:00', '18:00');

  insert into public.media_assets (business_id, kind, bucket, path, is_own_work)
  values (b, 'project_photo', 'business-media', p_label || '/photo-1.jpg', true)
  returning id into v_asset;

  insert into public.business_insurance
    (business_id, coverage_type, insurer, policy_number, coverage_amount, expiry_date, certificate_asset_id)
  values (b, 'general_liability', 'Example Mutual', 'GL-' || p_label, 5000000, current_date + 200, v_asset);

  insert into public.business_social_accounts (business_id, platform, url)
  values (b, 'instagram', 'https://instagram.example/' || p_label);

  insert into public.onboarding_steps (business_id, step_key, status) values (b, 'identity', 'complete');

  insert into public.sites (business_id, status, theme)
  values (b, 'published', jsonb_build_object('palette', p_label))
  returning id into v_site;

  insert into public.domains (business_id, site_id, hostname, is_primary)
  values (b, v_site, p_label || '-demolition.example', true);

  insert into public.site_pages (business_id, site_id, path, page_type, title, status, content)
  values (b, v_site, '/', 'home', 'Home of ' || p_label, 'published', '{"sections": []}'::jsonb)
  returning id into v_page;

  insert into public.site_pages (business_id, site_id, path, page_type, title, status)
  values (b, v_site, '/draft-page', 'custom', 'Unpublished draft of ' || p_label, 'draft');

  insert into public.customers (business_id, full_name, email, phone, consent_to_contact, consent_to_contact_at)
  values (b, 'Customer of ' || p_label, 'customer@' || p_label || '.example', '+14165550100', true, now())
  returning id into v_customer;

  insert into public.leads (business_id, customer_id, site_id, source, contact_name, contact_email, project_description)
  values (b, v_customer, v_site, 'website_form', 'Customer of ' || p_label,
          'customer@' || p_label || '.example', 'Garage teardown for ' || p_label)
  returning id into v_lead;

  insert into public.lead_activities (business_id, lead_id, kind, body, created_by)
  values (b, v_lead, 'note', 'Called back', u);

  insert into public.lead_attachments (business_id, lead_id, bucket, path, file_name)
  values (b, v_lead, 'lead-uploads', v_site || '/' || p_label || '/a.jpg', 'a.jpg');

  insert into public.estimates (business_id, lead_id, customer_id, estimate_number, subtotal, tax_amount, total)
  values (b, v_lead, v_customer, 'E-0001', 1000, 130, 1130)
  returning id into v_estimate;

  insert into public.estimate_line_items (business_id, estimate_id, description, quantity, unit_price)
  values (b, v_estimate, 'Demolition labour', 2, 500);

  insert into public.jobs (business_id, lead_id, customer_id, estimate_id, title, contract_value)
  values (b, v_lead, v_customer, v_estimate, 'Garage teardown', 1130)
  returning id into v_job;

  insert into public.follow_ups (business_id, lead_id, due_at, assigned_to)
  values (b, v_lead, now() - interval '1 day', u);

  insert into public.lead_transfers (business_id, lead_id, to_business_id, reason)
  values (b, v_lead, other, 'Outside our service area');

  insert into public.gbp_profiles (business_id, title, verification_status)
  values (b, p_label || ' Demolition', 'verified')
  returning id into v_profile;

  insert into public.gbp_reviews (business_id, gbp_profile_id, google_review_id, rating, comment, reviewed_at)
  values (b, v_profile, 'review-' || p_label, 2, 'Showed up late', now())
  returning id into v_review;

  insert into public.gbp_review_reply_drafts (business_id, review_id, draft_text)
  values (b, v_review, 'Thank you for the feedback.');

  insert into public.gbp_posts (business_id, gbp_profile_id, summary)
  values (b, v_profile, 'Recent interior strip-out in Etobicoke.');

  insert into public.gbp_metrics_daily (business_id, gbp_profile_id, metric_date, metric, value)
  values (b, v_profile, current_date - 1, 'WEBSITE_CLICKS', 12);

  insert into public.seo_keywords (business_id, keyword, location, target_page_id)
  values (b, 'interior demolition etobicoke', 'Etobicoke, ON', v_page)
  returning id into v_keyword;

  insert into public.seo_keyword_rankings (business_id, keyword_id, checked_on, source, position)
  values (b, v_keyword, current_date - 1, 'manual', 8.0);

  insert into public.search_console_daily (business_id, site_id, metric_date, dimension, clicks, impressions)
  values (b, v_site, current_date - 2, 'site', 5, 120);

  insert into public.analytics_daily (business_id, site_id, metric_date, sessions, users, conversions)
  values (b, v_site, current_date - 2, 40, 31, 2);

  insert into public.seo_audits (business_id, site_id, kind, score)
  values (b, v_site, 'technical', 82)
  returning id into v_audit;

  insert into public.seo_issues (business_id, audit_id, page_path, severity, code, message)
  values (b, v_audit, '/', 'medium', 'missing_meta_description', 'Home page has no meta description.');

  insert into public.seo_scorecards (business_id, period_start, overall_score)
  values (b, date_trunc('month', current_date)::date, 74);

  insert into public.citations (business_id, directory, status) values (b, 'yellowpages.ca', 'consistent');

  insert into public.content_items (business_id, kind, title, target_keyword_id, status)
  values (b, 'article', 'What to expect from a kitchen strip-out', v_keyword, 'drafting');

  insert into public.competitors (business_id, name, website)
  values (b, 'Rival Wrecking', 'https://rival.example')
  returning id into v_competitor;

  insert into public.competitor_snapshots (business_id, competitor_id, data)
  values (b, v_competitor, '{"services": ["interior demolition"]}'::jsonb);

  insert into public.site_checks (business_id, site_id, check_type, status, response_ms)
  values (b, v_site, 'uptime', 'ok', 180);

  insert into public.marketing_campaigns (business_id, name, channel, budget)
  values (b, 'Spring flyers', 'print', 400)
  returning id into v_campaign;

  insert into public.revenue_entries (business_id, job_id, customer_id, lead_id, amount, tax_amount, received_on)
  values (b, v_job, v_customer, v_lead, 1000, 130, current_date - 3);

  insert into public.expenses (business_id, category, amount, incurred_on, job_id, campaign_id, receipt_asset_id)
  values (b, 'disposal', 180, current_date - 3, v_job, v_campaign, v_asset);

  insert into public.tasks (business_id, title, assigned_to) values (b, 'Call the customer back', u);

  insert into public.notifications (user_id, business_id, kind, title)
  values (u, b, 'lead.new', 'New lead for ' || p_label);

  insert into public.automation_runs (workflow_key, agent_key, business_id, summary)
  values ('daily-lead-monitor', 'lead-management', b, 'Checked new leads');

  insert into public.approval_requests (business_id, action_type, title, summary, requested_by_agent)
  values (b, 'review_reply_publish', 'Reply to a 2-star review', 'Draft reply for approval', 'gbp');

  insert into public.integration_connections (business_id, provider, status)
  values (b, 'google_search_console', 'not_configured');
end
$$;

create function test_fixtures.add_user(p_label text, p_role public.app_role, p_business uuid) returns void
language plpgsql
as $$
begin
  insert into auth.users (id, email)
  values (test_fixtures.uid(p_label), p_label || '@team.example');
  if p_role is not null then
    insert into public.memberships (user_id, business_id, role)
    values (test_fixtures.uid(p_label), p_business, p_role);
  end if;
end
$$;

create function test_fixtures.seed_world() returns void
language plpgsql
as $$
declare
  a uuid := test_fixtures.bid('alpha');
  b uuid := test_fixtures.bid('bravo');
begin
  -- People first: businesses reference the partner who attested the location.
  insert into auth.users (id, email) values (test_fixtures.uid('owner'), 'owner@team.example');

  insert into public.businesses
    (id, slug, name, legal_name, status, phone, email, address_line1, city, province, postal_code,
     location_type, location_attested_by, location_attested_at, description)
  values
    (a, 'alpha', 'Alpha Demolition', 'Alpha Demolition Inc.', 'active', '+14165550101',
     'office@alpha.example', '100 Example Road', 'Etobicoke', 'ON', 'M8V 1A1', 'service_area',
     test_fixtures.uid('owner'), now(), 'Interior strip-out specialists.'),
    (b, 'bravo', 'Bravo Wrecking', 'Bravo Wrecking Ltd.', 'active', '+19055550102',
     'office@bravo.example', '200 Sample Street', 'Mississauga', 'ON', 'L5B 1M2', 'storefront',
     test_fixtures.uid('owner'), now(), 'Concrete removal and garage teardowns.');

  insert into public.memberships (user_id, business_id, role)
  values (test_fixtures.uid('owner'), null, 'owner');

  perform test_fixtures.add_user('partner', 'business_partner', null);
  perform test_fixtures.add_user('admin_portfolio', 'administrator', null);
  perform test_fixtures.add_user('marketer_portfolio', 'marketing_manager', null);
  perform test_fixtures.add_user('readonly_portfolio', 'read_only', null);
  perform test_fixtures.add_user('admin_alpha', 'administrator', a);
  perform test_fixtures.add_user('developer_alpha', 'developer', a);
  perform test_fixtures.add_user('marketer_alpha', 'marketing_manager', a);
  perform test_fixtures.add_user('operator_alpha', 'business_operator', a);
  perform test_fixtures.add_user('readonly_alpha', 'read_only', a);
  perform test_fixtures.add_user('admin_bravo', 'administrator', b);
  perform test_fixtures.add_user('operator_bravo', 'business_operator', b);
  perform test_fixtures.add_user('outsider', null, null);

  -- The lead monitor is enabled so fixtures can record a run.
  update public.automation_workflows set enabled = true where key = 'daily-lead-monitor';

  perform test_fixtures.seed_business('alpha', 'bravo');
  perform test_fixtures.seed_business('bravo', 'alpha');

  -- Portfolio-level rows (no business).
  insert into public.tasks (business_id, title) values (null, 'Renew the shared domain registrar account');
  insert into public.portfolio_expenses (category, vendor, amount, incurred_on)
  values ('hosting', 'Example Host', 20, current_date - 5);
  insert into public.approval_requests (business_id, action_type, title, summary, requested_by_agent)
  values (null, 'purchase', 'Buy a domain', 'Register example-demolition.example for $18', 'devops');

  perform private.set_intake_token('test-intake-token-0123456789abcdef0123456789');
end
$$;
