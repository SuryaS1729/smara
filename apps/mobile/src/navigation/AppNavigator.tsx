import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import {
  createNavigationContainerRef,
  DefaultTheme,
  type LinkingOptions,
  NavigationContainer,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import React, { useMemo, useState } from "react";
import { ActivityIndicator, Easing, View } from "react-native";
import { AddWordModal } from "../components/AddWordModal";
import { FloatingDock } from "../components/FloatingDock";
import { useSyncTimezone } from "../hooks/useWords";
import { authClient } from "../lib/auth-client";
import { EarlierIssuesScreen } from "../screens/EarlierIssuesScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { MemoryMapScreen } from "../screens/MemoryMapScreen";
import { PaywallScreen } from "../screens/PaywallScreen";
import { PracticeScreen } from "../screens/PracticeScreen";
import { ProgressScreen } from "../screens/ProgressScreen";
import { ReadingScreen } from "../screens/ReadingScreen";
import SignInScreen from "../screens/SignInScreen";
import { TodayScreen } from "../screens/TodayScreen";
import { VaultScreen } from "../screens/VaultScreen";
import { useSmaraTheme } from "../theme";
import { AddWordModalProvider, useAddWordModal } from "./AddWordContext";
import type { MainTabParamList, RootStackParamList } from "./types";

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

const FADE_DURATION_MS = 150;

const TAB_TRANSITION_SPEC = {
  animation: "timing" as const,
  config: {
    duration: FADE_DURATION_MS,
    easing: Easing.out(Easing.cubic),
  },
};

const LINKING: LinkingOptions<RootStackParamList> = {
  prefixes: ["smara://"],
  config: {
    screens: {
      SignIn: "sign-in",
      MainTabs: {
        path: "",
        screens: {
          Home: "",
          Today: "today",
          Practice: "practice",
        },
      },
      Reading: "reading",
      EarlierIssues: "issues",
      Vault: "vault",
      Progress: "progress",
      MemoryMap: "memory-map",
      Paywall: "pro",
    },
  },
};

function MainTabs() {
  const theme = useSmaraTheme();
  const { openAddWord } = useAddWordModal();

  return (
    <Tab.Navigator
      initialRouteName="Home"
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
        lazy: false,
        sceneStyle: {
          backgroundColor: theme.bg,
        },
        transitionSpec: TAB_TRANSITION_SPEC,
        sceneStyleInterpolator: ({ current }) => ({
          sceneStyle: {
            backgroundColor: theme.bg,
            opacity: current.progress.interpolate({
              inputRange: [-1, 0, 1],
              outputRange: [0, 1, 0],
              extrapolate: "clamp",
            }),
          },
        }),
      }}
      tabBar={(props) => <FloatingDock {...props} onPressAdd={openAddWord} />}
    >
      <Tab.Screen name="Today" component={TodayScreen} />
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Practice" component={PracticeScreen} />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  const { data: session, isPending } = authClient.useSession();
  const theme = useSmaraTheme();
  const [addVisible, setAddVisible] = useState(false);

  const navTheme = useMemo(
    () => ({
      ...DefaultTheme,
      colors: {
        ...DefaultTheme.colors,
        background: theme.bg,
        card: theme.bg,
        text: theme.text,
        border: theme.border,
        primary: theme.accent,
      },
    }),
    [theme.bg, theme.text, theme.border, theme.accent],
  );

  useSyncTimezone(Boolean(session?.user));

  if (isPending) {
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
    <AddWordModalProvider openAddWord={() => setAddVisible(true)}>
      <NavigationContainer ref={navigationRef} linking={LINKING} theme={navTheme}>
        <Stack.Navigator
          screenOptions={{
            headerShown: false,
            animation: "fade",
            animationDuration: FADE_DURATION_MS,
            contentStyle: { backgroundColor: theme.bg },
          }}
        >
          {session ? (
            <>
              <Stack.Screen
                name="MainTabs"
                component={MainTabs}
                options={{ gestureEnabled: false }}
              />
              <Stack.Screen
                name="Reading"
                component={ReadingScreen}
                options={{
                  gestureEnabled: true,
                  animation: "fade",
                  animationDuration: 220,
                }}
              />
              <Stack.Screen
                name="EarlierIssues"
                component={EarlierIssuesScreen}
                options={{ gestureEnabled: true, animationMatchesGesture: true }}
              />
              <Stack.Screen
                name="Vault"
                component={VaultScreen}
                options={{ gestureEnabled: true, animationMatchesGesture: true }}
              />
              <Stack.Screen
                name="Progress"
                component={ProgressScreen}
                options={{ gestureEnabled: true, animationMatchesGesture: true }}
              />
              <Stack.Screen
                name="MemoryMap"
                component={MemoryMapScreen}
                options={{ gestureEnabled: true, animationMatchesGesture: true }}
              />
              <Stack.Screen
                name="Paywall"
                component={PaywallScreen}
                options={{
                  presentation: "modal",
                  animation: "slide_from_bottom",
                  gestureEnabled: true,
                }}
              />
            </>
          ) : (
            <Stack.Screen
              name="SignIn"
              component={SignInScreen}
              options={{ gestureEnabled: false }}
            />
          )}
        </Stack.Navigator>
      </NavigationContainer>

      {session ? (
        <AddWordModal
          visible={addVisible}
          onClose={() => setAddVisible(false)}
          onAdded={() => {
            const currentRoute = navigationRef.isReady()
              ? navigationRef.getCurrentRoute()?.name
              : undefined;
            if (currentRoute && currentRoute !== "Vault" && currentRoute !== "Home") {
              navigationRef.navigate("MainTabs", { screen: "Home" });
            }
          }}
        />
      ) : null}
    </AddWordModalProvider>
  );
}
