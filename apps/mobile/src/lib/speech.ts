import * as Speech from "expo-speech";

export interface SentenceSpan {
  index: number;
  text: string;
  start: number;
  end: number;
}

/**
 * Splits a paragraph into sentence spans preserving exact character offsets so
 * narration can highlight the active sentence and word-taps can capture
 * surrounding sentence context.
 */
export function splitIntoSentences(body: string): SentenceSpan[] {
  const spans: SentenceSpan[] = [];
  const regex = /[^.!?]+(?:[.!?]+["'”’)\]]*|$)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(body)) !== null) {
    const raw = match[0];
    if (raw.trim().length === 0) continue;
    spans.push({
      index: spans.length,
      text: raw,
      start: match.index,
      end: match.index + raw.length,
    });
  }

  if (spans.length === 0 && body.trim().length > 0) {
    spans.push({ index: 0, text: body, start: 0, end: body.length });
  }

  return spans;
}

export function speakWord(
  text: string,
  callbacks?: {
    onStart?: () => void;
    onDone?: () => void;
  },
): void {
  const cleaned = text.trim();
  if (!cleaned) return;

  try {
    void Speech.stop().catch(() => {});
    Speech.speak(cleaned, {
      language: "en-US",
      rate: 0.9,
      onStart: callbacks?.onStart,
      onDone: callbacks?.onDone,
      onStopped: callbacks?.onDone,
      onError: () => callbacks?.onDone?.(),
    });
  } catch {
    callbacks?.onDone?.();
  }
}

export function speakSentences(
  sentences: SentenceSpan[],
  options: {
    startIndex?: number;
    rate?: number;
    onSentenceChange?: (index: number | null) => void;
    onDone?: () => void;
  },
): () => void {
  let cancelled = false;
  const rate = options.rate ?? 1.0;

  const speakAt = (idx: number) => {
    if (cancelled) return;
    if (idx >= sentences.length) {
      options.onSentenceChange?.(null);
      options.onDone?.();
      return;
    }

    const sentence = sentences[idx];
    const cleaned = sentence.text.trim();
    if (!cleaned) {
      speakAt(idx + 1);
      return;
    }

    options.onSentenceChange?.(idx);
    try {
      Speech.speak(cleaned, {
        language: "en-US",
        rate,
        onDone: () => {
          if (!cancelled) speakAt(idx + 1);
        },
        onStopped: () => {
          if (!cancelled) {
            cancelled = true;
            options.onSentenceChange?.(null);
            options.onDone?.();
          }
        },
        onError: () => {
          if (!cancelled) {
            cancelled = true;
            options.onSentenceChange?.(null);
            options.onDone?.();
          }
        },
      });
    } catch {
      if (!cancelled) {
        cancelled = true;
        options.onSentenceChange?.(null);
        options.onDone?.();
      }
    }
  };

  try {
    void Speech.stop().catch(() => {});
  } catch {
    // Ignore stop errors before starting
  }

  speakAt(options.startIndex ?? 0);

  return () => {
    if (cancelled) return;
    cancelled = true;
    stopSpeech();
    options.onSentenceChange?.(null);
  };
}

export function stopSpeech(): void {
  try {
    void Speech.stop().catch(() => {});
  } catch {
    // No-op if native speech module is unavailable
  }
}
