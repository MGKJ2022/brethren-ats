"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { ACCENT, GREEN, STAGES, STAGE_LABEL, ORIENTATION_IDX, COUNTRIES, stageMeta, tierOf, BADGE_TIER } from "@/lib/constants";
import type { Candidate, Job, StageProgress } from "@/lib/types";

export default function CandidateModal({
  candidate,
  job,
  jobs,
  progress,
  onClose,
  onChanged,
}: {
  candidate: Candidate;
  job: Job | undefined;
  jobs: Job[];
  progress: Record<string, StageProgress>;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [emailInput, setEmailInput] = useState(candidate.email ?? "");
  const [phoneInput, setPhoneInput] = useState(candidate.phone ?? "");
  const [countryInput, setCountryInput] = useState(candidate.country ?? "");
  const [countryError, setCountryError] = useState("");
  const [country2Input, setCountry2Input] = useState(candidate.country_option_2 ?? "");
  const [country2Error, setCountry2Error] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [showResumeText, setShowResumeText] = useState(false);
  const [resumeLinkInput, setResumeLinkInput] = useState(candidate.resume_link ?? "");

  async function deleteCandidate() {
    const ok = window.confirm(
      `Delete ${candidate.full_name}? This permanently removes their record and stage history. This can't be undone.`
    );
    if (!ok) return;

    setDeleting(true);
    setDeleteError("");

    if (candidate.resume_file_path) {
      // Legacy candidates added before this app stopped storing files — best-effort
      // cleanup; if it fails (e.g. file already gone) we still proceed to delete the record.
      await supabase.storage.from("resumes").remove([candidate.resume_file_path]);
    }

    const { error } = await supabase.from("candidates").delete().eq("id", candidate.id);
    setDeleting(false);
    if (error) {
      setDeleteError(error.message);
      return;
    }
    onChanged();
    onClose();
  }

  const badge = BADGE_TIER[tierOf(candidate.fit_score)];
  const sm = stageMeta(candidate.stage);
  const didNotProceed = candidate.stage === "did_not_proceed";
  const orientationIdx = STAGES.findIndex((s) => s.key === "orientation");
  const stageIdx = didNotProceed ? orientationIdx : STAGES.findIndex((s) => s.key === candidate.stage);
  const visibleStages = didNotProceed ? STAGES.slice(0, orientationIdx + 1) : STAGES;

  async function patchCandidate(fields: Partial<Candidate>) {
    await supabase.from("candidates").update(fields).eq("id", candidate.id);
    onChanged();
  }

  async function upsertProgress(stage: string, fields: { stage_date?: string | null; link?: string | null }) {
    const existing = progress[stage];
    await supabase.from("candidate_stage_progress").upsert({
      candidate_id: candidate.id,
      stage,
      stage_date: fields.stage_date !== undefined ? fields.stage_date : existing?.stage_date ?? null,
      link: fields.link !== undefined ? fields.link : existing?.link ?? null,
    });
    onChanged();
  }

  function handleCountryBlur() {
    const typed = countryInput.trim();
    if (typed === "") {
      setCountryError("");
      patchCandidate({ country: null });
      return;
    }
    const match = COUNTRIES.find((c) => c.toLowerCase() === typed.toLowerCase());
    if (match) {
      setCountryError("");
      setCountryInput(match);
      patchCandidate({ country: match });
    } else {
      setCountryError(`"${typed}" isn't a recognized country — pick one from the suggestions.`);
    }
  }

  function handleCountry2Blur() {
    const typed = country2Input.trim();
    if (typed === "") {
      setCountry2Error("");
      patchCandidate({ country_option_2: null });
      return;
    }
    const match = COUNTRIES.find((c) => c.toLowerCase() === typed.toLowerCase());
    if (match) {
      setCountry2Error("");
      setCountry2Input(match);
      patchCandidate({ country_option_2: match });
    } else {
      setCountry2Error(`"${typed}" isn't a recognized country — pick one from the suggestions.`);
    }
  }

  async function advanceFromOrientation() {
    if (candidate.confirmed && candidate.folder_created) {
      await patchCandidate({ stage: "medical" });
    }
  }
  async function markNotProceed() {
    await patchCandidate({ stage: "did_not_proceed" });
  }
  async function advanceStage() {
    const idx = STAGES.findIndex((s) => s.key === candidate.stage);
    if (idx >= 0 && idx < STAGES.length - 1) {
      await patchCandidate({ stage: STAGES[idx + 1].key });
    }
  }

  async function approveSuggestion() {
    await patchCandidate({
      job_id: candidate.suggested_job_id,
      fit_score: candidate.suggested_fit_score,
      recommendation: candidate.suggested_recommendation,
      ai_summary: candidate.suggested_ai_summary,
      strengths: candidate.suggested_strengths,
      gaps: candidate.suggested_gaps,
      suggested_job_id: null,
      suggested_fit_score: null,
      suggested_confidence: null,
      suggested_recommendation: null,
      suggested_ai_summary: null,
      suggested_strengths: [],
      suggested_gaps: [],
    });
  }

  async function dismissSuggestion() {
    await patchCandidate({
      suggested_job_id: null,
      suggested_fit_score: null,
      suggested_confidence: null,
      suggested_recommendation: null,
      suggested_ai_summary: null,
      suggested_strengths: [],
      suggested_gaps: [],
    });
  }

  return (
    <>
      <button
        aria-label="Close candidate details"
        onClick={onClose}
        style={{ all: "unset", position: "fixed", inset: 0, background: "rgba(26,29,41,0.55)", zIndex: 40, cursor: "default" }}
      />
      <div
        style={{
          position: "fixed", top: 28, left: "50%", transform: "translateX(-50%)",
          width: "min(1180px,96vw)", maxHeight: "92vh", background: "#fff", borderRadius: 16,
          boxShadow: "0 24px 64px rgba(16,24,40,0.28)", zIndex: 41, display: "flex", flexDirection: "column", overflow: "hidden",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, padding: "22px 24px", borderBottom: "1px solid #f1f2f4" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", height: 40, width: 52, borderRadius: 18, fontWeight: 700, fontSize: 15, background: badge.bg, color: badge.color }}>
              {candidate.fit_score ?? "—"}
            </span>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700 }}>{candidate.full_name}</div>
              <div style={{ fontSize: 12, color: "#868c98", marginTop: 2 }}>
                {job ? `Matched to ${job.title}` : "Pending — no job match yet"} · <span style={{ fontWeight: 600, color: sm.color }}>{STAGE_LABEL[candidate.stage] ?? candidate.stage}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
                <label style={{ fontSize: 11, color: "#a1a6b0" }}>Transfer to:</label>
                <select
                  value={candidate.job_id ?? ""}
                  onChange={(e) =>
                    patchCandidate({
                      job_id: e.target.value || null,
                      // Makes this candidate eligible for exactly one fresh AI
                      // re-check next time "Re-check matches" runs, since a manual
                      // transfer doesn't recompute their fit score/summary itself.
                      manually_assigned: true,
                      // A manual transfer settles the question either way, so any
                      // pending "better fit" suggestion no longer needs a decision.
                      suggested_job_id: null,
                      suggested_fit_score: null,
                      suggested_confidence: null,
                      suggested_recommendation: null,
                      suggested_ai_summary: null,
                      suggested_strengths: [],
                      suggested_gaps: [],
                    })
                  }
                  style={{ fontSize: 12, padding: "3px 6px", border: "1px solid #d7d9de", borderRadius: 6 }}
                >
                  <option value="">Pending — no job assigned</option>
                  {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
                </select>
              </div>
              {candidate.fit_score != null && (
                <div style={{ fontSize: 11, color: "#a1a6b0", marginTop: 4 }}>
                  Fit score and AI summary reflect the original match — manually transferring doesn&apos;t recompute them. Use &quot;Re-check matches&quot; if you want a fresh score for the new job.
                </div>
              )}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button
              onClick={deleteCandidate}
              disabled={deleting}
              style={{ fontSize: 12, fontWeight: 600, color: "#b3261e", background: "#fdeceb", border: "none", borderRadius: 7, padding: "7px 12px", cursor: deleting ? "default" : "pointer", opacity: deleting ? 0.6 : 1 }}
            >
              {deleting ? "Deleting…" : "Delete candidate"}
            </button>
            <button onClick={onClose} aria-label="Close" style={{ all: "unset", width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 8, cursor: "pointer", color: "#868c98", fontSize: 18 }}>✕</button>
          </div>
        </div>
        {deleteError && (
          <div style={{ fontSize: 12, color: "#b3261e", padding: "8px 24px", background: "#fdeceb" }}>
            Couldn&apos;t delete: {deleteError}
          </div>
        )}

        {candidate.suggested_job_id && (
          <div style={{ padding: "16px 24px", background: "#fff6e0", borderBottom: "1px solid #f1e3b8" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#9a6b00", marginBottom: 4 }}>
              💡 Better fit found: {jobs.find((j) => j.id === candidate.suggested_job_id)?.title ?? "a job"}
              {candidate.suggested_fit_score != null && ` — fit score ${candidate.suggested_fit_score}`}
              {candidate.suggested_confidence ? ` (${candidate.suggested_confidence} confidence)` : ""}
            </div>
            {candidate.suggested_recommendation && (
              <div style={{ fontSize: 13, color: "#51565e", marginBottom: 10 }}>{candidate.suggested_recommendation}</div>
            )}
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={approveSuggestion} style={{ fontSize: 12, fontWeight: 600, color: "#fff", background: ACCENT, border: "none", borderRadius: 7, padding: "7px 14px", cursor: "pointer" }}>
                Move to this job
              </button>
              <button onClick={dismissSuggestion} style={{ fontSize: 12, fontWeight: 600, color: "#51565e", background: "#ffffff", border: "1px solid #d9deea", borderRadius: 7, padding: "7px 14px", cursor: "pointer" }}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", overflowY: "auto" }}>
          <div style={{ flex: "1 1 280px", minWidth: 260, padding: "22px 24px", borderRight: "1px solid #f1f2f4" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#868c98", textTransform: "uppercase", marginBottom: 8 }}>Contact</div>

            <label style={{ fontSize: 11, color: "#868c98", display: "block", marginBottom: 4 }}>
              Email <span style={{ fontWeight: 400, color: "#a1a6b0" }}>(optional — some resumes don&apos;t include one)</span>
            </label>
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              onBlur={() => patchCandidate({ email: emailInput.trim() || null })}
              placeholder="candidate@example.com"
              style={{ fontSize: 13, padding: "6px 9px", border: "1px solid #d7d9de", borderRadius: 7, width: "100%", maxWidth: 240, marginBottom: 14, boxSizing: "border-box" }}
            />

            <label style={{ fontSize: 11, color: "#868c98", display: "block", marginBottom: 4 }}>
              Phone <span style={{ fontWeight: 400, color: "#a1a6b0" }}>(optional — some resumes don&apos;t include one)</span>
            </label>
            <input
              type="text"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              onBlur={() => patchCandidate({ phone: phoneInput.trim() || null })}
              placeholder="+63 912 345 6789"
              style={{ fontSize: 13, padding: "6px 9px", border: "1px solid #d7d9de", borderRadius: 7, width: "100%", maxWidth: 240, marginBottom: 14, boxSizing: "border-box" }}
            />

            <label style={{ fontSize: 11, color: "#868c98", display: "block", marginBottom: 4 }}>
              Country of deployment — Option 1 <span style={{ fontWeight: 400, color: "#a1a6b0" }}>(type to search, must match a real country)</span>
            </label>
            <input
              type="text"
              list="countryList"
              autoComplete="off"
              value={countryInput}
              onChange={(e) => setCountryInput(e.target.value)}
              onBlur={handleCountryBlur}
              placeholder="Start typing a country..."
              style={{ fontSize: 13, fontWeight: 600, padding: "6px 9px", border: "1px solid #d7d9de", borderRadius: 7, width: "100%", maxWidth: 240 }}
            />
            {countryError && <div style={{ fontSize: 11, color: "#b3261e", marginTop: 4 }}>{countryError}</div>}

            <label style={{ fontSize: 11, color: "#868c98", display: "block", margin: "12px 0 4px" }}>
              Country of deployment — Option 2 <span style={{ fontWeight: 400, color: "#a1a6b0" }}>(optional)</span>
            </label>
            <input
              type="text"
              list="countryList"
              autoComplete="off"
              value={country2Input}
              onChange={(e) => setCountry2Input(e.target.value)}
              onBlur={handleCountry2Blur}
              placeholder="Add a second preference, if any"
              style={{ fontSize: 13, fontWeight: 600, padding: "6px 9px", border: "1px solid #d7d9de", borderRadius: 7, width: "100%", maxWidth: 240 }}
            />
            {country2Error && <div style={{ fontSize: 11, color: "#b3261e", marginTop: 4 }}>{country2Error}</div>}

            <datalist id="countryList">
              {COUNTRIES.map((c) => <option key={c} value={c} />)}
            </datalist>

            <div style={{ fontSize: 11, fontWeight: 700, color: "#868c98", textTransform: "uppercase", margin: "18px 0 8px" }}>AI Summary</div>
            <div style={{ fontSize: 13, lineHeight: 1.55, marginBottom: 18 }}>
              {candidate.ai_summary ?? "No AI summary on record for this candidate — it was likely added before AI parsing was connected, or had no resume attached."}
            </div>

            {candidate.strengths && candidate.strengths.length > 0 && (
              <>
                <div style={{ fontSize: 11, fontWeight: 700, color: GREEN, textTransform: "uppercase", marginBottom: 6 }}>Strengths</div>
                {candidate.strengths.map((s, i) => (
                  <div key={i} style={{ fontSize: 13, marginBottom: 4 }}>• {s}</div>
                ))}
              </>
            )}

            {candidate.gaps && candidate.gaps.length > 0 && (
              <>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#b3261e", textTransform: "uppercase", margin: "16px 0 6px" }}>Gaps</div>
                {candidate.gaps.map((g, i) => (
                  <div key={i} style={{ fontSize: 13, marginBottom: 4 }}>• {g}</div>
                ))}
              </>
            )}
          </div>

          <div style={{ flex: "1 1 300px", minWidth: 280, padding: "22px 24px", borderRight: "1px solid #f1f2f4" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#868c98", textTransform: "uppercase", marginBottom: 4 }}>Application Progress</div>
            <div style={{ fontSize: 11, color: "#a1a6b0", marginBottom: 14 }}>
              Dates are entered manually. From Medical Examination onward you can also attach a link.
            </div>

            {visibleStages.map((s, i) => {
              const isDone = i < stageIdx || (didNotProceed && i <= stageIdx);
              const isCurrent = !didNotProceed && i === stageIdx;
              const circleBg = isDone ? GREEN : isCurrent ? ACCENT : "#fff";
              const circleColor = isDone || isCurrent ? "#fff" : "#a1a6b0";
              const circleBorder = isDone ? GREEN : isCurrent ? ACCENT : "#d7d9de";
              const labelColor = isDone || isCurrent ? "#1a1d29" : "#a1a6b0";
              const labelWeight = isCurrent ? 700 : isDone ? 600 : 500;
              const showLink = i >= ORIENTATION_IDX;
              const p = progress[s.key];
              const hasLine = i < visibleStages.length - 1 || didNotProceed;

              return (
                <div key={s.key} style={{ display: "flex", gap: 10 }}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: "0 0 18px" }}>
                    <span style={{ width: 18, height: 18, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700, background: circleBg, color: circleColor, border: `1.5px solid ${circleBorder}` }}>
                      {isDone ? "✓" : isCurrent ? "●" : ""}
                    </span>
                    {hasLine && <span style={{ width: 2, flex: 1, minHeight: 18, background: isDone ? GREEN : "#e5e7eb" }} />}
                  </div>
                  <div style={{ flex: 1, paddingBottom: 16, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: labelWeight, color: labelColor }}>{s.label}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                      <input
                        type="date"
                        defaultValue={p?.stage_date ?? ""}
                        onChange={(e) => upsertProgress(s.key, { stage_date: e.target.value || null })}
                        style={{ fontSize: 12, padding: "4px 7px", border: "1px solid #d7d9de", borderRadius: 6, maxWidth: 148 }}
                      />
                      {showLink && (
                        <input
                          type="text"
                          defaultValue={p?.link ?? ""}
                          placeholder="Optional link (document, confirmation)"
                          onBlur={(e) => upsertProgress(s.key, { link: e.target.value.trim() || null })}
                          style={{ fontSize: 12, padding: "4px 8px", border: "1px solid #d7d9de", borderRadius: 6, flex: "1 1 170px", minWidth: 140 }}
                        />
                      )}
                      {p?.link && (
                        <a href={p.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, fontWeight: 600, color: ACCENT }}>
                          Open ↗
                        </a>
                      )}
                    </div>

                    {isCurrent && s.key === "orientation" && (
                      <div style={{ marginTop: 8, background: "#fafbfc", border: "1px solid #e5e7eb", borderRadius: 8, padding: "10px 12px" }}>
                        <button
                          onClick={() => patchCandidate({ confirmed: !candidate.confirmed })}
                          style={{ all: "unset", display: "flex", alignItems: "center", gap: 8, width: "100%", cursor: "pointer", marginBottom: 6 }}
                        >
                          <span style={{ width: 15, height: 15, borderRadius: 4, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#fff", background: candidate.confirmed ? ACCENT : "#fff", border: `1.5px solid ${candidate.confirmed ? ACCENT : "#c7cad1"}` }}>
                            {candidate.confirmed ? "✓" : ""}
                          </span>
                          <span style={{ fontSize: 12, color: "#30343d" }}>Confirmation received</span>
                        </button>
                        <button
                          onClick={() => patchCandidate({ folder_created: !candidate.folder_created })}
                          style={{ all: "unset", display: "flex", alignItems: "center", gap: 8, width: "100%", cursor: "pointer", marginBottom: 10 }}
                        >
                          <span style={{ width: 15, height: 15, borderRadius: 4, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#fff", background: candidate.folder_created ? ACCENT : "#fff", border: `1.5px solid ${candidate.folder_created ? ACCENT : "#c7cad1"}` }}>
                            {candidate.folder_created ? "✓" : ""}
                          </span>
                          <span style={{ fontSize: 12, color: "#30343d" }}>Individual folder created</span>
                        </button>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button onClick={advanceFromOrientation} style={{ fontSize: 12, fontWeight: 600, color: "#fff", background: candidate.confirmed && candidate.folder_created ? ACCENT : "#c7cad1", border: "none", borderRadius: 7, padding: "7px 12px", cursor: "pointer" }}>
                            Advance to Medical Exam
                          </button>
                          <button onClick={markNotProceed} style={{ fontSize: 12, fontWeight: 600, color: "#b3261e", background: "#fdeceb", border: "none", borderRadius: 7, padding: "7px 12px", cursor: "pointer" }}>
                            Did not proceed
                          </button>
                        </div>
                      </div>
                    )}
                    {isCurrent && s.key !== "orientation" && s.key !== "deployment" && (
                      <button onClick={advanceStage} style={{ marginTop: 6, fontSize: 12, fontWeight: 600, color: "#fff", background: ACCENT, border: "none", borderRadius: 7, padding: "6px 12px", cursor: "pointer" }}>
                        Advance to next stage →
                      </button>
                    )}
                    {isCurrent && s.key === "deployment" && (
                      <div style={{ marginTop: 4, fontSize: 12, fontWeight: 600, color: GREEN }}>✓ Fully deployed</div>
                    )}
                  </div>
                </div>
              );
            })}
            {didNotProceed && (
              <div style={{ fontSize: 12, color: "#b3261e" }}>Process ended before Medical Examination — candidate did not confirm.</div>
            )}
          </div>

          <div style={{ flex: "1 1 320px", minWidth: 280, padding: "22px 24px", background: "#fafbfc" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#868c98", textTransform: "uppercase", marginBottom: 10 }}>Resume</div>

            {candidate.no_resume_detected && (
              <div style={{ fontSize: 12, color: "#b3261e", background: "#fdeceb", borderRadius: 8, padding: "8px 10px", marginBottom: 14 }}>
                No resume/CV content was found in the last uploaded file — it looked like a cover letter, certificate, or other document. Re-upload the actual resume.
              </div>
            )}

            <label style={{ fontSize: 11, color: "#868c98", display: "block", marginBottom: 4 }}>
              Resume link <span style={{ fontWeight: 400, color: "#a1a6b0" }}>(optional — paste a link to where you keep the original file)</span>
            </label>
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              <input
                type="text"
                value={resumeLinkInput}
                onChange={(e) => setResumeLinkInput(e.target.value)}
                onBlur={() => patchCandidate({ resume_link: resumeLinkInput.trim() || null })}
                placeholder="e.g. a Google Drive or Dropbox link"
                style={{ fontSize: 13, padding: "6px 9px", border: "1px solid #d7d9de", borderRadius: 7, flex: 1, minWidth: 0 }}
              />
              {candidate.resume_link && (
                <a href={candidate.resume_link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, fontWeight: 600, color: ACCENT, alignSelf: "center", whiteSpace: "nowrap" }}>
                  Open ↗
                </a>
              )}
            </div>

            {candidate.resume_text ? (
              <>
                <button
                  onClick={() => setShowResumeText((v) => !v)}
                  style={{ all: "unset", cursor: "pointer", fontSize: 12, fontWeight: 600, color: ACCENT, marginBottom: showResumeText ? 8 : 0 }}
                >
                  {showResumeText ? "Hide full extracted text ▲" : "View full extracted text ▼"}
                </button>
                {showResumeText && (
                  <div
                    style={{
                      fontSize: 12,
                      lineHeight: 1.6,
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                      maxHeight: 360,
                      overflowY: "auto",
                      background: "#fff",
                      border: "1px solid #e5e7eb",
                      borderRadius: 8,
                      padding: "10px 12px",
                    }}
                  >
                    {candidate.resume_text}
                  </div>
                )}
              </>
            ) : (
              <div style={{ fontSize: 13, color: "#a1a6b0" }}>No extracted resume text on record.</div>
            )}

            {candidate.resume_file_path && (
              <div style={{ fontSize: 11, color: "#a1a6b0", marginTop: 16 }}>
                Legacy file on record: <span style={{ wordBreak: "break-all" }}>{candidate.resume_file_path}</span>
              </div>
            )}

            {candidate.fit_score == null && !candidate.no_resume_detected && (
              <div style={{ fontSize: 11, color: "#a1a6b0", marginTop: 16 }}>
                No AI fit score on record — this resume may have been added before AI parsing was connected, or parsing failed at the time. Re-upload the resume via &quot;Add candidate&quot; to re-run it.
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
