import type { ConfidenceBand, WordConfidenceSnapshot, WordWithMemory } from "@smara/core";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, {
  Circle,
  G,
  Line,
  Rect,
  Text as SvgText,
} from "react-native-svg";
import type { SmaraTheme } from "../theme";

export interface WordConfidenceItem {
  word: WordWithMemory;
  confidence: WordConfidenceSnapshot;
}

interface PlacedNode {
  item: WordConfidenceItem;
  x: number;
  y: number;
  r: number;
}

export function getBandColor(band: ConfidenceBand, theme: SmaraTheme): string {
  switch (band) {
    case "rooted":
      return theme.success;
    case "settling":
      return theme.textMuted;
    case "fading":
      return theme.warning;
    case "unseen":
      return theme.textSubtle;
  }
}

export function getBandLabel(band: ConfidenceBand): string {
  switch (band) {
    case "rooted":
      return "rooted";
    case "settling":
      return "settling";
    case "fading":
      return "fading";
    case "unseen":
      return "unseen";
  }
}

function computeBeeswarm(
  items: WordConfidenceItem[],
  width: number,
  height: number,
): PlacedNode[] {
  const padX = 20;
  const padTop = 34;
  const padBottom = 34;
  const plotW = Math.max(100, width - padX * 2);
  const centerY = padTop + (height - padTop - padBottom) / 2;
  const minY = padTop + 10;
  const maxY = height - padBottom - 10;
  const gap = 3;

  // Place larger / higher-rep words first near the centerline for visual balance
  const sorted = [...items].sort((a, b) => {
    if (b.confidence.score !== a.confidence.score) {
      return b.confidence.score - a.confidence.score;
    }
    return b.word.memory.reps - a.word.memory.reps;
  });

  const baseRadius = items.length > 60 ? 4.5 : items.length > 30 ? 5.5 : 6.5;
  const placed: PlacedNode[] = [];

  for (let idx = 0; idx < sorted.length; idx++) {
    const item = sorted[idx]!;
    const repBonus = Math.min(2.6, Math.sqrt(Math.max(0, item.word.memory.reps)) * 0.85);
    const r = item.confidence.isUnseen ? Math.max(4.5, baseRadius - 0.5) : baseRadius + repBonus;
    const x = padX + (item.confidence.score / 100) * plotW;

    const candidates: number[] = [centerY];
    for (const other of placed) {
      const dx = Math.abs(x - other.x);
      const minDist = r + other.r + gap;
      if (dx < minDist) {
        const dy = Math.sqrt(minDist * minDist - dx * dx);
        candidates.push(other.y - dy, other.y + dy);
      }
    }

    // Sort candidate y positions by closeness to centerline, breaking ties alternating up/down
    candidates.sort((a, b) => {
      const da = Math.abs(a - centerY);
      const db = Math.abs(b - centerY);
      if (Math.abs(da - db) > 0.5) return da - db;
      return idx % 2 === 0 ? a - b : b - a;
    });

    let chosenY = centerY;
    let foundClean = false;

    for (const cy of candidates) {
      if (cy < minY || cy > maxY) continue;
      let overlaps = false;
      for (const other of placed) {
        const dx = x - other.x;
        const dy = cy - other.y;
        const minDist = r + other.r + gap - 0.25;
        if (dx * dx + dy * dy < minDist * minDist) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) {
        chosenY = cy;
        foundClean = true;
        break;
      }
    }

    if (!foundClean) {
      // Deterministic gentle vertical jitter inside bounds when tightly packed (e.g. many 0% unseen words)
      const spread = (maxY - minY) * 0.82;
      const hash = ((idx * 37) % 100) / 100 - 0.5;
      chosenY = Math.max(minY, Math.min(maxY, centerY + hash * spread));
    }

    placed.push({ item, x, y: chosenY, r });
  }

  return placed;
}

export function MemoryFieldChart({
  items,
  selectedWordId,
  onSelectWord,
  theme,
}: {
  items: WordConfidenceItem[];
  selectedWordId: string | null;
  onSelectWord: (wordId: string) => void;
  theme: SmaraTheme;
}) {
  const [width, setWidth] = useState(320);
  const height = 216;
  const padX = 20;
  const plotBottom = height - 28;
  const plotW = Math.max(100, width - padX * 2);

  const nodes = useMemo(() => computeBeeswarm(items, width, height), [items, width]);

  const selectedNode = useMemo(
    () => (selectedWordId ? nodes.find((n) => n.item.word.id === selectedWordId) ?? null : null),
    [nodes, selectedWordId],
  );

  // When nothing is explicitly selected, lightly annotate strongest & weakest seen word
  const autoCallouts = useMemo(() => {
    if (selectedNode) return [];
    const seen = nodes.filter((n) => !n.item.confidence.isUnseen);
    if (seen.length === 0) return [];
    const strongest = seen[0]!;
    const weakest = seen[seen.length - 1]!;
    if (strongest.item.word.id === weakest.item.word.id) return [strongest];
    if (Math.abs(strongest.x - weakest.x) < 90) return [strongest];
    return [weakest, strongest];
  }, [nodes, selectedNode]);

  const ticks = [
    { value: 0, label: "unseen", anchor: "start" as const },
    { value: 30, label: "fading", anchor: "middle" as const },
    { value: 65, label: "settling", anchor: "middle" as const },
    { value: 92, label: "rooted", anchor: "end" as const },
  ];

  const guideValues = [0, 50, 80, 100];

  return (
    <View
      onLayout={(e) => {
        const nextW = Math.round(e.nativeEvent.layout.width);
        if (nextW > 0 && nextW !== width) setWidth(nextW);
      }}
      style={{ width: "100%", height }}
    >
      <Svg width={width} height={height}>
        {/* Hairline vertical guides */}
        {guideValues.map((v) => {
          const gx = padX + (v / 100) * plotW;
          return (
            <Line
              key={`guide-${v}`}
              x1={gx}
              y1={16}
              x2={gx}
              y2={plotBottom}
              stroke={theme.border}
              strokeWidth={1}
              strokeDasharray={v === 0 || v === 100 ? undefined : "3 4"}
            />
          );
        })}

        {/* Baseline */}
        <Line
          x1={padX}
          y1={plotBottom}
          x2={width - padX}
          y2={plotBottom}
          stroke={theme.border}
          strokeWidth={1}
        />

        {/* Selected word vertical drop guide */}
        {selectedNode ? (
          <Line
            x1={selectedNode.x}
            y1={selectedNode.y}
            x2={selectedNode.x}
            y2={plotBottom}
            stroke={theme.text}
            strokeOpacity={0.22}
            strokeWidth={1}
            strokeDasharray="2 3"
          />
        ) : null}

        {/* Axis labels */}
        {ticks.map((t) => {
          const tx = padX + (t.value / 100) * plotW;
          return (
            <SvgText
              key={t.label}
              x={tx}
              y={height - 9}
              fontSize={10.5}
              fontFamily={theme.sansMedium}
              fill={theme.textSubtle}
              textAnchor={t.anchor}
            >
              {t.label}
            </SvgText>
          );
        })}

        {/* Beeswarm dots */}
        {nodes.map((node) => {
          const isSelected = node.item.word.id === selectedWordId;
          const isDimmed = selectedWordId !== null && !isSelected;
          const color = getBandColor(node.item.confidence.band, theme);
          const isUnseen = node.item.confidence.isUnseen;

          return (
            <G key={node.item.word.id}>
              {isSelected ? (
                <Circle
                  cx={node.x}
                  cy={node.y}
                  r={node.r + 5}
                  fill="none"
                  stroke={theme.text}
                  strokeWidth={1.5}
                  strokeOpacity={0.85}
                />
              ) : null}

              <Circle
                cx={node.x}
                cy={node.y}
                r={isSelected ? node.r + 1.2 : node.r}
                fill={isUnseen ? theme.surface : color}
                fillOpacity={isDimmed ? 0.28 : isUnseen ? 1 : 0.9}
                stroke={isUnseen ? color : theme.surface}
                strokeWidth={isUnseen ? 1.4 : 1.2}
                strokeDasharray={isUnseen ? "2 2" : undefined}
                strokeOpacity={isDimmed ? 0.35 : 0.95}
              />

              {/* Generous invisible hit area for mobile touch */}
              <Circle
                cx={node.x}
                cy={node.y}
                r={Math.max(node.r + 10, 17)}
                fill="transparent"
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  onSelectWord(node.item.word.id);
                }}
              />
            </G>
          );
        })}

        {/* Subtle automatic landmark labels when nothing is selected */}
        {autoCallouts.map((node) => {
          const label = node.item.word.lemma.toLowerCase();
          const anchor =
            node.x > width - 85 ? "end" : node.x < 85 ? "start" : "middle";
          const labelY = node.y < 52 ? node.y + node.r + 14 : node.y - node.r - 8;
          return (
            <SvgText
              key={`auto-${node.item.word.id}`}
              x={node.x}
              y={labelY}
              fontSize={10.5}
              fontFamily={theme.sansMedium}
              fill={theme.textMuted}
              textAnchor={anchor}
            >
              {label}
            </SvgText>
          );
        })}

        {/* Active selection floating callout pill */}
        {selectedNode ? (() => {
          const text = `${selectedNode.item.word.lemma.toLowerCase()} · ${selectedNode.item.confidence.score}`;
          const pillW = Math.min(width - 24, Math.max(76, text.length * 6.8 + 20));
          const pillH = 22;
          const clampedX = Math.max(
            12,
            Math.min(width - pillW - 12, selectedNode.x - pillW / 2),
          );
          const aboveY = selectedNode.y - selectedNode.r - pillH - 10;
          const pillY = aboveY >= 4 ? aboveY : selectedNode.y + selectedNode.r + 10;

          return (
            <G pointerEvents="none">
              <Rect
                x={clampedX}
                y={pillY}
                width={pillW}
                height={pillH}
                rx={11}
                fill={theme.dockBg}
              />
              <SvgText
                x={clampedX + pillW / 2}
                y={pillY + 14.5}
                fontSize={11}
                fontFamily={theme.sansMedium}
                fill="#FFFFFF"
                textAnchor="middle"
              >
                {text}
              </SvgText>
            </G>
          );
        })() : null}
      </Svg>
    </View>
  );
}
