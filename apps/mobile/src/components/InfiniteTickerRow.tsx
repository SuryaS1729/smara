import React, { useEffect, useMemo, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
} from "react-native-reanimated";
import { WordPill, type WordPillTone } from "./WordPill";

const PILL_GAP = 12;
const HORIZONTAL_GESTURE_THRESHOLD = 3;
const VERTICAL_GESTURE_TOLERANCE = 10;
const MOMENTUM_SETTLE_MS = 280;
const MAX_FLICK_VELOCITY = 2.6;

export interface TickerItem {
  key: string;
  label: string;
  muted?: boolean;
  tone?: WordPillTone;
}

function wrapOffset(value: number, travelDistance: number) {
  "worklet";

  if (travelDistance === 0) {
    return 0;
  }

  let next = value;

  while (next > 0) {
    next -= travelDistance;
  }

  while (next <= -travelDistance * 2) {
    next += travelDistance;
  }

  return next;
}

export function InfiniteTickerRow({
  items,
  duration,
  reverse = false,
  onPressItem,
}: {
  items: TickerItem[];
  duration: number;
  reverse?: boolean;
  onPressItem: (item: TickerItem) => void;
}) {
  const [rowWidth, setRowWidth] = useState(0);
  const travelDistance = rowWidth > 0 ? rowWidth + PILL_GAP : 0;
  const baseVelocity =
    travelDistance === 0 ? 0 : ((reverse ? 1 : -1) * travelDistance) / duration;

  const offset = useSharedValue(0);
  const currentVelocity = useSharedValue(0);
  const gestureStartOffset = useSharedValue(0);
  const gestureTranslation = useSharedValue(0);
  const isDragging = useSharedValue(false);

  const handleRowLayout = (event: LayoutChangeEvent) => {
    const nextWidth = Math.round(event.nativeEvent.layout.width);
    if (nextWidth > 0 && nextWidth !== rowWidth) {
      setRowWidth(nextWidth);
    }
  };

  useEffect(() => {
    if (travelDistance === 0) {
      return;
    }

    const initialOffset = -travelDistance;
    offset.value = initialOffset;
    gestureStartOffset.value = initialOffset;
    gestureTranslation.value = 0;
    currentVelocity.value = baseVelocity;
  }, [
    baseVelocity,
    currentVelocity,
    gestureStartOffset,
    gestureTranslation,
    offset,
    travelDistance,
  ]);

  useFrameCallback((frameInfo) => {
    "worklet";

    if (travelDistance === 0 || isDragging.value) {
      return;
    }

    const deltaMs = Math.min(frameInfo.timeSincePreviousFrame ?? 16, 64);
    offset.value = wrapOffset(
      offset.value + currentVelocity.value * deltaMs,
      travelDistance,
    );

    const settleAmount = 1 - Math.exp(-deltaMs / MOMENTUM_SETTLE_MS);
    currentVelocity.value += (baseVelocity - currentVelocity.value) * settleAmount;
  });

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-HORIZONTAL_GESTURE_THRESHOLD, HORIZONTAL_GESTURE_THRESHOLD])
        .failOffsetY([-VERTICAL_GESTURE_TOLERANCE, VERTICAL_GESTURE_TOLERANCE])
        .cancelsTouchesInView(false)
        .onStart(() => {
          if (travelDistance === 0) {
            return;
          }

          isDragging.value = true;
          gestureStartOffset.value = offset.value;
          gestureTranslation.value = 0;
        })
        .onUpdate((event) => {
          if (!isDragging.value) {
            return;
          }

          gestureTranslation.value = event.translationX;
        })
        .onEnd((event) => {
          if (travelDistance === 0) {
            return;
          }

          offset.value = wrapOffset(
            gestureStartOffset.value + event.translationX,
            travelDistance,
          );
          gestureTranslation.value = 0;
          isDragging.value = false;

          const flickVelocity = Math.max(
            -MAX_FLICK_VELOCITY,
            Math.min(MAX_FLICK_VELOCITY, event.velocityX / 1000),
          );
          currentVelocity.value = baseVelocity + flickVelocity;
        })
        .onFinalize(() => {
          if (!isDragging.value) {
            return;
          }

          offset.value = wrapOffset(
            gestureStartOffset.value + gestureTranslation.value,
            travelDistance,
          );
          gestureTranslation.value = 0;
          isDragging.value = false;
          currentVelocity.value = baseVelocity;
        }),
    [
      baseVelocity,
      currentVelocity,
      gestureStartOffset,
      gestureTranslation,
      isDragging,
      offset,
      travelDistance,
    ],
  );

  const tickerTrackStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: isDragging.value
          ? wrapOffset(gestureStartOffset.value + gestureTranslation.value, travelDistance)
          : offset.value,
      },
    ],
  }));

  const renderCopy = (suffix: string) => (
    <View style={styles.rowContent}>
      {items.map((item, idx) => (
        <WordPill
          key={`${item.key}-${suffix}-${idx}`}
          label={item.label}
          muted={item.muted}
          tone={item.tone}
          onPress={() => onPressItem(item)}
        />
      ))}
    </View>
  );

  if (rowWidth === 0) {
    return (
      <View style={styles.viewport}>
        <View onLayout={handleRowLayout} style={[styles.rowContent, styles.measureRow]}>
          {items.map((item) => (
            <WordPill
              key={item.key}
              label={item.label}
              muted={item.muted}
              tone={item.tone}
              onPress={() => onPressItem(item)}
            />
          ))}
        </View>
      </View>
    );
  }

  return (
    <GestureDetector gesture={panGesture}>
      <View style={styles.viewport}>
        <Animated.View style={[styles.track, tickerTrackStyle]}>
          {renderCopy("leading")}
          <View onLayout={handleRowLayout}>{renderCopy("center")}</View>
          {renderCopy("trailing")}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  viewport: {
    overflow: "hidden",
    width: "100%",
  },
  track: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: PILL_GAP,
  },
  measureRow: {
    alignSelf: "flex-start",
  },
  rowContent: {
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: PILL_GAP,
  },
});
