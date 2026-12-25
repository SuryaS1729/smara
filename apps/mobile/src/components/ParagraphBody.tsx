import React from "react";
import { Text } from "react-native";
import type { TodayTargetWord } from "../lib/api";
import type { SmaraTheme } from "../theme";

interface Segment {
  text: string;
  word?: TodayTargetWord;
}

function splitParagraphSegments(body: string, targetWords: TodayTargetWord[]): Segment[] {
  const sorted = [...targetWords]
    .filter((w) => w.surfaceForm.trim().length > 0)
    .sort((a, b) => b.surfaceForm.length - a.surfaceForm.length);

  if (sorted.length === 0) {
    return [{ text: body }];
  }

  const escaped = sorted.map((w) =>
    w.surfaceForm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  const regex = new RegExp(`(?<![A-Za-z0-9])(${escaped.join("|")})(?![A-Za-z0-9])`, "gi");
  const byLower = new Map(sorted.map((w) => [w.surfaceForm.toLowerCase(), w]));

  const parts = body.split(regex);
  return parts
    .filter((p) => p.length > 0)
    .map((part) => {
      const match = byLower.get(part.toLowerCase());
      return match ? { text: part, word: match } : { text: part };
    });
}

export function ParagraphBody({
  body,
  targetWords,
  theme,
  onPressWord,
}: {
  body: string;
  targetWords: TodayTargetWord[];
  theme: SmaraTheme;
  onPressWord: (word: TodayTargetWord) => void;
}) {
  const segments = splitParagraphSegments(body, targetWords);

  return (
    <Text
      style={{
        fontFamily: theme.sansRegular,
        fontSize: 16.5,
        lineHeight: 29,
        color: "#222222",
      }}
    >
      {segments.map((seg, idx) => {
        if (!seg.word) {
          return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
        }
        const word = seg.word;
        const wasPeeked = word.peekCount > 0 || word.markedFuzzy;
        return (
          <Text
            key={`${word.id}-${idx}`}
            onPress={() => onPressWord(word)}
            style={{
              backgroundColor: wasPeeked ? theme.warningSoft : theme.highlightBg,
              color: theme.text,
              fontFamily: theme.sansSemiBold,
              textDecorationLine: "underline",
              textDecorationColor: wasPeeked ? theme.warning : theme.highlightBorder,
            }}
          >
            {seg.text}
          </Text>
        );
      })}
    </Text>
  );
}
