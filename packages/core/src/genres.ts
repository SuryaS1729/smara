export interface MicroGenre {
  id: string;
  label: string;
  voicePrompt: string;
}

export const MICRO_GENRES: readonly MicroGenre[] = [
  {
    id: "cafe_overheard",
    label: "Overheard at a Café",
    voicePrompt:
      "A brief, sharp slice-of-life observation written like a witty friend recounting something they noticed at a neighborhood café or bookstore.",
  },
  {
    id: "opinionated_review",
    label: "Candid Review",
    voicePrompt:
      "A mildly opinionated, specific review of a small restaurant, film, gadget, or weekend trip—concrete details, dry humor, zero marketing fluff.",
  },
  {
    id: "commute_journal",
    label: "Evening Commute Note",
    voicePrompt:
      "A grounded, first-person notebook entry written on a train or walk home—observational, plainspoken, unhurried.",
  },
  {
    id: "history_footnote",
    label: "Historical Footnote",
    voicePrompt:
      "A brisk, engaging mini-anecdote in the style of a magazine marginalia column about an odd real-world craft, invention, or everyday habit.",
  },
  {
    id: "workplace_memo",
    label: "Workplace Chronicle",
    voicePrompt:
      "A wry, relatable short reflection on a meeting, product launch, or office quirk—crisp sentences, realistic modern speech.",
  },
  {
    id: "kitchen_mishap",
    label: "Weekend Kitchen & Travel",
    voicePrompt:
      "A lively, textured vignette about cooking an ambitious dinner or navigating a minor travel detour—specific sensory details without melodrama.",
  },
  {
    id: "culture_dispatch",
    label: "Culture & Media Dispatch",
    voicePrompt:
      "A concise paragraph from an essayist commenting on a book, podcast, architecture, or sports moment—clear-eyed and conversational.",
  },
] as const;

export const AI_SLOP_BLOCKLIST = [
  "delve",
  "tapestry",
  "testament",
  "quietly",
  "lingers",
  "unspoken",
  "beacon",
  "symphony",
  "kaleidoscope",
  "resonate",
  "underscore",
  "in a world where",
  "it wasn't just",
] as const;

export function pickNextGenre(
  recentGenres: string[],
  preferredGenres: string[] = [],
  seed = Date.now(),
): MicroGenre {
  const pool =
    preferredGenres.length > 0
      ? MICRO_GENRES.filter((g) => preferredGenres.includes(g.id))
      : [...MICRO_GENRES];

  const effectivePool = pool.length > 0 ? pool : [...MICRO_GENRES];
  const recentSet = new Set(recentGenres.slice(0, Math.max(0, effectivePool.length - 1)));
  const fresh = effectivePool.filter((g) => !recentSet.has(g.id));
  const candidates = fresh.length > 0 ? fresh : effectivePool;
  const idx = Math.abs(Math.floor(seed)) % candidates.length;
  return candidates[idx] ?? MICRO_GENRES[0]!;
}
