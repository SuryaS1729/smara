import { useQuery } from "@tanstack/react-query";
import { Loader2, RotateCcw } from "lucide-react";
import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IssueTile } from "../components/IssueTile";
import { ScreenHeader } from "../components/ScreenHeader";
import { smaraApi } from "../lib/api";

type IssueFilter = "all" | "read" | "unread";

export function EarlierIssuesPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<IssueFilter>("all");

  const archiveQuery = useQuery({
    queryKey: ["archive"],
    queryFn: smaraApi.listArchive,
  });

  const allIssues = archiveQuery.data?.issues ?? [];

  const filteredIssues = useMemo(() => {
    if (filter === "read") return allIssues.filter((i) => i.readCompletedAt !== null);
    if (filter === "unread") return allIssues.filter((i) => i.readCompletedAt === null);
    return allIssues;
  }, [allIssues, filter]);

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 64 }}>
      <ScreenHeader onBack={() => navigate(-1)} backLabel="Back to today's reading" />

      <main className="smara-container smara-fade-up" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <h1
            style={{
              margin: 0,
              fontFamily: "var(--font-serif)",
              fontSize: 32,
              lineHeight: 1.2,
              fontWeight: 400,
              letterSpacing: "-0.02em",
              color: "var(--text)",
            }}
          >
            earlier issues
          </h1>
          <span style={{ fontSize: 13.5, color: "var(--text-subtle)" }}>
            {allIssues.length} {allIssues.length === 1 ? "issue" : "issues"} collected
          </span>
        </div>

        {allIssues.length > 0 ? (
          <div style={{ display: "flex", gap: 8 }}>
            {(["all", "unread", "read"] as const).map((tab) => {
              const active = filter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  aria-pressed={active}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 999,
                    background: active ? "var(--dock-bg)" : "var(--surface-muted)",
                    color: active ? "#ffffff" : "var(--text-muted)",
                    fontSize: 12.5,
                    fontWeight: 500,
                  }}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        ) : null}

        {archiveQuery.isLoading ? (
          <div style={{ padding: "64px 0", display: "flex", justifyContent: "center" }}>
            <Loader2 size={22} className="smara-spin" color="var(--text-muted)" />
          </div>
        ) : archiveQuery.error ? (
          <div
            style={{
              background: "var(--danger-soft)",
              borderRadius: 20,
              padding: 20,
              display: "flex",
              flexDirection: "column",
              gap: 10,
              color: "var(--danger)",
            }}
          >
            <strong style={{ fontSize: 15 }}>could not load earlier issues</strong>
            <p style={{ margin: 0, fontSize: 13.5 }}>
              {archiveQuery.error instanceof Error ? archiveQuery.error.message : "Unknown error"}
            </p>
            <button
              type="button"
              onClick={() => void archiveQuery.refetch()}
              style={{
                alignSelf: "flex-start",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: "var(--surface)",
                color: "var(--danger)",
                padding: "9px 15px",
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              <RotateCcw size={13} />
              try again
            </button>
          </div>
        ) : filteredIssues.length === 0 ? (
          <div style={{ padding: "64px 0", textAlign: "center", fontSize: 14.5, color: "var(--text-subtle)" }}>
            {filter === "all"
              ? "your daily readings will collect here over time."
              : `no ${filter} issues yet.`}
          </div>
        ) : (
          <div className="smara-issues-grid">
            {filteredIssues.map((issue) => (
              <IssueTile
                key={issue.id}
                issue={issue}
                onPress={() => navigate(`/reading/${issue.id}`)}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
