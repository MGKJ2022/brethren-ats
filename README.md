# Brethren International Resource Staffing Inc. — ATS

Starter codebase. Database + app structure are fully wired; resume
auto-parsing via Claude is stubbed out until your separate Anthropic
business account/API key is ready (see `app/api/parse-resume/route.ts`).

## Setup

1. **Create a Supabase project** at supabase.com (free tier).
2. **Run the schema** — open your project's SQL Editor and paste in the
   contents of `supabase/schema.sql`, then run it. This creates the
   `jobs`, `candidates`, `candidate_stage_progress`, and `countries` tables,
   and turns on Row Level Security.
3. **Create a storage bucket** named `resumes` (Storage > New bucket) for
   uploaded resume files.
4. **Copy `.env.example` to `.env.local`** and fill in your Supabase URL
   and anon key from Project Settings > API.
5. **Install dependencies**: `npm install`
6. **Run it**: `npm run dev`, then open http://localhost:3000

At this point you have a working database-backed dashboard with zero
Claude dependency — add a job via Supabase's Table Editor and a candidate
row pointing at it, and it'll show up on the page.

## Adding the Claude API later

Once your separate Anthropic Console account and API key are ready:

1. Add `ANTHROPIC_API_KEY` to `.env.local`.
2. Open `app/api/parse-resume/route.ts` — it has the exact code to paste
   in, replacing the placeholder block, plus notes on PDF-to-image
   conversion for resumes with photos/graphic layouts.
3. Wire the upload form to call this route after a file lands in the
   `resumes` storage bucket.

## What's not built yet

This is the data + API layer only. The actual styled dashboard (country
sort, per-stage date/link inputs, analytics) that you've been testing in
the Claude artifact prototype still needs to be ported into `app/page.tsx`
and broken into proper React components. That's the natural next step
once you confirm this data layer works for you.
