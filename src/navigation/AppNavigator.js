// NAVIGATION
import { createNativeStackNavigator } from "@react-navigation/native-stack"
import SignIn from "../screens/auth/login"
import TabNavigator from "../navigation/TabNavigator"
import SupervisorTabNavigator from "../navigation/SupervisorTabNavigator" // Import the SupervisorTabNavigator
import ChangePassword from "../screens/auth/ChangePassword"
import ProfileScreen from "../screens/ProfileScreen"
import ForgotPassword from "../screens/auth/ForgotPassword"

const Stack = createNativeStackNavigator()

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
      <Stack.Screen name="SupervisorTabNavigator" component={SupervisorTabNavigator} />
      <Stack.Screen name="ProfileScreen" component={ProfileScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePassword} />
      <Stack.Screen name="ForgotPassword" component={ForgotPassword} />
    </Stack.Navigator>
  )
}
