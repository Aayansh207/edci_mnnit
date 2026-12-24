"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { requestJson, sendJson } from "@/lib/api-client";
import styles from "./student-records.module.css";
import { Action, Badge } from "@/components/shared/recruitment-ui";
import {
  EmptyState,
  ErrorNotice,
  LoadingRecords,
  Notification,
} from "@/components/shared/request-states";
import {
  dispatchNotificationsUpdated,
  formatNotificationTimestamp,
  getNotificationHref,
  getNotificationLinkLabel,
  getNotificationTone,
  getNotificationTypeLabel,
} from "@/features/student/notifications-utils";

const PAGE_SIZE = 10;

const FILTERS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "read", label: "Read" },
];

export default function StudentNotificationsView() {
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [actionError, setActionError] = useState("");
  const [markingId, setMarkingId] = useState("");
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(
    async (signal, { isRefresh = false } = {}) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");

      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      if (filter === "unread") params.set("isRead", "false");
      if (filter === "read") params.set("isRead", "true");

      try {
        const res = await requestJson(`v1/student/notifications?${params.toString()}`, {
          signal,
        });
        const data = res?.data ?? {};
        const nextItems = Array.isArray(data.items) ? data.items : [];
        const nextTotal = Number.isInteger(data.total) ? data.total : nextItems.length;
        const nextUnread = Number.isInteger(data.unreadCount) ? data.unreadCount : 0;

        setItems(nextItems);
        setTotal(nextTotal);
        setUnreadCount(nextUnread);
        dispatchNotificationsUpdated(nextUnread);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError(err?.message || "Could not load notifications.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [filter, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function handleMarkRead(notificationId) {
    if (!notificationId || markingId || markingAll) return;
    setMarkingId(notificationId);
    setActionError("");
    setFeedback("");

    try {
      await sendJson(`v1/student/notifications/${notificationId}/read`, "PATCH", {});
      setItems((prev) => {
        const next = prev.map((item) =>
          item.id === notificationId ? { ...item, isRead: true } : item
        );
        return filter === "unread" ? next.filter((item) => item.id !== notificationId) : next;
      });
      if (filter === "unread") {
        setTotal((prev) => Math.max(0, prev - 1));
      }
      const nextUnread = Math.max(0, unreadCount - 1);
      setUnreadCount(nextUnread);
      dispatchNotificationsUpdated(nextUnread);
    } catch (err) {
      setActionError(err?.message || "Could not mark notification as read.");
    } finally {
      setMarkingId("");
    }
  }

  async function handleMarkAllRead() {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    setActionError("");
    setFeedback("");

    try {
      await sendJson("v1/student/notifications/read-all", "POST", {});
      setFeedback("All notifications marked as read.");
      dispatchNotificationsUpdated(0);
      await load(undefined, { isRefresh: true });
    } catch (err) {
      setActionError(err?.message || "Could not mark all notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      {actionError && (
        <ErrorNotice dismiss={() => setActionError("")}>{actionError}</ErrorNotice>
      )}
      {feedback && (
        <Notification dismiss={() => setFeedback("")}>{feedback}</Notification>
      )}

      <section className={styles.records}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((entry) => {
              const active = filter === entry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setFilter(entry.key);
                  }}
                  aria-pressed={active}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {entry.label}
                  {entry.key === "unread" && unreadCount > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active ? "bg-white/20 text-white" : "bg-indigo-50 text-indigo-700"
                      }`}
                    >
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
            <span className="ml-2 text-xs text-slate-500">
              {total} total · {unreadCount} unread
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Action
              secondary
              disabled={refreshing || loading}
              onClick={() => load(undefined, { isRefresh: true })}
            >
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
                Refresh
              </span>
            </Action>
            <Action
              disabled={markingAll || unreadCount === 0}
              onClick={handleMarkAllRead}
            >
              <span className="inline-flex items-center gap-1.5">
                <CheckCheck size={15} />
                {markingAll ? "Marking..." : "Mark all read"}
              </span>
            </Action>
          </div>
        </div>

        <div className="p-5">
          {loading ? (
            <LoadingRecords />
          ) : error ? (
            <ErrorNotice retry={() => load()}>{error}</ErrorNotice>
          ) : items.length === 0 ? (
            <EmptyState
              title={
                filter === "unread"
                  ? "You are all caught up"
                  : filter === "read"
                    ? "No read notifications yet"
                    : "You have no notifications right now"
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((item) => {
                const href = getNotificationHref(item);
                const linkLabel = getNotificationLinkLabel(item);
                const isBusy = markingId === item.id;

                return (
                  <li
                    key={item.id}
                    className={`flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between ${
                      item.isRead ? "" : "rounded-lg bg-indigo-50/40 px-3"
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl ${
                          item.isRead
                            ? "bg-slate-100 text-slate-500"
                            : "bg-indigo-50 text-indigo-600"
                        }`}
                      >
                        <Bell size={16} />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {!item.isRead && (
                            <span
                              className="size-2 shrink-0 rounded-full bg-indigo-600"
                              aria-label="Unread"
                            />
                          )}
                          <h2 className="text-sm font-semibold text-slate-900">
                            {item.title}
                          </h2>
                          <Badge tone={getNotificationTone(item.type)}>
                            {getNotificationTypeLabel(item.type)}
                          </Badge>
                        </div>
                        <p className="text-sm text-slate-600">{item.message}</p>
                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500">
                          <span>{formatNotificationTimestamp(item.createdAt)}</span>
                          {href && linkLabel && (
                            <Link
                              href={href}
                              className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                            >
                              {linkLabel}
                              <ArrowUpRight size={13} />
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>

                    {!item.isRead && (
                      <div className="shrink-0 pl-12 sm:pl-0">
                        <Action
                          secondary
                          disabled={isBusy || markingAll}
                          onClick={() => handleMarkRead(item.id)}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Check size={14} />
                            {isBusy ? "Saving..." : "Mark read"}
                          </span>
                        </Action>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {!loading && !error && total > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={14} />
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
