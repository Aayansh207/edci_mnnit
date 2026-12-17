"use client";
import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { Dialog, Action } from "@/components/shared/recruitment-ui";

const scenarios = [
  ["slow", "Slow load"],
  ["empty", "Empty records"],
  ["offline", "Load error"],
  ["failSave", "Fail next save"],
];
export function PreviewControls({ simulate, scenario, disabled }) {
  const [open, setOpen] = useState(false);
  function select(name) {
    setOpen(false);
    simulate(name);
  }
  return (
    <>
      <button
        type="button"
        className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-medium text-amber-900"
        disabled={disabled}
        onClick={() => setOpen(true)}
        aria-label="Preview controls"
      >
        <FlaskConical size={15} />
        {scenario === "failSave" ? "Save will fail" : "Sample data"}
      </button>
      {open && (
        <Dialog title="Preview controls" close={() => setOpen(false)}>
          <p className="mb-4 text-sm text-slate-600">
            Test a load state or fail one save. Your saved sample records stay in this tab.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {scenarios.map(([name, label]) => (
              <Action key={name} secondary onClick={() => select(name)}>
                {label}
              </Action>
            ))}
          </div>
          <div className="mt-5 flex justify-end">
            <Action onClick={() => select("normal")}>Show sample records</Action>
          </div>
        </Dialog>
      )}
    </>
  );
}
