"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, Save } from "lucide-react";
import { ApiError, requestJson, sendJson } from "@/lib/api-client";
import {
  ErrorNotice,
  LoadingRecords,
  Notification,
} from "@/components/shared/request-states";
import ProfileCompletionCard from "@/components/student/profile-completion-card";
import {
  buildProfilePayload,
  computeLiveCompletion,
  EMPTY_PROFILE_FORM,
  getChangedProfileKeys,
  profileToForm,
  validateProfileForm,
} from "./profile-utils";

const FIELD_ORDER = [
  "enrollmentNumber",
  "fullName",
  "phone",
  "branchId",
  "batchYear",
  "currentSemester",
];

function InputError({ id, message }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs font-medium text-rose-700">
      {message}
    </p>
  );
}

export default function StudentProfileView({ initialEmail = "" }) {
  const [profile, setProfile] = useState(null);
  const [completion, setCompletion] = useState(null);
  const [branches, setBranches] = useState([]);

  const [form, setForm] = useState({ ...EMPTY_PROFILE_FORM });
  const [baseline, setBaseline] = useState({ ...EMPTY_PROFILE_FORM });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [branchesError, setBranchesError] = useState("");
  const [branchesLoading, setBranchesLoading] = useState(false);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [notice, setNotice] = useState("");

  const inputRefs = useRef({});
  const requestIdRef = useRef(0);

  const isCreate = profile === null;
  const changedKeys = getChangedProfileKeys(form, baseline);
  const hasChanges = isCreate
    ? Object.values(form).some((val) => val.trim() !== "")
    : changedKeys.length > 0;

  const loadBranches = useCallback(async (signal) => {
    setBranchesLoading(true);
    setBranchesError("");
    try {
      const response = await requestJson("v1/branches", { signal });
      const list = Array.isArray(response?.data?.branches)
        ? response.data.branches
        : [];
      setBranches(list);
    } catch (error) {
      if (error?.name === "AbortError") return;
      setBranchesError(
        error instanceof ApiError
          ? error.message
          : "Unable to load active branches. Please retry."
      );
    } finally {
      setBranchesLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    setBranchesError("");

    try {
      const [profileRes, branchesRes] = await Promise.allSettled([
        requestJson("v1/student/profile", { signal: controller.signal }),
        requestJson("v1/branches", { signal: controller.signal }),
      ]);

      if (reqId !== requestIdRef.current) return;

      if (profileRes.status === "fulfilled") {
        const nextProfile = profileRes.value?.data?.profile ?? null;
        const nextCompletion = profileRes.value?.data?.completion ?? null;
        const nextForm = profileToForm(nextProfile);
        setProfile(nextProfile);
        setCompletion(nextCompletion);
        setForm(nextForm);
        setBaseline(nextForm);
      } else {
        const error = profileRes.reason;
        if (error?.name === "AbortError") return;
        setLoadError(
          error instanceof ApiError
            ? error.message
            : "Could not load your student profile. Please retry."
        );
      }

      if (branchesRes.status === "fulfilled") {
        const list = Array.isArray(branchesRes.value?.data?.branches)
          ? branchesRes.value.data.branches
          : [];
        setBranches(list);
      } else {
        const error = branchesRes.reason;
        if (error?.name === "AbortError") return;
        setBranchesError(
          error instanceof ApiError
            ? error.message
            : "Could not load active branches. Please retry."
        );
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }

    return () => controller.abort();
  }, []);

  useEffect(() => {
    loadAll();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadAll]);

  function focusFirstError(errors) {
    for (const key of FIELD_ORDER) {
      if (errors[key] && inputRefs.current[key]) {
        inputRefs.current[key].focus();
        return;
      }
    }
  }

  function handleChange(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (formError) setFormError("");
  }

  function handleReset() {
    setForm({ ...baseline });
    setFieldErrors({});
    setFormError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving || loading) return;

    setFormError("");
    setFieldErrors({});

    if (!isCreate && changedKeys.length === 0) {
      return;
    }

    const validationErrors = validateProfileForm(form, isCreate, baseline);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      focusFirstError(validationErrors);
      return;
    }

    const payload = buildProfilePayload(form, baseline, isCreate);
    if (Object.keys(payload).length === 0) return;

    setSaving(true);
    try {
      const response = await sendJson("v1/student/profile", "PATCH", payload);
      const savedProfile = response?.data?.profile ?? null;
      const savedCompletion = response?.data?.completion ?? null;
      const nextForm = profileToForm(savedProfile);

      setProfile(savedProfile);
      setCompletion(savedCompletion);
      setForm(nextForm);
      setBaseline(nextForm);
      setNotice(
        isCreate ? "Student profile created." : "Student profile updated."
      );
    } catch (error) {
      if (error instanceof ApiError) {
        const nextFieldErrors = { ...error.fields };
        const formMessage = nextFieldErrors._form;
        delete nextFieldErrors._form;

        setFieldErrors(nextFieldErrors);
        setFormError(formMessage || error.message);

        // Reload active branches if the backend rejected an inactive/missing branch.
        const msg = (error.message || "").toLowerCase();
        if (msg.includes("branch")) {
          loadBranches();
        }

        if (Object.keys(nextFieldErrors).length > 0) {
          focusFirstError(nextFieldErrors);
        }
      } else {
        setFormError("Unable to save your profile right now. Please retry.");
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingRecords />;
  }

  if (loadError) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            My profile
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your personal details and profile-completion status.
          </p>
        </div>
        <ErrorNotice retry={loadAll}>{loadError}</ErrorNotice>
      </div>
    );
  }

  const noBranches = !branchesLoading && !branchesError && branches.length === 0;
  const disableSubmit =
    saving ||
    (!isCreate && changedKeys.length === 0) ||
    (isCreate && noBranches);

  const liveCompletion = computeLiveCompletion(form, completion);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          My profile
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {isCreate
            ? "Complete your first-time student profile to unlock recruitment openings."
            : "Update your personal details used for eligibility and applications."}
        </p>
      </div>

      <ProfileCompletionCard completion={liveCompletion} />

      {branchesError && (
        <ErrorNotice retry={() => loadBranches()}>{branchesError}</ErrorNotice>
      )}

      {noBranches && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          No active branches are configured yet. Please contact your EDC
          administrator so branches can be added before saving your profile.
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isCreate ? "Create student profile" : "Personal information"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              All six fields are required before your first save.
            </p>
          </div>
          {!isCreate && profile?.branch?.name && (
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
              {profile.branch.name} ({profile.branch.code})
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          {formError && (
            <ErrorNotice dismiss={() => setFormError("")}>
              {formError}
            </ErrorNotice>
          )}

          {/* Read-only Signed-in Email */}
          <div>
            <label
              htmlFor="student-email"
              className="block text-sm font-medium text-slate-700"
            >
              Account email (read-only)
            </label>
            <input
              id="student-email"
              type="email"
              value={initialEmail}
              readOnly
              disabled
              className="mt-1.5 block min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {/* Enrollment Number */}
            <div>
              <label
                htmlFor="enrollmentNumber"
                className="block text-sm font-medium text-slate-700"
              >
                Enrollment number <span className="text-rose-600">*</span>
              </label>
              <input
                ref={(el) => {
                  inputRefs.current.enrollmentNumber = el;
                }}
                id="enrollmentNumber"
                name="enrollmentNumber"
                type="text"
                autoComplete="off"
                placeholder="e.g. 20234001"
                value={form.enrollmentNumber}
                onChange={(e) =>
                  handleChange("enrollmentNumber", e.target.value)
                }
                aria-invalid={Boolean(fieldErrors.enrollmentNumber)}
                aria-describedby={
                  fieldErrors.enrollmentNumber
                    ? "enrollmentNumber-error"
                    : undefined
                }
                className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${
                  fieldErrors.enrollmentNumber
                    ? "border-rose-400"
                    : "border-slate-200"
                }`}
              />
              <InputError
                id="enrollmentNumber-error"
                message={fieldErrors.enrollmentNumber}
              />
            </div>

            {/* Full Name */}
            <div>
              <label
                htmlFor="fullName"
                className="block text-sm font-medium text-slate-700"
              >
                Full name <span className="text-rose-600">*</span>
              </label>
              <input
                ref={(el) => {
                  inputRefs.current.fullName = el;
                }}
                id="fullName"
                name="fullName"
                type="text"
                autoComplete="name"
                placeholder="Enter your full name"
                value={form.fullName}
                onChange={(e) => handleChange("fullName", e.target.value)}
                aria-invalid={Boolean(fieldErrors.fullName)}
                aria-describedby={
                  fieldErrors.fullName ? "fullName-error" : undefined
                }
                className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${
                  fieldErrors.fullName ? "border-rose-400" : "border-slate-200"
                }`}
              />
              <InputError id="fullName-error" message={fieldErrors.fullName} />
            </div>

            {/* Phone */}
            <div>
              <label
                htmlFor="phone"
                className="block text-sm font-medium text-slate-700"
              >
                Phone number <span className="text-rose-600">*</span>
              </label>
              <input
                ref={(el) => {
                  inputRefs.current.phone = el;
                }}
                id="phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                placeholder="e.g. +91 98765 43210"
                value={form.phone}
                onChange={(e) => handleChange("phone", e.target.value)}
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? "phone-error" : undefined}
                className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${
                  fieldErrors.phone ? "border-rose-400" : "border-slate-200"
                }`}
              />
              <InputError id="phone-error" message={fieldErrors.phone} />
            </div>

            {/* Branch */}
            <div>
              <label
                htmlFor="branchId"
                className="block text-sm font-medium text-slate-700"
              >
                Branch <span className="text-rose-600">*</span>
              </label>
              <select
                ref={(el) => {
                  inputRefs.current.branchId = el;
                }}
                id="branchId"
                name="branchId"
                value={form.branchId}
                disabled={branchesLoading || noBranches}
                onChange={(e) => handleChange("branchId", e.target.value)}
                aria-invalid={Boolean(fieldErrors.branchId)}
                aria-describedby={
                  fieldErrors.branchId ? "branchId-error" : undefined
                }
                className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 disabled:bg-slate-50 disabled:text-slate-400 ${
                  fieldErrors.branchId ? "border-rose-400" : "border-slate-200"
                }`}
              >
                <option value="">
                  {branchesLoading ? "Loading branches..." : "Select branch"}
                </option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name} ({branch.code})
                  </option>
                ))}
              </select>
              <InputError id="branchId-error" message={fieldErrors.branchId} />
            </div>

            {/* Batch Year */}
            <div>
              <label
                htmlFor="batchYear"
                className="block text-sm font-medium text-slate-700"
              >
                Batch year <span className="text-rose-600">*</span>
              </label>
              <input
                ref={(el) => {
                  inputRefs.current.batchYear = el;
                }}
                id="batchYear"
                name="batchYear"
                type="number"
                inputMode="numeric"
                min={2020}
                max={2035}
                step={1}
                placeholder="e.g. 2027"
                value={form.batchYear}
                onChange={(e) => handleChange("batchYear", e.target.value)}
                aria-invalid={Boolean(fieldErrors.batchYear)}
                aria-describedby={
                  fieldErrors.batchYear ? "batchYear-error" : undefined
                }
                className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${
                  fieldErrors.batchYear ? "border-rose-400" : "border-slate-200"
                }`}
              />
              <InputError
                id="batchYear-error"
                message={fieldErrors.batchYear}
              />
            </div>

            {/* Current Semester */}
            <div>
              <label
                htmlFor="currentSemester"
                className="block text-sm font-medium text-slate-700"
              >
                Current semester <span className="text-rose-600">*</span>
              </label>
              <input
                ref={(el) => {
                  inputRefs.current.currentSemester = el;
                }}
                id="currentSemester"
                name="currentSemester"
                type="number"
                inputMode="numeric"
                min={1}
                max={10}
                step={1}
                placeholder="1–10"
                value={form.currentSemester}
                onChange={(e) =>
                  handleChange("currentSemester", e.target.value)
                }
                aria-invalid={Boolean(fieldErrors.currentSemester)}
                aria-describedby={
                  fieldErrors.currentSemester
                    ? "currentSemester-error"
                    : undefined
                }
                className={`mt-1.5 block min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-indigo-500 ${
                  fieldErrors.currentSemester
                    ? "border-rose-400"
                    : "border-slate-200"
                }`}
              />
              <InputError
                id="currentSemester-error"
                message={fieldErrors.currentSemester}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
            {hasChanges && !saving && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset
              </button>
            )}

            <button
              type="submit"
              disabled={disableSubmit}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <>
                  <RefreshCw size={15} className="animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save size={15} />
                  {isCreate ? "Create profile" : "Save changes"}
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {notice && (
        <Notification dismiss={() => setNotice("")}>{notice}</Notification>
      )}
    </div>
  );
}
