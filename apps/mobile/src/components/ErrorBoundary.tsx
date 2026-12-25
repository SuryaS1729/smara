import React from "react";
import { Pressable, Text, View } from "react-native";
import { SMARA_THEME } from "../theme";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "Something went wrong.",
    };
  }

  componentDidCatch(error: Error) {
    console.error("Unhandled UI error:", error);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: null });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <View
        style={{
          flex: 1,
          backgroundColor: SMARA_THEME.bg,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 32,
          gap: 14,
        }}
      >
        <Text
          style={{
            fontFamily: SMARA_THEME.serifFont,
            fontSize: 28,
            color: SMARA_THEME.text,
            textAlign: "center",
          }}
        >
          something tripped up
        </Text>
        <Text
          style={{
            fontFamily: SMARA_THEME.sansRegular,
            fontSize: 14,
            lineHeight: 21,
            color: SMARA_THEME.textMuted,
            textAlign: "center",
          }}
        >
          {this.state.message ?? "Please try again."}
        </Text>
        <Pressable
          onPress={this.handleReset}
          accessibilityRole="button"
          accessibilityLabel="Try again"
          style={({ pressed }) => ({
            backgroundColor: SMARA_THEME.dockBg,
            paddingHorizontal: 24,
            paddingVertical: 12,
            borderRadius: 999,
            marginTop: 6,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Text
            style={{
              fontFamily: SMARA_THEME.sansMedium,
              fontSize: 14,
              color: "#FFFFFF",
            }}
          >
            try again
          </Text>
        </Pressable>
      </View>
    );
  }
}
