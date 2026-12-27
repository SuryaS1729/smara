import {
  computeWordConfidence,
  predictMemoryCurve,
  type ConfidenceBand,
} from "@smara/core/mastery";
import { useNavigation } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import { ArrowDownUp, ArrowRight, Volume2, X } from "lucide-react-native";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBottomSheet } from "../components/AppBottomSheet";
import { ForgettingCurveChart } from "../components/ForgettingCurveChart";
import {
  getBandColor,
  getBandLabel,
  MemoryFieldChart,
  type WordConfidenceItem,
} from "../components/MemoryFieldChart";
import { ScreenHeader } from "../components/ScreenHeader";
import { useWordsQuery } from "../hooks/useWords";
import { speakWord, stopSpeech } from "../lib/speech";
import { CARD_SHADOW, useSmaraTheme } from "../theme";

type BandFilter = "all" | ConfidenceBand;
type SortOrder = "weakest" | "strongest";

const BAND_ORDER: ConfidenceBand[] = ["rooted", "settling", "fading", "unseen"];

function formatStabilityInsight(item: WordConfidenceItem): string {
  const { confidence, word } = item;
  if (confidence.isUnseen) {
    return "waiting for its first story";
  }
  const days = Math.max(1, Math.round(confidence.stabilityDays));
  const encounters = word.memory.reps;
  const encLabel = encounters === 1 ? "1 encounter" : `${encounters} encounters`;
  if (confidence.band === "rooted") {
    return `holds ~${days}d · ${encLabel}`;
  }
  if (confidence.band === "settling") {
    return `${confidence.retrievabilityPct}% recall now · ${encLabel}`;
  }
  return `resurfaces soon · ${confidence.retrievabilityPct}% recall now`;
}

export function MemoryMapScreen() {
  const theme = useSmaraTheme();
  const navigation = useNavigation();
  const wordsQuery = useWordsQuery("all");

  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [sheetWordId, setSheetWordId] = useState<string | null>(null);
  const [bandFilter, setBandFilter] = useState<BandFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("weakest");
  const [speaking, setSpeaking] = useState(false);

  const items = useMemo<WordConfidenceItem[]>(() => {
    const raw = wordsQuery.data?.words ?? [];
    return raw
      .filter((w) => w.status !== "archived")
      .map((word) => ({
        word,
        confidence: computeWordConfidence(word.memory, word.retrievability),
      }));
  }, [wordsQuery.data?.words]);

  const counts = useMemo(() => {
    const map: Record<ConfidenceBand, number> = {
      rooted: 0,
      settling: 0,
      fading: 0,
      unseen: 0,
    };
    for (const item of items) {
      map[item.confidence.band] += 1;
    }
    return map;
  }, [items]);

  const avgConfidence = useMemo(() => {
    const seen = items.filter((i) => !i.confidence.isUnseen);
    if (seen.length === 0) return 0;
    const total = seen.reduce((sum, i) => sum + i.confidence.score, 0);
    return Math.round(total / seen.length);
  }, [items]);

  const selectedItem = useMemo(
    () => (selectedWordId ? items.find((i) => i.word.id === selectedWordId) ?? null : null),
    [items, selectedWordId],
  );

  const sheetItem = useMemo(
    () => (sheetWordId ? items.find((i) => i.word.id === sheetWordId) ?? null : null),
    [items, sheetWordId],
  );

  const selectedCurve = useMemo(() => {
    if (!selectedItem) return [];
    return predictMemoryCurve(
      selectedItem.word.memory,
      selectedItem.word.retrievability,
      30,
      15,
    );
  }, [selectedItem]);

  const sheetCurve = useMemo(() => {
    if (!sheetItem) return [];
    return predictMemoryCurve(sheetItem.word.memory, sheetItem.word.retrievability, 30, 15);
  }, [sheetItem]);

  const filteredItems = useMemo(() => {
    const subset =
      bandFilter === "all"
        ? items
        : items.filter((item) => item.confidence.band === bandFilter);
    return [...subset].sort((a, b) => {
      if (sortOrder === "strongest") {
        return b.confidence.score - a.confidence.score;
      }
      // Weakest first, placing fading/low seen words ahead of unseen unless filtered
      if (bandFilter === "all" && a.confidence.isUnseen !== b.confidence.isUnseen) {
        return a.confidence.isUnseen ? 1 : -1;
      }
      return a.confidence.score - b.confidence.score;
    });
  }, [items, bandFilter, sortOrder]);

  const handlePronounce = (lemma: string) => {
    Haptics.selectionAsync().catch(() => {});
    speakWord(lemma, {
      onStart: () => setSpeaking(true),
      onDone: () => setSpeaking(false),
    });
  };

  const handlePracticeWord = (wordId: string) => {
    stopSpeech();
    setSheetWordId(null);
    navigation.navigate("MainTabs", {
      screen: "Practice",
      params: { focusWordId: wordId },
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenHeader onBack={() => navigation.goBack()} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingTop: 8,
          paddingBottom: 48,
          gap: 18,
        }}
        refreshControl={
          <RefreshControl
            refreshing={wordsQuery.isRefetching}
            onRefresh={() => {
              void wordsQuery.refetch();
            }}
            tintColor={theme.textMuted}
          />
        }
      >
        <View style={{ gap: 4 }}>
          <Text
            style={{
              fontFamily: theme.serifFont,
              fontSize: 30,
              lineHeight: 38,
              letterSpacing: -0.3,
              color: theme.text,
            }}
          >
            memory map
          </Text>
          <Text
            style={{
              fontFamily: theme.sansRegular,
              fontSize: 13.5,
              lineHeight: 20,
              color: theme.textSubtle,
            }}
          >
            every word plotted by how deeply it has settled in memory
          </Text>
        </View>

        {wordsQuery.isLoading ? (
          <ActivityIndicator size="small" color={theme.textMuted} style={{ marginTop: 48 }} />
        ) : items.length === 0 ? (
          <View
            style={[
              {
                backgroundColor: theme.surface,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: theme.border,
                padding: 24,
                gap: 8,
              },
              CARD_SHADOW,
            ]}
          >
            <Text
              style={{
                fontFamily: theme.serifFont,
                fontSize: 22,
                color: theme.text,
              }}
            >
              nothing mapped yet
            </Text>
            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 14,
                lineHeight: 21,
                color: theme.textMuted,
              }}
            >
              save a few words and read your daily stories — their confidence scores will emerge
              here automatically.
            </Text>
          </View>
        ) : (
          <>
            {/* Interactive Beeswarm Memory Field Card */}
            <View
              style={[
                {
                  backgroundColor: theme.surface,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: "rgba(0, 0, 0, 0.045)",
                  paddingTop: 18,
                  paddingBottom: 16,
                  paddingHorizontal: 16,
                  gap: 12,
                },
                CARD_SHADOW,
              ]}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "flex-end",
                  paddingHorizontal: 4,
                }}
              >
                <View style={{ gap: 2 }}>
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 11.5,
                      color: theme.textSubtle,
                    }}
                  >
                    average confidence
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                    <Text
                      style={{
                        fontFamily: theme.serifFont,
                        fontSize: 32,
                        lineHeight: 36,
                        color: theme.text,
                      }}
                    >
                      {avgConfidence}
                    </Text>
                    <Text
                      style={{
                        fontFamily: theme.sansRegular,
                        fontSize: 12.5,
                        color: theme.textSubtle,
                      }}
                    >
                      / 100 · {items.length} {items.length === 1 ? "word" : "words"}
                    </Text>
                  </View>
                </View>

                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 11,
                    color: theme.textSubtle,
                    marginBottom: 4,
                  }}
                >
                  dot size = encounters
                </Text>
              </View>

              <MemoryFieldChart
                items={items}
                selectedWordId={selectedWordId}
                onSelectWord={(id) =>
                  setSelectedWordId((prev) => (prev === id ? null : id))
                }
                theme={theme}
              />

              {/* Inline Selected Word Spotlight & 30-day Forgetting Curve */}
              {selectedItem ? (
                <View
                  style={{
                    backgroundColor: theme.surfaceMuted,
                    borderRadius: 16,
                    padding: 15,
                    gap: 10,
                    marginTop: 2,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 10,
                    }}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                        <Text
                          style={{
                            fontFamily: theme.serifFont,
                            fontSize: 22,
                            color: theme.text,
                          }}
                        >
                          {selectedItem.word.lemma}
                        </Text>
                        <Text
                          style={{
                            fontFamily: theme.sansSemiBold,
                            fontSize: 12.5,
                            color: getBandColor(selectedItem.confidence.band, theme),
                          }}
                        >
                          {selectedItem.confidence.score} ·{" "}
                          {getBandLabel(selectedItem.confidence.band)}
                        </Text>
                      </View>
                      <Text
                        style={{
                          fontFamily: theme.sansRegular,
                          fontSize: 12,
                          color: theme.textMuted,
                        }}
                      >
                        {formatStabilityInsight(selectedItem)}
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setSelectedWordId(null);
                      }}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Clear selection"
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: theme.surface,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <X size={13} color={theme.textMuted} />
                    </Pressable>
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        fontSize: 10.5,
                        color: theme.textSubtle,
                      }}
                    >
                      30-day predicted recall
                    </Text>
                    <ForgettingCurveChart
                      points={selectedCurve}
                      band={selectedItem.confidence.band}
                      isUnseen={selectedItem.confidence.isUnseen}
                      theme={theme}
                      height={92}
                    />
                  </View>

                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <Text
                      numberOfLines={2}
                      style={{
                        flex: 1,
                        fontFamily: theme.sansRegular,
                        fontSize: 12.5,
                        lineHeight: 18,
                        color: theme.textMuted,
                      }}
                    >
                      {selectedItem.word.definition}
                    </Text>
                    <Pressable
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setSheetWordId(selectedItem.word.id);
                      }}
                      hitSlop={6}
                      style={({ pressed }) => ({
                        backgroundColor: theme.surface,
                        paddingHorizontal: 11,
                        paddingVertical: 6,
                        borderRadius: 999,
                        opacity: pressed ? 0.72 : 1,
                      })}
                    >
                      <Text
                        style={{
                          fontFamily: theme.sansMedium,
                          fontSize: 11.5,
                          color: theme.text,
                        }}
                      >
                        details
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 12,
                    color: theme.textSubtle,
                    textAlign: "center",
                  }}
                >
                  tap any dot to inspect its 30-day memory curve
                </Text>
              )}
            </View>

            {/* Proportional Distribution Bar & Filters */}
            <View style={{ gap: 12 }}>
              <View
                style={{
                  flexDirection: "row",
                  height: 8,
                  borderRadius: 4,
                  overflow: "hidden",
                  backgroundColor: theme.surfaceMuted,
                  gap: 2,
                }}
              >
                {BAND_ORDER.map((band) => {
                  const count = counts[band];
                  if (count === 0) return null;
                  const isUnseen = band === "unseen";
                  return (
                    <View
                      key={band}
                      style={{
                        flex: count,
                        backgroundColor: isUnseen ? theme.border : getBandColor(band, theme),
                        opacity: bandFilter === "all" || bandFilter === band ? 1 : 0.25,
                      }}
                    />
                  );
                })}
              </View>

              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 7, paddingRight: 8 }}
                >
                  {(["all", ...BAND_ORDER] as BandFilter[]).map((key) => {
                    const active = bandFilter === key;
                    const count = key === "all" ? items.length : counts[key];
                    return (
                      <Pressable
                        key={key}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          setBandFilter(key);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 5,
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 999,
                          backgroundColor: active ? theme.dockBg : theme.surfaceMuted,
                        }}
                      >
                        {key !== "all" ? (
                          <View
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: 3,
                              backgroundColor:
                                key === "unseen"
                                  ? "transparent"
                                  : active
                                    ? "#FFFFFF"
                                    : getBandColor(key, theme),
                              borderWidth: key === "unseen" ? 1.2 : 0,
                              borderColor: active ? "#FFFFFF" : theme.textSubtle,
                            }}
                          />
                        ) : null}
                        <Text
                          style={{
                            fontFamily: theme.sansMedium,
                            fontSize: 12,
                            color: active ? "#FFFFFF" : theme.textMuted,
                          }}
                        >
                          {key} {count}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSortOrder((prev) => (prev === "weakest" ? "strongest" : "weakest"));
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Toggle sort order"
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: theme.surfaceMuted,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <ArrowDownUp size={12} color={theme.textMuted} />
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 11.5,
                      color: theme.textMuted,
                    }}
                  >
                    {sortOrder === "weakest" ? "lowest" : "highest"}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Ranked Word Confidence Spectrum List */}
            <View
              style={[
                {
                  backgroundColor: theme.surface,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: "rgba(0, 0, 0, 0.045)",
                  paddingHorizontal: 18,
                  paddingVertical: 8,
                },
                CARD_SHADOW,
              ]}
            >
              {filteredItems.length === 0 ? (
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13.5,
                    color: theme.textSubtle,
                    textAlign: "center",
                    paddingVertical: 22,
                  }}
                >
                  no words in this band yet
                </Text>
              ) : (
                filteredItems.map((item, idx) => {
                  const barColor = getBandColor(item.confidence.band, theme);
                  const isSelected = item.word.id === selectedWordId;
                  return (
                    <Pressable
                      key={item.word.id}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setSelectedWordId(item.word.id);
                        setSheetWordId(item.word.id);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.word.lemma}, confidence ${item.confidence.score} out of 100`}
                      style={({ pressed }) => ({
                        paddingVertical: 14,
                        gap: 8,
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: theme.border,
                        opacity: pressed ? 0.65 : 1,
                      })}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "baseline",
                          gap: 10,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "baseline",
                            gap: 8,
                            flex: 1,
                          }}
                        >
                          <Text
                            numberOfLines={1}
                            style={{
                              fontFamily: theme.serifFont,
                              fontSize: 19,
                              color: theme.text,
                            }}
                          >
                            {item.word.lemma}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={{
                              fontFamily: theme.sansRegular,
                              fontSize: 11.5,
                              color: theme.textSubtle,
                              flexShrink: 1,
                            }}
                          >
                            {formatStabilityInsight(item)}
                          </Text>
                        </View>

                        <Text
                          style={{
                            fontFamily: theme.sansSemiBold,
                            fontSize: 13,
                            color: isSelected
                              ? theme.text
                              : item.confidence.isUnseen
                                ? theme.textSubtle
                                : barColor,
                          }}
                        >
                          {item.confidence.isUnseen ? "—" : item.confidence.score}
                        </Text>
                      </View>

                      {/* Crisp Hairline Confidence Bar */}
                      <View
                        style={{
                          height: 4,
                          borderRadius: 2,
                          backgroundColor: theme.surfaceMuted,
                          overflow: "hidden",
                        }}
                      >
                        {item.confidence.score > 0 ? (
                          <View
                            style={{
                              height: "100%",
                              width: `${Math.max(4, item.confidence.score)}%`,
                              borderRadius: 2,
                              backgroundColor: barColor,
                            }}
                          />
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Word Confidence Detail Sheet */}
      <AppBottomSheet
        visible={sheetItem !== null}
        onClose={() => {
          stopSpeech();
          setSpeaking(false);
          setSheetWordId(null);
        }}
        accessibilityLabel="Close word confidence details"
      >
        {sheetItem ? (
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
                  {sheetItem.word.lemma}
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13,
                    color: theme.textMuted,
                    marginTop: 2,
                  }}
                >
                  {sheetItem.word.partOfSpeech}
                  {sheetItem.word.phonetic ? ` · ${sheetItem.word.phonetic}` : ""} ·{" "}
                  {getBandLabel(sheetItem.confidence.band)}
                  {sheetItem.confidence.isUnseen ? "" : ` (${sheetItem.confidence.score}/100)`}
                </Text>
              </View>

              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Pressable
                  onPress={() => handlePronounce(sheetItem.word.lemma)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Pronounce ${sheetItem.word.lemma}`}
                  style={({ pressed }) => ({
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: speaking ? theme.dockBg : theme.surfaceMuted,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <Volume2 size={15} color={speaking ? "#FFFFFF" : theme.textMuted} />
                </Pressable>
                <Pressable
                  onPress={() => {
                    stopSpeech();
                    setSpeaking(false);
                    setSheetWordId(null);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  style={({ pressed }) => ({
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: theme.surfaceMuted,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <X size={16} color={theme.textMuted} />
                </Pressable>
              </View>
            </View>

            <View
              style={{
                backgroundColor: theme.surfaceMuted,
                borderRadius: 16,
                padding: 14,
                gap: 8,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 11.5,
                    color: theme.textSubtle,
                  }}
                >
                  30-day predicted recall
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 11.5,
                    color: theme.textMuted,
                  }}
                >
                  {formatStabilityInsight(sheetItem)}
                </Text>
              </View>
              <ForgettingCurveChart
                points={sheetCurve}
                band={sheetItem.confidence.band}
                isUnseen={sheetItem.confidence.isUnseen}
                theme={theme}
                height={102}
              />
            </View>

            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 15,
                lineHeight: 23,
                color: theme.text,
              }}
            >
              {sheetItem.word.definition}
            </Text>

            {sheetItem.word.nuanceNote ? (
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 13.5,
                  lineHeight: 20,
                  color: theme.textMuted,
                }}
              >
                {sheetItem.word.nuanceNote}
              </Text>
            ) : null}

            <Pressable
              onPress={() => handlePracticeWord(sheetItem.word.id)}
              accessibilityRole="button"
              accessibilityLabel={`Try a quick prompt for ${sheetItem.word.lemma}`}
              style={({ pressed }) => ({
                backgroundColor: theme.dockBg,
                paddingVertical: 13,
                borderRadius: 999,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 7,
                marginTop: 2,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Text
                style={{
                  fontFamily: theme.sansMedium,
                  fontSize: 14,
                  color: "#FFFFFF",
                }}
              >
                try a quick prompt
              </Text>
              <ArrowRight size={14} color="#FFFFFF" />
            </Pressable>
          </>
        ) : null}
      </AppBottomSheet>
    </SafeAreaView>
  );
}
