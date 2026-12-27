import { useIsFocused } from "@react-navigation/native";
import * as Clipboard from "expo-clipboard";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus, Platform } from "react-native";

const COMMON_STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "are",
  "but",
  "not",
  "you",
  "all",
  "can",
  "had",
  "her",
  "was",
  "one",
  "our",
  "out",
  "day",
  "get",
  "has",
  "him",
  "his",
  "how",
  "its",
  "may",
  "new",
  "now",
  "old",
  "see",
  "two",
  "way",
  "who",
  "did",
  "let",
  "put",
  "say",
  "she",
  "too",
  "use",
  "that",
  "with",
  "have",
  "this",
  "will",
  "your",
  "from",
  "they",
  "been",
  "good",
  "some",
  "time",
  "very",
  "when",
  "come",
  "here",
  "just",
  "like",
  "long",
  "make",
  "many",
  "more",
  "only",
  "over",
  "such",
  "take",
  "than",
  "them",
  "well",
  "were",
  "what",
  "hello",
  "okay",
  "sure",
  "thanks",
  "thank",
  "please",
  "sorry",
  "yes",
  "true",
  "false",
  "null",
  "test",
  "copy",
  "paste",
]);

const VALID_VOCAB_REGEX = /^[a-zA-Z]+(?:[\s'-][a-zA-Z]+){0,3}$/;

function extractVocabCandidate(raw: string): string | null {
  if (!raw || raw.includes("\n") || raw.includes("\r")) return null;

  // Strip surrounding quotation marks or trailing punctuation from selections
  const trimmed = raw
    .trim()
    .replace(/^["'“”‘’(\[]+|["'“”‘’.,!?;:)\]]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (trimmed.length < 3 || trimmed.length > 38) return null;
  if (!VALID_VOCAB_REGEX.test(trimmed)) return null;

  const lower = trimmed.toLowerCase();
  if (COMMON_STOP_WORDS.has(lower)) return null;

  return lower;
}

export function useClipboardSuggestion(savedNormalizedWords: Set<string>) {
  const isFocused = useIsFocused();
  const [candidate, setCandidate] = useState<string | null>(null);
  const dismissedRef = useRef<Set<string>>(new Set());
  const savedSetRef = useRef(savedNormalizedWords);
  savedSetRef.current = savedNormalizedWords;

  const checkClipboard = useCallback(async () => {
    // Avoid unsolicited browser clipboard permission prompts on web
    if (Platform.OS === "web") return;

    try {
      const hasString = await Clipboard.hasStringAsync();
      if (!hasString) {
        setCandidate(null);
        return;
      }

      const raw = await Clipboard.getStringAsync();
      const parsed = extractVocabCandidate(raw);
      if (!parsed || savedSetRef.current.has(parsed) || dismissedRef.current.has(parsed)) {
        setCandidate(null);
        return;
      }

      setCandidate(parsed);
    } catch {
      // Gracefully ignore if clipboard permission was denied or module unavailable
    }
  }, []);

  useEffect(() => {
    if (isFocused) {
      void checkClipboard();
    }
  }, [isFocused, checkClipboard]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      if (nextState === "active" && isFocused) {
        void checkClipboard();
      }
    });
    return () => subscription.remove();
  }, [isFocused, checkClipboard]);

  // Clear immediately if the word appears in saved words
  useEffect(() => {
    if (candidate && savedNormalizedWords.has(candidate)) {
      setCandidate(null);
    }
  }, [candidate, savedNormalizedWords]);

  const dismiss = useCallback(() => {
    setCandidate((prev) => {
      if (prev) dismissedRef.current.add(prev);
      return null;
    });
  }, []);

  const clearAfterAdd = useCallback((addedWord: string) => {
    dismissedRef.current.add(addedWord.toLowerCase());
    setCandidate((prev) => (prev === addedWord.toLowerCase() ? null : prev));
  }, []);

  return { candidate, dismiss, clearAfterAdd, refreshClipboard: checkClipboard };
}
