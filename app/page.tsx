import { supabase } from "@/lib/supabaseClient";

export default async function Dashboard() {
  const { data: jobs, error: jobsError } = await supabase
    .from("jobs")
    .select("id, title, status")
    .order("created_at", { ascending: false });

  const { data: candidates, error: candidatesError } = await supabase
    .from("candidates")
    .select("id, full_name, job_id, fit_score, stage, country");

  if (jobsError || candidatesError) {
    return (
      <main style={{ padding: 40 }}>
        <h1>Brethren International Resource Staffing Inc. — ATS</h1>
        <p style={{ color: "#b3261e" }}>
          Couldn&apos;t reach Supabase yet. Check that .env.local has the
          right NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY,
          and that supabase/schema.sql has been run on your project.
        </p>
        <pre>{JSON.stringify(jobsError || candidatesError, null, 2)}</pre>
      </main>
    );
  }

  return (
    <main style={{ padding: 40, maxWidth: 960, margin: "0 auto" }}>
      <h1 style={{ color: "#1c3f72" }}>Brethren International Resource Staffing Inc.</h1>
      <p style={{ color: "#868c98" }}>Connected to Supabase. {candidates?.length ?? 0} candidate(s) across {jobs?.length ?? 0} job(s).</p>

      {jobs?.map((job) => {
        const matched = candidates?.filter((c) => c.job_id === job.id) ?? [];
        return (
          <div key={job.id} style={{ background: "#fff", border: "1px solid #e1e5ee", borderRadius: 12, padding: 20, marginBottom: 16 }}>
            <div style={{ fontWeight: 700 }}>{job.title} <span style={{ fontWeight: 400, color: "#868c98" }}>({job.status})</span></div>
            {matched.length === 0 && <div style={{ color: "#a1a6b0", fontSize: 13, marginTop: 8 }}>No candidates yet.</div>}
            {matched.map((c) => (
              <div key={c.id} style={{ fontSize: 13, padding: "6px 0", borderTop: "1px solid #f1f2f4" }}>
                {c.full_name} — {c.country ?? "no country set"} — fit score: {c.fit_score ?? "unscored"} — stage: {c.stage}
              </div>
            ))}
          </div>
        );
      })}
    </main>
  );
}
