import React, { useMemo } from "react";
import type { TodayTargetWord } from "../lib/api";
import { type SentenceSpan, splitIntoSentences } from "../lib/speech";
import type { ReaderFontFamily, ReaderFontSize } from "../store/useAppearanceStore";

type Segment =
  | { kind: "target"; text: string; word: TodayTargetWord }
  | { kind: "word"; text: string; cleaned: string }
  | { kind: "plain"; text: string };

interface ParsedSentence {
  span: SentenceSpan;
  segments: Segment[];
}

const COMMON_STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "have", "has", "had",
  "was", "were", "are", "not", "but", "you", "your", "his", "her", "its",
  "our", "out", "all", "any", "can", "did", "she", "him", "who", "why",
  "how", "one", "two", "now", "too", "off", "way", "day", "they", "them",
  "their", "been", "into", "onto", "over", "just", "very", "some", "such",
  "what", "when", "where", "which", "while", "would", "could", "should",
  "about", "after", "there", "these", "those", "than", "then", "only",
  "also", "more", "most", "much", "will", "does", "done", "here", "before",
  "still", "being", "every", "even", "because", "through", "between",
]);

const FONT_METRICS: Record<
  ReaderFontSize,
  { sansSize: number; sansLine: number; serifSize: number; serifLine: number }
> = {
  sm: { sansSize: 16, sansLine: 28, serifSize: 17.5, serifLine: 30 },
  md: { sansSize: 18, sansLine: 32, serifSize: 19.5, serifLine: 34 },
  lg: { sansSize: 20, sansLine: 36, serifSize: 21.5, serifLine: 38 },
};

function tokenizePlainText(text: string): Segment[] {
  const tokens: Segment[] = [];
  const wordRegex = /([A-Za-z][A-Za-z'’-]*[A-Za-z])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = wordRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ kind: "plain", text: text.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    const cleaned = raw.replace(/[’']/g, "'").replace(/^'+|'+$/g, "");
    const lower = cleaned.toLowerCase();
    const isContraction = cleaned.includes("'");
    if (cleaned.length >= 3 && !isContraction && !COMMON_STOP_WORDS.has(lower)) {
      tokens.push({ kind: "word", text: raw, cleaned: lower });
    } else {
      tokens.push({ kind: "plain", text: raw });
    }
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ kind: "plain", text: text.slice(lastIndex) });
  }

  return tokens;
}

function splitSentenceSegments(
  sentenceText: string,
  targetRegex: RegExp | null,
  byLower: Map<string, TodayTargetWord>,
): Segment[] {
  if (!targetRegex) {
    return tokenizePlainText(sentenceText);
  }

  const parts = sentenceText.split(targetRegex);
  const result: Segment[] = [];

  for (const part of parts) {
    if (part.length === 0) continue;
    const targetMatch = byLower.get(part.toLowerCase());
    if (targetMatch) {
      result.push({ kind: "target", text: part, word: targetMatch });
    } else {
      result.push(...tokenizePlainText(part));
    }
  }

  return result;
}

export function ParagraphBody({
  body,
  targetWords,
  onPressWord,
  onPressOtherWord,
  stealthHighlights = false,
  fontSize = "md",
  fontFamily = "sans",
  activeSentenceIndex = null,
}: {
  body: string;
  targetWords: TodayTargetWord[];
  onPressWord: (word: TodayTargetWord) => void;
  onPressOtherWord?: (word: string, sentenceContext: string) => void;
  stealthHighlights?: boolean;
  fontSize?: ReaderFontSize;
  fontFamily?: ReaderFontFamily;
  activeSentenceIndex?: number | null;
}) {
  const parsedSentences = useMemo<ParsedSentence[]>(() => {
    const sentences = splitIntoSentences(body);
    const sorted = [...targetWords]
      .filter((w) => w.surfaceForm.trim().length > 0)
      .sort((a, b) => b.surfaceForm.length - a.surfaceForm.length);

    let targetRegex: RegExp | null = null;
    const byLower = new Map<string, TodayTargetWord>();

    if (sorted.length > 0) {
      const escaped = sorted.map((w) =>
        w.surfaceForm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      );
      targetRegex = new RegExp(`(?<![A-Za-z0-9])(${escaped.join("|")})(?![A-Za-z0-9])`, "gi");
      for (const w of sorted) {
        byLower.set(w.surfaceForm.toLowerCase(), w);
      }
    }

    return sentences.map((span) => ({
      span,
      segments: splitSentenceSegments(span.text, targetRegex, byLower),
    }));
  }, [body, targetWords]);

  const metrics = FONT_METRICS[fontSize];
  const isSerif = fontFamily === "serif";
  const textSize = isSerif ? metrics.serifSize : metrics.sansSize;
  const textLineHeight = isSerif ? metrics.serifLine : metrics.sansLine;
  const isNarrating = activeSentenceIndex !== null;

  return (
    <p
      style={{
        margin: 0,
        fontFamily: isSerif ? "var(--font-serif-body)" : "var(--font-sans)",
        fontSize: textSize,
        lineHeight: `${textLineHeight}px`,
        color: "var(--text)",
        whiteSpace: "pre-wrap",
      }}
    >
      {parsedSentences.map(({ span, segments }) => {
        const isActiveSentence = isNarrating && activeSentenceIndex === span.index;
        const isDimmedSentence = isNarrating && !isActiveSentence;
        const sentenceText = span.text.trim();

        return (
          <span
            key={`s-${span.index}`}
            style={{
              color: isDimmedSentence ? "var(--text-subtle)" : "var(--text)",
              background: isActiveSentence ? "var(--highlight-bg)" : "transparent",
              borderRadius: isActiveSentence ? 4 : 0,
              transition: "background-color 180ms ease, color 180ms ease",
            }}
          >
            {segments.map((seg, idx) => {
              if (seg.kind === "plain") {
                return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
              }

              if (seg.kind === "word") {
                if (!onPressOtherWord) {
                  return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
                }
                return (
                  <span
                    key={`w-${span.index}-${idx}`}
                    role="button"
                    tabIndex={-1}
                    title={`Click to save "${seg.cleaned}" to your vault`}
                    className="smara-other-word"
                    onClick={() => {
                      // Don't hijack if the user is dragging to highlight text
                      const sel = window.getSelection()?.toString().trim();
                      if (sel && sel.length > 0) return;
                      onPressOtherWord(seg.cleaned, sentenceText);
                    }}
                  >
                    {seg.text}
                  </span>
                );
              }

              const word = seg.word;
              return (
                <span
                  key={`${word.id}-${span.index}-${idx}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => onPressWord(word)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onPressWord(word);
                    }
                  }}
                  className={
                    stealthHighlights
                      ? "smara-target-word"
                      : "smara-target-word smara-target-word--underlined"
                  }
                  style={{
                    color: isDimmedSentence ? "var(--text-muted)" : "var(--text)",
                  }}
                >
                  {seg.text}
                </span>
              );
            })}
          </span>
        );
      })}
    </p>
  );
}
