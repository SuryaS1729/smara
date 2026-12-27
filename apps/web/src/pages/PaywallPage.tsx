import {
  ArrowRight,
  BookOpen,
  Check,
  Infinity as InfinityIcon,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ModalSheet } from "../components/ModalSheet";
import { useUiFeedbackStore } from "../store/useToastStore";

type PlanId = "yearly" | "monthly";

interface PlanConfig {
  id: PlanId;
  name: string;
  price: string;
  period: string;
  subline: string;
  badge?: string;
  ctaLabel: string;
  reassurance: string;
}

const PLANS: Record<PlanId, PlanConfig> = {
  yearly: {
    id: "yearly",
    name: "yearly",
    price: "₹299",
    period: "/ yr",
    subline: "₹25 / mo · save 14%",
    badge: "best value",
    ctaLabel: "start 7-day free trial",
    reassurance: "7 days free, then ₹299/year. cancel anytime.",
  },
  monthly: {
    id: "monthly",
    name: "monthly",
    price: "₹29",
    period: "/ mo",
    subline: "flexible · billed monthly",
    ctaLabel: "continue · ₹29 / month",
    reassurance: "₹29 billed monthly. cancel anytime in one click.",
  },
};

const PRO_BENEFITS = [
  {
    id: "stories",
    icon: BookOpen,
    title: "daily illustrated stories",
    description: "a fresh micro-essay woven from your fading words every morning",
  },
  {
    id: "coach",
    icon: Sparkles,
    title: "AI sentence coach",
    description: "instant nuance feedback & natural rewrites for every practice",
  },
  {
    id: "vault",
    icon: InfinityIcon,
    title: "unlimited word vault",
    description: "save, enrich, and retain every word & idiom you come across",
  },
  {
    id: "voices",
    icon: SlidersHorizontal,
    title: "every voice & reading rhythm",
    description: "all literary genres, custom delivery hour & story density",
  },
] as const;

export function PaywallPage() {
  const navigate = useNavigate();
  const showToast = useUiFeedbackStore((s) => s.showToast);

  const [selectedPlan, setSelectedPlan] = useState<PlanId>("yearly");
  const [submitting, setSubmitting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [legalSheet, setLegalSheet] = useState<"terms" | "privacy" | null>(null);

  const activePlan = PLANS[selectedPlan];

  const handleSubscribe = () => {
    if (submitting) return;
    setSubmitting(true);
    window.setTimeout(() => {
      setSubmitting(false);
      showToast(
        activePlan.id === "yearly"
          ? "Smara Pro yearly trial checkout will connect once billing is enabled."
          : "Smara Pro monthly checkout will connect once billing is enabled.",
      );
    }, 350);
  };

  const handleRestore = () => {
    if (restoring) return;
    setRestoring(true);
    window.setTimeout(() => {
      setRestoring(false);
      showToast("No active subscription found on this account.");
    }, 450);
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Top Bar */}
      <header
        className="smara-container"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          paddingTop: 20,
          paddingBottom: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <span style={{ fontFamily: "var(--font-brand)", fontSize: 20, color: "var(--text)" }}>
            smara
          </span>
          <span
            style={{
              background: "var(--dock-bg)",
              color: "#ffffff",
              padding: "2.5px 7px",
              borderRadius: 6,
              fontSize: 9.5,
              fontWeight: 600,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
            }}
          >
            pro
          </span>
        </div>

        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Close upgrade screen"
          className="smara-icon-btn"
          style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
        >
          <X size={16} />
        </button>
      </header>

      {/* Main Content */}
      <main
        className="smara-container smara-fade-up"
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          gap: 22,
          paddingTop: 6,
          paddingBottom: 32,
          maxWidth: 540,
        }}
      >
        {/* Hero */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
          <img
            src="/images/paywall-artwork.jpg"
            alt="Editorial ink and watercolor illustration of an open book, teacup, fountain pen, spectacles, and origami birds"
            className="smara-art"
            style={{ width: 185, height: 210, objectFit: "contain", marginBottom: 8 }}
          />

          <h1
            style={{
              margin: 0,
              fontFamily: "var(--font-serif)",
              fontSize: 32,
              lineHeight: 1.22,
              fontWeight: 400,
              letterSpacing: "-0.025em",
              color: "var(--text)",
            }}
          >
            keep every word
            <br />
            you fall in love with.
          </h1>

          <p
            style={{
              margin: "10px 0 0",
              fontSize: 14,
              lineHeight: 1.55,
              color: "var(--text-muted)",
              maxWidth: 400,
            }}
          >
            illustrated daily stories, personal AI sentence coaching, and lifelong spaced memory.
          </p>
        </div>

        {/* Plan Selector */}
        <div className="smara-plans-grid" style={{ paddingTop: 8 }}>
          {(["yearly", "monthly"] as const).map((planId) => {
            const plan = PLANS[planId];
            const selected = selectedPlan === planId;
            return (
              <button
                key={plan.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setSelectedPlan(plan.id)}
                style={{
                  position: "relative",
                  background: selected ? "var(--surface)" : "var(--surface-muted)",
                  borderRadius: 20,
                  border: selected ? "1.6px solid var(--text)" : "1px solid rgba(0, 0, 0, 0.05)",
                  padding: "20px 16px 16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  textAlign: "left",
                  boxShadow: selected ? "var(--shadow-card)" : "none",
                  transition: "border-color 140ms ease, background-color 140ms ease",
                }}
              >
                {plan.badge ? (
                  <span
                    style={{
                      position: "absolute",
                      top: -11,
                      left: 14,
                      background: selected ? "var(--dock-bg)" : "var(--text-muted)",
                      color: "#ffffff",
                      padding: "3.5px 9px",
                      borderRadius: 999,
                      fontSize: 10,
                      fontWeight: 600,
                      letterSpacing: "0.04em",
                    }}
                  >
                    {plan.badge}
                  </span>
                ) : null}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: selected ? "var(--text)" : "var(--text-muted)",
                    }}
                  >
                    {plan.name}
                  </span>

                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      border: selected ? "none" : "1.5px solid var(--border)",
                      background: selected ? "var(--dock-bg)" : "var(--surface)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {selected ? <Check size={12} strokeWidth={2.5} color="#ffffff" /> : null}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "baseline", gap: 3 }}>
                  <span style={{ fontFamily: "var(--font-serif)", fontSize: 28, color: "var(--text)" }}>
                    {plan.price}
                  </span>
                  <span style={{ fontSize: 12.5, color: "var(--text-subtle)" }}>{plan.period}</span>
                </div>

                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 500,
                    color: plan.id === "yearly" && selected ? "var(--success)" : "var(--text-subtle)",
                  }}
                >
                  {plan.subline}
                </span>
              </button>
            );
          })}
        </div>

        {/* Benefits Card */}
        <div
          className="smara-card"
          style={{ padding: 20, display: "flex", flexDirection: "column", gap: 15 }}
        >
          {PRO_BENEFITS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.id} style={{ display: "flex", alignItems: "flex-start", gap: 13 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: "var(--surface-muted)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Icon size={16} strokeWidth={1.85} color="var(--text)" />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)" }}>
                    {item.title}
                  </span>
                  <span style={{ fontSize: 12.5, lineHeight: 1.48, color: "var(--text-muted)" }}>
                    {item.description}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Checkout Footer */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 6 }}>
          <button
            type="button"
            onClick={handleSubscribe}
            disabled={submitting}
            className="smara-btn-primary"
            style={{ width: "100%", height: 54, fontSize: 15.5, boxShadow: "var(--shadow-pill)" }}
          >
            {submitting ? (
              <Loader2 size={18} className="smara-spin" />
            ) : (
              <>
                {activePlan.ctaLabel}
                <ArrowRight size={16} strokeWidth={2} />
              </>
            )}
          </button>

          <p style={{ margin: 0, fontSize: 12, color: "var(--text-subtle)", textAlign: "center" }}>
            {activePlan.reassurance}
          </p>

          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: 14,
              fontSize: 11.5,
              color: "var(--text-muted)",
            }}
          >
            <button type="button" onClick={handleRestore} disabled={restoring}>
              {restoring ? "restoring..." : "restore purchases"}
            </button>
            <span style={{ color: "var(--border)" }}>·</span>
            <button type="button" onClick={() => setLegalSheet("terms")}>
              terms
            </button>
            <span style={{ color: "var(--border)" }}>·</span>
            <button type="button" onClick={() => setLegalSheet("privacy")}>
              privacy
            </button>
          </div>
        </div>
      </main>

      <ModalSheet
        visible={legalSheet !== null}
        onClose={() => setLegalSheet(null)}
        ariaLabel="Subscription legal details"
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontFamily: "var(--font-serif)", fontSize: 24, fontWeight: 400 }}>
            {legalSheet === "privacy" ? "privacy policy" : "subscription terms"}
          </h2>
          <button
            type="button"
            onClick={() => setLegalSheet(null)}
            aria-label="Close"
            className="smara-icon-btn"
            style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
          >
            <X size={16} />
          </button>
        </div>
        <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: "var(--text-muted)" }}>
          {legalSheet === "privacy"
            ? "Smara stores your account details, vocabulary vault, daily readings, and FSRS review history solely to personalize your learning. We never sell your data or run ads."
            : "Smara Pro subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period or free trial. You can manage or cancel anytime from your account settings."}
        </p>
      </ModalSheet>
    </div>
  );
}
