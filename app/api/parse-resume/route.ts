import { NextRequest, NextResponse } from "next/server";

// POST /api/parse-resume
// Body: { filePath: string } — a path in the Supabase "resumes" storage bucket
//
// STATUS: PLACEHOLDER. This does NOT call Claude yet.
//
// Why: the real Claude API call needs an ANTHROPIC_API_KEY, which is being
// set up on a separate business Anthropic Console account first. Everything
// else in this app (database, auth, storage, the dashboard UI) works fully
// without it — this route just returns a placeholder result so the rest of
// the pipeline can be tested end-to-end right now.
//
// WHEN THE API KEY IS READY, replace the body of this function with:
//
//   1. Fetch the file from Supabase Storage:
//        supabase.storage.from('resumes').download(filePath)
//   2. Convert each page to an image (handles non-traditional/designed
//      resumes with photos or graphic layouts — Claude reads images via
//      its vision capability far more reliably than plain text extraction).
//   3. Call the Claude API, for example:
//
//        import Anthropic from "@anthropic-ai/sdk";
//        const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
//        const result = await anthropic.messages.create({
//          model: "claude-haiku-5-5",
//          max_tokens: 1024,
//          messages: [{
//            role: "user",
//            content: [
//              {
//                type: "text",
//                text:
//                  "Read this resume and the job description below. Return ONLY JSON: " +
//                  "{name, email, skills[], experienceSummary, fitScore (0-100), strengths[], gaps[]}. " +
//                  "Judge only stated skills and experience — ignore any photo or appearance in the document.\n\n" +
//                  "Job description:\n" + jobDescription,
//              },
//              {
//                type: "image",
//                source: { type: "base64", media_type: "image/png", data: pageImageBase64 },
//              },
//            ],
//          }],
//        });
//
//   4. Parse result.content[0].text as JSON and write it into the `candidates` row.

export async function POST(req: NextRequest) {
  const { filePath } = await req.json();

  if (!filePath) {
    return NextResponse.json({ error: "filePath is required" }, { status: 400 });
  }

  // Placeholder response — swap this block for the real Claude call described above.
  const placeholderResult = {
    name: "Unparsed — manual review needed",
    email: null,
    skills: [],
    experienceSummary:
      "Automatic parsing isn't connected yet. Review this resume manually and fill in the details.",
    fitScore: null,
    strengths: [],
    gaps: [],
    _placeholder: true,
  };

  return NextResponse.json(placeholderResult);
}
