"use client";

import { useEffect, useState, useCallback } from "react";
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { supabase, authHeader } from "@/lib/supabaseClient";
import { ACCENT, ACCENT_BG, GREEN_BG, stageMeta, tierOf, BADGE_TIER, STAGE_LABEL, STAGES, SCORE_BAND_ORDER, SCORE_BAND_META, groupByScoreBand } from "@/lib/constants";
import type { Job, Candidate, StageProgress } from "@/lib/types";
import CandidateModal from "@/components/CandidateModal";
import AuthGate from "@/components/AuthGate";

const STATUS_STYLE: Record<string, { bg: string; color: string }> = {
  OPEN: { bg: GREEN_BG, color: "#2f6b39" },
  PAUSED: { bg: "#fff6e0", color: "#9a6b00" },
  CLOSED: { bg: "#f1f2f4", color: "#868c98" },
};

export default function Dashboard() {
  return (
    <AuthGate>
      <DashboardInner />
    </AuthGate>
  );
}

function DashboardInner() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, Record<string, StageProgress>>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"fitScore" | "country">("fitScore");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNewJob, setShowNewJob] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [showUploadForJob, setShowUploadForJob] = useState<string | null>(null);
  const [collapsedBands, setCollapsedBands] = useState<Set<string>>(new Set());
  const [rematching, setRematching] = useState(false);
  const [rematchNote, setRematchNote] = useState("");

  async function recheckMatches() {
    setRematching(true);
    setRematchNote("");
    try {
      const res = await fetch("/api/rematch", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (data.error) {
        setRematchNote(data.error);
      } else {
        setRematchNote(
          data.suggestions > 0
            ? `Found ${data.suggestions} better-fit suggestion${data.suggestions === 1 ? "" : "s"} out of ${data.processed} candidate${data.processed === 1 ? "" : "s"} checked.`
            : `Checked ${data.processed} candidate${data.processed === 1 ? "" : "s"} — no better fits found.`
        );
      }
    } catch {
      setRematchNote("Re-check failed — try again in a moment.");
    } finally {
      setRematching(false);
      load();
    }
  }

  function toggleBand(id: string) {
    setCollapsedBands((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const load = useCallback(async () => {
    const [{ data: jobsData, error: jobsErr }, { data: candData, error: candErr }, { data: progData }] = await Promise.all([
      supabase.from("jobs").select("*").order("created_at", { ascending: false }),
      supabase.from("candidates").select("*").order("created_at", { ascending: false }),
      supabase.from("candidate_stage_progress").select("*"),
    ]);

    if (jobsErr || candErr) {
      setLoadError((jobsErr || candErr)?.message ?? "Unknown error reaching Supabase.");
      setLoading(false);
      return;
    }

    setJobs(jobsData ?? []);
    setCandidates(candData ?? []);
    const grouped: Record<string, Record<string, StageProgress>> = {};
    (progData ?? []).forEach((p: StageProgress) => {
      grouped[p.candidate_id] = grouped[p.candidate_id] || {};
      grouped[p.candidate_id][p.stage] = p;
    });
    setProgressMap(grouped);
    setLoadError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function exportCsv() {
    const stageColumns = STAGES.flatMap((s) => [`${s.label} — Date`, `${s.label} — Link`]);
    const header = ["Full Name", "Email", "Phone", "Country Option 1", "Country Option 2", "Job Title", "Fit Score", "Recommendation", "Current Stage", "Confirmed", "Folder Created", ...stageColumns];
    const esc = (v: unknown) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = candidates.map((c) => {
      const job = jobs.find((j) => j.id === c.job_id);
      const progress = progressMap[c.id] ?? {};
      const stageCells = STAGES.flatMap((s) => {
        const p = progress[s.key];
        return [p?.stage_date ?? "", p?.link ?? ""];
      });
      return [
        c.full_name, c.email, c.phone, c.country, c.country_option_2, job?.title ?? "Unmatched", c.fit_score, c.recommendation,
        STAGE_LABEL[c.stage] ?? c.stage, c.confirmed ? "Yes" : "No", c.folder_created ? "Yes" : "No",
        ...stageCells,
      ];
    });
    const csv = [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "applicants.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function renderCandidateRow(c: Candidate) {
    const badge = BADGE_TIER[tierOf(c.fit_score)];
    const sm = stageMeta(c.stage);
    return (
      <button
        key={c.id}
        onClick={() => setSelectedId(c.id)}
        style={{ all: "unset", display: "flex", flexWrap: "wrap", alignItems: "center", width: "100%", boxSizing: "border-box", padding: "14px 18px", gap: 14, cursor: "pointer", textAlign: "left", borderBottom: "1px solid #f1f2f4" }}
      >
        <span style={{ flex: "0 0 44px", display: "inline-flex", alignItems: "center", justifyContent: "center", height: 30, width: 44, borderRadius: 15, fontWeight: 700, fontSize: 13, background: badge.bg, color: badge.color }}>
          {c.fit_score ?? "—"}
        </span>
        <span style={{ flex: "1 1 200px", minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{c.full_name}</div>
          <div style={{ fontSize: 12, color: "#868c98" }}>{c.email ?? "no email"} · {c.country ?? "no country set"}</div>
        </span>
        {c.suggested_job_id && (
          <span style={{ flex: "0 0 auto", fontSize: 11, fontWeight: 600, color: "#9a6b00", background: "#fff6e0", padding: "3px 9px", borderRadius: 10, whiteSpace: "nowrap" }}>
            💡 Better fit found
          </span>
        )}
        <span style={{ flex: "0 0 128px", textAlign: "right" }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: sm.color, background: sm.bg, padding: "3px 9px", borderRadius: 10, whiteSpace: "nowrap" }}>
            {STAGE_LABEL[c.stage] ?? c.stage}
          </span>
        </span>
      </button>
    );
  }

  if (loading) {
    return <main style={{ padding: 40 }}><p style={{ color: "#868c98" }}>Loading…</p></main>;
  }

  if (loadError) {
    return (
      <main style={{ padding: 40 }}>
        <h1>Brethren International Resource Staffing Inc.</h1>
        <p style={{ color: "#b3261e" }}>Couldn&apos;t reach Supabase: {loadError}</p>
        <p style={{ fontSize: 13, color: "#868c98" }}>
          Check that .env.local / Vercel environment variables have the right NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY,
          and that supabase/schema.sql has been run.
        </p>
      </main>
    );
  }

  const selectedCandidate = candidates.find((c) => c.id === selectedId);
  const selectedJob = jobs.find((j) => j.id === selectedCandidate?.job_id);

  const deployedCount = candidates.filter((c) => c.stage === "deployment").length;
  const notProceedCount = candidates.filter((c) => c.stage === "did_not_proceed").length;
  const activeCount = candidates.length - deployedCount - notProceedCount;

  return (
    <main style={{ maxWidth: 1040, margin: "0 auto", padding: "32px 32px 80px" }}>
      <div
        style={{
          background: `linear-gradient(135deg, ${ACCENT} 0%, #12294d 100%)`,
          borderRadius: 16,
          padding: "28px 32px",
          marginBottom: 16,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Brethren International Resource Staffing Inc. logo" style={{ width: 58, height: 58, objectFit: "contain", background: "#fff", borderRadius: 12, padding: 4 }} />
          <div>
            <div style={{ fontSize: 20, fontWeight: 700, color: "#fff", lineHeight: 1.25 }}>Brethren International Resource Staffing Inc.</div>
            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.75)", marginTop: 3 }}>Recruitment &amp; deployment tracker</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button onClick={exportCsv} style={btnOnDark}>Export CSV</button>
          <Link href="/analytics" style={{ ...btnOnDark, textDecoration: "none", display: "inline-block" }}>View analytics</Link>
          <button onClick={recheckMatches} disabled={rematching} style={{ ...btnOnDark, opacity: rematching ? 0.6 : 1, cursor: rematching ? "default" : "pointer" }}>
            {rematching ? "Checking…" : "Re-check matches"}
          </button>
          <button onClick={() => setShowUpload(true)} style={btnOnDarkSolid}>+ Add candidate</button>
          <button onClick={() => setShowNewJob(true)} style={btnOnDarkSolid}>+ New job type</button>
          <button onClick={() => supabase.auth.signOut()} style={btnOnDark}>Log out</button>
        </div>
      </div>
      {rematchNote && (
        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.85)", marginTop: -14, marginBottom: 20 }}>{rematchNote}</div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 24 }}>
        {[
          { label: "Job types", value: jobs.length },
          { label: "Total applicants", value: candidates.length },
          { label: "Active in pipeline", value: activeCount },
          { label: "Deployed", value: deployedCount },
        ].map((stat) => (
          <div key={stat.label} style={{ ...card, flex: "1 1 150px", padding: "14px 18px" }}>
            <div style={{ fontSize: 11, color: "#868c98", fontWeight: 600 }}>{stat.label}</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4, color: ACCENT }}>{stat.value}</div>
          </div>
        ))}
      </div>

      {jobs.length === 0 && (
        <div style={{ ...card, textAlign: "center", padding: "40px 24px" }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>🗂️</div>
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>No job types yet</div>
          <p style={{ color: "#868c98", margin: "0 0 16px", fontSize: 13 }}>Create your first role to start tracking applicants against it.</p>
          <button onClick={() => setShowNewJob(true)} style={{ background: ACCENT, color: "#fff", border: "none", borderRadius: 8, padding: "10px 18px", fontWeight: 600, cursor: "pointer" }}>
            + New job type
          </button>
        </div>
      )}

      {(() => {
        const pending = candidates.filter((c) => !c.job_id);
        if (pending.length === 0) return null;
        return (
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderRadius: 10, background: "#fff6e0", marginBottom: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: "#9a6b00" }}>Pending — no job match yet</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#9a6b00" }}>{pending.length} candidate{pending.length === 1 ? "" : "s"}</span>
            </div>
            <div style={{ ...card, padding: 0, overflow: "hidden" }}>
              {pending.map((c) => (
                <div key={c.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", padding: "14px 18px", gap: 14, borderBottom: "1px solid #f1f2f4" }}>
                  <button onClick={() => setSelectedId(c.id)} style={{ all: "unset", flex: "1 1 220px", minWidth: 0, cursor: "pointer" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{c.full_name}</div>
                      {c.suggested_job_id && (
                        <span style={{ fontSize: 11, fontWeight: 600, color: "#9a6b00", background: "#fff6e0", padding: "3px 9px", borderRadius: 10, whiteSpace: "nowrap" }}>
                          💡 Better fit found — click to review
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: "#868c98" }}>{c.email ?? "no email"} · {c.country ?? "no country set"}</div>
                    {c.ai_summary && <div style={{ fontSize: 12, color: "#9a6b00", marginTop: 2 }}>{c.ai_summary}</div>}
                  </button>
                  <select
                    defaultValue=""
                    onChange={async (e) => {
                      if (!e.target.value) return;
                      await supabase.from("candidates").update({ job_id: e.target.value }).eq("id", c.id);
                      load();
                    }}
                    style={{ ...input, width: "auto", fontSize: 12, padding: "7px 10px" }}
                  >
                    <option value="">Assign to job…</option>
                    {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
                  </select>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {jobs.map((job) => {
        let matched = candidates.filter((c) => c.job_id === job.id);
        matched = [...matched].sort((a, b) =>
          sortBy === "country"
            ? (a.country ?? "").localeCompare(b.country ?? "") || (b.fit_score ?? 0) - (a.fit_score ?? 0)
            : (b.fit_score ?? 0) - (a.fit_score ?? 0)
        );
        const s = STATUS_STYLE[job.status] ?? STATUS_STYLE.OPEN;

        return (
          <div key={job.id} style={{ marginBottom: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderRadius: 10, background: "#f1f2f4", marginBottom: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{job.title}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: s.color, background: s.bg, padding: "2px 8px", borderRadius: 10 }}>{job.status}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#868c98" }}>{matched.length} matched</span>
              <button onClick={() => setEditingJob(job)} style={{ fontSize: 12, fontWeight: 600, color: ACCENT, background: "transparent", border: "none", cursor: "pointer", padding: "2px 4px" }}>
                Edit
              </button>
              <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
                <button onClick={() => setSortBy("fitScore")} style={sortBtn(sortBy === "fitScore")}>Sort: Fit score</button>
                <button onClick={() => setSortBy("country")} style={sortBtn(sortBy === "country")}>Sort: Country</button>
              </div>
            </div>
            {matched.length === 0 ? (
              <div style={{ ...card, padding: "22px 18px", textAlign: "center" }}>
                <div style={{ fontSize: 13, color: "#a1a6b0", marginBottom: 10 }}>No candidates yet for this role.</div>
                <button onClick={() => setShowUploadForJob(job.id)} style={{ fontSize: 12, fontWeight: 600, color: ACCENT, background: ACCENT_BG, border: "none", borderRadius: 7, padding: "7px 14px", cursor: "pointer" }}>
                  + Add candidate for {job.title}
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {(() => {
                  const buckets = groupByScoreBand(matched);
                  return SCORE_BAND_ORDER.filter((key) => buckets[key].length > 0).map((key) => {
                    const list = buckets[key];
                    const meta = SCORE_BAND_META[key];
                    const bandId = `${job.id}:${key}`;
                    const isCollapsed = collapsedBands.has(bandId);
                    return (
                      <div key={key} style={{ ...card, padding: 0, overflow: "hidden" }}>
                        <button
                          onClick={() => toggleBand(bandId)}
                          style={{ all: "unset", display: "flex", alignItems: "center", gap: 10, width: "100%", boxSizing: "border-box", padding: "10px 18px", cursor: "pointer" }}
                        >
                          <span style={{ fontSize: 12, fontWeight: 700, color: meta.color, background: meta.bg, padding: "3px 10px", borderRadius: 10 }}>{meta.label}</span>
                          <span style={{ fontSize: 12, fontWeight: 600, color: "#868c98" }}>{list.length} candidate{list.length === 1 ? "" : "s"}</span>
                          <span style={{ marginLeft: "auto", fontSize: 12, color: "#a1a6b0" }}>{isCollapsed ? "▸ show" : "▾ hide"}</span>
                        </button>
                        {!isCollapsed && (
                          <div style={{ borderTop: "1px solid #f1f2f4" }}>
                            {list.map((c) => renderCandidateRow(c))}
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            )}
          </div>
        );
      })}

      {selectedCandidate && (
        <CandidateModal
          candidate={selectedCandidate}
          job={selectedJob}
          jobs={jobs}
          progress={progressMap[selectedCandidate.id] ?? {}}
          onClose={() => setSelectedId(null)}
          onChanged={load}
        />
      )}

      {showNewJob && <NewJobDialog onClose={() => setShowNewJob(false)} onCreated={load} />}
      {editingJob && <EditJobDialog job={editingJob} onClose={() => setEditingJob(null)} onSaved={load} />}
      {showUpload && <AddCandidateDialog jobs={jobs} onClose={() => setShowUpload(false)} onAdded={load} />}
      {showUploadForJob && (
        <AddCandidateDialog jobs={jobs} initialJobId={showUploadForJob} onClose={() => setShowUploadForJob(null)} onAdded={load} />
      )}
    </main>
  );
}

const btnOutline: CSSProperties = { fontSize: 14, fontWeight: 600, border: "1px solid #d9deea", borderRadius: 8, padding: "10px 16px", background: "#fff", cursor: "pointer", color: ACCENT };
const btnOnDark: CSSProperties = { fontSize: 13, fontWeight: 600, border: "1px solid rgba(255,255,255,0.35)", borderRadius: 8, padding: "9px 14px", background: "rgba(255,255,255,0.1)", cursor: "pointer", color: "#fff" };
const btnOnDarkSolid: CSSProperties = { fontSize: 13, fontWeight: 600, border: "none", borderRadius: 8, padding: "9px 14px", background: "#fff", cursor: "pointer", color: ACCENT };
const card: CSSProperties = { background: "#fff", border: "1px solid #e1e5ee", borderRadius: 12, boxShadow: "0 1px 2px rgba(16,24,40,0.04)", padding: 24 };
function sortBtn(active: boolean): CSSProperties {
  return { fontSize: 11, fontWeight: 600, padding: "4px 10px", borderRadius: 7, border: "1px solid #d9deea", cursor: "pointer", background: active ? ACCENT : "#fff", color: active ? "#fff" : "#51565e" };
}

function NewJobDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [skills, setSkills] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    if (!title.trim()) {
      setError("Job title is required.");
      return;
    }
    const { data: newJob, error: err } = await supabase
      .from("jobs")
      .insert({ title: title.trim(), description: description.trim() || null, required_skills: skills.trim() || null, status: "OPEN" })
      .select()
      .single();
    if (err) {
      setError(err.message);
      return;
    }
    onCreated();
    onClose();
    // Fire-and-forget: check pending/weak-fit candidates for a better fit against
    // this new job. Never blocks the dialog from closing, and never auto-moves
    // anyone — results show up as a review-and-approve suggestion if found.
    // Re-runs onCreated() (the dashboard's load()) once it's done so any new
    // suggestions show up without the user having to refresh.
    if (newJob?.id) {
      authHeader().then((auth) => {
        fetch("/api/rematch", { method: "POST", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify({ jobId: newJob.id }) })
          .then(() => onCreated())
          .catch(() => {});
      });
    }
  }

  return (
    <Overlay onClose={onClose}>
      <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 16 }}>New job type</div>
      <Field label="Job title"><input value={title} onChange={(e) => setTitle(e.target.value)} style={input} placeholder="Senior Backend Engineer" /></Field>
      <Field label="Description"><textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} style={{ ...input, resize: "vertical" }} /></Field>
      <Field label="Required skills (comma-separated)"><input value={skills} onChange={(e) => setSkills(e.target.value)} style={input} /></Field>
      {error && <div style={{ fontSize: 13, color: "#b3261e", marginBottom: 8 }}>{error}</div>}
      <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
        <button onClick={submit} style={{ background: ACCENT, color: "#fff", border: "none", borderRadius: 8, padding: "10px 18px", fontWeight: 600, cursor: "pointer" }}>Add job type</button>
        <button onClick={onClose} style={{ background: "transparent", color: "#51565e", border: "none", borderRadius: 8, padding: "10px 18px", fontWeight: 600, cursor: "pointer" }}>Cancel</button>
      </div>
    </Overlay>
  );
}

function EditJobDialog({
  job,
  onClose,
  onSaved,
}: {
  job: Job;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(job.title);
  const [description, setDescription] = useState(job.description ?? "");
  const [skills, setSkills] = useState(job.required_skills ?? "");
  const [status, setStatus] = useState(job.status);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!title.trim()) {
      setError("Job title is required.");
      return;
    }
    setBusy(true);
    const { error: err } = await supabase
      .from("jobs")
      .update({
        title: title.trim(),
        description: description.trim() || null,
        required_skills: skills.trim() || null,
        status,
      })
      .eq("id", job.id);
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <Overlay onClose={onClose}>
      <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Edit job type</div>
      <div style={{ fontSize: 12, color: "#868c98", marginBottom: 16 }}>
        This only updates the job&apos;s own details — it doesn&apos;t re-check already-matched candidates against the new wording. Use &quot;Re-check matches&quot; afterward if you want that.
      </div>
      <Field label="Job title"><input value={title} onChange={(e) => setTitle(e.target.value)} style={input} /></Field>
      <Field label="Description"><textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} style={{ ...input, resize: "vertical" }} /></Field>
      <Field label="Required skills (comma-separated)"><input value={skills} onChange={(e) => setSkills(e.target.value)} style={input} /></Field>
      <Field label="Status">
        <select value={status} onChange={(e) => setStatus(e.target.value as Job["status"])} style={input}>
          <option value="OPEN">OPEN</option>
          <option value="PAUSED">PAUSED</option>
          <option value="CLOSED">CLOSED</option>
        </select>
      </Field>
      {error && <div style={{ fontSize: 13, color: "#b3261e", marginBottom: 8 }}>{error}</div>}
      <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
        <button disabled={busy} onClick={submit} style={{ background: ACCENT, color: "#fff", border: "none", borderRadius: 8, padding: "10px 18px", fontWeight: 600, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>
          {busy ? "Saving…" : "Save changes"}
        </button>
        <button onClick={onClose} style={{ background: "transparent", color: "#51565e", border: "none", borderRadius: 8, padding: "10px 18px", fontWeight: 600, cursor: "pointer" }}>Cancel</button>
      </div>
    </Overlay>
  );
}

function AddCandidateDialog({
  jobs,
  initialJobId,
  onClose,
  onAdded,
}: {
  jobs: Job[];
  initialJobId?: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [jobId, setJobId] = useState(initialJobId ?? "");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseNote, setParseNote] = useState("");
  const [matchConfidence, setMatchConfidence] = useState<"high" | "medium" | "low" | null>(null);
  const [aiFields, setAiFields] = useState<{
    fit_score: number | null;
    recommendation: string | null;
    ai_summary: string | null;
    strengths: string[];
    gaps: string[];
    resume_text: string | null;
    no_resume_detected: boolean;
  } | null>(null);

  function fileToBase64(f: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result.split(",")[1] ?? "");
      };
      reader.onerror = reject;
      reader.readAsDataURL(f);
    });
  }

  async function handleFileChange(f: File | null) {
    setFile(f);
    setAiFields(null);
    setParseNote("");
    setMatchConfidence(null);
    if (!f) return;

    setParsing(true);
    try {
      const fileBase64 = await fileToBase64(f);
      const res = await fetch("/api/parse-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify({
          fileBase64,
          mediaType: f.type || "application/pdf",
          jobs: jobs.map((j) => ({ id: j.id, title: j.title, description: j.description, required_skills: j.required_skills })),
        }),
      });
      const data = await res.json();
      if (data._placeholder) {
        setParseNote(data.ai_summary ?? "AI parsing unavailable — fill in the details manually.");
      } else if (data.no_resume_detected) {
        setAiFields({
          fit_score: null,
          recommendation: null,
          ai_summary: data.ai_summary ?? null,
          strengths: [],
          gaps: [],
          resume_text: null,
          no_resume_detected: true,
        });
        setMatchConfidence(null);
        setJobId("");
        setParseNote("No resume/CV content found in this file (looks like a cover letter, certificate, or other document) — please re-upload the actual resume.");
      } else {
        if (data.full_name) setFullName(data.full_name);
        if (data.email) setEmail(data.email);
        if (data.phone) setPhone(data.phone);
        if (data.country) setCountry(data.country);
        setAiFields({
          fit_score: data.fit_score ?? null,
          recommendation: data.recommendation ?? null,
          ai_summary: data.ai_summary ?? null,
          strengths: data.strengths ?? [],
          gaps: data.gaps ?? [],
          resume_text: data.resume_text ?? null,
          no_resume_detected: false,
        });
        setMatchConfidence(data.match_confidence ?? null);
        if (data.matched_job_id) {
          setJobId(data.matched_job_id);
          const matchedJob = jobs.find((j) => j.id === data.matched_job_id);
          setParseNote(`AI matched this to "${matchedJob?.title ?? "a job"}" — review before saving.`);
        } else {
          setJobId("");
          setParseNote("AI couldn't find a confident match among your open jobs — left pending. You can assign a job manually, or leave it pending until a matching role is created.");
        }
      }
    } catch {
      setParseNote("AI parsing failed — fill in the details manually.");
    } finally {
      setParsing(false);
    }
  }

  async function submit() {
    if (!fullName.trim()) {
      setError("Candidate name is required.");
      return;
    }
    setBusy(true);

    // The uploaded file itself is only ever used in-memory to call the AI
    // parser above — it is never persisted to storage. What we keep is the
    // AI's extracted text and findings; staff keep the original file
    // themselves (their own Drive/Dropbox/etc.) and can paste a link to it
    // later from the candidate's detail view.
    const { error: insertErr } = await supabase.from("candidates").insert({
      full_name: fullName.trim(),
      email: email.trim() || null,
      phone: phone.trim() || null,
      country: country.trim() || null,
      job_id: jobId || null,
      resume_text: aiFields?.resume_text ?? null,
      no_resume_detected: aiFields?.no_resume_detected ?? false,
      stage: "resume_collected",
      fit_score: aiFields?.fit_score ?? null,
      recommendation: aiFields?.recommendation ?? null,
      ai_summary: aiFields?.ai_summary ?? null,
      strengths: aiFields?.strengths ?? [],
      gaps: aiFields?.gaps ?? [],
    });
    setBusy(false);
    if (insertErr) {
      setError(insertErr.message);
      return;
    }
    onAdded();
    onClose();
  }

  return (
    <Overlay onClose={onClose}>
      <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Add candidate</div>
      <div style={{ fontSize: 12, color: "#868c98", marginBottom: 16 }}>
        Attach a resume (PDF or image) and AI will match it to the best-fitting open job and auto-fill the fields below — review before saving. DOCX files need manual entry for now.
        The file itself is only used to extract this information — it isn&apos;t stored afterward. Keep the original on your own drive and paste a link to it from the candidate&apos;s detail view, if needed.
      </div>
      <Field label="Resume file">
        <input type="file" accept=".pdf,.docx,.jpg,.jpeg,.png" onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)} />
      </Field>
      {parsing && <div style={{ fontSize: 12, color: ACCENT, marginBottom: 12 }}>Parsing resume with AI…</div>}
      {!parsing && parseNote && (
        <div style={{ fontSize: 12, color: aiFields?.fit_score != null ? "#2f6b39" : "#9a6b00", marginBottom: 12 }}>{parseNote}</div>
      )}
      {aiFields?.fit_score != null && (
        <div style={{ fontSize: 12, color: "#868c98", marginBottom: 12 }}>
          AI fit score: <strong style={{ color: ACCENT }}>{aiFields.fit_score}</strong>
          {matchConfidence ? ` (${matchConfidence} confidence)` : ""}
          {aiFields.recommendation ? ` — ${aiFields.recommendation}` : ""}
        </div>
      )}
      <Field label="Which job is this for?">
        <select value={jobId} onChange={(e) => setJobId(e.target.value)} style={input}>
          <option value="">Pending — no job assigned yet</option>
          {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
        </select>
      </Field>
      <Field label="Full name"><input value={fullName} onChange={(e) => setFullName(e.target.value)} style={input} /></Field>
      <Field label="Email"><input value={email} onChange={(e) => setEmail(e.target.value)} style={input} /></Field>
      <Field label="Phone"><input value={phone} onChange={(e) => setPhone(e.target.value)} style={input} placeholder="Leave blank if unknown" /></Field>
      <Field label="Country (deployment)"><input value={country} onChange={(e) => setCountry(e.target.value)} style={input} placeholder="Leave blank if unknown" /></Field>
      {error && <div style={{ fontSize: 13, color: "#b3261e", marginBottom: 8 }}>{error}</div>}
      <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
        <button disabled={busy || parsing} onClick={submit} style={{ background: ACCENT, color: "#fff", border: "none", borderRadius: 8, padding: "10px 18px", fontWeight: 600, cursor: "pointer", opacity: busy || parsing ? 0.6 : 1 }}>
          {busy ? "Saving…" : "Add candidate"}
        </button>
        <button onClick={onClose} style={{ background: "transparent", color: "#51565e", border: "none", borderRadius: 8, padding: "10px 18px", fontWeight: 600, cursor: "pointer" }}>Cancel</button>
      </div>
    </Overlay>
  );
}

function Overlay({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <>
      <button aria-label="Close" onClick={onClose} style={{ all: "unset", position: "fixed", inset: 0, background: "rgba(26,29,41,0.55)", zIndex: 40 }} />
      <div style={{ position: "fixed", top: "10%", left: "50%", transform: "translateX(-50%)", width: "min(520px,92vw)", background: "#fff", borderRadius: 16, boxShadow: "0 24px 64px rgba(16,24,40,0.28)", zIndex: 41, padding: 24 }}>
        {children}
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}

const input: CSSProperties = { width: "100%", padding: "9px 12px", border: "1px solid #d7d9de", borderRadius: 8, fontSize: 14, boxSizing: "border-box" };
