import type { WordWithMemory } from "@smara/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { smaraApi } from "../lib/api";
import { useUiFeedbackStore } from "../store/useToastStore";

export function useWordsQuery(filter = "all", q?: string) {
  const normalizedQ = q?.trim() || undefined;
  return useQuery({
    queryKey: ["words", filter, normalizedQ ?? ""],
    queryFn: () => smaraApi.listWords(filter, normalizedQ),
    refetchInterval: (query) => {
      const list = query.state.data?.words;
      if (!list) return false;
      const now = Date.now();
      const hasEnriching = list.some(
        (w) => w.nuanceNote === null && now - w.createdAt < 30_000,
      );
      return hasEnriching ? 2_500 : false;
    },
  });
}

export function useDeleteWord(options?: { onSuccess?: () => void }) {
  const queryClient = useQueryClient();
  const showToast = useUiFeedbackStore((s) => s.showToast);
  const openConfirm = useUiFeedbackStore((s) => s.openConfirm);

  const mutation = useMutation({
    mutationFn: (wordId: string) => smaraApi.deleteWord(wordId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      showToast("Removed from vault");
      options?.onSuccess?.();
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : "Could not remove word. Please try again.",
        "danger",
      );
    },
  });

  const confirmDelete = (word: WordWithMemory) => {
    openConfirm({
      title: `remove "${word.lemma}"?`,
      message: `Delete "${word.lemma}" from your vault? This cannot be undone.`,
      confirmLabel: "delete",
      destructive: true,
      onConfirm: () => mutation.mutate(word.id),
    });
  };

  return { ...mutation, confirmDelete };
}

export function useSyncTimezone(enabled: boolean) {
  const queryClient = useQueryClient();
  const syncedRef = useRef(false);

  const prefsQuery = useQuery({
    queryKey: ["preferences"],
    queryFn: smaraApi.getPreferences,
    enabled,
  });

  useEffect(() => {
    if (!enabled || syncedRef.current || !prefsQuery.data) return;
    let deviceTz: string | undefined;
    try {
      deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return;
    }
    if (!deviceTz || prefsQuery.data.preferences.timezone === deviceTz) {
      syncedRef.current = true;
      return;
    }
    syncedRef.current = true;
    smaraApi
      .updatePreferences({ timezone: deviceTz })
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ["preferences"] });
        queryClient.invalidateQueries({ queryKey: ["today"] });
        queryClient.invalidateQueries({ queryKey: ["stats"] });
      })
      .catch(() => {
        syncedRef.current = false;
      });
  }, [enabled, prefsQuery.data, queryClient]);
}
