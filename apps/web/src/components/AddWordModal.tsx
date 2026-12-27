import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { smaraApi } from "../lib/api";
import { useUiFeedbackStore } from "../store/useToastStore";
import { ModalSheet } from "./ModalSheet";

export function AddWordModal({
  visible,
  onClose,
  onAdded,
}: {
  visible: boolean;
  onClose: () => void;
  onAdded?: () => void;
}) {
  const queryClient = useQueryClient();
  const showToast = useUiFeedbackStore((s) => s.showToast);
  const inputRef = useRef<HTMLInputElement>(null);
  const [word, setWord] = useState("");
  const [context, setContext] = useState("");

  useEffect(() => {
    if (visible) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [visible]);

  const addMutation = useMutation({
    mutationFn: ({ lemma, sourceContext }: { lemma: string; sourceContext?: string }) =>
      smaraApi.addWord(lemma, sourceContext),
    onSuccess: (res) => {
      setWord("");
      setContext("");
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      showToast(`Saved "${res.word.lemma}" to your vault`, "success");
      onClose();
      onAdded?.();
    },
  });

  const handleClose = () => {
    if (addMutation.isPending) return;
    addMutation.reset();
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = word.trim();
    if (!trimmed || addMutation.isPending) return;
    addMutation.mutate({
      lemma: trimmed,
      sourceContext: context.trim() || undefined,
    });
  };

  return (
    <ModalSheet visible={visible} onClose={handleClose} ariaLabel="Add a word or phrase">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2
          style={{
            margin: 0,
            fontFamily: "var(--font-serif)",
            fontSize: 26,
            fontWeight: 400,
            color: "var(--text)",
            letterSpacing: "-0.02em",
          }}
        >
          add a word or phrase
        </h2>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close"
          className="smara-icon-btn"
          style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
        >
          <X size={16} />
        </button>
      </div>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <input
          ref={inputRef}
          type="text"
          value={word}
          onChange={(e) => {
            setWord(e.target.value);
            if (addMutation.error) addMutation.reset();
          }}
          placeholder="e.g. laconic, chip on the shoulder..."
          autoComplete="off"
          maxLength={80}
          className="smara-input"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
            fontSize: 16,
            fontWeight: 500,
            padding: "14px 16px",
            boxShadow: "var(--shadow-pill)",
          }}
        />

        <input
          type="text"
          value={context}
          onChange={(e) => setContext(e.target.value)}
          placeholder="where did you hear or read it? (optional)"
          autoComplete="off"
          maxLength={280}
          className="smara-input"
          style={{ fontSize: 14, padding: "12px 16px" }}
        />

        {addMutation.error ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>
            {addMutation.error instanceof Error
              ? addMutation.error.message
              : "Could not add word"}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={addMutation.isPending || !word.trim()}
          className="smara-btn-primary"
          style={{ width: "100%", marginTop: 4 }}
        >
          {addMutation.isPending ? (
            <Loader2 size={17} className="smara-spin" />
          ) : (
            "save"
          )}
        </button>
      </form>
    </ModalSheet>
  );
}
