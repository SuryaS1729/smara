import { useNavigation } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import {
  ArrowRight,
  BookOpen,
  Check,
  Infinity as InfinityIcon,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react-native";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppBottomSheet } from "../components/AppBottomSheet";
import { useAppearanceStore } from "../store/useAppearanceStore";
import { CARD_SHADOW, PILL_SHADOW, useSmaraTheme } from "../theme";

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
    reassurance: "₹29 billed monthly. cancel anytime in one tap.",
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

export function PaywallScreen() {
  const theme = useSmaraTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const blackAndWhite = useAppearanceStore((s) => s.blackAndWhite);

  const [selectedPlan, setSelectedPlan] = useState<PlanId>("yearly");
  const [submitting, setSubmitting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [legalSheet, setLegalSheet] = useState<"terms" | "privacy" | null>(null);
  const [legalSheetOpen, setLegalSheetOpen] = useState(false);

  const activePlan = PLANS[selectedPlan];

  const handleSelectPlan = (planId: PlanId) => {
    if (planId === selectedPlan) return;
    Haptics.selectionAsync().catch(() => {});
    setSelectedPlan(planId);
  };

  const handleSubscribe = () => {
    if (submitting) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setSubmitting(true);

    // Ready to wire into RevenueCat / StoreKit / Google Play Billing
    setTimeout(() => {
      setSubmitting(false);
      Alert.alert(
        `Smara Pro (${activePlan.name})`,
        activePlan.id === "yearly"
          ? "Your 7-day free trial checkout will connect here once App Store / Play Billing is enabled."
          : "Monthly subscription checkout will connect here once App Store / Play Billing is enabled.",
        [{ text: "Got it" }],
      );
    }, 350);
  };

  const handleRestore = () => {
    if (restoring) return;
    Haptics.selectionAsync().catch(() => {});
    setRestoring(true);
    setTimeout(() => {
      setRestoring(false);
      Alert.alert(
        "No active subscription found",
        "If you previously subscribed on this account, your Pro access will restore automatically once store billing is live.",
      );
    }, 450);
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.bg,
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      {/* Top Bar */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: 22,
          paddingTop: 10,
          paddingBottom: 6,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 7,
          }}
        >
          <Text
            style={{
              fontFamily: theme.brandFont,
              fontSize: 19,
              color: theme.text,
              letterSpacing: -0.3,
            }}
          >
            smara
          </Text>
          <View
            style={{
              backgroundColor: theme.dockBg,
              paddingHorizontal: 7,
              paddingVertical: 2.5,
              borderRadius: 6,
            }}
          >
            <Text
              style={{
                fontFamily: theme.sansSemiBold,
                fontSize: 9.5,
                letterSpacing: 1,
                color: "#FFFFFF",
                textTransform: "uppercase",
              }}
            >
              pro
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            navigation.goBack();
          }}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close upgrade screen"
          style={({ pressed }) => ({
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: theme.surfaceMuted,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <X size={16} color={theme.textMuted} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 22,
          paddingTop: 4,
          paddingBottom: 24,
          gap: 20,
        }}
      >
        {/* Editorial Hero Illustration + Headline */}
        <View style={{ alignItems: "center" }}>
          <Image
            source={require("../../assets/paywall-artwork.jpg")}
            resizeMode="contain"
            accessibilityLabel="Editorial ink and watercolor illustration of an open book, teacup, fountain pen, spectacles, and origami birds"
            style={{
              width: 190,
              height: 218,
              marginBottom: 8,
              ...(blackAndWhite ? { filter: [{ grayscale: 1 }] } : {}),
            }}
          />

          <Text
            style={{
              fontFamily: theme.serifFont,
              fontSize: 31,
              lineHeight: 38,
              letterSpacing: -0.4,
              color: theme.text,
              textAlign: "center",
            }}
          >
            {"keep every word\nyou fall in love with."}
          </Text>

          <Text
            style={{
              fontFamily: theme.sansRegular,
              fontSize: 14,
              lineHeight: 21,
              color: theme.textMuted,
              textAlign: "center",
              marginTop: 8,
              paddingHorizontal: 10,
            }}
          >
            illustrated daily stories, personal AI sentence coaching, and lifelong spaced memory.
          </Text>
        </View>

        {/* Plan Selector: Yearly & Monthly */}
        <View style={{ flexDirection: "row", gap: 12, paddingTop: 6 }}>
          {(["yearly", "monthly"] as const).map((planId) => {
            const plan = PLANS[planId];
            const selected = selectedPlan === planId;
            return (
              <Pressable
                key={plan.id}
                onPress={() => handleSelectPlan(plan.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`${plan.name} plan, ${plan.price} ${plan.period}`}
                style={({ pressed }) => [
                  {
                    flex: 1,
                    backgroundColor: selected ? theme.surface : theme.surfaceMuted,
                    borderRadius: 20,
                    borderWidth: selected ? 1.6 : 1,
                    borderColor: selected ? theme.text : "rgba(0, 0, 0, 0.05)",
                    paddingHorizontal: 15,
                    paddingTop: 18,
                    paddingBottom: 15,
                    gap: 10,
                    opacity: pressed ? 0.92 : 1,
                    transform: [{ scale: pressed ? 0.985 : 1 }],
                  },
                  selected ? CARD_SHADOW : undefined,
                ]}
              >
                {plan.badge ? (
                  <View
                    style={{
                      position: "absolute",
                      top: -11,
                      left: 14,
                      backgroundColor: selected ? theme.dockBg : theme.textMuted,
                      paddingHorizontal: 9,
                      paddingVertical: 3.5,
                      borderRadius: 999,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: theme.sansSemiBold,
                        fontSize: 10,
                        letterSpacing: 0.4,
                        color: "#FFFFFF",
                      }}
                    >
                      {plan.badge}
                    </Text>
                  </View>
                ) : null}

                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: theme.sansSemiBold,
                      fontSize: 13,
                      color: selected ? theme.text : theme.textMuted,
                    }}
                  >
                    {plan.name}
                  </Text>

                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      borderWidth: selected ? 0 : 1.5,
                      borderColor: theme.border,
                      backgroundColor: selected ? theme.dockBg : theme.surface,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {selected ? <Check size={12} strokeWidth={2.5} color="#FFFFFF" /> : null}
                  </View>
                </View>

                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 3 }}>
                  <Text
                    style={{
                      fontFamily: theme.serifFont,
                      fontSize: 28,
                      lineHeight: 33,
                      letterSpacing: -0.4,
                      color: theme.text,
                    }}
                  >
                    {plan.price}
                  </Text>
                  <Text
                    style={{
                      fontFamily: theme.sansRegular,
                      fontSize: 12.5,
                      color: theme.textSubtle,
                    }}
                  >
                    {plan.period}
                  </Text>
                </View>

                <Text
                  style={{
                    fontFamily: theme.sansMedium,
                    fontSize: 11.5,
                    color:
                      plan.id === "yearly" && selected ? theme.success : theme.textSubtle,
                  }}
                >
                  {plan.subline}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Pro Benefits Card */}
        <View
          style={[
            {
              backgroundColor: theme.surface,
              borderRadius: 22,
              borderWidth: 1,
              borderColor: "rgba(0, 0, 0, 0.045)",
              paddingHorizontal: 18,
              paddingVertical: 18,
              gap: 15,
            },
            CARD_SHADOW,
          ]}
        >
          {PRO_BENEFITS.map((item) => {
            const Icon = item.icon;
            return (
              <View
                key={item.id}
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  gap: 13,
                }}
              >
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: theme.surfaceMuted,
                    alignItems: "center",
                    justifyContent: "center",
                    marginTop: 1,
                  }}
                >
                  <Icon size={16} strokeWidth={1.85} color={theme.text} />
                </View>

                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{
                      fontFamily: theme.sansSemiBold,
                      fontSize: 13.5,
                      color: theme.text,
                    }}
                  >
                    {item.title}
                  </Text>
                  <Text
                    style={{
                      fontFamily: theme.sansRegular,
                      fontSize: 12.5,
                      lineHeight: 18,
                      color: theme.textMuted,
                    }}
                  >
                    {item.description}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Sticky Bottom Checkout Footer */}
      <View
        style={{
          paddingHorizontal: 22,
          paddingTop: 14,
          paddingBottom: Math.max(insets.bottom, 16) + 4,
          backgroundColor: theme.bg,
          borderTopWidth: 1,
          borderTopColor: theme.border,
          gap: 10,
        }}
      >
        <Pressable
          onPress={handleSubscribe}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityLabel={activePlan.ctaLabel}
          style={({ pressed }) => [
            {
              height: 54,
              backgroundColor: theme.dockBg,
              borderRadius: 999,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              opacity: submitting ? 0.72 : pressed ? 0.88 : 1,
              transform: [{ scale: pressed ? 0.99 : 1 }],
            },
            PILL_SHADOW,
          ]}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Text
                style={{
                  fontFamily: theme.sansMedium,
                  fontSize: 15.5,
                  color: "#FFFFFF",
                }}
              >
                {activePlan.ctaLabel}
              </Text>
              <ArrowRight size={16} strokeWidth={2} color="#FFFFFF" />
            </>
          )}
        </Pressable>

        <Text
          style={{
            fontFamily: theme.sansRegular,
            fontSize: 12,
            color: theme.textSubtle,
            textAlign: "center",
          }}
        >
          {activePlan.reassurance}
        </Text>

        <View
          style={{
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "center",
            gap: 14,
            paddingTop: 2,
          }}
        >
          <Pressable
            onPress={handleRestore}
            disabled={restoring}
            hitSlop={8}
            style={({ pressed }) => ({ opacity: pressed || restoring ? 0.5 : 1 })}
          >
            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 11.5,
                color: theme.textMuted,
              }}
            >
              {restoring ? "restoring..." : "restore purchases"}
            </Text>
          </Pressable>

          <Text style={{ color: theme.border, fontSize: 11 }}>·</Text>

          <Pressable
            onPress={() => {
              setLegalSheet("terms");
              setLegalSheetOpen(true);
            }}
            hitSlop={8}
            style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
          >
            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 11.5,
                color: theme.textMuted,
              }}
            >
              terms
            </Text>
          </Pressable>

          <Text style={{ color: theme.border, fontSize: 11 }}>·</Text>

          <Pressable
            onPress={() => {
              setLegalSheet("privacy");
              setLegalSheetOpen(true);
            }}
            hitSlop={8}
            style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
          >
            <Text
              style={{
                fontFamily: theme.sansRegular,
                fontSize: 11.5,
                color: theme.textMuted,
              }}
            >
              privacy
            </Text>
          </Pressable>
        </View>
      </View>

      <AppBottomSheet
        visible={legalSheetOpen && legalSheet !== null}
        onClose={() => setLegalSheetOpen(false)}
        onClosed={() => setLegalSheet(null)}
        accessibilityLabel="Close subscription legal details"
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text
            style={{
              fontFamily: theme.serifFont,
              fontSize: 24,
              color: theme.text,
            }}
          >
            {legalSheet === "privacy" ? "privacy policy" : "subscription terms"}
          </Text>
          <Pressable
            onPress={() => setLegalSheetOpen(false)}
            hitSlop={10}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: theme.surfaceMuted,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={16} color={theme.textMuted} />
          </Pressable>
        </View>
        <Text
          style={{
            fontFamily: theme.sansRegular,
            fontSize: 14.5,
            lineHeight: 22,
            color: theme.textMuted,
          }}
        >
          {legalSheet === "privacy"
            ? "Smara stores your account details, vocabulary vault, daily readings, and FSRS review history solely to personalize your learning. We never sell your data or run ads."
            : "Smara Pro subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period or free trial. You can manage or cancel anytime from your Apple ID or Google Play account settings."}
        </Text>
      </AppBottomSheet>
    </View>
  );
}
