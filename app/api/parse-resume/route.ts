import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

// POST /api/parse-resume
// Body: { fileBase64: string, mediaType: string, jobs: { id: string, title: string, description: string|null, required_skills: string|null }[] }
//
// Reads a resume (PDF or image) with Claude's vision capability, then picks which of the
// agency's OPEN job types it best fits (if any) and scores it against that job — this is
// the "drop a resume in, the app sorts it out" behavior from the original prototype.
// PDFs and images are handled directly — this deliberately avoids plain text extraction
// so non-traditional/designed resumes (photos, multi-column layouts, infographics) still
// parse correctly. The prompt explicitly tells Claude to ignore photos/appearance and
// judge only stated skills and experience, for fairness.
//
// If ANTHROPIC_API_KEY isn't set, or the account has no credits, this returns a clearly
// marked placeholder instead of failing the whole request, so the rest of the app keeps
// working during setup.

type ParsedResume = {
  full_name: string | null;
  email: string | null;
  country: string | null;
  matched_job_id: string | null;
  match_confidence: "high" | "medium" | "low" | null;
  fit_score: number | null;
  recommendation: string | null;
  ai_summary: string | null;
  strengths: string[];
  gaps: string[];
  _placeholder?: boolean;
};

type JobContext = { id: string; title: string; description: string | null; required_skills: string | null };

const SUPPORTED_MEDIA_TYPES = new Set(["application/pdf", "image/jpeg", "image/jpg", "image/png"]);

function placeholder(reason: string): ParsedResume {
  return {
    full_name: null,
    email: null,
    country: null,
    matched_job_id: null,
    match_confidence: null,
    fit_score: null,
    recommendation: null,
    ai_summary: reason,
    strengths: [],
    gaps: [],
    _placeholder: true,
  };
}

export async function POST(req: NextRequest) {
  const { fileBase64, mediaType, jobs } = (await req.json()) as {
    fileBase64: string;
    mediaType: string;
    jobs: JobContext[];
  };

  if (!fileBase64 || !mediaType) {
    return NextResponse.json({ error: "fileBase64 and mediaType are required" }, { status: 400 });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      placeholder("AI parsing isn't connected yet (no ANTHROPIC_API_KEY configured). Review this resume manually.")
    );
  }

  if (!SUPPORTED_MEDIA_TYPES.has(mediaType)) {
    return NextResponse.json(
      placeholder("AI parsing currently supports PDF and image resumes only — this file type needs manual review.")
    );
  }

  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

    const jobList = (jobs ?? [])
      .map(
        (j, i) =>
          `${i + 1}. id="${j.id}" title="${j.title}"` +
          (j.description ? ` description="${j.description}"` : "") +
          (j.required_skills ? ` required_skills="${j.required_skills}"` : "")
      )
      .join("\n");

    const instructions =
      "Read this resume and return ONLY a single JSON object, no other text, with exactly these keys:\n" +
      '{"full_name": string, "email": string|null, "country": string|null, "matched_job_id": string|null, ' +
      '"match_confidence": "high"|"medium"|"low"|null, "fit_score": number|null, "recommendation": string, ' +
      '"ai_summary": string, "strengths": string[], "gaps": string[]}\n\n' +
      "Here is the list of currently open job types to match this candidate against:\n" +
      (jobList || "(no open job types yet)") +
      "\n\n" +
      "Rules:\n" +
      "- full_name and email come straight from the resume text.\n" +
      "- country is the candidate's country of deployment interest ONLY if explicitly stated in the resume " +
      "(e.g. a stated preference or current OFW deployment location). If not stated, use null — do not guess " +
      "from nationality, address, or phone number.\n" +
      "- matched_job_id: pick the id of the SINGLE best-fitting job from the list above, based on the candidate's " +
      "stated skills and experience. If the resume doesn't clearly fit ANY of the listed jobs reasonably well, " +
      "return null rather than forcing a weak match — a weak forced match is worse than leaving it unassigned.\n" +
      "- match_confidence: how confident you are in that match (\"high\", \"medium\", \"low\"), or null if matched_job_id is null.\n" +
      "- fit_score (0-100) rates how well the candidate matches the chosen job's requirements. If matched_job_id " +
      "is null, also set fit_score to null.\n" +
      "- recommendation is one short sentence (e.g. \"Strong match for Senior Backend Engineer — proceed to screening\").\n" +
      "- ai_summary is 2-3 sentences summarizing relevant experience.\n" +
      "- strengths and gaps are short bullet-style arrays (max 4 items each), relative to the matched job if there is one.\n" +
      "- Judge only stated skills, experience, and qualifications. Completely ignore any photo, appearance, " +
      "age, or physical description in the document — ignoring it is a strict fairness requirement, not a " +
      "preference.";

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
              : { type: "image", source: { type: "base64", media_type: mediaType as "image/jpeg" | "image/png", data: fileBase64 } },
          ],
        },
      ],
    });

    const textBlock = result.content.find((b) => b.type === "text");
    const raw = textBlock && "text" in textBlock ? textBlock.text : "";
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json(placeholder("AI response couldn't be parsed — review this resume manually."));
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const validJobIds = new Set((jobs ?? []).map((j) => j.id));
    const matchedJobId = typeof parsed.matched_job_id === "string" && validJobIds.has(parsed.matched_job_id) ? parsed.matched_job_id : null;

    const response: ParsedResume = {
      full_name: parsed.full_name ?? null,
      email: parsed.email ?? null,
      country: parsed.country ?? null,
      matched_job_id: matchedJobId,
      match_confidence: matchedJobId ? parsed.match_confidence ?? null : null,
      fit_score: matchedJobId && typeof parsed.fit_score === "number" ? Math.max(0, Math.min(100, Math.round(parsed.fit_score))) : null,
      recommendation: parsed.recommendation ?? null,
      ai_summary: parsed.ai_summary ?? null,
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 4) : [],
      gaps: Array.isArray(parsed.gaps) ? parsed.gaps.slice(0, 4) : [],
    };

    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error calling Claude.";
    const friendly = /credit|billing|insufficient/i.test(message)
      ? "AI parsing failed: the Anthropic account has no usage credits yet. Add credits, then re-upload this resume."
      : `AI parsing failed: ${message}`;
    return NextResponse.json(placeholder(friendly));
  }
}
