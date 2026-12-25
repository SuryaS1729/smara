import type { WordWithMemory } from "@smara/core";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Trash2, X } from "lucide-react-native";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { AppBottomSheet } from "../components/AppBottomSheet";
import { InfiniteTickerRow, type TickerItem } from "../components/InfiniteTickerRow";
import { useDeleteWord, useWordsQuery } from "../hooks/useWords";
import { smaraApi } from "../lib/api";
import { authClient } from "../lib/auth-client";
import type { RootStackParamList } from "../navigation/types";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { PILL_SHADOW, useSmaraTheme } from "../theme";

const STARTER_SUGGESTIONS = [
  "pulchritudinous",
  "panacea",
  "lissome",
  "perspicacious",
  "epiphany",
  "aubade",
  "opulent",
  "gossamer",
  "sonder",
  "halcyon",
  "mellifluous",
  "petrichor",
];

type PillItem =
  | { kind: "saved"; word: WordWithMemory }
  | { kind: "suggestion"; lemma: string };

function EdgeFade({ side, bg }: { side: "left" | "right"; bg: string }) {
  const gradId = `edge-fade-${side}`;
  return (
    <View
      pointerEvents="none"
      style={[
        styles.edgeFade,
        side === "left" ? styles.edgeFadeLeft : styles.edgeFadeRight,
      ]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop
              offset="0%"
              stopColor={bg}
              stopOpacity={side === "left" ? "1" : "0"}
            />
            <Stop
              offset="100%"
              stopColor={bg}
              stopOpacity={side === "left" ? "0" : "1"}
            />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradId})`} />
      </Svg>
    </View>
  );
}

export function HomeScreen() {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);
  const [selectedWord, setSelectedWord] = useState<WordWithMemory | null>(null);
  const [wordSheetOpen, setWordSheetOpen] = useState(false);
  const [addingSuggestion, setAddingSuggestion] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState(false);

  const avatarUri = !avatarError ? session?.user?.image ?? null : null;
  const avatarInitial = (
    session?.user?.name?.trim()?.[0] ??
    session?.user?.email?.trim()?.[0] ??
    "S"
  ).toUpperCase();

  const wordsQuery = useWordsQuery("all");

  const quickAddMutation = useMutation({
    mutationFn: (lemma: string) => smaraApi.addWord(lemma),
    onMutate: (lemma) => setAddingSuggestion(lemma),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
    },
    onError: (err) => {
      Alert.alert(
        "Could not add word",
        err instanceof Error ? err.message : "Please try again.",
      );
    },
    onSettled: () => setAddingSuggestion(null),
  });

  const { confirmDelete } = useDeleteWord({
    onSuccess: () => setWordSheetOpen(false),
  });

  const savedWords = wordsQuery.data?.words ?? [];

  const { row1Items, row2Items, itemMap } = useMemo(() => {
    const savedNormalized = new Set(savedWords.map((w) => w.normalizedLemma));
    const pills: PillItem[] = savedWords
      .slice(0, 16)
      .map((word) => ({ kind: "saved", word }));

    if (pills.length < 12) {
      for (const suggestion of STARTER_SUGGESTIONS) {
        if (pills.length >= 12) break;
        if (!savedNormalized.has(suggestion)) {
          pills.push({ kind: "suggestion", lemma: suggestion });
        }
      }
    }

    const map = new Map<string, PillItem>();
    const r1: TickerItem[] = [];
    const r2: TickerItem[] = [];

    pills.forEach((pill, idx) => {
      const key = pill.kind === "saved" ? pill.word.id : `s-${pill.lemma}`;
      const label =
        pill.kind === "saved"
          ? pill.word.lemma.toLowerCase()
          : addingSuggestion === pill.lemma
            ? `adding ${pill.lemma}...`
            : pill.lemma;
      map.set(key, pill);
      const tickerItem: TickerItem = {
        key,
        label,
        muted: pill.kind === "suggestion",
      };
      if (idx % 2 === 0) r1.push(tickerItem);
      else r2.push(tickerItem);
    });

    return { row1Items: r1, row2Items: r2, itemMap: map };
  }, [savedWords, addingSuggestion]);

  const activeWord = useMemo(() => {
    if (!selectedWord) return null;
    return savedWords.find((w) => w.id === selectedWord.id) ?? selectedWord;
  }, [selectedWord, savedWords]);

  const handleTickerPress = (tickerItem: TickerItem) => {
    const item = itemMap.get(tickerItem.key);
    if (!item) return;

    Haptics.selectionAsync().catch(() => {});
    if (item.kind === "saved") {
      setSelectedWord(item.word);
      setWordSheetOpen(true);
      return;
    }
    if (addingSuggestion) return;
    Alert.alert(
      `add "${item.lemma}"?`,
      "Save this word to your vault so it appears in your daily reading.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Add", onPress: () => quickAddMutation.mutate(item.lemma) },
      ],
    );
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.bg,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "flex-end",
          alignItems: "center",
          paddingHorizontal: 22,
          paddingTop: 10,
        }}
      >
        <Pressable
          onPress={() => navigation.navigate("Progress")}
          hitSlop={12}
          accessibilityLabel="Progress and settings"
          style={({ pressed }) => [
            {
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: theme.surfaceMuted,
              borderWidth: 1,
              borderColor: "rgba(0, 0, 0, 0.06)",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
              opacity: pressed ? 0.72 : 1,
              transform: [{ scale: pressed ? 0.95 : 1 }],
            },
            PILL_SHADOW,
          ]}
        >
          {avatarUri ? (
            <Image
              source={{ uri: avatarUri }}
              onError={() => setAvatarError(true)}
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
              }}
            />
          ) : (
            <Text
              style={{
                fontFamily: theme.sansSemiBold,
                fontSize: 13,
                color: theme.textMuted,
              }}
            >
              {avatarInitial}
            </Text>
          )}
        </Pressable>
      </View>

      <View
        style={{
          flex: 1,
          justifyContent: "center",
          paddingBottom: 112,
        }}
      >
        <View style={{ paddingHorizontal: 28, alignItems: "center", marginBottom: 52 }}>
          <Text
            style={{
              fontFamily: theme.serifFont,
              fontSize: 33,
              lineHeight: 42,
              letterSpacing: -0.4,
              color: theme.text,
              textAlign: "center",
            }}
          >
            what did you learn today?
          </Text>
        </View>

        {wordsQuery.isLoading ? (
          <View style={{ height: 136, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator size="small" color={theme.textSubtle} />
          </View>
        ) : (
          <View style={{ position: "relative", gap: 4 }}>
            <InfiniteTickerRow
              items={row1Items}
              duration={42000}
              onPressItem={handleTickerPress}
            />
            <InfiniteTickerRow
              items={row2Items}
              duration={36000}
              reverse
              onPressItem={handleTickerPress}
            />
            <EdgeFade side="left" bg={theme.bg} />
            <EdgeFade side="right" bg={theme.bg} />
          </View>
        )}

        <View style={{ alignItems: "center", marginTop: 34, minHeight: 28 }}>
          {savedWords.length > 0 ? (
            <Pressable
              onPress={() => navigation.navigate("Vault")}
              hitSlop={10}
              style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}
            >
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 11.5,
                  color: theme.textSubtle,
                  textDecorationLine: "underline",
                }}
              >
                view all {savedWords.length} {savedWords.length === 1 ? "word" : "words"}
              </Text>
            </Pressable>
          ) : (
            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 13,
                color: theme.textSubtle,
              }}
            >
              tap + below or any word above to start
            </Text>
          )}
        </View>
      </View>

      <AppBottomSheet
        visible={wordSheetOpen && activeWord !== null}
        onClose={() => setWordSheetOpen(false)}
        onClosed={() => setSelectedWord(null)}
        accessibilityLabel="Close word details"
      >
        {activeWord ? (
          <>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "flex-start",
              }}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text
                  style={{
                    fontFamily: theme.serifFont,
                    fontSize: 28,
                    color: theme.text,
                    letterSpacing: -0.3,
                  }}
                >
                  {activeWord.lemma}
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13,
                    color: theme.textMuted,
                    marginTop: 2,
                  }}
                >
                  {activeWord.partOfSpeech}
                  {activeWord.phonetic ? ` · ${activeWord.phonetic}` : ""} ·{" "}
                  {activeWord.register}
                </Text>
              </View>

              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Pressable
                  onPress={() => confirmDelete(activeWord)}
                  hitSlop={8}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: theme.surfaceMuted,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Trash2 size={15} color={theme.textMuted} />
                </Pressable>
                <Pressable
                  onPress={() => setWordSheetOpen(false)}
                  hitSlop={8}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: theme.surfaceMuted,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <X size={16} color={theme.textMuted} />
                </Pressable>
              </View>
            </View>

            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 15.5,
                lineHeight: 24,
                color: theme.text,
              }}
            >
              {activeWord.definition}
            </Text>

            {activeWord.nuanceNote ? (
              <View
                style={{
                  backgroundColor: theme.surfaceMuted,
                  borderRadius: 14,
                  padding: 14,
                  gap: 4,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansSemiBold,
                    fontSize: 11,
                    letterSpacing: 0.8,
                    textTransform: "uppercase",
                    color: theme.textMuted,
                  }}
                >
                  nuance
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 14,
                    lineHeight: 20,
                    color: theme.text,
                  }}
                >
                  {activeWord.nuanceNote}
                </Text>
              </View>
            ) : null}

            {activeWord.exampleSentence ? (
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 14,
                  lineHeight: 21,
                  color: theme.textMuted,
                }}
              >
                “{activeWord.exampleSentence}”
              </Text>
            ) : null}

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                paddingTop: 4,
              }}
            >
              <View
                style={{
                  backgroundColor:
                    activeWord.status === "mastered"
                      ? theme.successSoft
                      : theme.surfaceMuted,
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                  borderRadius: 999,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansSemiBold,
                    fontSize: 11,
                    color:
                      activeWord.status === "mastered"
                        ? theme.success
                        : theme.textMuted,
                  }}
                >
                  {activeWord.status === "new"
                    ? "new"
                    : `${Math.round(activeWord.retrievability * 100)}% recall`}
                </Text>
              </View>

              <Pressable
                onPress={() => setWordSheetOpen(false)}
                style={{
                  backgroundColor: theme.dockBg,
                  paddingHorizontal: 22,
                  paddingVertical: 11,
                  borderRadius: 999,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 14,
                    color: "#FFFFFF",
                  }}
                >
                  done
                </Text>
              </Pressable>
            </View>
          </>
        ) : null}
      </AppBottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  edgeFade: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 30,
  },
  edgeFadeLeft: {
    left: 0,
  },
  edgeFadeRight: {
    right: 0,
  },
});
