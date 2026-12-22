"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Action, Badge, Dialog, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice, LoadingRecords } from "@/components/shared/request-states";
import { PaginatedSearchSelect } from "./paginated-select";
import { ReviewBar } from "./review-bar";
import { fetchAdminOpeningsPage, rankAdminOpening } from "./admin-api-service";
import { useAdmin } from "./workspace";

function scoreTone(score) {
  if (score >= 60) return "green";
  if (score >= 35) return "blue";
  return "amber";
}

function previewRankApplications(opening, applications, topK, eligibleOnly) {
  const jdTokens = new Set(
    [opening?.title, opening?.description, opening?.company]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .split(/[^a-z0-9+#.]+/)
      .filter((t) => t.length >= 2),
  );

  const pool = applications.filter(
    (app) =>
      app.openingId === opening?.id &&
      !["Rejected", "Withdrawn"].includes(app.status) &&
      (!eligibleOnly || app.eligibility === "Eligible"),
  );

  const scored = pool.map((app) => {
    const skills = app.resume?.skills ?? [];
    const matched = skills.map((skill) => ({
      jd_skill: skill,
      resume_skill: skill,
      method: jdTokens.has(skill.toLowerCase()) ? "exact" : "semantic",
      similarity: jdTokens.has(skill.toLowerCase()) ? 1.0 : 0.62,
    }));
    const cgpaBonus = Math.min(20, Math.max(0, (Number(app.cgpa || 7) - 6) * 5));
    const skillScore = Math.min(75, matched.length * 22);
    const finalScore = Number(Math.min(99, skillScore + cgpaBonus).toFixed(2));
    return {
      applicationId: app.id,
      id: app.id,
      name: app.name,
      studentName: app.name,
      enrollmentNumber: app.enrollment ?? null,
      branchCode: app.branch ?? null,
      batchYear: app.batch ?? null,
      eligibilityStatus: app.eligibility,
      eligibility: app.eligibility,
      status: app.status,
      allowedActions: app.allowedActions ?? [],
      finalScore,
      regressionScore: finalScore,
      lambdarankScore: finalScore,
      matchedRequiredSkills: matched,
      missingRequiredSkills: [],
      matchedPreferredSkills: [],
      experienceRef: { status: "preview" },
      educationRef: { candidate_level_label: app.degree || "B.Tech", status: "meets_or_exceeds" },
      explanation: `Preview score ${finalScore.toFixed(1)}/100 based on ${skills.join(", ") || "profile"} and CGPA ${app.cgpa ?? "N/A"}.`,
    };
  });

  scored.sort((a, b) => b.finalScore - a.finalScore);
  const limited = scored.slice(0, topK).map((row, idx) => ({ ...row, rank: idx + 1 }));

  return {
    opening: { id: opening?.id, title: opening?.title, companyName: opening?.company },
    parsedJd: { job_title: opening?.title, required_skills: [], preferred_skills: [] },
    totalApplicants: pool.length,
    evaluatedCount: pool.length,
    skippedCount: 0,
    skippedResumes: [],
    topK,
    backend: "preview",
    rankedCandidates: limited,
  };
}

function toReviewRecord(item, preview) {
  return {
    id: item.applicationId,
    name: item.studentName,
    status: item.status,
    ...(preview
      ? { eligibility: item.eligibilityStatus }
      : { eligibilityStatus: item.eligibilityStatus }),
    allowedActions: item.allowedActions ?? [],
  };
}

export function OpeningRankPanel({
  openingId: filteredOpeningId = "",
  openingTitle: filteredOpeningTitle = "",
  onOpeningChange,
  onReviewComplete,
}) {
  const { base, preview, data, notify, fail } = useAdmin();
  const [selectedOpeningId, setSelectedOpeningId] = useState(filteredOpeningId);
  const [selectedOpeningLabel, setSelectedOpeningLabel] = useState(filteredOpeningTitle);
  const [topK, setTopK] = useState("10");
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [selection, setSelection] = useState([]);
  const [detailCandidate, setDetailCandidate] = useState(null);

  useEffect(() => {
    setSelectedOpeningId(filteredOpeningId);
    setSelectedOpeningLabel(filteredOpeningTitle);
    setResult(null);
    setSelection([]);
    setError("");
  }, [filteredOpeningId, filteredOpeningTitle]);

  const fetchOpenings = useCallback(
    ({ page, pageSize, search }, signal) =>
      fetchAdminOpeningsPage({ page, pageSize, filters: { search } }, signal),
    [],
  );

  const rankedRows = useMemo(() => result?.rankedCandidates ?? [], [result]);

  async function runRanking() {
    if (!selectedOpeningId || loading) return;
    const rawTrimmed = String(topK ?? "").trim();
    const parsedTopK = Number(rawTrimmed);
    if (!/^\d+$/.test(rawTrimmed) || !Number.isInteger(parsedTopK) || parsedTopK < 1 || parsedTopK > 100) {
      setError("Enter a valid natural number between 1 and 100 for Shortlist size (Top N).");
      return;
    }
    setLoading(true);
    setError("");
    setSelection([]);

    try {
      if (preview) {
        const opening = (data?.openings ?? []).find((item) => item.id === selectedOpeningId);
        const ranked = previewRankApplications(
          opening,
          data?.applications ?? [],
          parsedTopK,
          eligibleOnly,
        );
        setResult(ranked);
        notify?.(`Ranked ${ranked.rankedCandidates.length} sample applicants.`);
      } else {
        const ranked = await rankAdminOpening(selectedOpeningId, {
          topK: parsedTopK,
          eligibleOnly,
          backend: "hybrid",
        });
        setResult(ranked);
        notify?.(
          `AI ranked ${ranked.rankedCandidates?.length ?? 0} of ${ranked.evaluatedCount ?? 0} applicants.`,
        );
      }
    } catch (err) {
      const msg = err?.message || "Failed to rank candidates for this opening.";
      setError(msg);
      fail?.(msg);
    } finally {
      setLoading(false);
    }
  }

  const allSelected =
    rankedRows.length > 0 && rankedRows.every((row) => selection.includes(row.applicationId));

  return (
    <section className="panel space-y-4 p-5 sm:p-6">
      <div className="heading">
        <div>
          <h2 className="flex items-center gap-2">
            <Sparkles size={19} className="text-indigo-600" />
            AI Candidate Ranking &amp; Shortlisting
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Scores every applicant&apos;s stored resume PDF against the Job Description using local
            Hybrid NER + semantic skill matching + LambdaRank.
          </p>
        </div>
      </div>

      <div className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {preview ? (
          <Field
            label="Opening to rank"
            options={[
              { value: "", label: "Select an opening" },
              ...(data?.openings ?? []).map((o) => ({
                value: o.id,
                label: `${o.title} · ${o.company}`,
              })),
            ]}
            value={selectedOpeningId}
            onChange={(e) => {
              const id = e.target.value;
              const match = (data?.openings ?? []).find((o) => o.id === id);
              setSelectedOpeningId(id);
              setSelectedOpeningLabel(match?.title ?? "");
              setResult(null);
              setSelection([]);
              onOpeningChange?.(id, match?.title ?? "");
            }}
          />
        ) : (
          <PaginatedSearchSelect
            label="Opening to rank"
            allLabel="Select an opening"
            value={selectedOpeningId}
            selectedLabel={selectedOpeningLabel}
            fetchPage={fetchOpenings}
            getOptionLabel={(o) => o.title}
            getOptionMeta={(o) =>
              [o.company?.name, `${o.applicationsCount ?? 0} applicants`, o.status]
                .filter(Boolean)
                .join(" · ")
            }
            placeholder="Search openings..."
            onChange={(nextId, item) => {
              setSelectedOpeningId(nextId);
              setSelectedOpeningLabel(item?.title || "");
              setResult(null);
              setSelection([]);
              onOpeningChange?.(nextId, item?.title || "");
            }}
          />
        )}

        <div>
          <Field
            label="Shortlist size (Top N)"
            type="number"
            min={1}
            max={100}
            step={1}
            inputMode="numeric"
            list="rank-top-n-presets"
            placeholder="e.g. 10 (1–100)"
            value={topK}
            onKeyDown={(e) => {
              if ([".", ",", "-", "+", "e", "E"].includes(e.key)) e.preventDefault();
            }}
            onChange={(e) => setTopK(e.target.value.replace(/[^\d]/g, ""))}
          />
          <datalist id="rank-top-n-presets">
            <option value="5" />
            <option value="10" />
            <option value="20" />
            <option value="50" />
          </datalist>
        </div>

        <label className="flex min-h-10 items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={eligibleOnly}
            onChange={(e) => setEligibleOnly(e.target.checked)}
          />
          Eligible applicants only
        </label>

        <div className="flex flex-wrap gap-2">
          <Action disabled={!selectedOpeningId || loading} onClick={runRanking}>
            {loading ? "Ranking resumes..." : "Rank applicants"}
          </Action>
          {result && (
            <Action
              secondary
              onClick={() => {
                setResult(null);
                setSelection([]);
                setError("");
              }}
            >
              Clear results
            </Action>
          )}
        </div>
      </div>

      {error && <ErrorNotice>{error}</ErrorNotice>}
      {loading && <LoadingRecords />}

      {result && !loading && (
        <div className="space-y-4 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div>
              <strong>{result.opening?.title || selectedOpeningLabel}</strong>
              {result.opening?.companyName && (
                <span className="text-slate-500"> · {result.opening.companyName}</span>
              )}
              <p className="mt-1 text-xs text-slate-600">
                Evaluated {result.evaluatedCount} of {result.totalApplicants} active applicants ·
                Showing Top {rankedRows.length}
                {result.skippedCount > 0 ? ` (${result.skippedCount} skipped)` : ""}
              </p>
            </div>
            {rankedRows.length > 0 && (
              <Action
                secondary
                onClick={() =>
                  setSelection(
                    allSelected ? [] : rankedRows.map((row) => row.applicationId),
                  )
                }
              >
                {allSelected ? "Clear selection" : `Select Top ${rankedRows.length}`}
              </Action>
            )}
          </div>

          {!!result.parsedJd?.required_skills?.length && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-medium text-slate-600">Extracted JD required skills:</span>
              {result.parsedJd.required_skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}

          {selection.length > 0 && (
            <ReviewBar
              records={rankedRows
                .filter((row) => selection.includes(row.applicationId))
                .map((row) => toReviewRecord(row, preview))}
              clear={() => setSelection([])}
              onComplete={() => {
                onReviewComplete?.();
                runRanking();
              }}
            />
          )}

          {rankedRows.length === 0 ? (
            <p className="text-sm text-slate-600">
              No active applicants matched the selected filter for this opening.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select all ranked applicants"
                        checked={allSelected}
                        onChange={(e) =>
                          setSelection(
                            e.target.checked ? rankedRows.map((r) => r.applicationId) : [],
                          )
                        }
                      />
                    </th>
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">Applicant</th>
                    <th className="px-4 py-3">Match Score</th>
                    <th className="px-4 py-3">Required Skills</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rankedRows.map((row) => {
                    const matchedCount = row.matchedRequiredSkills?.length ?? 0;
                    const missingCount = row.missingRequiredSkills?.length ?? 0;
                    const totalReq = matchedCount + missingCount;
                    return (
                      <tr key={row.applicationId} className="text-slate-700 hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ranked applicant ${row.studentName}`}
                            checked={selection.includes(row.applicationId)}
                            onChange={(e) =>
                              setSelection((prev) =>
                                e.target.checked
                                  ? [...prev, row.applicationId]
                                  : prev.filter((id) => id !== row.applicationId),
                              )
                            }
                          />
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">#{row.rank}</td>
                        <td className="px-4 py-3">
                          <Link
                            className="text-link font-medium"
                            href={`${base}/applications/${row.applicationId}`}
                          >
                            {row.studentName}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {[row.enrollmentNumber, row.branchCode, row.batchYear]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={scoreTone(row.finalScore)}>
                            {row.finalScore.toFixed(1)} / 100
                          </Badge>
                          <p className="mt-1 text-xs text-slate-500">
                            Reg {row.regressionScore.toFixed(1)} · Rank {row.lambdarankScore.toFixed(1)}
                          </p>
                        </td>
                        <td className="max-w-xs px-4 py-3">
                          <p className="text-xs font-medium text-slate-700">
                            {totalReq > 0 ? `${matchedCount}/${totalReq} matched` : "Evaluated"}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {(row.matchedRequiredSkills ?? []).slice(0, 4).map((m) => (
                              <span
                                key={`${m.jd_skill}-${m.resume_skill}`}
                                className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-800"
                              >
                                {m.jd_skill}
                              </span>
                            ))}
                            {(row.missingRequiredSkills ?? []).slice(0, 3).map((miss) => (
                              <span
                                key={miss}
                                className="rounded bg-rose-50 px-1.5 py-0.5 text-xs text-rose-700"
                              >
                                -{miss}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone="blue">{String(row.status || "").replaceAll("_", " ")}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Action secondary onClick={() => setDetailCandidate(row)}>
                            Why?
                          </Action>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {detailCandidate && (
        <Dialog
          title={`#${detailCandidate.rank} · ${detailCandidate.studentName}`}
          close={() => setDetailCandidate(null)}
        >
          <div className="space-y-4 text-sm text-slate-700">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={scoreTone(detailCandidate.finalScore)}>
                Score {detailCandidate.finalScore.toFixed(2)} / 100
              </Badge>
              <span className="text-xs text-slate-500">
                70% Reg ({detailCandidate.regressionScore.toFixed(2)}) + 30% LambdaRank (
                {detailCandidate.lambdarankScore.toFixed(2)})
              </span>
            </div>
            <p className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
              {detailCandidate.explanation}
            </p>
            {!!detailCandidate.matchedRequiredSkills?.length && (
              <div>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Matched Required Skills
                </h3>
                <ul className="space-y-1 text-xs">
                  {detailCandidate.matchedRequiredSkills.map((m) => (
                    <li key={`${m.jd_skill}-${m.resume_skill}`}>
                      ✓ <strong>{m.jd_skill}</strong> → {m.resume_skill}{" "}
                      <span className="text-slate-500">
                        ({m.method}, sim {Number(m.similarity).toFixed(2)})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!!detailCandidate.missingRequiredSkills?.length && (
              <div>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Missing Required Skills
                </h3>
                <p className="text-xs text-rose-700">
                  {detailCandidate.missingRequiredSkills.join(", ")}
                </p>
              </div>
            )}
          </div>
        </Dialog>
      )}
    </section>
  );
}
