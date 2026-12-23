import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

// POST /api/parse-resume
// Body: { fileBase64: string, mediaType: string, jobTitle?: string, jobDescription?: string, jobSkills?: string }
//
// Reads a resume (PDF or image) with Claude's vision capability and returns structured
// candidate info plus a fit score against the given job. PDFs and images are handled
// directly — this deliberately avoids plain text extraction so non-traditional/designed
// resumes (photos, multi-column layouts, infographics) still parse correctly. The prompt
// explicitly tells Claude to ignore photos/appearance and judge only stated skills and
// experience, for fairness.
//
// If ANTHROPIC_API_KEY isn't set (billing not finished yet, or the env var hasn't been
// added to Vercel), this returns a clearly-marked placeholder instead of failing the
// whole request, so the rest of the app keeps working during setup.

type ParsedResume = {
  full_name: string | null;
  email: string | null;
  country: string | null;
  fit_score: number | null;
  recommendation: string | null;
  ai_summary: string | null;
  strengths: string[];
  gaps: string[];
  _placeholder?: boolean;
  _error?: string;
};

const SUPPORTED_MEDIA_TYPES = new Set(["application/pdf", "image/jpeg", "image/jpg", "image/png"]);

function placeholder(reason: string): ParsedResume {
  return {
    full_name: null,
    email: null,
    country: null,
    fit_score: null,
    recommendation: null,
    ai_summary: reason,
    strengths: [],
    gaps: [],
    _placeholder: true,
  };
}

export async function POST(req: NextRequest) {
  const { fileBase64, mediaType, jobTitle, jobDescription, jobSkills } = await req.json();

  if (!fileBase64 || !mediaType) {
    return NextResponse.json({ error: "fileBase64 and mediaType are required" }, { status: 400 });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      placeholder("AI parsing isn't connected yet (no ANTHROPIC_API_KEY configured). Review this resume manually.")
    );
  }

  // .docx isn't readable by Claude's vision input directly — fall back to manual review
  // rather than erroring out. (PDF and images are fully supported.)
  if (!SUPPORTED_MEDIA_TYPES.has(mediaType)) {
    return NextResponse.json(
      placeholder("AI parsing currently supports PDF and image resumes only — this file type needs manual review.")
    );
  }

  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

    const jobContext = [
      jobTitle ? `Job title: ${jobTitle}` : null,
      jobDescription ? `Job description: ${jobDescription}` : null,
      jobSkills ? `Required skills: ${jobSkills}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const instructions =
      "Read this resume and return ONLY a single JSON object, no other text, with exactly these keys:\n" +
      '{"full_name": string, "email": string|null, "country": string|null, "fit_score": number|null, ' +
      '"recommendation": string, "ai_summary": string, "strengths": string[], "gaps": string[]}\n\n' +
      "Rules:\n" +
      "- full_name and email come straight from the resume text.\n" +
      "- country is the candidate's country of deployment interest ONLY if explicitly stated in the resume " +
      "(e.g. a stated preference or current OFW deployment location). If not stated, use null — do not guess " +
      "from nationality, address, or phone number.\n" +
      "- fit_score (0-100) rates how well the candidate's stated skills and experience match the job below. " +
      "If no job context is given, use null.\n" +
      "- recommendation is one short sentence (e.g. \"Strong match — proceed to screening\").\n" +
      "- ai_summary is 2-3 sentences summarizing relevant experience.\n" +
      "- strengths and gaps are short bullet-style arrays (max 4 items each), relative to the job if given.\n" +
      "- Judge only stated skills, experience, and qualifications. Completely ignore any photo, appearance, " +
      "age, or physical description in the document — ignoring it is a strict fairness requirement, not a " +
      "preference.\n\n" +
      (jobContext ? jobContext : "No specific job context was given — leave fit_score null and base strengths/gaps on general employability.");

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
    const response: ParsedResume = {
      full_name: parsed.full_name ?? null,
      email: parsed.email ?? null,
      country: parsed.country ?? null,
      fit_score: typeof parsed.fit_score === "number" ? Math.max(0, Math.min(100, Math.round(parsed.fit_score))) : null,
      recommendation: parsed.recommendation ?? null,
      ai_summary: parsed.ai_summary ?? null,
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 4) : [],
      gaps: Array.isArray(parsed.gaps) ? parsed.gaps.slice(0, 4) : [],
    };

    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error calling Claude.";
    // Common case during setup: billing/credits not added yet — surface that clearly
    // instead of a generic failure.
    const friendly = /credit|billing|insufficient/i.test(message)
      ? "AI parsing failed: the Anthropic account has no usage credits yet. Add credits, then re-upload this resume."
      : `AI parsing failed: ${message}`;
    return NextResponse.json(placeholder(friendly));
  }
}
