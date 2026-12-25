import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Alert } from "react-native";
import { Easing, SharedTransition } from "react-native-reanimated";
import { getAuthHeaders, smaraApi } from "../lib/api";

export const STORY_IMAGE_TRANSITION = SharedTransition.duration(320).easing(
  Easing.out(Easing.cubic),
);

export function storyImageTag(paragraphId: string, createdAt: number) {
  return `story-image-${paragraphId}-${createdAt}`;
}

export function useTodayReadingQuery() {
  const todayQuery = useQuery({
    queryKey: ["today"],
    queryFn: smaraApi.getToday,
  });

  const readyData = todayQuery.data?.status === "ready" ? todayQuery.data : null;

  const authHeadersQuery = useQuery({
    queryKey: ["auth-headers"],
    queryFn: getAuthHeaders,
    enabled: Boolean(readyData?.paragraph.imageUrl),
    staleTime: 5 * 60_000,
  });

  return {
    todayQuery,
    readyData,
    imageHeaders: authHeadersQuery.data ?? null,
  };
}

export function useTodayMutations() {
  const queryClient = useQueryClient();

  const peekMutation = useMutation({
    mutationFn: ({
      paragraphId,
      wordId,
      markedFuzzy,
    }: {
      paragraphId: string;
      wordId: string;
      markedFuzzy?: boolean;
    }) => smaraApi.peekWord(paragraphId, wordId, markedFuzzy),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
    },
  });

  const completeMutation = useMutation({
    mutationFn: ({
      paragraphId,
      userLiked,
    }: {
      paragraphId: string;
      userLiked?: -1 | 0 | 1;
    }) => smaraApi.completeParagraph(paragraphId, userLiked),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["words"] });
    },
    onError: (err) => {
      Alert.alert(
        "Could not update reading",
        err instanceof Error ? err.message : "Please try again.",
      );
    },
  });

  const regenerateMutation = useMutation({
    mutationFn: (paragraphId: string) => smaraApi.regenerateParagraph(paragraphId),
    onSuccess: async (nextData) => {
      if (
        nextData &&
        (nextData.status === "needs_words" ||
          (nextData.status === "ready" && Array.isArray(nextData.targetWords)))
      ) {
        queryClient.setQueryData(["today"], nextData);
      } else {
        await queryClient.refetchQueries({ queryKey: ["today"], type: "all" });
      }
      void queryClient.invalidateQueries({ queryKey: ["exercises"] });
      void queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: (err) => {
      Alert.alert(
        "Could not regenerate",
        err instanceof Error ? err.message : "Please try again.",
      );
    },
  });

  return {
    peekMutation,
    completeMutation,
    regenerateMutation,
  };
}
