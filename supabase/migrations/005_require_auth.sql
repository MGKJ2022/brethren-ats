-- Run this in the Supabase SQL editor (Project > SQL Editor > New query).
--
-- Replaces the old fully-open RLS policies (which let anyone holding the
-- app's public anon key read/write/delete everything, directly via the
-- Supabase API, with no login at all) with policies that require a
-- signed-in Supabase Auth session. There's no role distinction yet —
-- every staff account that can log in has equal access.
--
-- Before running this: create at least one staff account in
-- Supabase Dashboard > Authentication > Users > Add user, so you have a
-- way to log in once the open policies are gone. If you run this first
-- and have no user yet, you'll lock yourself out of the app until you add
-- one (the Supabase Dashboard itself is unaffected — you can still create
-- the user there regardless).

drop policy if exists "temporary open access - jobs" on jobs;
drop policy if exists "temporary open access - candidates" on candidates;
drop policy if exists "temporary open access - progress" on candidate_stage_progress;
drop policy if exists "temporary open access - resumes storage" on storage.objects;

create policy "staff full access - jobs" on jobs
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "staff full access - candidates" on candidates
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "staff full access - progress" on candidate_stage_progress
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "staff full access - resumes storage" on storage.objects
  for all using (bucket_id = 'resumes' and auth.role() = 'authenticated')
  with check (bucket_id = 'resumes' and auth.role() = 'authenticated');
