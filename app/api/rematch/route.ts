import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";

// POST /api/rematch
// Body: { jobId?: string }  — jobId is the job that was just created (if this
// call came from "a new job type was added"); omit it for a manual "re-check
// all eligible candidates" run. Either way, every currently OPEN job is used
// as the matching pool, so a brand-new job type is always considered.
//
// This re-runs AI matching for candidates who are either:
//   - pending (job_id is null), or
//   - weakly matched (fit_score < 70) and still early in the pipeline
//     (stage is resume_collected or screening) — so nobody already in
//     orientation, medical, etc. is ever touched.
//
// It never moves anyone automatically. A better match is written to the
// suggested_* columns only, surfaced in the UI for a human to approve or
// dismiss from the candidate's detail view.

type JobRow = { id: string; title: string; description: string | null; required_skills: string | null; status: string };
type CandidateRow = {
  id: string;
  job_id: string | null;
  fit_score: number | null;
  stage: string;
  resume_file_path: string | null;
};

const EARLY_STAGES = new Set(["resume_collected", "screening"]);

function mediaTypeFromPath(path: string): "application/pdf" | "image/jpeg" | "image/png" | null {
  const lower = path.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  return null;
}

export async function POST(req: NextRequest) {
  let jobId: string | undefined;
  try {
    const body = await req.json();
    jobId = body?.jobId;
  } catch {
    // no body is fine — manual "re-check all" run
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "AI re-matching isn't connected yet (no ANTHROPIC_API_KEY configured)." }, { status: 200 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const supabase = createClient(supabaseUrl, supabaseAnonKey);

  const { data: jobs, error: jobsErr } = await supabase
    .from("jobs")
    .select("id, title, description, required_skills, status")
    .eq("status", "OPEN");
  if (jobsErr) return NextResponse.json({ error: jobsErr.message }, { status: 500 });

  const openJobs = (jobs ?? []) as JobRow[];
  if (openJobs.length === 0) {
    return NextResponse.json({ processed: 0, suggestions: 0, note: "No open jobs to match against." });
  }

  const { data: candidates, error: candErr } = await supabase
    .from("candidates")
    .select("id, job_id, fit_score, stage, resume_file_path")
    .not("resume_file_path", "is", null);
  if (candErr) return NextResponse.json({ error: candErr.message }, { status: 500 });

  const eligible = ((candidates ?? []) as CandidateRow[]).filter((c) => {
    if (!c.resume_file_path) return false;
    const pending = c.job_id === null;
    const weakAndEarly = (c.fit_score ?? 0) < 70 && EARLY_STAGES.has(c.stage);
    return pending || weakAndEarly;
  });

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const jobList = openJobs
    .map(
      (j, i) =>
        `${i + 1}. id="${j.id}" title="${j.title}"` +
        (j.description ? ` description="${j.description}"` : "") +
        (j.required_skills ? ` required_skills="${j.required_skills}"` : "")
    )
    .join("\n");

  let processed = 0;
  let suggestions = 0;
  const errors: string[] = [];

  for (const candidate of eligible) {
    const mediaType = mediaTypeFromPath(candidate.resume_file_path!);
    if (!mediaType) continue; // unsupported file type (e.g. .docx) — skip, same limitation as initial parsing

    try {
      const { data: fileBlob, error: downloadErr } = await supabase.storage.from("resumes").download(candidate.resume_file_path!);
      if (downloadErr || !fileBlob) {
        errors.push(`${candidate.id}: couldn't download resume (${downloadErr?.message ?? "unknown error"})`);
        continue;
      }
      const arrayBuffer = await fileBlob.arrayBuffer();
      const fileBase64 = Buffer.from(arrayBuffer).toString("base64");

      const instructions =
        "Read this resume and return ONLY a single JSON object, no other text, with exactly these keys:\n" +
        '{"matched_job_id": string|null, "match_confidence": "high"|"medium"|"low"|null, "fit_score": number|null, ' +
        '"recommendation": string, "ai_summary": string, "strengths": string[], "gaps": string[]}\n\n' +
        "Here is the list of currently open job types to match this candidate against:\n" +
        jobList +
        "\n\n" +
        "Rules:\n" +
        "- matched_job_id: pick the id of the SINGLE best-fitting job from the list above, based on the candidate's " +
        "stated skills and experience. If the resume doesn't clearly fit ANY of the listed jobs reasonably well, " +
        "return null rather than forcing a weak match.\n" +
        "- match_confidence: how confident you are in that match (\"high\", \"medium\", \"low\"), or null if matched_job_id is null.\n" +
        "- fit_score (0-100) rates how well the candidate matches the chosen job's requirements, or null if matched_job_id is null.\n" +
        "- recommendation is one short sentence. ai_summary is 2-3 sentences. strengths and gaps are arrays of max 4 short items, relative to the matched job.\n" +
        "- Judge only stated skills, experience, and qualifications. Completely ignore any photo, appearance, age, or physical description — a strict fairness requirement.";

      const result = await anthropic.messages.create({
        model: "claude-haiku-5-5",
        max_tokens: 1024,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: instructions },
              mediaType === "application/pdf"
                ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: fileBase64 } }
                : { type: "image", source: { type: "base64", media_type: mediaType, data: fileBase64 } },
            ],
          },
        ],
      });

      processed++;

      const textBlock = result.content.find((b) => b.type === "text");
      const raw = textBlock && "text" in textBlock ? textBlock.text : "";
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (!jsonMatch) continue;
      const parsed = JSON.parse(jsonMatch[0]);

      const validJobIds = new Set(openJobs.map((j) => j.id));
      const matchedJobId = typeof parsed.matched_job_id === "string" && validJobIds.has(parsed.matched_job_id) ? parsed.matched_job_id : null;
      const newFitScore = matchedJobId && typeof parsed.fit_score === "number" ? Math.max(0, Math.min(100, Math.round(parsed.fit_score))) : null;

      const isPending = candidate.job_id === null;
      const isMeaningfulImprovement =
        matchedJobId !== null &&
        matchedJobId !== candidate.job_id &&
        (isPending || (newFitScore ?? 0) > (candidate.fit_score ?? 0) + 5);

      if (isMeaningfulImprovement) {
        await supabase
          .from("candidates")
          .update({
            suggested_job_id: matchedJobId,
            suggested_fit_score: newFitScore,
            suggested_confidence: parsed.match_confidence ?? null,
            suggested_recommendation: parsed.recommendation ?? null,
            suggested_ai_summary: parsed.ai_summary ?? null,
            suggested_strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 4) : [],
            suggested_gaps: Array.isArray(parsed.gaps) ? parsed.gaps.slice(0, 4) : [],
          })
          .eq("id", candidate.id);
        suggestions++;
      } else {
        // No improvement found this run — clear any stale suggestion from a previous run.
        await supabase
          .from("candidates")
          .update({
            suggested_job_id: null,
            suggested_fit_score: null,
            suggested_confidence: null,
            suggested_recommendation: null,
            suggested_ai_summary: null,
            suggested_strengths: [],
            suggested_gaps: [],
          })
          .eq("id", candidate.id);
      }
    } catch (err) {
      errors.push(`${candidate.id}: ${err instanceof Error ? err.message : "unknown error"}`);
    }
  }

  return NextResponse.json({ processed, suggestions, eligible: eligible.length, triggeredByJobId: jobId ?? null, errors });
}
