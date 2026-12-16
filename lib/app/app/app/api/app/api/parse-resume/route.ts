import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/parse-resume
 *
 * Body: { filePath: string }  — a path in the Supabase "resumes" storage bucket
 *
 * ───────────────────────────────────────────────────────────────────────────
 * STATUS: PLACEHOLDER. This does NOT call Claude yet.
 *
 * Why: the real Claude API call needs an ANTHROPIC_API_KEY, which you're
 * setting up on a separate business account first. Everything else in this
 * app (database, auth, storage, the dashboard UI) works fully without it —
 * this route just returns a fixed "fit score" so you can test the rest of
 * the pipeline end-to-end right now.
 *
 * WHEN YOUR API KEY IS READY, replace the body of this function with:
 *
 *   1. Fetch the file from Supabase Storage (supabase.storage.from('resumes').download(filePath))
 *   2. Convert each page to an image (handles non-traditional/designed resumes —
 *      see the note on vision-based parsing from our earlier conversation)
 *   3. Call the Claude API:
 *
 *        import Anthropic from "@anthropic-ai/sdk";
 *        const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
 *        const result = await anthropic.messages.create({
 *          model: "claude-haiku-5-5",
 *          max_tokens: 1024,
 *          messages: [{
