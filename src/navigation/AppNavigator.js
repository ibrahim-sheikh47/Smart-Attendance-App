// NAVIGATION
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import SignIn from "../screens/auth/login";
import TabNavigator from "../navigation/TabNavigator";

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        animation: "slide_from_right",
        headerShown: false,
      }}
    >
      <Stack.Screen name="Signin" component={SignIn} />
      <Stack.Screen name="TabNavigator" component={TabNavigator} />
    </Stack.Navigator>
  );
}
