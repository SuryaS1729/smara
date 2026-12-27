export interface SentenceSpan {
  index: number;
  text: string;
  start: number;
  end: number;
}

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
  if (!cleaned || typeof window === "undefined" || !("speechSynthesis" in window)) {
    callbacks?.onDone?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = "en-US";
    utterance.rate = 0.92;
    utterance.onstart = () => callbacks?.onStart?.();
    utterance.onend = () => callbacks?.onDone?.();
    utterance.onerror = () => callbacks?.onDone?.();
    window.speechSynthesis.speak(utterance);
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
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    options.onSentenceChange?.(null);
    options.onDone?.();
    return () => {};
  }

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
    const cleaned = sentence?.text.trim() ?? "";
    if (!cleaned) {
      speakAt(idx + 1);
      return;
    }

    options.onSentenceChange?.(idx);
    try {
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = "en-US";
      utterance.rate = rate;
      utterance.onend = () => {
        if (!cancelled) speakAt(idx + 1);
      };
      utterance.onerror = () => {
        if (!cancelled) {
          cancelled = true;
          options.onSentenceChange?.(null);
          options.onDone?.();
        }
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      if (!cancelled) {
        cancelled = true;
        options.onSentenceChange?.(null);
        options.onDone?.();
      }
    }
  };

  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancel errors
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
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // No-op
  }
}
