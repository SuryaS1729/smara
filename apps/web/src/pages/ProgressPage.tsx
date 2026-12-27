import type { AiProviderChoice } from "@smara/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, ChevronRight, Flame, Loader2, LogOut, Puzzle } from "lucide-react";
import React from "react";
import { useNavigate } from "react-router-dom";
import { ScreenHeader } from "../components/ScreenHeader";
import { type AiProviderOption, smaraApi } from "../lib/api";
import { authClient } from "../lib/auth-client";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { useUiFeedbackStore } from "../store/useToastStore";

const DELIVERY_HOURS = [7, 8, 9, 18, 21] as const;

const FALLBACK_AI_PROVIDERS: AiProviderOption[] = [
  { id: "sarvam", label: "Sarvam", model: "sarvam-105b-conversations", configured: true },
  { id: "gemini", label: "Gemini", model: "models/gemini-3.8-flash", configured: true },
];

function formatModelLabel(model: string): string {
  return model.replace(/^models\//, "");
}

function formatHour(hour: number): string {
  if (hour === 0) return "12a";
  if (hour < 12) return `${hour}a`;
  if (hour === 12) return "12p";
  return `${hour - 12}p`;
}

export function ProgressPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);
  const setBlackAndWhite = useAppearanceStore((s) => s.setBlackAndWhite);
  const showToast = useUiFeedbackStore((s) => s.showToast);

  const statsQuery = useQuery({
    queryKey: ["stats"],
    queryFn: smaraApi.getStats,
  });

  const prefsQuery = useQuery({
    queryKey: ["preferences"],
    queryFn: smaraApi.getPreferences,
  });

  const updatePrefsMutation = useMutation({
    mutationFn: smaraApi.updatePreferences,
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: ["preferences"] });
      const previous = queryClient.getQueryData<
        Awaited<ReturnType<typeof smaraApi.getPreferences>>
      >(["preferences"]);
      if (previous) {
        queryClient.setQueryData(["preferences"], {
          ...previous,
          preferences: {
            ...previous.preferences,
            ...patch,
          },
        });
      }
      return { previous };
    },
    onError: (err, _patch, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["preferences"], context.previous);
      }
      showToast(err instanceof Error ? err.message : "Could not save settings.", "danger");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["preferences"] });
    },
  });

  const handleSelectAiProvider = (providerId: AiProviderChoice, configured: boolean) => {
    if (!configured) {
      showToast(
        `${providerId === "sarvam" ? "SARVAM_API_KEY" : "LLM_API_KEY"} is not set on the API server yet.`,
      );
      return;
    }
    if (prefsQuery.data?.preferences.aiProvider === providerId) return;
    updatePrefsMutation.mutate({ aiProvider: providerId });
  };

  const handleToggleGenre = (genreId: string) => {
    const current = prefsQuery.data?.preferences.preferredGenres ?? [];
    const exists = current.includes(genreId);
    const next = exists ? current.filter((g) => g !== genreId) : [...current, genreId];
    updatePrefsMutation.mutate({ preferredGenres: next });
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    queryClient.clear();
    navigate("/", { replace: true });
  };

  const mastery = statsQuery.data?.mastery;
  const recentParagraphs = statsQuery.data?.recentParagraphs ?? [];
  const prefs = prefsQuery.data?.preferences;
  const availableGenres = prefsQuery.data?.availableGenres ?? [];
  const availableProviders = prefsQuery.data?.availableProviders ?? FALLBACK_AI_PROVIDERS;

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 64 }}>
      <ScreenHeader
        onBack={() => navigate(-1)}
        right={
          <button
            type="button"
            onClick={handleSignOut}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              background: "var(--surface-muted)",
              padding: "8px 14px",
              borderRadius: 999,
              fontSize: 13,
              fontWeight: 500,
              color: "var(--text-muted)",
            }}
          >
            <LogOut size={14} />
            sign out
          </button>
        }
      />

      <main className="smara-container smara-fade-up" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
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
          progress
        </h1>

        {/* Smara Pro Editorial Upgrade Card */}
        <button
          type="button"
          onClick={() => navigate("/pro")}
          className="smara-card smara-card-interactive"
          style={{
            width: "100%",
            borderRadius: 20,
            padding: 16,
            display: "flex",
            alignItems: "center",
            gap: 15,
            textAlign: "left",
          }}
        >
          <img
            src="/images/paywall-artwork.jpg"
            alt="Smara Pro artwork"
            className="smara-art"
            style={{ width: 54, height: 60, objectFit: "contain", flexShrink: 0 }}
          />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontFamily: "var(--font-brand)", fontSize: 16, color: "var(--text)" }}>
                smara
              </span>
              <span
                style={{
                  background: "var(--dock-bg)",
                  color: "#ffffff",
                  padding: "2px 6px",
                  borderRadius: 5,
                  fontSize: 9,
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                }}
              >
                pro
              </span>
            </div>
            <span style={{ fontFamily: "var(--font-serif)", fontSize: 17.5, color: "var(--text)" }}>
              daily stories &amp; AI coach
            </span>
            <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>
              7 days free · from ₹25/mo
            </span>
          </div>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              background: "var(--surface-muted)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <ArrowUpRight size={15} strokeWidth={1.9} color="var(--text)" />
          </div>
        </button>

        {/* Stats */}
        {statsQuery.isLoading ? (
          <div style={{ padding: "36px 0", display: "flex", justifyContent: "center" }}>
            <Loader2 size={20} className="smara-spin" color="var(--text-muted)" />
          </div>
        ) : mastery ? (
          <>
            <div className="smara-stats-grid">
              <div className="smara-card" style={{ borderRadius: 20, padding: 20, display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-subtle)" }}>
                  vocab strength
                </span>
                <span style={{ fontFamily: "var(--font-serif)", fontSize: 34, color: "var(--text)" }}>
                  {mastery.vocabularyStrengthIndex}%
                </span>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  avg recall {mastery.averageRetrievability}%
                </span>
              </div>

              <div className="smara-card" style={{ borderRadius: 20, padding: 20, display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 500, color: "var(--text-subtle)" }}>
                  <Flame size={14} color="var(--text-muted)" />
                  streak
                </span>
                <span style={{ fontFamily: "var(--font-serif)", fontSize: 34, color: "var(--text)" }}>
                  {statsQuery.data?.streakCount ?? 0}d
                </span>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {mastery.dueNowCount} words due
                </span>
              </div>
            </div>

            <div className="smara-card" style={{ borderRadius: 20, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-subtle)" }}>
                mastery breakdown ({mastery.totalWords} words)
              </span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                <StatPill label="mastered" value={mastery.masteredCount} color="var(--success)" />
                <StatPill label="review" value={mastery.reviewCount} color="var(--text)" />
                <StatPill label="learning" value={mastery.learningCount} color="var(--warning)" />
                <StatPill label="new" value={mastery.newCount} color="var(--text-muted)" />
              </div>
            </div>
          </>
        ) : null}

        {/* Appearance */}
        <div className="smara-card" style={{ borderRadius: 20, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-subtle)" }}>
            appearance
          </span>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 14.5, color: "var(--text)" }}>black &amp; white</span>
              <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                monochrome mode across the app
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={blackAndWhite}
              data-checked={blackAndWhite}
              onClick={() => setBlackAndWhite(!blackAndWhite)}
              className="smara-switch"
            >
              <span className="smara-switch-thumb" />
            </button>
          </div>
        </div>

        {/* AI Model */}
        {prefs ? (
          <div className="smara-card" style={{ borderRadius: 20, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-subtle)" }}>
                ai model
              </span>
              <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                used for daily stories, word notes &amp; writing coach
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
              {availableProviders.map((provider) => {
                const active = (prefs.aiProvider ?? "sarvam") === provider.id;
                return (
                  <button
                    key={provider.id}
                    type="button"
                    onClick={() => handleSelectAiProvider(provider.id, provider.configured)}
                    aria-pressed={active}
                    style={{
                      padding: "12px 14px",
                      borderRadius: 14,
                      background: active ? "var(--dock-bg)" : "var(--surface-muted)",
                      textAlign: "left",
                      display: "flex",
                      flexDirection: "column",
                      gap: 3,
                      opacity: !provider.configured ? 0.45 : 1,
                    }}
                  >
                    <span style={{ fontSize: 14, fontWeight: 600, color: active ? "#ffffff" : "var(--text)" }}>
                      {provider.label.toLowerCase()}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        color: active ? "rgba(255, 255, 255, 0.72)" : "var(--text-subtle)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {provider.configured ? formatModelLabel(provider.model) : "key not set"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Daily Reading Settings */}
        {prefs ? (
          <div className="smara-card" style={{ borderRadius: 20, padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-subtle)" }}>
              daily reading settings
            </span>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 14.5, color: "var(--text)" }}>words per paragraph</span>
              <div style={{ display: "flex", gap: 8 }}>
                {[3, 5, 7].map((n) => {
                  const active = prefs.wordsPerParagraph === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => updatePrefsMutation.mutate({ wordsPerParagraph: n })}
                      aria-pressed={active}
                      style={{
                        width: 36,
                        height: 34,
                        borderRadius: 999,
                        background: active ? "var(--dock-bg)" : "var(--surface-muted)",
                        color: active ? "#ffffff" : "var(--text)",
                        fontSize: 13.5,
                        fontWeight: 500,
                      }}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 14.5, color: "var(--text)" }}>new words per day</span>
              <div style={{ display: "flex", gap: 8 }}>
                {[1, 2, 3, 5].map((n) => {
                  const active = prefs.dailyNewWordCap === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => updatePrefsMutation.mutate({ dailyNewWordCap: n })}
                      aria-pressed={active}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 999,
                        background: active ? "var(--dock-bg)" : "var(--surface-muted)",
                        color: active ? "#ffffff" : "var(--text)",
                        fontSize: 13.5,
                        fontWeight: 500,
                      }}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={{ fontSize: 14.5, color: "var(--text)" }}>delivery hour</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {DELIVERY_HOURS.map((hour) => {
                  const active = prefs.deliveryHour === hour;
                  return (
                    <button
                      key={hour}
                      type="button"
                      onClick={() => updatePrefsMutation.mutate({ deliveryHour: hour })}
                      aria-pressed={active}
                      style={{
                        padding: "0 13px",
                        height: 32,
                        borderRadius: 999,
                        background: active ? "var(--dock-bg)" : "var(--surface-muted)",
                        color: active ? "#ffffff" : "var(--text-muted)",
                        fontSize: 12.5,
                        fontWeight: 500,
                      }}
                    >
                      {formatHour(hour)}
                    </button>
                  );
                })}
              </div>
            </div>

            {availableGenres.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={{ fontSize: 14.5, color: "var(--text)" }}>preferred voices</span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {availableGenres.map((genre) => {
                    const active = prefs.preferredGenres.includes(genre.id);
                    return (
                      <button
                        key={genre.id}
                        type="button"
                        onClick={() => handleToggleGenre(genre.id)}
                        aria-pressed={active}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 999,
                          background: active ? "var(--dock-bg)" : "var(--surface-muted)",
                          color: active ? "#ffffff" : "var(--text-muted)",
                          fontSize: 12,
                          fontWeight: 500,
                        }}
                      >
                        {genre.label.toLowerCase()}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>
              {session?.user?.email ?? "—"} · {prefs.timezone}
            </span>
          </div>
        ) : null}

        {/* Browser Extension Info Card */}
        <div className="smara-card" style={{ borderRadius: 20, padding: 20, display: "flex", alignItems: "flex-start", gap: 14 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: "var(--surface-muted)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              color: "var(--text)",
            }}
          >
            <Puzzle size={17} strokeWidth={1.85} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text)" }}>
              smara browser extension
            </span>
            <span style={{ fontSize: 12.5, lineHeight: 1.5, color: "var(--text-muted)" }}>
              highlight any word or phrase on the web, right-click, and choose{" "}
              <strong style={{ color: "var(--text)" }}>Save to Smara</strong> to capture it with sentence context directly into your vault.
            </span>
          </div>
        </div>

        {/* Recent Readings */}
        {recentParagraphs.length > 0 ? (
          <div className="smara-card" style={{ borderRadius: 20, padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-subtle)" }}>
              recent readings
            </span>
            {recentParagraphs.slice(0, 8).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => navigate(`/reading/${p.id}`)}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  padding: "4px 0",
                  textAlign: "left",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: "var(--font-serif)",
                      fontSize: 16.5,
                      color: "var(--text)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {p.title}
                  </div>
                  <div style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>
                    {p.localDate} · {p.genre.replace(/_/g, " ")}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 500,
                      color: p.readCompletedAt ? "var(--success)" : "var(--text-subtle)",
                    }}
                  >
                    {p.readCompletedAt ? "read" : "unread"}
                  </span>
                  <ChevronRight size={14} color="var(--text-subtle)" />
                </div>
              </button>
            ))}
          </div>
        ) : null}
      </main>
    </div>
  );
}

function StatPill({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
      <span style={{ fontSize: 22, fontWeight: 600, color }}>{value}</span>
      <span style={{ fontSize: 12, color: "#8e8e8e" }}>{label}</span>
    </div>
  );
}
