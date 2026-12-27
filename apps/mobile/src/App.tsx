import {
  Grandstander_400Regular,
  Grandstander_500Medium,
} from "@expo-google-fonts/grandstander";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import {
  Newsreader_400Regular,
  Newsreader_600SemiBold,
} from "@expo-google-fonts/newsreader";
import { PoorStory_400Regular } from "@expo-google-fonts/poor-story";
import { BottomSheetProvider } from "@swmansion/react-native-bottom-sheet";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { ActivityIndicator, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AppNavigator } from "./navigation/AppNavigator";
import { useSmaraTheme } from "./theme";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

export default function App() {
  const theme = useSmaraTheme();
  const [fontsLoaded, fontError] = useFonts({
    Recoleta: require("../assets/fonts/Recoleta-Regular.otf"),
    Newsreader_400Regular,
    Newsreader_600SemiBold,
    Grandstander_400Regular,
    Grandstander_500Medium,
    PoorStory_400Regular,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: theme.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator size="small" color={theme.accent} />
      </View>
    );
  }

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg }}>
        <SafeAreaProvider style={{ flex: 1, backgroundColor: theme.bg }}>
          <BottomSheetProvider>
            <QueryClientProvider client={queryClient}>
              <StatusBar style="dark" />
              <AppNavigator />
            </QueryClientProvider>
          </BottomSheetProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
