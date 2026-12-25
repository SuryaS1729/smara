export interface FastDictionaryEntry {
  lemma: string;
  partOfSpeech: string;
  phonetic: string | null;
  definition: string;
  exampleSentence: string | null;
}

interface FreeDictionaryResponseItem {
  word?: string;
  phonetic?: string;
  phonetics?: Array<{ text?: string }>;
  meanings?: Array<{
    partOfSpeech?: string;
    definitions?: Array<{
      definition?: string;
      example?: string;
    }>;
  }>;
}

/**
 * Fast, best-effort dictionary lookup so adding a word returns a real definition
 * in ~150-300ms while full LLM enrichment (nuance, register, domain tags) runs
 * asynchronously in the background.
 */
export async function lookupDictionaryWord(
  rawLemma: string,
  timeoutMs = 1500,
): Promise<FastDictionaryEntry | null> {
  const cleaned = rawLemma.trim().toLowerCase();
  if (!cleaned || /\s/.test(cleaned)) {
    return null;
  }

  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleaned)}`,
      {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      },
    );
    if (!res.ok) return null;

    const payload = (await res.json()) as unknown;
    if (!Array.isArray(payload) || payload.length === 0) return null;

    const first = payload[0] as FreeDictionaryResponseItem;
    const meaning = first.meanings?.find(
      (m) => m.partOfSpeech && m.definitions && m.definitions.length > 0,
    );
    const defItem = meaning?.definitions?.find((d) => d.definition?.trim());
    if (!meaning?.partOfSpeech || !defItem?.definition) return null;

    const phonetic =
      first.phonetic?.trim() ||
      first.phonetics?.find((p) => p.text?.trim())?.text?.trim() ||
      null;

    return {
      lemma: first.word?.trim() || rawLemma.trim(),
      partOfSpeech: meaning.partOfSpeech.trim().toLowerCase(),
      phonetic,
      definition: defItem.definition.trim(),
      exampleSentence: defItem.example?.trim() || null,
    };
  } catch {
    return null;
  }
}
