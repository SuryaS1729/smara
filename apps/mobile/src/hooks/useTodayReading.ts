import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Alert } from "react-native";
import { Easing, SharedTransition } from "react-native-reanimated";
import { getAuthHeaders, smaraApi, type TodayReadyResponse } from "../lib/api";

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

export function useParagraphReadingQuery(paragraphId?: string) {
  const isArchive = Boolean(paragraphId);

  const todayQuery = useQuery({
    queryKey: ["today"],
    queryFn: smaraApi.getToday,
    enabled: !isArchive,
  });

  const archiveQuery = useQuery({
    queryKey: ["paragraph", paragraphId],
    queryFn: () => smaraApi.getParagraph(paragraphId!),
    enabled: isArchive,
  });

  const readyData: TodayReadyResponse | null = isArchive
    ? archiveQuery.data ?? null
    : todayQuery.data?.status === "ready"
      ? todayQuery.data
      : null;

  const authHeadersQuery = useQuery({
    queryKey: ["auth-headers"],
    queryFn: getAuthHeaders,
    enabled: Boolean(readyData?.paragraph.imageUrl),
    staleTime: 5 * 60_000,
  });

  return {
    isLoading: isArchive ? archiveQuery.isLoading : todayQuery.isLoading,
    error: isArchive ? archiveQuery.error : todayQuery.error,
    refetch: isArchive ? archiveQuery.refetch : todayQuery.refetch,
    isArchive,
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
      incrementPeek,
    }: {
      paragraphId: string;
      wordId: string;
      markedFuzzy?: boolean;
      incrementPeek?: boolean;
    }) => smaraApi.peekWord(paragraphId, wordId, markedFuzzy, incrementPeek),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["paragraph", vars.paragraphId] });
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
    onSuccess: (_res, vars) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["paragraph", vars.paragraphId] });
      queryClient.invalidateQueries({ queryKey: ["archive"] });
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
      void queryClient.invalidateQueries({ queryKey: ["archive"] });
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
