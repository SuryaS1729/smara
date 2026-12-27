import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { smaraApi, type TodayReadyResponse } from "../lib/api";
import { useUiFeedbackStore } from "../store/useToastStore";

export function useTodayReadingQuery() {
  const todayQuery = useQuery({
    queryKey: ["today"],
    queryFn: smaraApi.getToday,
  });

  const readyData = todayQuery.data?.status === "ready" ? todayQuery.data : null;

  return {
    todayQuery,
    readyData,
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
    ? (archiveQuery.data ?? null)
    : todayQuery.data?.status === "ready"
      ? todayQuery.data
      : null;

  return {
    isLoading: isArchive ? archiveQuery.isLoading : todayQuery.isLoading,
    error: isArchive ? archiveQuery.error : todayQuery.error,
    refetch: isArchive ? archiveQuery.refetch : todayQuery.refetch,
    isArchive,
    readyData,
  };
}

export function useTodayMutations() {
  const queryClient = useQueryClient();
  const showToast = useUiFeedbackStore((s) => s.showToast);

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
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["paragraph", vars.paragraphId] });
      queryClient.invalidateQueries({ queryKey: ["archive"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["words"] });
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : "Could not update reading. Please try again.",
        "danger",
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
      showToast("Wove a fresh reading", "success");
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : "Could not regenerate reading.",
        "danger",
      );
    },
  });

  return {
    peekMutation,
    completeMutation,
    regenerateMutation,
  };
}
