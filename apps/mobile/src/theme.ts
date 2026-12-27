import { Platform, type ViewStyle } from "react-native";
import { useAppearanceStore } from "./store/useAppearanceStore";

export interface SmaraTheme {
  bg: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  accent: string;
  accentSoft: string;
  dockBg: string;
  dockIcon: string;
  dockIconMuted: string;
  highlightBg: string;
  highlightBorder: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  serifFont: string;
  serifBodyRegular: string;
  serifBodySemiBold: string;
  brandFont: string;
  legalFont: string;
  sansRegular: string;
  sansMedium: string;
  sansSemiBold: string;
  sansBold: string;
}

export const SMARA_THEME: SmaraTheme = {
  bg: "#FFFFFF",
  surface: "#FFFFFF",
  surfaceMuted: "#F6F6F6",
  border: "#ECECEC",
  text: "#111111",
  textMuted: "#5F5F5F",
  textSubtle: "#737373",
  accent: "#333333",
  accentSoft: "#F2F2F2",
  dockBg: "#333333",
  dockIcon: "#333333",
  dockIconMuted: "#949494",
  highlightBg: "rgba(252, 246, 185, 0.35)",
  highlightBorder: "#222222",
  success: "#2D6A4F",
  successSoft: "#EDF6F0",
  warning: "#A66A15",
  warningSoft: "rgba(245, 224, 145, 0.32)",
  danger: "#B83B3B",
  dangerSoft: "#FCECEC",
  serifFont: "Recoleta",
  serifBodyRegular: "Newsreader_400Regular",
  serifBodySemiBold: "Newsreader_600SemiBold",
  brandFont: "Grandstander_400Regular",
  legalFont: "PoorStory_400Regular",
  sansRegular: "Inter_400Regular",
  sansMedium: "Inter_500Medium",
  sansSemiBold: "Inter_600SemiBold",
  sansBold: "Inter_700Bold",
};

export const SMARA_MONO_THEME: SmaraTheme = {
  ...SMARA_THEME,
  highlightBg: "#F0F0F0",
  highlightBorder: "#111111",
  success: "#222222",
  successSoft: "#EEEEEE",
  warning: "#444444",
  warningSoft: "#EAEAEA",
  danger: "#1A1A1A",
  dangerSoft: "#E6E6E6",
};

export const PILL_SHADOW: ViewStyle = Platform.select({
  ios: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
  },
  android: {
    boxShadow: "0px 4px 12px 0px rgba(0, 0, 0, 0.06)",
  },
  default: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
  },
}) as ViewStyle;

export const CARD_SHADOW: ViewStyle = Platform.select({
  ios: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
  },
  android: {
    boxShadow: "0px 6px 18px 0px rgba(0, 0, 0, 0.045)",
  },
  default: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
  },
}) as ViewStyle;

export const DOCK_SHADOW: ViewStyle = Platform.select({
  ios: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
  },
  android: {
    boxShadow: "0px 6px 16px 0px rgba(0, 0, 0, 0.07)",
  },
  default: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
  },
}) as ViewStyle;

export function useSmaraTheme(): SmaraTheme {
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);
  return blackAndWhite ? SMARA_MONO_THEME : SMARA_THEME;
}
