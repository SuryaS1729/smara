import type { ConfidenceBand, MemoryCurvePoint } from "@smara/core";
import React, { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import type { SmaraTheme } from "../theme";
import { getBandColor } from "./MemoryFieldChart";

export function ForgettingCurveChart({
  points,
  band,
  isUnseen,
  theme,
  height = 104,
}: {
  points: MemoryCurvePoint[];
  band: ConfidenceBand;
  isUnseen: boolean;
  theme: SmaraTheme;
  height?: number;
}) {
  const [width, setWidth] = useState(280);
  const padLeft = 28;
  const padRight = 12;
  const padTop = 12;
  const padBottom = 22;
  const plotW = Math.max(80, width - padLeft - padRight);
  const plotH = Math.max(40, height - padTop - padBottom);
  const horizon = points.length > 0 ? Math.max(1, points[points.length - 1]!.day) : 30;
  const strokeColor = getBandColor(band, theme);

  const { linePath, areaPath, startPt, endPt } = useMemo(() => {
    if (points.length === 0 || isUnseen) {
      return { linePath: "", areaPath: "", startPt: null, endPt: null };
    }

    const coords = points.map((p) => ({
      x: padLeft + (p.day / horizon) * plotW,
      y: padTop + (1 - Math.max(0, Math.min(1, p.retention))) * plotH,
    }));

    const dLine = coords
      .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");

    const baselineY = padTop + plotH;
    const first = coords[0]!;
    const last = coords[coords.length - 1]!;
    const dArea = `${dLine} L ${last.x.toFixed(1)} ${baselineY.toFixed(1)} L ${first.x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

    return {
      linePath: dLine,
      areaPath: dArea,
      startPt: first,
      endPt: last,
    };
  }, [points, isUnseen, horizon, plotW, plotH]);

  const midY = padTop + plotH * 0.5;
  const bottomY = padTop + plotH;

  return (
    <View
      onLayout={(e) => {
        const nextW = Math.round(e.nativeEvent.layout.width);
        if (nextW > 0 && nextW !== width) setWidth(nextW);
      }}
      style={{ width: "100%", height }}
    >
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="memory-curve-fill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={strokeColor} stopOpacity="0.18" />
            <Stop offset="1" stopColor={strokeColor} stopOpacity="0.01" />
          </LinearGradient>
        </Defs>

        {/* 100%, 50%, 0% reference hairlines */}
        <Line
          x1={padLeft}
          y1={padTop}
          x2={width - padRight}
          y2={padTop}
          stroke={theme.border}
          strokeWidth={1}
          strokeDasharray="2 4"
        />
        <Line
          x1={padLeft}
          y1={midY}
          x2={width - padRight}
          y2={midY}
          stroke={theme.border}
          strokeWidth={1}
          strokeDasharray="3 4"
        />
        <Line
          x1={padLeft}
          y1={bottomY}
          x2={width - padRight}
          y2={bottomY}
          stroke={theme.border}
          strokeWidth={1}
        />

        {/* Y-axis subtle labels */}
        <SvgText
          x={padLeft - 6}
          y={padTop + 3.5}
          fontSize={9.5}
          fontFamily={theme.sansRegular}
          fill={theme.textSubtle}
          textAnchor="end"
        >
          100
        </SvgText>
        <SvgText
          x={padLeft - 6}
          y={midY + 3.5}
          fontSize={9.5}
          fontFamily={theme.sansRegular}
          fill={theme.textSubtle}
          textAnchor="end"
        >
          50
        </SvgText>

        {/* X-axis ticks */}
        {[
          { day: 0, label: "now", anchor: "start" as const },
          { day: 7, label: "7d", anchor: "middle" as const },
          { day: 14, label: "14d", anchor: "middle" as const },
          { day: 30, label: "30d", anchor: "end" as const },
        ].map((tick) => {
          const tx = padLeft + (Math.min(tick.day, horizon) / horizon) * plotW;
          return (
            <SvgText
              key={tick.label}
              x={tx}
              y={height - 5}
              fontSize={9.5}
              fontFamily={theme.sansRegular}
              fill={theme.textSubtle}
              textAnchor={tick.anchor}
            >
              {tick.label}
            </SvgText>
          );
        })}

        {isUnseen ? (
          <Line
            x1={padLeft}
            y1={bottomY - 2}
            x2={width - padRight}
            y2={bottomY - 2}
            stroke={theme.textSubtle}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            strokeOpacity={0.5}
          />
        ) : (
          <>
            <Path d={areaPath} fill="url(#memory-curve-fill)" />
            <Path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {startPt ? (
              <Circle
                cx={startPt.x}
                cy={startPt.y}
                r={3.5}
                fill={strokeColor}
                stroke={theme.surface}
                strokeWidth={1.5}
              />
            ) : null}
            {endPt ? (
              <Circle
                cx={endPt.x}
                cy={endPt.y}
                r={2.5}
                fill={strokeColor}
                fillOpacity={0.75}
              />
            ) : null}
          </>
        )}
      </Svg>
    </View>
  );
}
