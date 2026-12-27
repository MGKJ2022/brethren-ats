"use client";

import { useEffect, useState, useCallback } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { ACCENT, ACCENT_BG, GREEN, GREEN_BG, STAGES, STAGE_LABEL, tierOf, BADGE_TIER, stageMeta } from "@/lib/constants";
import type { Job, Candidate, StageProgress } from "@/lib/types";
import AuthGate from "@/components/AuthGate";

type Drill = { type: "stage" | "job" | "tier" | "batch" | "active" | "country"; key: string | null };

const card: CSSProperties = { background: "#fff", border: "1px solid #e1e5ee", borderRadius: 12, boxShadow: "0 1px 2px rgba(16,24,40,0.04)" };

export default function AnalyticsPage() {
  return (
    <AuthGate>
      <AnalyticsPageInner />
    </AuthGate>
  );
}

function AnalyticsPageInner() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, Record<string, StageProgress>>>({});
  const [loading, setLoading] = useState(true);
  const [drill, setDrill] = useState<Drill | null>(null);

  const load = useCallback(async () => {
    const [{ data: jobsData }, { data: candData }, { data: progData }] = await Promise.all([
      supabase.from("jobs").select("*"),
      supabase.from("candidates").select("*"),
      supabase.from("candidate_stage_progress").select("*"),
    ]);
    setJobs(jobsData ?? []);
    setCandidates(candData ?? []);
    const grouped: Record<string, Record<string, StageProgress>> = {};
    (progData ?? []).forEach((p: StageProgress) => {
      grouped[p.candidate_id] = grouped[p.candidate_id] || {};
      grouped[p.candidate_id][p.stage] = p;
    });
    setProgressMap(grouped);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <main style={{ padding: 40 }}><p style={{ color: "#868c98" }}>Loading…</p></main>;

  const total = candidates.length;
  const deployedCount = candidates.filter((c) => c.stage === "deployment").length;
  const notProceedCount = candidates.filter((c) => c.stage === "did_not_proceed").length;
  const activeCount = total - deployedCount - notProceedCount;
  const scored = candidates.filter((c) => c.fit_score !== null);
  const avgFit = scored.length ? Math.round(scored.reduce((sum, c) => sum + (c.fit_score ?? 0), 0) / scored.length) : null;
  const strongCount = candidates.filter((c) => (c.fit_score ?? 0) >= 80).length;

  function orientationDateFor(c: Candidate) {
    return progressMap[c.id]?.["orientation"]?.stage_date ?? null;
  }

  function matchesDrill(c: Candidate, d: Drill) {
    if (d.type === "stage") return c.stage === d.key;
    if (d.type === "job") return c.job_id === d.key;
    if (d.type === "tier") return tierOf(c.fit_score) === d.key;
    if (d.type === "batch") return (orientationDateFor(c) ?? "__unscheduled__") === d.key;
    if (d.type === "active") return c.stage !== "deployment" && c.stage !== "did_not_proceed";
    if (d.type === "country") return c.country === d.key || c.country_option_2 === d.key;
    return false;
  }

  function drillLabel(d: Drill) {
    if (d.type === "stage") return `${STAGE_LABEL[d.key ?? ""] ?? d.key} — applicants`;
    if (d.type === "job") return `${jobs.find((j) => j.id === d.key)?.title ?? "Job"} — applicants`;
    if (d.type === "tier") {
      const map: Record<string, string> = { high: "Strong matches (80-100)", mid: "Possible fits (60-79)", low: "Weak matches (40-59)", poor: "Not recommended / unscored" };
      return map[d.key ?? ""] ?? d.key;
    }
    if (d.type === "batch") return d.key === "__unscheduled__" ? "Not yet scheduled — applicants" : `Orientation batch — ${d.key}`;
    if (d.type === "active") return "Active in pipeline";
    if (d.type === "country") return `${d.key} — applicants (either country option)`;
    return "";
  }

  const drillItems = drill ? candidates.filter((c) => matchesDrill(c, drill)).sort((a, b) => (b.fit_score ?? 0) - (a.fit_score ?? 0)) : [];

  const kpis: { label: string; value: string; onClick?: () => void }[] = [
    { label: "Total applicants", value: String(total), onClick: () => setDrill(null) },
    { label: "Avg. fit score", value: avgFit !== null ? String(avgFit) : "— (no AI scoring yet)" },
    { label: "Strong matches", value: String(strongCount), onClick: () => setDrill({ type: "tier", key: "high" }) },
    { label: "Active in pipeline", value: String(activeCount), onClick: () => setDrill({ type: "active", key: null }) },
    { label: "Deployed", value: String(deployedCount), onClick: () => setDrill({ type: "stage", key: "deployment" }) },
    { label: "Did not proceed", value: String(notProceedCount), onClick: () => setDrill({ type: "stage", key: "did_not_proceed" }) },
  ];

  const stageRows = [...STAGES.map((s) => ({ key: s.key, label: s.label })), { key: "did_not_proceed", label: "Did Not Proceed" }];
  const stageMax = Math.max(1, ...stageRows.map((s) => candidates.filter((c) => c.stage === s.key).length));

  const tierDefs = [
    { key: "high", label: "Strong (80-100)" },
    { key: "mid", label: "Possible (60-79)" },
    { key: "low", label: "Weak (40-59)" },
    { key: "poor", label: "Not recommended / unscored" },
  ];
  const tierMax = Math.max(1, ...tierDefs.map((t) => candidates.filter((c) => tierOf(c.fit_score) === t.key).length));

  const batches: Record<string, Candidate[]> = {};
  candidates.forEach((c) => {
    const k = orientationDateFor(c) ?? "__unscheduled__";
    batches[k] = batches[k] || [];
    batches[k].push(c);
  });
  const batchKeys = Object.keys(batches).filter((k) => k !== "__unscheduled__").sort();
  if (batches["__unscheduled__"]) batchKeys.push("__unscheduled__");

  const countrySet = new Set<string>();
  candidates.forEach((c) => {
    if (c.country) countrySet.add(c.country);
    if (c.country_option_2) countrySet.add(c.country_option_2);
  });
  const countryList = Array.from(countrySet).sort();
  const countryCounts = countryList.map((name) => ({
    name,
    count: candidates.filter((c) => c.country === name || c.country_option_2 === name).length,
  }));
  const countryMax = Math.max(1, ...countryCounts.map((c) => c.count));

  return (
    <main style={{ maxWidth: 1040, margin: "0 auto", padding: "48px 32px 80px" }}>
      <Link href="/" style={{ fontSize: 13, color: "#868c98", textDecoration: "none" }}>← Back to dashboard</Link>
      <div style={{ marginTop: 8, marginBottom: 28 }}>
        <div style={{ fontSize: 22, fontWeight: 700 }}>Applicant Analytics</div>
        <div style={{ fontSize: 14, color: "#868c98", marginTop: 4 }}>
          How hiring and deployment are tracking across every open role. Click any tile, bar, or batch to see who&apos;s behind the number.
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginBottom: 28 }}>
        {kpis.map((k) => {
          const inner = (
            <>
              <div style={{ fontSize: 11, color: "#868c98", fontWeight: 600 }}>{k.label}</div>
              <div style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>{k.value}</div>
            </>
          );
          return k.onClick ? (
            <button key={k.label} onClick={k.onClick} style={{ all: "unset", cursor: "pointer", flex: "1 1 150px", padding: "16px 18px", display: "block", ...card }}>
              {inner}
            </button>
          ) : (
            <div key={k.label} style={{ flex: "1 1 150px", padding: "16px 18px", ...card }}>{inner}</div>
          );
        })}
      </div>

      {drill && (
        <div style={{ ...card, padding: 0, marginBottom: 24, border: `1.5px solid ${ACCENT}`, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "16px 18px", background: ACCENT_BG }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>
              {drillLabel(drill)} <span style={{ fontWeight: 500, color: "#868c98" }}>({drillItems.length})</span>
            </div>
            <button onClick={() => setDrill(null)} style={{ fontSize: 12, fontWeight: 600, color: "#51565e", background: "#fff", border: "1px solid #d9deea", borderRadius: 7, padding: "6px 12px", cursor: "pointer" }}>
              Clear filter ✕
            </button>
          </div>
          {drillItems.length === 0 && <div style={{ fontSize: 13, color: "#a1a6b0", padding: "16px 18px" }}>No applicants match this filter yet.</div>}
          {drillItems.map((c) => {
            const job = jobs.find((j) => j.id === c.job_id);
            const badge = BADGE_TIER[tierOf(c.fit_score)];
            const sm = stageMeta(c.stage);
            return (
              <div key={c.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", padding: "14px 18px", gap: 14, borderBottom: "1px solid #f1f2f4" }}>
                <span style={{ flex: "0 0 44px", display: "inline-flex", alignItems: "center", justifyContent: "center", height: 30, width: 44, borderRadius: 15, fontWeight: 700, fontSize: 13, background: badge.bg, color: badge.color }}>
                  {c.fit_score ?? "—"}
                </span>
                <span style={{ flex: "1 1 200px", minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{c.full_name}</div>
                  <div style={{ fontSize: 12, color: "#868c98" }}>
                    {job?.title ?? "Unmatched"} · {c.country ?? "no country set"}{c.country_option_2 ? ` / ${c.country_option_2}` : ""}
                  </div>
                </span>
                <span style={{ fontSize: 11, fontWeight: 600, color: sm.color, background: sm.bg, padding: "3px 9px", borderRadius: 10 }}>
                  {STAGE_LABEL[c.stage] ?? c.stage}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, marginBottom: 24 }}>
        <div style={{ ...card, flex: "1 1 320px", padding: 22 }}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 16 }}>Applicants by job</div>
          {jobs.map((j) => {
            const count = candidates.filter((c) => c.job_id === j.id).length;
            const pct = Math.round((count / Math.max(1, total)) * 100) + "%";
            return (
              <button key={j.id} onClick={() => setDrill({ type: "job", key: j.id })} style={{ all: "unset", display: "block", width: "100%", cursor: "pointer", marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}><span>{j.title}</span><span style={{ fontWeight: 600 }}>{count}</span></div>
                <div style={{ height: 8, background: "#f1f2f4", borderRadius: 4, overflow: "hidden" }}><div style={{ height: "100%", borderRadius: 4, background: ACCENT, width: pct }} /></div>
              </button>
            );
          })}
          {jobs.length === 0 && <div style={{ fontSize: 13, color: "#a1a6b0" }}>No job types yet.</div>}
        </div>

        <div style={{ ...card, flex: "1 1 320px", padding: 22 }}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 16 }}>Fit score distribution</div>
          {tierDefs.map((t) => {
            const count = candidates.filter((c) => tierOf(c.fit_score) === t.key).length;
            const pct = Math.round((count / tierMax) * 100) + "%";
            const badge = BADGE_TIER[t.key];
            return (
              <button key={t.key} onClick={() => setDrill({ type: "tier", key: t.key })} style={{ all: "unset", display: "block", width: "100%", cursor: "pointer", marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}><span>{t.label}</span><span style={{ fontWeight: 600 }}>{count}</span></div>
                <div style={{ height: 8, background: "#f1f2f4", borderRadius: 4, overflow: "hidden" }}><div style={{ height: "100%", borderRadius: 4, background: badge.color, width: pct }} /></div>
              </button>
            );
          })}
          <div style={{ fontSize: 11, color: "#a1a6b0", marginTop: 4 }}>
            Scores are blank until a human fills them in or the Claude API is connected — unscored candidates count under &quot;Not recommended / unscored&quot; for now.
          </div>
        </div>
      </div>

      <div style={{ ...card, padding: 22, marginBottom: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Pipeline by stage</div>
        <div style={{ fontSize: 12, color: "#868c98", marginBottom: 16 }}>Where every applicant currently sits in the full deployment process.</div>
        {stageRows.map((s) => {
          const count = candidates.filter((c) => c.stage === s.key).length;
          const pct = Math.round((count / stageMax) * 100) + "%";
          const sm = stageMeta(s.key);
          return (
            <button key={s.key} onClick={() => setDrill({ type: "stage", key: s.key })} style={{ all: "unset", display: "block", width: "100%", cursor: "pointer", marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}><span>{s.label}</span><span style={{ fontWeight: 600 }}>{count}</span></div>
              <div style={{ height: 8, background: "#f1f2f4", borderRadius: 4, overflow: "hidden" }}><div style={{ height: "100%", borderRadius: 4, background: sm.color, width: pct }} /></div>
            </button>
          );
        })}
      </div>

      <div style={{ ...card, padding: 22, marginBottom: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Applicants by country of deployment</div>
        <div style={{ fontSize: 12, color: "#868c98", marginBottom: 16 }}>
          Counts anyone with this country set as either Option 1 or Option 2.
        </div>
        {countryCounts.length === 0 && <div style={{ fontSize: 13, color: "#a1a6b0" }}>No countries set on any candidate yet.</div>}
        {countryCounts.map((c) => {
          const pct = Math.round((c.count / countryMax) * 100) + "%";
          return (
            <button key={c.name} onClick={() => setDrill({ type: "country", key: c.name })} style={{ all: "unset", display: "block", width: "100%", cursor: "pointer", marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}><span>{c.name}</span><span style={{ fontWeight: 600 }}>{c.count}</span></div>
              <div style={{ height: 8, background: "#f1f2f4", borderRadius: 4, overflow: "hidden" }}><div style={{ height: "100%", borderRadius: 4, background: ACCENT, width: pct }} /></div>
            </button>
          );
        })}
      </div>

      <div style={{ ...card, padding: 22 }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Orientation batches</div>
        <div style={{ fontSize: 12, color: "#868c98", marginBottom: 12 }}>
          Grouped by the date entered for each candidate&apos;s Orientation stage. Who&apos;s confirmed vs. still pending, per batch.
        </div>
        {batchKeys.length === 0 && <div style={{ fontSize: 13, color: "#a1a6b0" }}>No candidates have reached orientation yet.</div>}
        {batchKeys.map((k) => {
          const group = batches[k];
          const confirmedCount = group.filter((c) => c.confirmed).length;
          const pendingCount = group.length - confirmedCount;
          const label = k === "__unscheduled__" ? "Not yet scheduled" : `Batch — ${k}`;
          return (
            <button key={k} onClick={() => setDrill({ type: "batch", key: k })} style={{ all: "unset", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 0", borderBottom: "1px solid #f1f2f4", flexWrap: "wrap", width: "100%", cursor: "pointer", textAlign: "left" }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: "#51565e", background: "#f1f2f4", padding: "3px 9px", borderRadius: 10 }}>{group.length} total</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: GREEN, background: GREEN_BG, padding: "3px 9px", borderRadius: 10 }}>{confirmedCount} confirmed</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: "#9a6b00", background: "#fff6e0", padding: "3px 9px", borderRadius: 10 }}>{pendingCount} pending</span>
              </div>
            </button>
          );
        })}
      </div>
    </main>
  );
}
