-- Migration: add "better fit found" suggestion columns to candidates
-- Run this once in Supabase (Project > SQL Editor > New query) — it only
-- adds columns, so it's safe to run even though the candidates table
-- already exists and has data in it.

alter table candidates
  add column if not exists suggested_job_id uuid references jobs(id) on delete set null,
  add column if not exists suggested_fit_score int check (suggested_fit_score between 0 and 100),
  add column if not exists suggested_confidence text check (suggested_confidence in ('high', 'medium', 'low')),
  add column if not exists suggested_recommendation text,
  add column if not exists suggested_ai_summary text,
  add column if not exists suggested_strengths jsonb default '[]'::jsonb,
  add column if not exists suggested_gaps jsonb default '[]'::jsonb;
