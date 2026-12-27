-- Migration: add a second, optional country-of-deployment preference per
-- candidate. Run this once in Supabase (Project > SQL Editor > New query) —
-- it only adds a column, so it's safe to run against existing data.
--
-- The existing `country` column is "Option 1"; this new column is "Option 2"
-- and can be left blank and filled in later from the candidate detail view.

alter table candidates
  add column if not exists country_option_2 text;
