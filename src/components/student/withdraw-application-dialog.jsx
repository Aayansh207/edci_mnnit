"use client";

import { useEffect, useRef, useState } from "react";
import { sendJson } from "@/lib/api-client";
import { Action, Dialog, Field } from "@/components/shared/recruitment-ui";
import { ErrorNotice } from "@/components/shared/request-states";

export function WithdrawApplicationDialog({
  application,
  onClose,
  onWithdrawn,
}) {
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    setRemarks("");
    setError("");
  }, [application?.id]);

  function handleClose() {
    if (submittingRef.current) return;
    setRemarks("");
    setError("");
    onClose?.();
  }

  async function handleConfirm() {
    if (!application?.id || submittingRef.current) return;

    submittingRef.current = true;
    setWithdrawing(true);
    setError("");

    try {
      const trimmed = remarks.trim();
      const body = trimmed ? { remarks: trimmed } : {};
      const res = await sendJson(
        `v1/student/applications/${application.id}/withdraw`,
        "POST",
        body
      );
      setRemarks("");
      await onWithdrawn?.(res.data?.application || null);
    } catch (err) {
      setError(err?.message || "Unable to withdraw application.");
    } finally {
      submittingRef.current = false;
      setWithdrawing(false);
    }
  }

  return (
    <Dialog title="Confirm application withdrawal" close={handleClose}>
      <div className="space-y-4 text-sm text-slate-700">
        <p>
          Are you sure you want to withdraw your application for{" "}
          <strong>{application?.opening?.title || "this opening"}</strong>? Active
          scheduled interviews will be cancelled and this action cannot be undone.
        </p>

        {error && <ErrorNotice dismiss={() => setError("")}>{error}</ErrorNotice>}

        <Field
          label="Withdrawal remarks (optional, max 2000 characters)"
          multiline
          rows={3}
          maxLength={2000}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          disabled={withdrawing}
        />

        <div className="flex justify-end gap-3">
          <Action secondary disabled={withdrawing} onClick={handleClose}>
            Cancel
          </Action>
          <Action disabled={withdrawing} onClick={handleConfirm}>
            {withdrawing ? "Withdrawing…" : "Confirm withdraw"}
          </Action>
        </div>
      </div>
    </Dialog>
  );
}
