import { BookOpen } from "lucide-react";
import React, { useEffect, useState } from "react";
import { API_BASE_URL } from "../lib/api";

const SHORT_MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];

function formatIssueDate(localDate: string): string {
  const parts = localDate.split("-");
  if (parts.length !== 3) return localDate;
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (m < 0 || m > 11 || Number.isNaN(d)) return localDate;
  return `${SHORT_MONTHS[m]} ${d}`;
}

export interface IssueTileData {
  id: string;
  localDate: string;
  title: string;
  genre: string;
  imageUrl: string | null;
  readCompletedAt: number | null;
}

export function IssueTile({
  issue,
  onPress,
}: {
  issue: IssueTileData;
  onPress: () => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [issue.id, issue.imageUrl]);

  const showImage = Boolean(issue.imageUrl && !imageFailed);

  return (
    <button
      type="button"
      onClick={onPress}
      className="smara-card smara-card-interactive"
      style={{
        display: "flex",
        flexDirection: "column",
        textAlign: "left",
        overflow: "hidden",
        borderRadius: 18,
        width: "100%",
      }}
    >
      <div
        style={{
          width: "100%",
          aspectRatio: "16 / 10",
          background: "var(--surface-muted)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          borderBottom: "1px solid rgba(0, 0, 0, 0.04)",
        }}
      >
        {showImage ? (
          <img
            src={`${API_BASE_URL}${issue.imageUrl}`}
            alt={`Illustration for ${issue.title}`}
            onError={() => setImageFailed(true)}
            className="smara-art"
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        ) : (
          <BookOpen size={18} strokeWidth={1.6} color="var(--text-subtle)" />
        )}
      </div>

      <div
        style={{
          padding: 14,
          display: "flex",
          flexDirection: "column",
          gap: 6,
          flex: 1,
          justifyContent: "space-between",
          width: "100%",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 500, color: "var(--text-subtle)" }}>
              {formatIssueDate(issue.localDate)}
            </span>
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                background: issue.readCompletedAt ? "var(--success)" : "var(--border)",
              }}
            />
          </div>

          <span
            style={{
              fontFamily: "var(--font-serif)",
              fontSize: 16.5,
              lineHeight: 1.3,
              color: "var(--text)",
              letterSpacing: "-0.01em",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {issue.title}
          </span>
        </div>

        <span
          style={{
            fontSize: 11,
            color: "var(--text-subtle)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {issue.genre.replace(/_/g, " ")}
        </span>
      </div>
    </button>
  );
}
