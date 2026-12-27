-- Run this in the Supabase SQL editor (Project > SQL Editor > New query).
-- Safe to run even with existing data — only adds a column.
--
-- Some resumes don't include any contact info at all, so staff need a way
-- to add a phone number (and fix/add an email) manually after the fact,
-- not just at initial upload.

alter table candidates add column if not exists phone text;
