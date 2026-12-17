import { useCallback, useEffect, useRef, useState } from "react";
import { sampleData, withSampleProfiles } from "./sample-data";

export function useWorkspaceData(accountId, preview, pathname) {
  const key = "edci:sample:v1:" + accountId;
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [scenario, setScenario] = useState("normal");
  const busy = useRef(false);
  const timer = useRef(null);
  const dismiss = useCallback(() => {
    setError("");
    setMessage("");
  }, []);

  const load = useCallback(() => {
    try {
      const saved = sessionStorage.getItem(key);
      const records = saved ? JSON.parse(saved) : sampleData();
      if (
        !["companies", "openings", "applications", "interviews"].every((name) =>
          Array.isArray(records[name]),
        )
      )
        throw new Error();
      setData(saved ? withSampleProfiles(records) : records);
    } catch {
      setData(null);
      setError("Sample data could not be loaded. Retry or reset sample data.");
    } finally {
      setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    load();
    return () => clearTimeout(timer.current);
  }, [load]);

  useEffect(() => {
    if (data) setError("");
  }, [pathname, data]);

  function simulate(name) {
    clearTimeout(timer.current);
    dismiss();
    setScenario(name);
    setLoading(false);
    if (name === "offline") {
      setData(null);
      setError("Could not reach the server. Check your connection and retry.");
    } else if (name === "slow") {
      setLoading(true);
      timer.current = setTimeout(() => {
        load();
        setScenario("normal");
      }, 1800);
    } else if (!data) load();
  }

  async function save(next, notice, reset = false) {
    if (busy.current) return false;
    busy.current = true;
    setSaving(true);
    dismiss();
    try {
      if (preview) await new Promise((resolve) => setTimeout(resolve, 350));
      if (scenario === "failSave" && !reset) {
        setScenario("normal");
        setError("The save failed. Your changes were not applied. Try again.");
        return false;
      }
      sessionStorage.setItem(key, JSON.stringify(next));
      setData(next);
      setMessage(notice);
      return true;
    } catch {
      setError("Could not save changes in this tab. Check browser storage and try again.");
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function reset() {
    clearTimeout(timer.current);
    setLoading(false);
    setScenario("normal");
    await save(sampleData(), "Sample data reset.", true);
  }
  return { data, save, saving, error, loading, message, reset, simulate, scenario, dismiss };
}
