import React, { useEffect } from "react";
import { useFonts } from "expo-font";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as SplashScreen from "expo-splash-screen";

// APP NAVIGATOR
import { NavigationContainer } from "@react-navigation/native";
import AppNavigator from "./src/navigation/AppNavigator";
SplashScreen.preventAutoHideAsync();

export default function App() {
  const [fontsLoaded] = useFonts({
    "PublicSans-Bold": require("./src/assets/fonts/PublicSans-Bold.ttf"),
    "PublicSans-ExtraBold": require("./src/assets/fonts/PublicSans-ExtraBold.ttf"),
    "PublicSans-Light": require("./src/assets/fonts/PublicSans-Light.ttf"),
    "PublicSans-Medium": require("./src/assets/fonts/PublicSans-Medium.ttf"),
    "PublicSans-Regular": require("./src/assets/fonts/PublicSans-Regular.ttf"),
    "PublicSans-SemiBold": require("./src/assets/fonts/PublicSans-SemiBold.ttf"),
    "PublicSans-Italic": require("./src/assets/fonts/PublicSans-Italic.ttf"), // If available

  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
        <NavigationContainer>
          <AppNavigator />
        </NavigationContainer>
    </GestureHandlerRootView>
  );
}
