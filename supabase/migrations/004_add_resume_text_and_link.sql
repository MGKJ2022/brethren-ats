-- Run this in the Supabase SQL editor (Project > SQL Editor > New query).
-- Safe to run even with existing data — only adds columns, doesn't touch rows.
--
-- Supports the move away from storing resume files in Supabase Storage:
-- the full resume text (extracted once, at upload time) is stored directly
-- in the database instead of re-downloading the original file later, and
-- staff can manually paste a link to wherever they keep the original file
-- themselves (their own Drive/Dropbox/etc).

alter table candidates add column if not exists resume_text text;
alter table candidates add column if not exists resume_link text;
alter table candidates add column if not exists no_resume_detected boolean not null default false;
