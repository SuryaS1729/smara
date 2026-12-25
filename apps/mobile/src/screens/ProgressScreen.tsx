import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Flame, LogOut } from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "../components/ScreenHeader";
import { smaraApi } from "../lib/api";
import { authClient } from "../lib/auth-client";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { CARD_SHADOW, useSmaraTheme } from "../theme";

const DELIVERY_HOURS = [7, 8, 9, 18, 21] as const;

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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["preferences"] });
    },
    onError: (err) => {
      Alert.alert(
        "Could not save settings",
        err instanceof Error ? err.message : "Please try again.",
      );
    },
  });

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

        {statsQuery.isLoading ? (
          <ActivityIndicator size="small" color={theme.textMuted} style={{ marginTop: 40 }} />
        ) : mastery ? (
          <>
            <View style={{ flexDirection: "row", gap: 14 }}>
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
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 12,
                    color: theme.textSubtle,
                  }}
                >
                  vocab strength
                </Text>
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
                  avg recall {mastery.averageRetrievability}%
                </Text>
              </View>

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
                mastery breakdown ({mastery.totalWords} words)
              </Text>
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
            </View>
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
            {recentParagraphs.slice(0, 5).map((p) => (
              <View
                key={p.id}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                }}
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
                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 11,
                    color: p.readCompletedAt ? theme.success : theme.textSubtle,
                  }}
                >
                  {p.readCompletedAt ? "read" : "unread"}
                </Text>
              </View>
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
