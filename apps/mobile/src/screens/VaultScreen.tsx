import type { WordWithMemory } from "@smara/core";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Archive, ArchiveRestore, Plus, Search, Trash2, Upload, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppBottomSheet } from "../components/AppBottomSheet";
import { ScreenHeader } from "../components/ScreenHeader";
import { useDeleteWord, useWordsQuery } from "../hooks/useWords";
import { smaraApi } from "../lib/api";
import { useAddWordModal } from "../navigation/AddWordContext";
import { CARD_SHADOW, PILL_SHADOW, useSmaraTheme } from "../theme";

const FILTERS = [
  { id: "all", label: "all" },
  { id: "due", label: "due" },
  { id: "struggling", label: "struggling" },
  { id: "new", label: "new" },
  { id: "mastered", label: "mastered" },
  { id: "archived", label: "archived" },
] as const;

export function VaultScreen() {
  const theme = useSmaraTheme();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const { openAddWord } = useAddWordModal();
  const [filter, setFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  // Word detail & edit sheet
  const [selectedWord, setSelectedWord] = useState<WordWithMemory | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editDef, setEditDef] = useState("");
  const [editNuance, setEditNuance] = useState("");

  // Bulk import sheet
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const wordsQuery = useWordsQuery(filter, debouncedQuery);

  const { confirmDelete } = useDeleteWord({
    onSuccess: () => {
      setDetailOpen(false);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      wordId,
      patch,
    }: {
      wordId: string;
      patch: {
        definition?: string;
        nuanceNote?: string | null;
        status?: "new" | "learning" | "review" | "mastered" | "archived";
      };
    }) => smaraApi.updateWord(wordId, patch),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setEditing(false);
      setDetailOpen(false);
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
    },
    onError: (err) => {
      Alert.alert(
        "Could not update word",
        err instanceof Error ? err.message : "Please try again.",
      );
    },
  });

  const bulkMutation = useMutation({
    mutationFn: (lemmas: string[]) =>
      smaraApi.bulkAddWords(lemmas.map((lemma) => ({ lemma }))),
    onSuccess: (res) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setBulkText("");
      setBulkOpen(false);
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      const skipNote =
        res.skipped.length > 0 ? `\nSkipped ${res.skipped.length} duplicate(s).` : "";
      Alert.alert(
        "Words imported",
        `Added ${res.addedCount} ${res.addedCount === 1 ? "word" : "words"}.${skipNote}`,
      );
    },
    onError: (err) => {
      Alert.alert(
        "Could not import words",
        err instanceof Error ? err.message : "Please try again.",
      );
    },
  });

  const openWordDetail = (word: WordWithMemory) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedWord(word);
    setEditDef(word.definition);
    setEditNuance(word.nuanceNote ?? "");
    setEditing(false);
    setDetailOpen(true);
  };

  const handleSaveEdit = () => {
    if (!selectedWord || !editDef.trim()) return;
    updateMutation.mutate({
      wordId: selectedWord.id,
      patch: {
        definition: editDef.trim(),
        nuanceNote: editNuance.trim() || null,
      },
    });
  };

  const handleToggleArchive = (word: WordWithMemory) => {
    const nextStatus = word.status === "archived" ? "review" : "archived";
    updateMutation.mutate({
      wordId: word.id,
      patch: { status: nextStatus },
    });
  };

  const handleBulkSubmit = () => {
    const lemmas = Array.from(
      new Set(
        bulkText
          .split(/[\n,;]+/)
          .map((s) => s.trim().replace(/\s+/g, " "))
          .filter((s) => s.length > 0 && s.length <= 80),
      ),
    ).slice(0, 50);

    if (lemmas.length === 0) {
      Alert.alert("Nothing to import", "Paste words separated by commas or new lines.");
      return;
    }

    bulkMutation.mutate(lemmas);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenHeader
        onBack={() => navigation.goBack()}
        right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Pressable
              onPress={() => setBulkOpen(true)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Bulk import words"
              style={({ pressed }) => [
                {
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: theme.surfaceMuted,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Upload size={17} strokeWidth={1.85} color={theme.textMuted} />
            </Pressable>

            <Pressable
              onPress={openAddWord}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Add word"
              style={({ pressed }) => [
                {
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: theme.dockBg,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.8 : 1,
                },
                PILL_SHADOW,
              ]}
            >
              <Plus size={19} strokeWidth={2} color="#FFFFFF" />
            </Pressable>
          </View>
        }
      />

      <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 14, gap: 14 }}>
        <Text
          style={{
            fontFamily: theme.serifFont,
            fontSize: 30,
            lineHeight: 38,
            letterSpacing: -0.3,
            color: theme.text,
          }}
        >
          word vault
        </Text>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: theme.surfaceMuted,
            borderRadius: 14,
            paddingHorizontal: 14,
            height: 44,
            gap: 10,
          }}
        >
          <Search size={16} color={theme.textSubtle} />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="search words, definitions, tags..."
            placeholderTextColor={theme.textSubtle}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={{
              flex: 1,
              fontFamily: theme.sansRegular,
              fontSize: 14.5,
              color: theme.text,
              paddingVertical: 0,
            }}
          />
          {searchInput.length > 0 ? (
            <Pressable
              onPress={() => setSearchInput("")}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <X size={15} color={theme.textSubtle} />
            </Pressable>
          ) : null}
        </View>

        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setFilter(f.id)}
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
                    fontSize: 13,
                    color: active ? "#FFFFFF" : theme.textMuted,
                  }}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {wordsQuery.isLoading ? (
        <ActivityIndicator size="small" color={theme.textMuted} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={wordsQuery.data?.words ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40, gap: 14 }}
          refreshControl={
            <RefreshControl
              refreshing={wordsQuery.isRefetching}
              onRefresh={() => {
                void wordsQuery.refetch();
              }}
              tintColor={theme.textMuted}
            />
          }
          ListEmptyComponent={
            <View
              style={[
                {
                  backgroundColor: theme.surface,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: theme.border,
                  padding: 22,
                },
                CARD_SHADOW,
              ]}
            >
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  color: theme.textMuted,
                  fontSize: 14.5,
                  lineHeight: 22,
                }}
              >
                {debouncedQuery
                  ? `no words match "${debouncedQuery}".`
                  : "no words in this view yet. tap + in the top right to add one."}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const recallPct = Math.round(item.retrievability * 100);
            return (
              <Pressable
                onPress={() => openWordDetail(item)}
                accessibilityRole="button"
                accessibilityLabel={`Open details for ${item.lemma}`}
                style={({ pressed }) => [
                  {
                    backgroundColor: theme.surface,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: "rgba(0, 0, 0, 0.04)",
                    padding: 18,
                    gap: 8,
                    opacity: pressed ? 0.85 : 1,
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
                  <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                    <Text
                      style={{
                        fontFamily: theme.serifFont,
                        fontSize: 22,
                        color: theme.text,
                      }}
                    >
                      {item.lemma}
                    </Text>
                    <Text
                      style={{
                        fontFamily: theme.sansRegular,
                        fontSize: 12,
                        color: theme.textSubtle,
                      }}
                    >
                      {item.partOfSpeech}
                    </Text>
                  </View>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <View
                      style={{
                        backgroundColor:
                          item.status === "mastered"
                            ? theme.successSoft
                            : item.memory.errorDebt >= 0.5
                              ? theme.warningSoft
                              : theme.surfaceMuted,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: theme.sansSemiBold,
                          fontSize: 11,
                          color:
                            item.status === "mastered"
                              ? theme.success
                              : item.memory.errorDebt >= 0.5
                                ? theme.warning
                                : theme.textMuted,
                        }}
                      >
                        {item.status === "archived"
                          ? "archived"
                          : item.status === "new"
                            ? "new"
                            : `${recallPct}%`}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => confirmDelete(item)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${item.lemma}`}
                    >
                      <Trash2 size={15} color={theme.textSubtle} />
                    </Pressable>
                  </View>
                </View>

                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 14,
                    lineHeight: 20,
                    color: theme.text,
                  }}
                >
                  {item.definition}
                </Text>

                {item.nuanceNote ? (
                  <Text
                    style={{
                      fontFamily: theme.sansRegular,
                      fontSize: 13,
                      lineHeight: 19,
                      color: theme.textMuted,
                    }}
                  >
                    {item.nuanceNote}
                  </Text>
                ) : null}
              </Pressable>
            );
          }}
        />
      )}

      {/* Word Detail & Edit Sheet */}
      <AppBottomSheet
        visible={detailOpen && selectedWord !== null}
        onClose={() => {
          setDetailOpen(false);
          setEditing(false);
        }}
        onClosed={() => setSelectedWord(null)}
        accessibilityLabel="Close word details"
      >
        {selectedWord ? (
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
                  }}
                >
                  {selectedWord.lemma}
                </Text>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 13,
                    color: theme.textMuted,
                    marginTop: 2,
                  }}
                >
                  {selectedWord.partOfSpeech}
                  {selectedWord.phonetic ? ` · ${selectedWord.phonetic}` : ""} ·{" "}
                  {selectedWord.register}
                </Text>
              </View>

              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Pressable
                  onPress={() => handleToggleArchive(selectedWord)}
                  disabled={updateMutation.isPending}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={
                    selectedWord.status === "archived" ? "Restore word" : "Archive word"
                  }
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: theme.surfaceMuted,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {selectedWord.status === "archived" ? (
                    <ArchiveRestore size={15} color={theme.textMuted} />
                  ) : (
                    <Archive size={15} color={theme.textMuted} />
                  )}
                </Pressable>
                <Pressable
                  onPress={() => confirmDelete(selectedWord)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${selectedWord.lemma}`}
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
                  onPress={() => {
                    setDetailOpen(false);
                    setEditing(false);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Close sheet"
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

            {editing ? (
              <View style={{ gap: 10 }}>
                <TextInput
                  value={editDef}
                  onChangeText={setEditDef}
                  placeholder="definition"
                  placeholderTextColor={theme.textSubtle}
                  multiline
                  style={{
                    backgroundColor: theme.surfaceMuted,
                    borderRadius: 14,
                    padding: 14,
                    fontFamily: theme.sansRegular,
                    fontSize: 14.5,
                    color: theme.text,
                    minHeight: 72,
                  }}
                />
                <TextInput
                  value={editNuance}
                  onChangeText={setEditNuance}
                  placeholder="nuance note (optional)"
                  placeholderTextColor={theme.textSubtle}
                  multiline
                  style={{
                    backgroundColor: theme.surfaceMuted,
                    borderRadius: 14,
                    padding: 14,
                    fontFamily: theme.sansRegular,
                    fontSize: 14,
                    color: theme.text,
                    minHeight: 56,
                  }}
                />
                <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
                  <Pressable
                    onPress={() => setEditing(false)}
                    style={{
                      flex: 1,
                      backgroundColor: theme.surfaceMuted,
                      paddingVertical: 12,
                      borderRadius: 999,
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        fontSize: 14,
                        color: theme.textMuted,
                      }}
                    >
                      cancel
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleSaveEdit}
                    disabled={updateMutation.isPending || !editDef.trim()}
                    style={{
                      flex: 1,
                      backgroundColor: theme.dockBg,
                      paddingVertical: 12,
                      borderRadius: 999,
                      alignItems: "center",
                      opacity: updateMutation.isPending || !editDef.trim() ? 0.5 : 1,
                    }}
                  >
                    {updateMutation.isPending ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text
                        style={{
                          fontFamily: theme.sansMedium,
                          fontSize: 14,
                          color: "#FFFFFF",
                        }}
                      >
                        save
                      </Text>
                    )}
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 15.5,
                    lineHeight: 24,
                    color: theme.text,
                  }}
                >
                  {selectedWord.definition}
                </Text>

                {selectedWord.nuanceNote ? (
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
                      {selectedWord.nuanceNote}
                    </Text>
                  </View>
                ) : null}

                {selectedWord.exampleSentence ? (
                  <Text
                    style={{
                      fontFamily: theme.sansRegular,
                      fontSize: 14,
                      lineHeight: 21,
                      color: theme.textMuted,
                    }}
                  >
                    “{selectedWord.exampleSentence}”
                  </Text>
                ) : null}

                <View style={{ flexDirection: "row", gap: 10, paddingTop: 4 }}>
                  <Pressable
                    onPress={() => setEditing(true)}
                    style={{
                      flex: 1,
                      backgroundColor: theme.surfaceMuted,
                      paddingVertical: 12,
                      borderRadius: 999,
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: theme.sansMedium,
                        fontSize: 14,
                        color: theme.textMuted,
                      }}
                    >
                      edit
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setDetailOpen(false)}
                    style={{
                      flex: 1,
                      backgroundColor: theme.dockBg,
                      paddingVertical: 12,
                      borderRadius: 999,
                      alignItems: "center",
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
            )}
          </>
        ) : null}
      </AppBottomSheet>

      {/* Bulk Import Sheet */}
      <AppBottomSheet
        visible={bulkOpen}
        onClose={() => setBulkOpen(false)}
        accessibilityLabel="Close bulk import sheet"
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
              fontFamily: theme.serifFont,
              fontSize: 25,
              color: theme.text,
            }}
          >
            bulk import
          </Text>
          <Pressable
            onPress={() => setBulkOpen(false)}
            hitSlop={10}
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

        <Text
          style={{
            fontFamily: theme.sansRegular,
            fontSize: 13.5,
            lineHeight: 20,
            color: theme.textMuted,
          }}
        >
          paste up to 50 words or phrases separated by commas or new lines.
        </Text>

        <TextInput
          value={bulkText}
          onChangeText={setBulkText}
          placeholder={"laconic\nperspicacious, halcyon\nchip on the shoulder"}
          placeholderTextColor={theme.textSubtle}
          autoCapitalize="none"
          autoCorrect={false}
          multiline
          textAlignVertical="top"
          style={{
            backgroundColor: theme.surfaceMuted,
            borderRadius: 16,
            padding: 16,
            minHeight: 130,
            fontFamily: theme.sansRegular,
            fontSize: 15,
            lineHeight: 22,
            color: theme.text,
          }}
        />

        <Pressable
          onPress={handleBulkSubmit}
          disabled={bulkMutation.isPending || !bulkText.trim()}
          style={({ pressed }) => ({
            backgroundColor: theme.dockBg,
            borderRadius: 999,
            paddingVertical: 14,
            alignItems: "center",
            opacity: bulkMutation.isPending || !bulkText.trim() ? 0.45 : pressed ? 0.88 : 1,
          })}
        >
          {bulkMutation.isPending ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text
              style={{
                fontFamily: theme.sansMedium,
                fontSize: 15,
                color: "#FFFFFF",
              }}
            >
              import words
            </Text>
          )}
        </Pressable>
      </AppBottomSheet>
    </SafeAreaView>
  );
}
