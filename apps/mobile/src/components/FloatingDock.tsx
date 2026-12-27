import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import * as Haptics from "expo-haptics";
import { Plus } from "lucide-react-native";
import React, { useEffect, useRef } from "react";
import { Animated, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { PILL_SHADOW, useSmaraTheme } from "../theme";

interface FloatingDockProps extends BottomTabBarProps {
  onPressAdd: () => void;
}

const PILL_PADDING = 6;
const SLOT_SIZE = 42;
const SLOT_GAP = 12;
const SLOT_STEP = SLOT_SIZE + SLOT_GAP;

function ClipboardIcon({ color = "#FFFFFF", height = 18 }: { color?: string; height?: number }) {
  const width = Math.round((height * 14) / 17);
  return (
    <Svg width={width} height={height} viewBox="0 0 14 17" fill="none">
      <Path
        d="M3.855 1.7793H10.0826C11.8023 1.7793 13.1964 3.17339 13.1964 4.89309V12.1586C13.1964 13.8783 11.8023 15.2724 10.0826 15.2724H3.855C2.1353 15.2724 0.741211 13.8783 0.741211 12.1586V4.89309C0.741211 3.17339 2.1353 1.7793 3.855 1.7793Z"
        stroke={color}
        strokeWidth={1.48276}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M8.78531 0.741211H5.15255C5.00924 0.741211 4.89307 0.857385 4.89307 1.00069V2.55759C4.89307 2.7009 5.00924 2.81707 5.15255 2.81707H8.78531C8.92862 2.81707 9.04479 2.7009 9.04479 2.55759V1.00069C9.04479 0.857385 8.92862 0.741211 8.78531 0.741211Z"
        fill={color}
        stroke={color}
        strokeWidth={1.48276}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function HomeIcon({
  color = "#FFFFFF",
  windowColor = "#333333",
  size = 18,
}: {
  color?: string;
  windowColor?: string;
  size?: number;
}) {
  const height = Math.round((size * 18) / 17);
  return (
    <Svg width={size} height={height} viewBox="0 0 17 18" fill="none">
      <Path
        d="M1.02322 5.97597L8.34064 0.555664L15.6581 5.97597C15.9521 6.19394 16.1251 6.53761 16.1251 6.90319V14.3947C16.1251 15.6691 15.093 16.7013 13.8186 16.7013H8.03244V11.3943C8.03244 10.4387 7.25776 9.66406 6.30215 9.66406C5.34654 9.66406 4.57185 10.4387 4.57185 11.3943V16.7013H2.86267C1.58832 16.7013 0.556152 15.6691 0.556152 14.3947V6.90319C0.556152 6.53761 0.729141 6.19394 1.02322 5.97597Z"
        fill={color}
      />
      <Path
        d="M4.59277 16.7018V11.5121C4.59277 10.5568 5.3673 9.78223 6.32266 9.78223C7.27802 9.78223 8.05254 10.5568 8.05254 11.5121V16.7018"
        stroke={color}
        strokeWidth={1.11207}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M10.9355 9.78223H12.6654"
        stroke={windowColor}
        strokeWidth={1.11207}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M1.02322 5.97597L8.34064 0.555664L15.6581 5.97597C15.9521 6.19394 16.1251 6.53761 16.1251 6.90319V14.3947C16.1251 15.6691 15.093 16.7013 13.8186 16.7013H2.86267C1.58832 16.7013 0.556152 15.6691 0.556152 14.3947V6.90319C0.556152 6.53761 0.729141 6.19394 1.02322 5.97597Z"
        stroke={color}
        strokeWidth={1.11207}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M13.8184 1.70898V4.61404"
        stroke={color}
        strokeWidth={1.11207}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function GamesIcon({ color = "#444444", size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 17 17" fill="none">
      <Path
        d="M1.70941 1.04492H4.59255C5.22948 1.04492 5.74581 1.56125 5.74581 2.19818V5.08132C5.74581 5.71825 5.22948 6.23458 4.59255 6.23458H1.70941C1.07248 6.23458 0.556152 5.71825 0.556152 5.08132V2.19818C0.556152 1.56125 1.07248 1.04492 1.70941 1.04492Z"
        stroke={color}
        strokeWidth={1.11207}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M15.2604 12.8656C15.2604 14.4579 13.9696 15.7487 12.3773 15.7487C10.785 15.7487 9.49414 14.4579 9.49414 12.8656C9.49414 11.2732 10.785 9.98242 12.3773 9.98242C13.9696 9.98242 15.2604 11.2732 15.2604 12.8656Z"
        stroke={color}
        strokeWidth={1.11207}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M5.74581 10.2705L0.556152 15.4602"
        stroke={color}
        strokeWidth={1.11207}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M0.556152 10.2705L5.74581 15.4602"
        stroke={color}
        strokeWidth={1.11207}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M11.8777 0.84369L9.26444 5.36907C9.04301 5.7531 9.3198 6.23401 9.7638 6.23401H14.9892C15.4332 6.23401 15.71 5.7531 15.4886 5.36907L12.8753 0.84369C12.6539 0.459655 12.098 0.459655 11.8766 0.84369H11.8777Z"
        stroke={color}
        strokeWidth={1.11207}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function routeToSlotIndex(routeName: string | undefined): 0 | 1 | 2 {
  if (routeName === "Today") return 0;
  if (routeName === "Practice") return 2;
  return 1;
}

function triggerTabSwitchHaptic() {
  if (Platform.OS === "android") {
    Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click).catch(() =>
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
    );
    return;
  }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

function triggerAddHaptic() {
  if (Platform.OS === "android") {
    Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Virtual_Key).catch(() =>
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}),
    );
    return;
  }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

export function FloatingDock({ state, navigation, onPressAdd }: FloatingDockProps) {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const activeRoute = state.routes[state.index]?.name;
  const activeSlot = routeToSlotIndex(activeRoute);
  const isHome = activeSlot === 1;

  const slideAnim = useRef(new Animated.Value(activeSlot * SLOT_STEP)).current;
  const centerMorphAnim = useRef(new Animated.Value(isHome ? 1 : 0)).current;
  const lastHapticSlotRef = useRef<0 | 1 | 2>(activeSlot);

  useEffect(() => {
    if (lastHapticSlotRef.current !== activeSlot) {
      lastHapticSlotRef.current = activeSlot;
      triggerTabSwitchHaptic();
    }

    const animation = Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: activeSlot * SLOT_STEP,
        damping: 42,
        stiffness: 1200,
        mass: 0.32,
        overshootClamping: true,
        useNativeDriver: true,
      }),
      Animated.spring(centerMorphAnim, {
        toValue: isHome ? 1 : 0,
        damping: 44,
        stiffness: 1300,
        mass: 0.3,
        overshootClamping: true,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [activeSlot, isHome, slideAnim, centerMorphAnim]);

  const isReading = activeSlot === 0;
  const isPractice = activeSlot === 2;

  const goTo = (name: "Home" | "Today" | "Practice") => {
    const target = state.routes.find((r) => r.name === name);
    if (!target) return;
    const event = navigation.emit({
      type: "tabPress",
      target: target.key,
      canPreventDefault: true,
    });
    if (!event.defaultPrevented) {
      if (name === "Practice") {
        navigation.navigate(name, { focusWordId: undefined });
      } else {
        navigation.navigate(name);
      }
    }
  };

  const handlePressReading = () => {
    if (isReading) return;
    lastHapticSlotRef.current = 0;
    triggerTabSwitchHaptic();
    goTo("Today");
  };

  const handlePressCenter = () => {
    if (isHome) {
      triggerAddHaptic();
      onPressAdd();
    } else {
      lastHapticSlotRef.current = 1;
      triggerTabSwitchHaptic();
      goTo("Home");
    }
  };

  const handlePressPractice = () => {
    if (isPractice) return;
    lastHapticSlotRef.current = 2;
    triggerTabSwitchHaptic();
    goTo("Practice");
  };

  const plusScale = centerMorphAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 1],
    extrapolate: "clamp",
  });
  const plusRotate = centerMorphAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["-45deg", "0deg"],
    extrapolate: "clamp",
  });
  const homeOpacity = centerMorphAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
    extrapolate: "clamp",
  });
  const homeScale = centerMorphAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.55],
    extrapolate: "clamp",
  });

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: Math.max(insets.bottom, 16) + 12,
        alignItems: "center",
      }}
    >
      <View
        style={[
          {
            backgroundColor: theme.surface,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: "rgba(0, 0, 0, 0.04)",
            padding: PILL_PADDING,
            flexDirection: "row",
            alignItems: "center",
            gap: SLOT_GAP,
          },
          PILL_SHADOW,
        ]}
      >
        {/* Sliding active indicator circle */}
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: PILL_PADDING,
            top: PILL_PADDING,
            width: SLOT_SIZE,
            height: SLOT_SIZE,
            borderRadius: SLOT_SIZE / 2,
            backgroundColor: theme.accentSoft,
            transform: [{ translateX: slideAnim }],
          }}
        />

        {/* Slot 0: Daily Reading */}
        <Pressable
          onPress={handlePressReading}
          accessibilityRole="tab"
          accessibilityState={{ selected: isReading }}
          accessibilityLabel="Daily reading"
          hitSlop={8}
          style={({ pressed }) => ({
            width: SLOT_SIZE,
            height: SLOT_SIZE,
            borderRadius: SLOT_SIZE / 2,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.76 : 1,
            transform: [{ scale: pressed ? 0.92 : 1 }],
          })}
        >
          <ClipboardIcon
            color={isReading ? theme.dockIcon : theme.dockIconMuted}
            height={18}
          />
        </Pressable>

        {/* Slot 1: Add Word (on Home) / Home (on other screens) */}
        <Pressable
          onPress={handlePressCenter}
          accessibilityRole={isHome ? "button" : "tab"}
          accessibilityState={isHome ? undefined : { selected: false }}
          accessibilityLabel={isHome ? "Add a word" : "Home"}
          hitSlop={8}
          style={({ pressed }) => ({
            width: SLOT_SIZE,
            height: SLOT_SIZE,
            borderRadius: SLOT_SIZE / 2,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.76 : 1,
            transform: [{ scale: pressed ? 0.92 : 1 }],
          })}
        >
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              opacity: centerMorphAnim,
              transform: [{ scale: plusScale }, { rotate: plusRotate }],
            }}
          >
            <Plus size={20} strokeWidth={2} color={theme.dockIcon} />
          </Animated.View>

          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              opacity: homeOpacity,
              transform: [{ scale: homeScale }],
            }}
          >
            <HomeIcon color={theme.dockIconMuted} windowColor={theme.surface} size={18} />
          </Animated.View>
        </Pressable>

        {/* Slot 2: Sentence Practice / Games */}
        <Pressable
          onPress={handlePressPractice}
          accessibilityRole="tab"
          accessibilityState={{ selected: isPractice }}
          accessibilityLabel="Sentence practice"
          hitSlop={8}
          style={({ pressed }) => ({
            width: SLOT_SIZE,
            height: SLOT_SIZE,
            borderRadius: SLOT_SIZE / 2,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.76 : 1,
            transform: [{ scale: pressed ? 0.92 : 1 }],
          })}
        >
          <GamesIcon
            color={isPractice ? theme.dockIcon : theme.dockIconMuted}
            size={18}
          />
        </Pressable>
      </View>
    </View>
  );
}
