import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { RotateCcw } from "lucide-react-native";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IssueTile } from "../components/IssueTile";
import { ScreenHeader } from "../components/ScreenHeader";
import { getAuthHeaders, smaraApi, type ParagraphArchiveItem } from "../lib/api";
import type { RootStackProps } from "../navigation/types";
import { useSmaraTheme } from "../theme";

type IssueFilter = "all" | "read" | "unread";

export function EarlierIssuesScreen() {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<RootStackProps<"EarlierIssues">["navigation"]>();

  const [filter, setFilter] = useState<IssueFilter>("all");
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const archiveQuery = useQuery({
    queryKey: ["archive"],
    queryFn: smaraApi.listArchive,
  });

  const authHeadersQuery = useQuery({
    queryKey: ["auth-headers"],
    queryFn: getAuthHeaders,
    staleTime: 5 * 60_000,
  });

  const allIssues = archiveQuery.data?.issues ?? [];

  const filteredIssues = useMemo(() => {
    if (filter === "read") return allIssues.filter((i) => i.readCompletedAt !== null);
    if (filter === "unread") return allIssues.filter((i) => i.readCompletedAt === null);
    return allIssues;
  }, [allIssues, filter]);

  const handleRefresh = () => {
    setManualRefreshing(true);
    void archiveQuery.refetch().finally(() => setManualRefreshing(false));
  };

  const handleOpenIssue = (issue: ParagraphArchiveItem) => {
    Haptics.selectionAsync().catch(() => {});
    navigation.navigate("Reading", { paragraphId: issue.id });
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.bg,
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <ScreenHeader
        onBack={() => {
          Haptics.selectionAsync().catch(() => {});
          navigation.goBack();
        }}
        backLabel="Back to today's reading"
      />

      {archiveQuery.isLoading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="small" color={theme.textMuted} />
        </View>
      ) : archiveQuery.error ? (
        <View style={{ paddingHorizontal: 24, paddingTop: 24 }}>
          <View
            style={{
              backgroundColor: theme.dangerSoft,
              borderRadius: 20,
              padding: 20,
              gap: 10,
            }}
          >
            <Text
              style={{
                fontFamily: theme.sansSemiBold,
                fontSize: 15,
                color: theme.danger,
              }}
            >
              could not load earlier issues
            </Text>
            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 13.5,
                color: theme.danger,
              }}
            >
              {archiveQuery.error instanceof Error
                ? archiveQuery.error.message
                : "Unknown error"}
            </Text>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                void archiveQuery.refetch();
              }}
              style={({ pressed }) => ({
                alignSelf: "flex-start",
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                backgroundColor: theme.surface,
                paddingHorizontal: 15,
                paddingVertical: 9,
                borderRadius: 999,
                opacity: pressed ? 0.78 : 1,
              })}
            >
              <RotateCcw size={13} color={theme.danger} />
              <Text
                style={{
                  fontFamily: theme.sansMedium,
                  fontSize: 13,
                  color: theme.danger,
                }}
              >
                try again
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <FlatList
          data={filteredIssues}
          keyExtractor={(item) => item.id}
          numColumns={2}
          showsVerticalScrollIndicator={false}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingTop: 6,
            paddingBottom: Math.max(insets.bottom, 24) + 24,
            gap: 12,
            flexGrow: 1,
          }}
          refreshControl={
            <RefreshControl
              refreshing={manualRefreshing}
              onRefresh={handleRefresh}
              tintColor={theme.textMuted}
            />
          }
          ListHeaderComponent={
            <View style={{ gap: 14, paddingBottom: 8 }}>
              <View style={{ gap: 4 }}>
                <Text
                  style={{
                    fontFamily: theme.serifFont,
                    fontSize: 30,
                    lineHeight: 37,
                    letterSpacing: -0.3,
                    color: theme.text,
                  }}
                >
                  earlier issues
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13.5,
                    color: theme.textSubtle,
                  }}
                >
                  {allIssues.length}{" "}
                  {allIssues.length === 1 ? "issue" : "issues"} collected
                </Text>
              </View>

              {allIssues.length > 0 ? (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {(["all", "unread", "read"] as const).map((tab) => {
                    const active = filter === tab;
                    return (
                      <Pressable
                        key={tab}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          setFilter(tab);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={{
                          paddingHorizontal: 14,
                          paddingVertical: 7,
                          borderRadius: 999,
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
                          {tab}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 64,
              }}
            >
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  fontSize: 14.5,
                  color: theme.textSubtle,
                  textAlign: "center",
                }}
              >
                {filter === "all"
                  ? "your daily readings will collect here over time."
                  : `no ${filter} issues yet.`}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <IssueTile
              issue={item}
              imageHeaders={authHeadersQuery.data ?? null}
              onPress={() => handleOpenIssue(item)}
              style={{ flex: 1, maxWidth: "48.5%" }}
            />
          )}
        />
      )}
    </View>
  );
}
