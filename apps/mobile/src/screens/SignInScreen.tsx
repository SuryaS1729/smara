import { X } from "lucide-react-native";
import React, { useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { AppBottomSheet } from "../components/AppBottomSheet";
import { authClient } from "../lib/auth-client";
import { useSmaraTheme } from "../theme";

function AppleLogo() {
  return (
    <Svg width={19} height={22} viewBox="0 0 170 170" fill="none">
      <Path
        d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.13-1.9-14.34-6.08-3.69-3.03-7.61-7.82-11.77-14.37-5.93-9.36-10.72-20.17-14.37-32.43-3.66-12.27-5.49-23.95-5.49-35.04 0-13.09 3.28-24.06 9.83-32.91 6.55-8.85 14.76-13.42 24.64-13.71 4.82 0 10.48 1.56 16.99 4.69 6.51 3.13 10.69 4.72 12.55 4.78 1.37 0 5.93-1.84 13.68-5.52 7.75-3.68 14.3-5.21 19.66-4.58 14.54 1.17 25.47 6.91 32.79 17.22-13.01 7.89-19.44 18.92-19.3 33.1.14 11.03 4.12 20.22 11.95 27.56 3.55 3.37 7.66 5.97 12.33 7.8-.99 2.91-2.06 5.71-3.19 8.4zM119.22 31.01c0 8.64-3.16 16.71-9.47 24.19-7.61 8.88-16.82 14.01-26.82 13.21-.13-1.05-.21-2.16-.21-3.32 0-8.29 3.62-17.16 10.85-25.33 3.45-3.95 7.84-7.24 13.17-9.87 5.32-2.62 10.35-4.07 15.08-4.34.18 1.85.26 3.67.26 5.46z"
        fill="#000000"
      />
    </Svg>
  );
}

function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <Path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <Path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
        fill="#FBBC05"
      />
      <Path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </Svg>
  );
}

export default function SignInScreen() {
  const theme = useSmaraTheme();
  const [loadingProvider, setLoadingProvider] = useState<"google" | "apple" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [legalSheet, setLegalSheet] = useState<"privacy" | "terms" | null>(null);
  const [legalSheetOpen, setLegalSheetOpen] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoadingProvider("google");
    try {
      await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in with Google.");
    } finally {
      setLoadingProvider(null);
    }
  };

  const handleAppleSignIn = () => {
    setError("Apple sign-in is coming soon — please continue with Google for now.");
  };

  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: "#F7F7F7",
        justifyContent: "space-between",
        paddingHorizontal: 32,
        paddingTop: 26,
        paddingBottom: 22,
      }}
    >
      {/* Top Brand Wordmark */}
      <View style={{ alignItems: "center", paddingTop: 12 }}>
        <Text
          style={{
            fontFamily: theme.brandFont,
            fontSize: 29,
            color: "#1F1F1F",
            letterSpacing: -0.3,
          }}
        >
          smara
        </Text>
      </View>

      {/* Mascot + Indicator + Recoleta Headline + Auth Pills */}
      <View style={{ alignItems: "center", width: "100%" }}>
        {/* Swap this Image for the SVG vector mascot later */}
        <Image
          source={require("../../assets/elephant-mascot.png")}
          resizeMode="contain"
          style={{
            width: 220,
            height: 220,
            marginBottom: 42,
          }}
        />

        {/* Pagination Dots */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 7,
            marginBottom: 26,
          }}
        >
          <View
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: "#D5D5D5",
            }}
          />
          <View
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: "#D5D5D5",
            }}
          />
          <View
            style={{
              width: 26,
              height: 6,
              borderRadius: 999,
              backgroundColor: "#8E8E8E",
            }}
          />
        </View>

        {/* Hero Tagline */}
        <Text
          style={{
            fontFamily: theme.serifFont,
            fontSize: 34,
            lineHeight: 43,
            letterSpacing: -0.3,
            color: "#111111",
            textAlign: "center",
            marginBottom: 32,
          }}
        >
          {"Your little memory\ncompanion."}
        </Text>

        {/* Auth Pill Buttons */}
        <View style={{ width: "100%", gap: 14 }}>
          {error ? (
            <View
              style={{
                backgroundColor: "#FFFFFF",
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 10,
                marginBottom: 2,
              }}
            >
              <Text
                style={{
                  fontFamily: theme.sansRegular,
                  color: theme.textMuted,
                  fontSize: 13,
                  textAlign: "center",
                }}
              >
                {error}
              </Text>
            </View>
          ) : null}

          <Pressable
            onPress={handleAppleSignIn}
            disabled={loadingProvider !== null}
            style={({ pressed }) => ({
              width: "100%",
              height: 58,
              backgroundColor: "#FFFFFF",
              borderRadius: 999,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              opacity: pressed ? 0.78 : 1,
            })}
          >
            {loadingProvider === "apple" ? (
              <ActivityIndicator color="#333333" />
            ) : (
              <>
                <AppleLogo />
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 16,
                    color: "#4F4F4F",
                  }}
                >
                  Continue with Apple
                </Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={handleGoogleSignIn}
            disabled={loadingProvider !== null}
            style={({ pressed }) => ({
              width: "100%",
              height: 58,
              backgroundColor: "#FFFFFF",
              borderRadius: 999,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              opacity: pressed || loadingProvider === "google" ? 0.78 : 1,
            })}
          >
            {loadingProvider === "google" ? (
              <ActivityIndicator color="#333333" />
            ) : (
              <>
                <GoogleLogo />
                <Text
                  style={{
                    fontFamily: theme.sansRegular,
                    fontSize: 16,
                    color: "#4F4F4F",
                  }}
                >
                  Continue with Google
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </View>

      {/* Footer Legal Links in Poor Story */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-around",
          alignItems: "center",
          paddingBottom: 4,
        }}
      >
        <Pressable
          onPress={() => {
            setLegalSheet("privacy");
            setLegalSheetOpen(true);
          }}
          hitSlop={10}
          style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}
        >
          <Text
            style={{
              fontFamily: theme.legalFont,
              fontSize: 15.5,
              letterSpacing: 0.4,
              color: "#1A1A1A",
            }}
          >
            privacy policy
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setLegalSheet("terms");
            setLegalSheetOpen(true);
          }}
          hitSlop={10}
          style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}
        >
          <Text
            style={{
              fontFamily: theme.legalFont,
              fontSize: 15.5,
              letterSpacing: 0.4,
              color: "#1A1A1A",
            }}
          >
            terms of service
          </Text>
        </Pressable>
      </View>

      <AppBottomSheet
        visible={legalSheetOpen && legalSheet !== null}
        onClose={() => setLegalSheetOpen(false)}
        onClosed={() => setLegalSheet(null)}
        accessibilityLabel="Close legal information"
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
              color: "#111111",
            }}
          >
            {legalSheet === "privacy" ? "privacy policy" : "terms of service"}
          </Text>
          <Pressable
            onPress={() => setLegalSheetOpen(false)}
            hitSlop={10}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: "#F6F6F6",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={16} color="#6F6F6F" />
          </Pressable>
        </View>
        <Text
          style={{
            fontFamily: theme.sansRegular,
            fontSize: 14.5,
            lineHeight: 22,
            color: "#555555",
          }}
        >
          {legalSheet === "privacy"
            ? "Smara stores your account details, saved vocabulary words, reading history, and spaced-repetition progress solely to personalize your daily reading and practice sessions. We never sell your data."
            : "By using Smara, you agree to use the service for personal vocabulary learning. Your saved words remain yours, and you may remove words or sign out at any time."}
        </Text>
      </AppBottomSheet>
    </SafeAreaView>
  );
}
