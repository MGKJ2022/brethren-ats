-- Run this in the Supabase SQL editor (Project > SQL Editor > New query).
-- Safe to run even with existing data — only adds a column.
--
-- Supports narrowing "Re-check matches" eligibility: instead of also
-- scanning every low-fit-score candidate on every run (which cost more
-- Claude calls per run), it now only checks pending candidates plus
-- whoever was just manually transferred to a different job (since a
-- manual transfer doesn't recompute their fit score/summary on its own).

alter table candidates add column if not exists manually_assigned boolean not null default false;
