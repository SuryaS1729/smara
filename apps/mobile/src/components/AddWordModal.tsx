import { ModalBottomSheet } from "@swmansion/react-native-bottom-sheet";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { X } from "lucide-react-native";
import React, { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { smaraApi } from "../lib/api";
import { PILL_SHADOW, useSmaraTheme } from "../theme";

export function AddWordModal({
  visible,
  onClose,
  onAdded,
}: {
  visible: boolean;
  onClose: () => void;
  onAdded?: () => void;
}) {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [word, setWord] = useState("");
  const [context, setContext] = useState("");
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      Keyboard.dismiss();
      setKeyboardHeight(0);
    }
  }, [visible]);

  const addMutation = useMutation({
    mutationFn: ({ lemma, sourceContext }: { lemma: string; sourceContext?: string }) =>
      smaraApi.addWord(lemma, sourceContext),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Keyboard.dismiss();
      setWord("");
      setContext("");
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      onClose();
      onAdded?.();
    },
  });

  const handleClose = () => {
    if (addMutation.isPending) return;
    Keyboard.dismiss();
    addMutation.reset();
    onClose();
  };

  const handleSubmit = () => {
    const trimmed = word.trim();
    if (!trimmed || addMutation.isPending) return;
    addMutation.mutate({
      lemma: trimmed,
      sourceContext: context.trim() || undefined,
    });
  };

  const bottomPadding =
    keyboardHeight > 0
      ? keyboardHeight + (Platform.OS === "android" ? Math.max(insets.bottom, 24) : 0) + 18
      : Math.max(insets.bottom, 22) + 8;

  return (
    <ModalBottomSheet
      index={visible ? 1 : 0}
      detents={[0, "content"]}
      lazy
      animateContentHeight
      settleDuration={280}
      scrimColor="rgba(0, 0, 0, 0.24)"
      scrimAccessibilityLabel="Close add word sheet"
      surface={<View style={[StyleSheet.absoluteFill, { backgroundColor: theme.surface }]} />}
      surfaceStyle={{
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        shadowColor: "#000000",
        shadowOffset: { width: 0, height: -6 },
        shadowOpacity: 0.1,
        shadowRadius: 18,
        elevation: 14,
      }}
      onCloseRequest={handleClose}
      onIndexChange={(nextIndex) => {
        if (nextIndex === 0 && visible) {
          handleClose();
        }
      }}
      onSettle={(settledIndex) => {
        if (settledIndex === 1) {
          inputRef.current?.focus();
        }
      }}
    >
      <View
        style={{
          paddingHorizontal: 24,
          paddingTop: 10,
          paddingBottom: bottomPadding,
          gap: 16,
        }}
      >
        <View style={{ alignItems: "center", paddingBottom: 2 }}>
          <View
            style={{
              width: 36,
              height: 4,
              borderRadius: 2,
              backgroundColor: "#E2E2E2",
            }}
          />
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
              fontFamily: theme.serifFont,
              fontSize: 26,
              color: theme.text,
              letterSpacing: -0.3,
            }}
          >
            add a word or phrase
          </Text>
          <Pressable
            onPress={handleClose}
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
            <X size={17} color={theme.textMuted} />
          </Pressable>
        </View>

        <View style={{ gap: 10 }}>
          <TextInput
            ref={inputRef}
            value={word}
            onChangeText={(text) => {
              setWord(text);
              if (addMutation.error) addMutation.reset();
            }}
            placeholder="e.g. laconic, chip on the shoulder..."
            placeholderTextColor={theme.textSubtle}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={handleSubmit}
            style={[
              {
                backgroundColor: theme.surface,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: theme.border,
                paddingHorizontal: 18,
                paddingVertical: 15,
                fontFamily: theme.sansMedium,
                fontSize: 16,
                color: theme.text,
              },
              PILL_SHADOW,
            ]}
          />

          <TextInput
            value={context}
            onChangeText={setContext}
            placeholder="where did you hear or read it? (optional)"
            placeholderTextColor={theme.textSubtle}
            returnKeyType="done"
            onSubmitEditing={handleSubmit}
            style={{
              backgroundColor: theme.surfaceMuted,
              borderRadius: 14,
              paddingHorizontal: 18,
              paddingVertical: 12,
              fontFamily: theme.sansRegular,
              fontSize: 14,
              color: theme.text,
            }}
          />
        </View>

        {addMutation.error ? (
          <Text
            style={{
              fontFamily: theme.sansRegular,
              fontSize: 13,
              color: theme.danger,
            }}
          >
            {addMutation.error instanceof Error
              ? addMutation.error.message
              : "Could not add word"}
          </Text>
        ) : null}

        <Pressable
          onPress={handleSubmit}
          disabled={addMutation.isPending || !word.trim()}
          style={({ pressed }) => ({
            backgroundColor: theme.dockBg,
            borderRadius: 999,
            paddingVertical: 15,
            alignItems: "center",
            justifyContent: "center",
            opacity: addMutation.isPending || !word.trim() ? 0.45 : pressed ? 0.88 : 1,
          })}
        >
          {addMutation.isPending ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text
              style={{
                fontFamily: theme.sansMedium,
                fontSize: 15,
                color: "#FFFFFF",
              }}
            >
              save
            </Text>
          )}
        </Pressable>
      </View>
    </ModalBottomSheet>
  );
}
