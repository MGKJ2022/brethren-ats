-- Brethren International Resource Staffing Inc. — ATS schema
-- Run this in the Supabase SQL editor (Project > SQL Editor > New query)

create extension if not exists "uuid-ossp";

-- ───────────────────────────── Jobs ─────────────────────────────
create table if not exists jobs (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  description text,
  required_skills text,
  status text not null default 'OPEN' check (status in ('OPEN', 'PAUSED', 'CLOSED')),
  created_at timestamptz not null default now()
);

-- ───────────────────────────── Candidates ─────────────────────────────
create table if not exists candidates (
  id uuid primary key default uuid_generate_v4(),
  job_id uuid references jobs(id) on delete set null,
  full_name text not null,
  email text,
  phone text,                        -- optional, manually-entered or AI-extracted contact phone number
  country text,                      -- country of deployment, option 1; validate against `countries` below
  country_option_2 text,             -- country of deployment, option 2 (optional, can be added later)
  resume_file_path text,             -- legacy: path in Supabase Storage bucket "resumes" (no longer written for new candidates)
  resume_text text,                  -- full plain-text transcription of the resume portion only, extracted by Claude at upload time
  resume_link text,                  -- optional, manually-pasted link to where staff keep the original file (their own Drive/Dropbox/etc.)
  no_resume_detected boolean not null default false, -- true if the last AI parse found no actual resume content in the uploaded file
  manually_assigned boolean not null default false, -- true right after a staff member manually transfers this candidate to a job; makes them eligible for exactly one fresh AI re-check, then cleared
  fit_score int check (fit_score between 0 and 100),
  recommendation text,
  ai_summary text,
  strengths jsonb default '[]'::jsonb,
  gaps jsonb default '[]'::jsonb,
  stage text not null default 'resume_collected'
    check (stage in (
      'resume_collected','screening','orientation','medical','work_permit',
      'visa_appearance','pdos','oec','final_briefing','deployment','did_not_proceed'
    )),
  orientation_date date,
  confirmed boolean not null default false,
  folder_created boolean not null default false,
  created_at timestamptz not null default now(),

  -- "Better fit found" suggestion — populated by the AI re-match job when a
  -- newly-created job type (or a manual re-check) looks like a stronger fit
  -- than this candidate's current assignment. Never applied automatically;
  -- a human reviews and approves it from the candidate detail view, which
  -- copies these into the real fit_score/recommendation/etc. fields and
  -- clears them back to null.
  suggested_job_id uuid references jobs(id) on delete set null,
  suggested_fit_score int check (suggested_fit_score between 0 and 100),
  suggested_confidence text check (suggested_confidence in ('high', 'medium', 'low')),
  suggested_recommendation text,
  suggested_ai_summary text,
  suggested_strengths jsonb default '[]'::jsonb,
  suggested_gaps jsonb default '[]'::jsonb
);

create index if not exists idx_candidates_job on candidates(job_id);
create index if not exists idx_candidates_stage on candidates(stage);

-- ───────────────────── Per-stage manual dates & links ─────────────────────
-- One row per (candidate, stage). "link" is optional and only meaningful
-- from 'medical' onward, but we don't hard-block it at the DB level —
-- the app's UI enforces that rule.
create table if not exists candidate_stage_progress (
  candidate_id uuid not null references candidates(id) on delete cascade,
  stage text not null,
  stage_date date,
  link text,
  updated_at timestamptz not null default now(),
  primary key (candidate_id, stage)
);

-- ───────────────────────────── Countries (lock the dropdown server-side too) ─────────────────────────────
-- Mirrors the COUNTRIES list in the prototype. Enforced here so a direct
-- API call can't write an invalid country, matching the client-side check.
create table if not exists countries (
  name text primary key
);

-- Full country list, matching the COUNTRIES array in the prototype's
-- dropdown exactly, so the server-side check never rejects a country
-- the UI allowed someone to pick.
insert into countries (name) values
  ('Afghanistan'),('Albania'),('Algeria'),('Andorra'),('Angola'),('Antigua and Barbuda'),('Argentina'),('Armenia'),('Australia'),('Austria'),
  ('Azerbaijan'),('Bahamas'),('Bahrain'),('Bangladesh'),('Barbados'),('Belarus'),('Belgium'),('Belize'),('Benin'),('Bhutan'),
  ('Bolivia'),('Bosnia and Herzegovina'),('Botswana'),('Brazil'),('Brunei'),('Bulgaria'),('Burkina Faso'),('Burundi'),('Cabo Verde'),('Cambodia'),
  ('Cameroon'),('Canada'),('Central African Republic'),('Chad'),('Chile'),('China'),('Colombia'),('Comoros'),('Congo (Republic of the)'),('Congo (DRC)'),
  ('Costa Rica'),('Croatia'),('Cuba'),('Cyprus'),('Czechia'),('Denmark'),('Djibouti'),('Dominica'),('Dominican Republic'),('Ecuador'),
  ('Egypt'),('El Salvador'),('Equatorial Guinea'),('Eritrea'),('Estonia'),('Eswatini'),('Ethiopia'),('Fiji'),('Finland'),('France'),
  ('Gabon'),('Gambia'),('Georgia'),('Germany'),('Ghana'),('Greece'),('Grenada'),('Guatemala'),('Guinea'),('Guinea-Bissau'),
  ('Guyana'),('Haiti'),('Honduras'),('Hong Kong'),('Hungary'),('Iceland'),('India'),('Indonesia'),('Iran'),('Iraq'),
  ('Ireland'),('Israel'),('Italy'),('Jamaica'),('Japan'),('Jordan'),('Kazakhstan'),('Kenya'),('Kiribati'),('Kosovo'),
  ('Kuwait'),('Kyrgyzstan'),('Laos'),('Latvia'),('Lebanon'),('Lesotho'),('Liberia'),('Libya'),('Liechtenstein'),('Lithuania'),
  ('Luxembourg'),('Macau'),('Madagascar'),('Malawi'),('Malaysia'),('Maldives'),('Mali'),('Malta'),('Marshall Islands'),('Mauritania'),
  ('Mauritius'),('Mexico'),('Micronesia'),('Moldova'),('Monaco'),('Mongolia'),('Montenegro'),('Morocco'),('Mozambique'),('Myanmar'),
  ('Namibia'),('Nauru'),('Nepal'),('Netherlands'),('New Zealand'),('Nicaragua'),('Niger'),('Nigeria'),('North Korea'),('North Macedonia'),
  ('Norway'),('Oman'),('Pakistan'),('Palau'),('Palestine'),('Panama'),('Papua New Guinea'),('Paraguay'),('Peru'),('Philippines'),
  ('Poland'),('Portugal'),('Qatar'),('Romania'),('Russia'),('Rwanda'),('Saint Kitts and Nevis'),('Saint Lucia'),('Saint Vincent and the Grenadines'),('Samoa'),
  ('San Marino'),('Sao Tome and Principe'),('Saudi Arabia'),('Senegal'),('Serbia'),('Seychelles'),('Sierra Leone'),('Singapore'),('Slovakia'),('Slovenia'),
  ('Solomon Islands'),('Somalia'),('South Africa'),('South Korea'),('South Sudan'),('Spain'),('Sri Lanka'),('Sudan'),('Suriname'),('Sweden'),
  ('Switzerland'),('Syria'),('Taiwan'),('Tajikistan'),('Tanzania'),('Thailand'),('Timor-Leste'),('Togo'),('Tonga'),('Trinidad and Tobago'),
  ('Tunisia'),('Turkey'),('Turkmenistan'),('Tuvalu'),('Uganda'),('Ukraine'),('United Arab Emirates'),('United Kingdom'),('United States'),('Uruguay'),
  ('Uzbekistan'),('Vanuatu'),('Vatican City'),('Venezuela'),('Vietnam'),('Yemen'),('Zambia'),('Zimbabwe')
on conflict do nothing;

alter table candidates
  add constraint candidates_country_fk foreign key (country) references countries(name)
  on update cascade on delete set null
  not valid; -- `not valid` so existing/null rows aren't blocked; validate later once seeded

-- ───────────────────────────── Row Level Security ─────────────────────────────
-- Turn RLS on from day one — this data includes passports, medical results,
-- and visa documents. Staff should only see what their role allows.
alter table jobs enable row level security;
alter table candidates enable row level security;
alter table candidate_stage_progress enable row level security;

-- Requires a signed-in Supabase Auth session (any logged-in staff account —
-- there's no role distinction yet, everyone who can log in has equal
-- access). Anyone without a valid session, including someone who just has
-- the public anon key, is blocked at the database level, not just by the
-- app's UI. See migrations/005_require_auth.sql for the upgrade path from
-- the old fully-open policies.
create policy "staff full access - jobs" on jobs
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "staff full access - candidates" on candidates
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "staff full access - progress" on candidate_stage_progress
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- Same rule for the "resumes" storage bucket (still holds legacy files from
-- before resumes stopped being persisted to storage).
create policy "staff full access - resumes storage" on storage.objects
  for all using (bucket_id = 'resumes' and auth.role() = 'authenticated')
  with check (bucket_id = 'resumes' and auth.role() = 'authenticated');
