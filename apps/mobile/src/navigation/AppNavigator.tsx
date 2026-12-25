import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import {
  createNavigationContainerRef,
  type LinkingOptions,
  NavigationContainer,
} from "@react-navigation/native";
import React, { useState } from "react";
import { ActivityIndicator, Dimensions, View } from "react-native";
import { interpolate, interpolateColor } from "react-native-reanimated";
import Transition from "react-native-screen-transitions";
import { createBlankStackNavigator } from "react-native-screen-transitions/react-navigation";
import { AddWordModal } from "../components/AddWordModal";
import { FloatingDock } from "../components/FloatingDock";
import { useSyncTimezone } from "../hooks/useWords";
import { authClient } from "../lib/auth-client";
import { HomeScreen } from "../screens/HomeScreen";
import { PracticeScreen } from "../screens/PracticeScreen";
import { ProgressScreen } from "../screens/ProgressScreen";
import SignInScreen from "../screens/SignInScreen";
import { TodayScreen } from "../screens/TodayScreen";
import { VaultScreen } from "../screens/VaultScreen";
import { useSmaraTheme } from "../theme";
import { AddWordModalProvider, useAddWordModal } from "./AddWordContext";
import type { MainTabParamList, RootStackParamList } from "./types";

const Stack = createBlankStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

const SCREEN_WIDTH = Dimensions.get("window").width;

const TAB_TRANSITION_SPEC = {
  animation: "spring" as const,
  config: {
    damping: 34,
    stiffness: 460,
    mass: 0.6,
    overshootClamping: true,
    restDisplacementThreshold: 0.01,
    restSpeedThreshold: 0.01,
  },
};

const STACK_TRANSITION_SPEC = {
  open: Transition.Specs.DefaultSpec,
  close: Transition.Specs.DefaultSpec,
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
      Vault: "vault",
      Progress: "progress",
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
        sceneStyle: {
          backgroundColor: theme.bg,
          overflow: "hidden",
        },
        transitionSpec: TAB_TRANSITION_SPEC,
        sceneStyleInterpolator: ({ current }) => ({
          sceneStyle: {
            backgroundColor: theme.bg,
            overflow: "hidden",
            transform: [
              {
                translateX: current.progress.interpolate({
                  inputRange: [-1, 0, 1],
                  outputRange: [-SCREEN_WIDTH, 0, SCREEN_WIDTH],
                  extrapolate: "clamp",
                }),
              },
            ],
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
      <NavigationContainer ref={navigationRef} linking={LINKING}>
        <Stack.Navigator
          screenOptions={{
            gestureEnabled: true,
            gestureDirection: "horizontal",
            transitionSpec: STACK_TRANSITION_SPEC,
            screenStyleInterpolator: ({
              progress,
              next,
              layouts: {
                screen: { width },
              },
            }) => {
              "worklet";

              const translateX = interpolate(
                progress,
                [0, 1, 2],
                [width, 0, -width * 0.24],
                "clamp",
              );
              const scale = interpolate(progress, [0, 1, 2], [1, 1, 0.96], "clamp");
              const backdropColor = interpolateColor(
                progress,
                [0, 1],
                ["rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0.14)"],
              );

              return {
                content: {
                  style: {
                    backgroundColor: theme.bg,
                    overflow: "hidden",
                    transform: [{ translateX }, { scale }],
                  },
                },
                backdrop: {
                  style: {
                    backgroundColor: !next ? backdropColor : "rgba(0, 0, 0, 0)",
                  },
                },
              };
            },
          }}
        >
          {session ? (
            <>
              <Stack.Screen
                name="MainTabs"
                component={MainTabs}
                options={{ gestureEnabled: false }}
              />
              <Stack.Screen name="Vault" component={VaultScreen} />
              <Stack.Screen name="Progress" component={ProgressScreen} />
            </>
          ) : (
            <Stack.Screen
              name="SignIn"
              component={SignInScreen}
              options={{
                gestureEnabled: false,
                transitionSpec: STACK_TRANSITION_SPEC,
                screenStyleInterpolator: ({ progress }) => {
                  "worklet";
                  return {
                    content: {
                      style: {
                        backgroundColor: theme.bg,
                        opacity: interpolate(progress, [0, 1, 2], [0, 1, 0], "clamp"),
                      },
                    },
                  };
                },
              }}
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
