-- Make the first admin. Run in the Supabase SQL Editor AFTER that person has registered on the site.
-- Roles can never be self-assigned from the browser; this is the only way to create the first admin.
insert into public.user_roles (user_id, role)
select id, 'ADMIN' from auth.users where email = 'REPLACE_WITH_ADMIN_EMAIL' on conflict do nothing;

-- Then set the commission rate (example 15%: replace with your decision) in Admin -> Settings, or:
-- insert into public.commission_rules (rate_percent, active) values (15, true);
