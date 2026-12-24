"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PencilLine, Plus } from "lucide-react";
import { ApiError, requestJson, sendJson } from "@/lib/api-client";
import {
  ErrorNotice,
  LoadingRecords,
  Notification,
} from "@/components/shared/request-states";
import ProfileCompletionCard from "@/components/student/profile-completion-card";
import ProfileDetailSections from "@/components/student/profile-detail-sections";
import ProfileEditorDialog from "@/components/student/profile-editor-dialog";
import {
  buildProfilePayload,
  computeLiveCompletion,
  EMPTY_PROFILE_FORM,
  extractLocalExtras,
  OTHER_BRANCH_VALUE,
  profileToForm,
} from "./profile-utils";

function getExtrasStorageKey(email) {
  const safe = (email || "student").trim().toLowerCase();
  return `edci:profile-preview:${safe}`;
}

function readLocalExtras(email) {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(getExtrasStorageKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalExtras(email, extras) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getExtrasStorageKey(email),
      JSON.stringify(extras)
    );
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export default function StudentProfileView({ initialEmail = "" }) {
  const [profile, setProfile] = useState(null);
  const [completion, setCompletion] = useState(null);
  const [branches, setBranches] = useState([]);
  const [baseline, setBaseline] = useState({ ...EMPTY_PROFILE_FORM });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [branchesError, setBranchesError] = useState("");
  const [branchesLoading, setBranchesLoading] = useState(false);

  const [editorState, setEditorState] = useState({
    open: false,
    section: "contact",
  });
  const [notice, setNotice] = useState("");

  const requestIdRef = useRef(0);
  const isCreate = profile === null;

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
        const localExtras = readLocalExtras(initialEmail);
        const nextForm = profileToForm(nextProfile, localExtras);
        setProfile(nextProfile);
        setCompletion(nextCompletion);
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
  }, [initialEmail]);

  useEffect(() => {
    loadAll();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadAll]);

  function openEditor(section = "contact") {
    setEditorState({ open: true, section });
  }

  function closeEditor() {
    setEditorState((prev) => ({ ...prev, open: false }));
  }

  async function handleSave(nextFormValues) {
    const payload = buildProfilePayload(nextFormValues, baseline, isCreate);
    const nextExtras = extractLocalExtras(nextFormValues);

    // Selecting "Other / Miscellaneous" on a first-time profile cannot send a
    // catalogue branch UUID yet; keep it in the editor with an actionable message.
    if (isCreate && nextFormValues.branchId === OTHER_BRANCH_VALUE) {
      return {
        ok: false,
        fieldErrors: {
          branchId:
            "First-time profile creation requires an active catalogue branch while custom branches are being finalized.",
        },
        message:
          "Please select an official branch to create your profile, or try again once custom branch support is enabled.",
      };
    }

    if (Object.keys(payload).length > 0) {
      try {
        const response = await sendJson("v1/student/profile", "PATCH", payload);
        const savedProfile = response?.data?.profile ?? null;
        const savedCompletion = response?.data?.completion ?? null;

        writeLocalExtras(initialEmail, nextExtras);
        const mergedForm = profileToForm(savedProfile, nextExtras);

        setProfile(savedProfile);
        setCompletion(savedCompletion);
        setBaseline(mergedForm);
        closeEditor();
        setNotice(
          isCreate ? "Student profile created." : "Student profile updated."
        );
        return { ok: true };
      } catch (error) {
        if (error instanceof ApiError) {
          const nextFieldErrors = { ...error.fields };
          const formMessage = nextFieldErrors._form;
          delete nextFieldErrors._form;

          const msg = (error.message || "").toLowerCase();
          if (msg.includes("branch")) {
            loadBranches();
          }

          return {
            ok: false,
            fieldErrors: nextFieldErrors,
            message: formMessage || error.message,
          };
        }

        return {
          ok: false,
          fieldErrors: {},
          message: "Unable to save your profile right now. Please retry.",
        };
      }
    }

    // Only preview-only fields (secondaryEmail, course, customBranch) changed.
    writeLocalExtras(initialEmail, nextExtras);
    const updatedBaseline = {
      ...baseline,
      ...nextExtras,
      branchId:
        nextFormValues.branchId === OTHER_BRANCH_VALUE
          ? OTHER_BRANCH_VALUE
          : baseline.branchId,
    };
    setBaseline(updatedBaseline);
    closeEditor();
    setNotice("Profile details updated locally (pending backend sync).");
    return { ok: true };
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
            Manage your contact details, education info, and completion status.
          </p>
        </div>
        <ErrorNotice retry={loadAll}>{loadError}</ErrorNotice>
      </div>
    );
  }

  const noBranches =
    !branchesLoading && !branchesError && branches.length === 0;
  const liveCompletion = computeLiveCompletion(baseline, completion);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            My profile
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isCreate
              ? "Add your contact and education details to unlock recruitment openings."
              : "Review your saved contact and education details or open the editor to update them."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => openEditor("contact")}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
        >
          {isCreate ? (
            <>
              <Plus size={16} aria-hidden="true" />
              Add details
            </>
          ) : (
            <>
              <PencilLine size={16} aria-hidden="true" />
              Edit profile
            </>
          )}
        </button>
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

      <ProfileDetailSections
        initialEmail={initialEmail}
        profile={profile}
        savedForm={baseline}
        branches={branches}
        onEdit={openEditor}
      />

      <ProfileEditorDialog
        open={editorState.open}
        initialSection={editorState.section}
        isCreate={isCreate}
        initialEmail={initialEmail}
        baseline={baseline}
        branches={branches}
        branchesLoading={branchesLoading}
        branchesError={branchesError}
        onRetryBranches={() => loadBranches()}
        onCancel={closeEditor}
        onSave={handleSave}
      />

      {notice && (
        <Notification dismiss={() => setNotice("")}>{notice}</Notification>
      )}
    </div>
  );
}
