import type { WordWithMemory } from "@smara/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ModalSheet } from "../components/ModalSheet";
import { ScreenHeader } from "../components/ScreenHeader";
import { useDeleteWord, useWordsQuery } from "../hooks/useWords";
import { smaraApi } from "../lib/api";
import { speakWord, stopSpeech } from "../lib/speech";
import { useUiFeedbackStore } from "../store/useToastStore";

const FILTERS = [
  { id: "all", label: "all" },
  { id: "archived", label: "archived" },
] as const;

export function VaultPage({ onOpenAddWord }: { onOpenAddWord: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useUiFeedbackStore((s) => s.showToast);

  const [filter, setFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  // Word detail & edit modal
  const [selectedWord, setSelectedWord] = useState<WordWithMemory | null>(null);
  const [editing, setEditing] = useState(false);
  const [editDef, setEditDef] = useState("");
  const [editNuance, setEditNuance] = useState("");
  const [speaking, setSpeaking] = useState(false);

  // Bulk import modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    setSpeaking(false);
    stopSpeech();
  }, [selectedWord?.id]);

  const wordsQuery = useWordsQuery(filter, debouncedQuery);

  const { confirmDelete } = useDeleteWord({
    onSuccess: () => {
      setSelectedWord(null);
      setEditing(false);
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
      setEditing(false);
      setSelectedWord(null);
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      showToast("Updated word", "success");
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : "Could not update word.", "danger");
    },
  });

  const bulkMutation = useMutation({
    mutationFn: (lemmas: string[]) =>
      smaraApi.bulkAddWords(lemmas.map((lemma) => ({ lemma }))),
    onSuccess: (res) => {
      setBulkText("");
      setBulkOpen(false);
      queryClient.invalidateQueries({ queryKey: ["words"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["exercises"] });
      const skipNote =
        res.skipped.length > 0 ? ` (${res.skipped.length} duplicate skipped)` : "";
      showToast(
        `Imported ${res.addedCount} ${res.addedCount === 1 ? "word" : "words"}${skipNote}`,
        "success",
      );
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : "Could not import words.", "danger");
    },
  });

  const openWordDetail = (word: WordWithMemory) => {
    setSelectedWord(word);
    setEditDef(word.definition);
    setEditNuance(word.nuanceNote ?? "");
    setEditing(false);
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
      showToast("Paste words separated by commas or new lines.");
      return;
    }

    bulkMutation.mutate(lemmas);
  };

  const words = wordsQuery.data?.words ?? [];

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 64 }}>
      <ScreenHeader
        onBack={() => navigate(-1)}
        right={
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              aria-label="Bulk import words"
              title="Bulk import words"
              className="smara-icon-btn"
              style={{
                width: 38,
                height: 38,
                background: "var(--surface-muted)",
                color: "var(--text-muted)",
              }}
            >
              <Upload size={17} strokeWidth={1.85} />
            </button>

            <button
              type="button"
              onClick={onOpenAddWord}
              aria-label="Add word"
              title="Add word"
              className="smara-icon-btn"
              style={{
                width: 38,
                height: 38,
                background: "var(--dock-bg)",
                color: "#ffffff",
                boxShadow: "var(--shadow-pill)",
              }}
            >
              <Plus size={19} strokeWidth={2} />
            </button>
          </div>
        }
      />

      <main className="smara-container smara-fade-up" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <h1
          style={{
            margin: 0,
            fontFamily: "var(--font-serif)",
            fontSize: 32,
            lineHeight: 1.2,
            fontWeight: 400,
            letterSpacing: "-0.02em",
            color: "var(--text)",
          }}
        >
          word vault
        </h1>

        {/* Search Input */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            background: "var(--surface-muted)",
            borderRadius: 14,
            padding: "0 14px",
            height: 46,
            gap: 10,
          }}
        >
          <Search size={16} color="var(--text-subtle)" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="search words, definitions, tags..."
            style={{
              flex: 1,
              border: "none",
              background: "transparent",
              outline: "none",
              fontSize: 14.5,
              color: "var(--text)",
            }}
          />
          {searchInput.length > 0 ? (
            <button
              type="button"
              onClick={() => setSearchInput("")}
              aria-label="Clear search"
              style={{ display: "inline-flex", color: "var(--text-subtle)" }}
            >
              <X size={15} />
            </button>
          ) : null}
        </div>

        {/* Filter Pills */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                aria-pressed={active}
                style={{
                  padding: "7px 14px",
                  borderRadius: 999,
                  background: active ? "var(--dock-bg)" : "var(--surface-muted)",
                  color: active ? "#ffffff" : "var(--text-muted)",
                  fontSize: 13,
                  fontWeight: 500,
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Word List */}
        {wordsQuery.isLoading ? (
          <div style={{ padding: "56px 0", display: "flex", justifyContent: "center" }}>
            <Loader2 size={22} className="smara-spin" color="var(--text-muted)" />
          </div>
        ) : words.length === 0 ? (
          <div className="smara-card" style={{ padding: 24 }}>
            <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.55, color: "var(--text-muted)" }}>
              {debouncedQuery
                ? `no words match "${debouncedQuery}".`
                : "no words in this view yet. click + in the top right to add one."}
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {words.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => openWordDetail(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openWordDetail(item);
                  }
                }}
                className="smara-card smara-card-interactive"
                style={{
                  padding: 19,
                  borderRadius: 20,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                    <span
                      style={{
                        fontFamily: "var(--font-serif)",
                        fontSize: 22.5,
                        color: "var(--text)",
                      }}
                    >
                      {item.lemma}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                      {item.partOfSpeech}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      confirmDelete(item);
                    }}
                    aria-label={`Delete ${item.lemma}`}
                    className="smara-icon-btn"
                    style={{ width: 32, height: 32, color: "var(--text-subtle)" }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--text)" }}>
                  {item.definition}
                </p>

                {item.nuanceNote ? (
                  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.48, color: "var(--text-muted)" }}>
                    {item.nuanceNote}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Word Detail & Edit Modal */}
      <ModalSheet
        visible={selectedWord !== null}
        onClose={() => {
          setSelectedWord(null);
          setEditing(false);
        }}
        ariaLabel="Word details"
      >
        {selectedWord ? (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
              <div style={{ flex: 1 }}>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: "var(--font-serif)",
                    fontSize: 28,
                    fontWeight: 400,
                    color: "var(--text)",
                  }}
                >
                  {selectedWord.lemma}
                </h2>
                <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
                  {selectedWord.partOfSpeech}
                  {selectedWord.phonetic ? ` · ${selectedWord.phonetic}` : ""} ·{" "}
                  {selectedWord.register}
                </p>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  type="button"
                  onClick={() =>
                    speakWord(selectedWord.lemma, {
                      onStart: () => setSpeaking(true),
                      onDone: () => setSpeaking(false),
                    })
                  }
                  aria-label={`Pronounce ${selectedWord.lemma}`}
                  className="smara-icon-btn"
                  style={{
                    background: speaking ? "var(--dock-bg)" : "var(--surface-muted)",
                    color: speaking ? "#ffffff" : "var(--text-muted)",
                  }}
                >
                  <Volume2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleArchive(selectedWord)}
                  disabled={updateMutation.isPending}
                  aria-label={selectedWord.status === "archived" ? "Restore word" : "Archive word"}
                  title={selectedWord.status === "archived" ? "Restore word" : "Archive word"}
                  className="smara-icon-btn"
                  style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
                >
                  {selectedWord.status === "archived" ? (
                    <ArchiveRestore size={15} />
                  ) : (
                    <Archive size={15} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => confirmDelete(selectedWord)}
                  aria-label={`Delete ${selectedWord.lemma}`}
                  className="smara-icon-btn"
                  style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
                >
                  <Trash2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWord(null);
                    setEditing(false);
                  }}
                  aria-label="Close"
                  className="smara-icon-btn"
                  style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {editing ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <textarea
                  value={editDef}
                  onChange={(e) => setEditDef(e.target.value)}
                  placeholder="definition"
                  rows={3}
                  className="smara-input"
                  style={{ resize: "vertical" }}
                />
                <textarea
                  value={editNuance}
                  onChange={(e) => setEditNuance(e.target.value)}
                  placeholder="nuance note (optional)"
                  rows={2}
                  className="smara-input"
                  style={{ resize: "vertical" }}
                />
                <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="smara-btn-secondary"
                    style={{ flex: 1 }}
                  >
                    cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    disabled={updateMutation.isPending || !editDef.trim()}
                    className="smara-btn-primary"
                    style={{ flex: 1 }}
                  >
                    {updateMutation.isPending ? (
                      <Loader2 size={16} className="smara-spin" />
                    ) : (
                      "save"
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.58, color: "var(--text)" }}>
                  {selectedWord.definition}
                </p>

                {selectedWord.nuanceNote ? (
                  <div
                    style={{
                      background: "var(--surface-muted)",
                      borderRadius: 14,
                      padding: 14,
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        letterSpacing: "0.08em",
                        textTransform: "uppercase",
                        color: "var(--text-muted)",
                      }}
                    >
                      nuance
                    </span>
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--text)" }}>
                      {selectedWord.nuanceNote}
                    </p>
                  </div>
                ) : null}

                {selectedWord.exampleSentence ? (
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--text-muted)" }}>
                    “{selectedWord.exampleSentence}”
                  </p>
                ) : null}

                {selectedWord.sourceContext ? (
                  <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: "var(--text-subtle)" }}>
                    saved from: “{selectedWord.sourceContext}”
                  </p>
                ) : null}

                <div style={{ display: "flex", gap: 10, paddingTop: 4 }}>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="smara-btn-secondary"
                    style={{ flex: 1 }}
                  >
                    edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWord(null);
                      setEditing(false);
                    }}
                    className="smara-btn-primary"
                    style={{ flex: 1 }}
                  >
                    done
                  </button>
                </div>
              </>
            )}
          </>
        ) : null}
      </ModalSheet>

      {/* Bulk Import Modal */}
      <ModalSheet
        visible={bulkOpen}
        onClose={() => setBulkOpen(false)}
        ariaLabel="Bulk import words"
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontFamily: "var(--font-serif)", fontSize: 25, fontWeight: 400 }}>
            bulk import
          </h2>
          <button
            type="button"
            onClick={() => setBulkOpen(false)}
            aria-label="Close"
            className="smara-icon-btn"
            style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
          >
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: "var(--text-muted)" }}>
          paste up to 50 words or phrases separated by commas or new lines.
        </p>

        <textarea
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
          placeholder={"laconic\nperspicacious, halcyon\nchip on the shoulder"}
          rows={6}
          className="smara-input"
          style={{ minHeight: 140, resize: "vertical", fontSize: 15, lineHeight: 1.5 }}
        />

        <button
          type="button"
          onClick={handleBulkSubmit}
          disabled={bulkMutation.isPending || !bulkText.trim()}
          className="smara-btn-primary"
          style={{ width: "100%" }}
        >
          {bulkMutation.isPending ? <Loader2 size={17} className="smara-spin" /> : "import words"}
        </button>
      </ModalSheet>
    </div>
  );
}
