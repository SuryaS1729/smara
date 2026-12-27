import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { ArrowUpRight, ChevronRight, Flame, LogOut } from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { AiProviderChoice } from "@smara/core";
import { ScreenHeader } from "../components/ScreenHeader";
import { type AiProviderOption, smaraApi } from "../lib/api";
import { authClient } from "../lib/auth-client";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { CARD_SHADOW, useSmaraTheme } from "../theme";

const DELIVERY_HOURS = [7, 8, 9, 18, 21] as const;

const FALLBACK_AI_PROVIDERS: AiProviderOption[] = [
  { id: "sarvam", label: "Sarvam", model: "sarvam-105b-conversations", configured: true },
  { id: "gemini", label: "Gemini", model: "models/gemini-3.8-flash", configured: true },
];

function formatModelLabel(model: string): string {
  return model.replace(/^models\//, "");
}

function formatHour(hour: number): string {
  if (hour === 0) return "12a";
  if (hour < 12) return `${hour}a`;
  if (hour === 12) return "12p";
  return `${hour - 12}p`;
}

export function ProgressScreen() {
  const theme = useSmaraTheme();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);
  const setBlackAndWhite = useAppearanceStore((s) => s.setBlackAndWhite);

  const statsQuery = useQuery({
    queryKey: ["stats"],
    queryFn: smaraApi.getStats,
  });

  const prefsQuery = useQuery({
    queryKey: ["preferences"],
    queryFn: smaraApi.getPreferences,
  });

  const updatePrefsMutation = useMutation({
    mutationFn: smaraApi.updatePreferences,
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: ["preferences"] });
      const previous = queryClient.getQueryData<Awaited<ReturnType<typeof smaraApi.getPreferences>>>([
        "preferences",
      ]);
      if (previous) {
        queryClient.setQueryData(["preferences"], {
          ...previous,
          preferences: {
            ...previous.preferences,
            ...patch,
          },
        });
      }
      return { previous };
    },
    onError: (err, _patch, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["preferences"], context.previous);
      }
      Alert.alert(
        "Could not save settings",
        err instanceof Error ? err.message : "Please try again.",
      );
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["preferences"] });
    },
  });

  const handleSelectAiProvider = (providerId: AiProviderChoice, configured: boolean) => {
    if (!configured) {
      Alert.alert(
        "Provider not configured",
        `${providerId === "sarvam" ? "SARVAM_API_KEY" : "LLM_API_KEY"} is not set on the API server yet.`,
      );
      return;
    }
    if (prefsQuery.data?.preferences.aiProvider === providerId) return;
    Haptics.selectionAsync().catch(() => {});
    updatePrefsMutation.mutate({ aiProvider: providerId });
  };

  const handleToggleGenre = (genreId: string) => {
    const current = prefsQuery.data?.preferences.preferredGenres ?? [];
    const exists = current.includes(genreId);
    const next = exists ? current.filter((g) => g !== genreId) : [...current, genreId];
    Haptics.selectionAsync().catch(() => {});
    updatePrefsMutation.mutate({ preferredGenres: next });
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    queryClient.clear();
  };

  const mastery = statsQuery.data?.mastery;
  const recentParagraphs = statsQuery.data?.recentParagraphs ?? [];
  const prefs = prefsQuery.data?.preferences;
  const availableGenres = prefsQuery.data?.availableGenres ?? [];
  const availableProviders = prefsQuery.data?.availableProviders ?? FALLBACK_AI_PROVIDERS;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenHeader
        onBack={() => navigation.goBack()}
        right={
          <Pressable
            onPress={handleSignOut}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              backgroundColor: theme.surfaceMuted,
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <LogOut size={14} color={theme.textMuted} />
            <Text
              style={{
                fontFamily: theme.sansMedium,
                fontSize: 13,
                color: theme.textMuted,
              }}
            >
              sign out
            </Text>
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingTop: 10,
          paddingBottom: 48,
          gap: 18,
        }}
        refreshControl={
          <RefreshControl
            refreshing={statsQuery.isRefetching || prefsQuery.isRefetching}
            onRefresh={() => {
              void statsQuery.refetch();
              void prefsQuery.refetch();
            }}
            tintColor={theme.textMuted}
          />
        }
      >
        <Text
          style={{
            fontFamily: theme.serifFont,
            fontSize: 30,
            lineHeight: 38,
            letterSpacing: -0.3,
            color: theme.text,
          }}
        >
          progress
        </Text>

        {/* Smara Pro Editorial Upgrade Card */}
        <Pressable
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            navigation.navigate("Paywall");
          }}
          accessibilityRole="button"
          accessibilityLabel="Upgrade to Smara Pro"
          style={({ pressed }) => [
            {
              backgroundColor: theme.surface,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: "rgba(0, 0, 0, 0.05)",
              padding: 15,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              opacity: pressed ? 0.9 : 1,
              transform: [{ scale: pressed ? 0.985 : 1 }],
            },
            CARD_SHADOW,
          ]}
        >
          <Image
            source={require("../../assets/paywall-artwork.jpg")}
            resizeMode="contain"
            style={{
              width: 54,
              height: 60,
              ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
            }}
          />
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text
                style={{
                  fontFamily: theme.brandFont,
                  fontSize: 16,
                  color: theme.text,
                  letterSpacing: -0.2,
                }}
              >
                smara
              </Text>
              <View
                style={{
                  backgroundColor: theme.dockBg,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                  borderRadius: 5,
                }}
              >
                <Text
                  style={{
                    fontFamily: theme.sansSemiBold,
                    fontSize: 9,
                    letterSpacing: 0.8,
                    color: "#FFFFFF",
                    textTransform: "uppercase",
                  }}
                >
                  pro
                </Text>
              </View>
            </View>
            <Text
              style={{
                fontFamily: theme.serifFont,
                fontSize: 17,
                lineHeight: 22,
                color: theme.text,
              }}
            >
              daily stories &amp; AI coach
            </Text>
            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 12,
                color: theme.textSubtle,
              }}
            >
              7 days free · from ₹25/mo
            </Text>
          </View>
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: theme.surfaceMuted,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ArrowUpRight size={15} strokeWidth={1.9} color={theme.text} />
          </View>
        </Pressable>

        {statsQuery.isLoading ? (
          <ActivityIndicator size="small" color={theme.textMuted} style={{ marginTop: 40 }} />
        ) : mastery ? (
          <>
            <View style={{ flexDirection: "row", gap: 14 }}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  navigation.navigate("MemoryMap");
                }}
                accessibilityRole="button"
                accessibilityLabel="Open word confidence memory map"
                style={({ pressed }) => [
                  {
                    flex: 1,
                    backgroundColor: theme.surface,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: "rgba(0, 0, 0, 0.04)",
                    padding: 20,
                    gap: 6,
                    opacity: pressed ? 0.85 : 1,
                    transform: [{ scale: pressed ? 0.985 : 1 }],
                  },
                  CARD_SHADOW,
                ]}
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
                      fontSize: 12,
                      color: theme.textSubtle,
                    }}
                  >
                    vocab strength
                  </Text>
                  <ArrowUpRight size={13} color={theme.textSubtle} />
                </View>
                <Text
                  style={{
                    fontFamily: theme.serifFont,
                    fontSize: 34,
                    color: theme.text,
                  }}
                >
                  {mastery.vocabularyStrengthIndex}%
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 12,
                    color: theme.textMuted,
                  }}
                >
                  view memory map
                </Text>
              </Pressable>

              <View
                style={[
                  {
                    flex: 1,
                    backgroundColor: theme.surface,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: "rgba(0, 0, 0, 0.04)",
                    padding: 20,
                    gap: 6,
                  },
                  CARD_SHADOW,
                ]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <Flame size={14} color={theme.textMuted} />
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 12,
                      color: theme.textSubtle,
                    }}
                  >
                    streak
                  </Text>
                </View>
                <Text
                  style={{
                    fontFamily: theme.serifFont,
                    fontSize: 34,
                    color: theme.text,
                  }}
                >
                  {statsQuery.data?.streakCount ?? 0}d
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 12,
                    color: theme.textMuted,
                  }}
                >
                  {mastery.dueNowCount} words due
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                navigation.navigate("MemoryMap");
              }}
              accessibilityRole="button"
              accessibilityLabel="Explore confidence scores for every word"
              style={({ pressed }) => [
                {
                  backgroundColor: theme.surface,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: "rgba(0, 0, 0, 0.04)",
                  padding: 20,
                  gap: 14,
                  opacity: pressed ? 0.88 : 1,
                  transform: [{ scale: pressed ? 0.99 : 1 }],
                },
                CARD_SHADOW,
              ]}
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
                    fontSize: 12,
                    color: theme.textSubtle,
                  }}
                >
                  mastery breakdown ({mastery.totalWords} words)
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 12,
                      color: theme.textMuted,
                    }}
                  >
                    memory map
                  </Text>
                  <ChevronRight size={14} color={theme.textMuted} />
                </View>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <StatPill
                  label="mastered"
                  value={mastery.masteredCount}
                  color={theme.success}
                  font={theme.sansSemiBold}
                  labelFont={theme.sansRegular}
                />
                <StatPill
                  label="review"
                  value={mastery.reviewCount}
                  color={theme.text}
                  font={theme.sansSemiBold}
                  labelFont={theme.sansRegular}
                />
                <StatPill
                  label="learning"
                  value={mastery.learningCount}
                  color={theme.warning}
                  font={theme.sansSemiBold}
                  labelFont={theme.sansRegular}
                />
                <StatPill
                  label="new"
                  value={mastery.newCount}
                  color={theme.textMuted}
                  font={theme.sansSemiBold}
                  labelFont={theme.sansRegular}
                />
              </View>
            </Pressable>
          </>
        ) : null}

        <View
          style={[
            {
              backgroundColor: theme.surface,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: "rgba(0, 0, 0, 0.04)",
              padding: 20,
              gap: 14,
            },
            CARD_SHADOW,
          ]}
        >
          <Text
            style={{
              fontFamily: theme.sansMedium,
              fontSize: 12,
              color: theme.textSubtle,
            }}
          >
            appearance
          </Text>

          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 14.5,
                  color: theme.text,
                }}
              >
                black &amp; white
              </Text>
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 12,
                  color: theme.textSubtle,
                }}
              >
                monochrome mode across the app
              </Text>
            </View>

            <Switch
              value={blackAndWhite}
              onValueChange={(next) => {
                Haptics.selectionAsync().catch(() => {});
                setBlackAndWhite(next);
              }}
              trackColor={{ false: "#E5E5E5", true: theme.dockBg }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#E5E5E5"
            />
          </View>
        </View>

        {prefs ? (
          <View
            style={[
              {
                backgroundColor: theme.surface,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: "rgba(0, 0, 0, 0.04)",
                padding: 20,
                gap: 14,
              },
              CARD_SHADOW,
            ]}
          >
            <View style={{ gap: 2 }}>
              <Text
                style={{
                  fontFamily: theme.sansMedium,
                  fontSize: 12,
                  color: theme.textSubtle,
                }}
              >
                ai model
              </Text>
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 12,
                  color: theme.textSubtle,
                }}
              >
                used for daily stories, word notes &amp; writing coach
              </Text>
            </View>

            <View style={{ flexDirection: "row", gap: 10 }}>
              {availableProviders.map((provider) => {
                const active = (prefs.aiProvider ?? "sarvam") === provider.id;
                return (
                  <Pressable
                    key={provider.id}
                    onPress={() => handleSelectAiProvider(provider.id, provider.configured)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active, disabled: !provider.configured }}
                    accessibilityLabel={`Use ${provider.label} (${formatModelLabel(provider.model)})`}
                    style={({ pressed }) => ({
                      flex: 1,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      borderRadius: 14,
                      backgroundColor: active ? theme.dockBg : theme.surfaceMuted,
                      gap: 3,
                      opacity: !provider.configured ? 0.45 : pressed ? 0.82 : 1,
                    })}
                  >
                    <Text
                      style={{
                        fontFamily: theme.sansSemiBold,
                        fontSize: 14,
                        color: active ? "#FFFFFF" : theme.text,
                      }}
                    >
                      {provider.label.toLowerCase()}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{
                        fontFamily: theme.sansRegular,
                        fontSize: 11,
                        color: active ? "rgba(255, 255, 255, 0.72)" : theme.textSubtle,
                      }}
                    >
                      {provider.configured ? formatModelLabel(provider.model) : "key not set"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {prefs ? (
          <View
            style={[
              {
                backgroundColor: theme.surface,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: "rgba(0, 0, 0, 0.04)",
                padding: 20,
                gap: 16,
              },
              CARD_SHADOW,
            ]}
          >
            <Text
              style={{
                fontFamily: theme.sansMedium,
                fontSize: 12,
                color: theme.textSubtle,
              }}
            >
              daily reading settings
            </Text>

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 14.5,
                  color: theme.text,
                }}
              >
                words per paragraph
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {[3, 5, 7].map((n) => {
                  const active = prefs.wordsPerParagraph === n;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => updatePrefsMutation.mutate({ wordsPerParagraph: n })}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={{
                        width: 36,
                        height: 34,
                        borderRadius: 999,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: active ? theme.dockBg : theme.surfaceMuted,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: theme.sansMedium,
                          fontSize: 13.5,
                          color: active ? "#FFFFFF" : theme.text,
                        }}
                      >
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 14.5,
                  color: theme.text,
                }}
              >
                new words per day
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {[1, 2, 3, 5].map((n) => {
                  const active = prefs.dailyNewWordCap === n;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => updatePrefsMutation.mutate({ dailyNewWordCap: n })}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 999,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: active ? theme.dockBg : theme.surfaceMuted,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: theme.sansMedium,
                          fontSize: 13.5,
                          color: active ? "#FFFFFF" : theme.text,
                        }}
                      >
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 14.5,
                  color: theme.text,
                }}
              >
                delivery hour
              </Text>
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                {DELIVERY_HOURS.map((hour) => {
                  const active = prefs.deliveryHour === hour;
                  return (
                    <Pressable
                      key={hour}
                      onPress={() => updatePrefsMutation.mutate({ deliveryHour: hour })}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={{
                        paddingHorizontal: 13,
                        height: 32,
                        borderRadius: 999,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: active ? theme.dockBg : theme.surfaceMuted,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: theme.sansMedium,
                          fontSize: 12.5,
                          color: active ? "#FFFFFF" : theme.textMuted,
                        }}
                      >
                        {formatHour(hour)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {availableGenres.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 14.5,
                    color: theme.text,
                  }}
                >
                  preferred voices
                </Text>
                <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                  {availableGenres.map((genre) => {
                    const active = prefs.preferredGenres.includes(genre.id);
                    return (
                      <Pressable
                        key={genre.id}
                        onPress={() => handleToggleGenre(genre.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 999,
                          backgroundColor: active ? theme.dockBg : theme.surfaceMuted,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: theme.sansMedium,
                            fontSize: 12,
                            color: active ? "#FFFFFF" : theme.textMuted,
                          }}
                        >
                          {genre.label.toLowerCase()}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 12,
                color: theme.textSubtle,
              }}
            >
              {session?.user?.email ?? "—"} · {prefs.timezone}
            </Text>
          </View>
        ) : null}

        {recentParagraphs.length > 0 ? (
          <View
            style={[
              {
                backgroundColor: theme.surface,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: "rgba(0, 0, 0, 0.04)",
                padding: 20,
                gap: 12,
              },
              CARD_SHADOW,
            ]}
          >
            <Text
              style={{
                fontFamily: theme.sansMedium,
                fontSize: 12,
                color: theme.textSubtle,
              }}
            >
              recent readings
            </Text>
            {recentParagraphs.slice(0, 8).map((p) => (
              <Pressable
                key={p.id}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  navigation.navigate("Reading", { paragraphId: p.id });
                }}
                accessibilityRole="button"
                accessibilityLabel={`Read ${p.title}`}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  paddingVertical: 4,
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: theme.serifFont,
                      fontSize: 16,
                      color: theme.text,
                    }}
                  >
                    {p.title}
                  </Text>
                  <Text
                    style={{
                      fontFamily: theme.sansRegular,
                      fontSize: 11.5,
                      color: theme.textSubtle,
                    }}
                  >
                    {p.localDate} · {p.genre.replace(/_/g, " ")}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text
                    style={{
                      fontFamily: theme.sansMedium,
                      fontSize: 11,
                      color: p.readCompletedAt ? theme.success : theme.textSubtle,
                    }}
                  >
                    {p.readCompletedAt ? "read" : "unread"}
                  </Text>
                  <ChevronRight size={14} color={theme.textSubtle} />
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function StatPill({
  label,
  value,
  color,
  font,
  labelFont,
}: {
  label: string;
  value: number;
  color: string;
  font: string;
  labelFont: string;
}) {
  return (
    <View style={{ alignItems: "center", gap: 3 }}>
      <Text style={{ fontFamily: font, fontSize: 22, color }}>{value}</Text>
      <Text style={{ fontFamily: labelFont, fontSize: 12, color: "#8E8E8E" }}>{label}</Text>
    </View>
  );
}
