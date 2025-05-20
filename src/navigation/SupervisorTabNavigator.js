import { StyleSheet, View, Text, TouchableOpacity } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import {
  MaterialCommunityIcons,
  MaterialIcons,
  Ionicons,
} from "@expo/vector-icons";
import { colors } from "../constants/colors";
import SupervisorHomeScreen from "../screens/SupervisorHome";
import ProfileScreen from "../screens/ProfileScreen";
import AttendanceTypeScreen from "../screens/AttendanceTypeScreen";
import QRCodeScreen from "../screens/QRCodeScreen";
import SupervisorHistoryScreen from "../screens/SupervisorHistory";

// Create tab navigator and stack navigator
const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// Reports screen placeholder





// export const AttendanceTypeScreen = () => (
//   <View style={dummyStyles.container}>
//     <Text style={dummyStyles.text}>Attendance Type Screen</Text>
//   </View>
// );

// export const QRCodeScreen = () => (
//   <View style={dummyStyles.container}>
//     <Text style={dummyStyles.text}>QR Code Scanner Screen</Text>
//   </View>
// );

// QR Code Stack Navigator
const QRCodeStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AttendanceType" component={AttendanceTypeScreen} />
      <Stack.Screen name="QRScanner" component={QRCodeScreen} />
    </Stack.Navigator>
  );
};

// Custom Tab Bar Component
const CustomTabBar = ({ state, descriptors, navigation }) => {
  return (
    <TouchableOpacity style={styles.tabBarContainer}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label = route.name;
        const isFocused = state.index === index;

        const onPress = () => {
          const event = navigation.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          });

          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        // Special styling for QRCode tab
        if (route.name === "QRCode") {
          return (
            <TouchableOpacity
              key={index}
              onPress={onPress}
              style={styles.qrCodeTabContainer}
            >
              <View style={styles.qrCodeTabIcon}>
                <MaterialCommunityIcons
                  name="qrcode-scan"
                  size={24}
                  color="#ffffff"
                />
              </View>
            </TouchableOpacity>
          );
        }

        // Get the icon based on route name
        let iconName;
        let IconComponent = MaterialCommunityIcons;

        if (route.name === "Home") {
          iconName = "home-outline";
        } else if (route.name === "History") {
          IconComponent = MaterialIcons;
          iconName = "description";
        } 

        return (
          <TouchableOpacity
            key={index}
            onPress={onPress}
            style={styles.tabButton}
            activeOpacity={0.7}
          >
            <IconComponent
              name={iconName}
              size={24}
              color={isFocused ? colors.green : "#9e9e9e"}
            />
            <Text
              style={[
                styles.tabLabel,
                { color: isFocused ? colors.green : "#9e9e9e" },
              ]}
            >
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </TouchableOpacity>
  );
};

const SupervisorTabNavigator = () => {
  return (
    <Tab.Navigator
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false, // Hide default labels as we're using custom ones
      }}
    >
      <Tab.Screen name="Home" component={SupervisorHomeScreen} />
      <Tab.Screen name="QRCode" component={QRCodeStack} />
      <Tab.Screen name="History" component={SupervisorHistoryScreen} />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  tabBarContainer: {
    flexDirection: "row",
    height: 80,
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderTopColor: "#f2f2f2",
    paddingBottom: 5,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "space-around",
  },
  tabButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
  },
  tabLabel: {
    fontSize: 12,
    marginTop: 4,
    fontFamily: "PublicSans-Medium",
  },
  qrCodeTabContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  qrCodeTabIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.green,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 50,
  },

  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#ffffff",
  },
  text: {
    fontSize: 18,
    fontWeight: "600",
  },
});
const dummyStyles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#ffffff",
  },
  text: {
    fontSize: 18,
    fontWeight: "600",
  },
});
export default SupervisorTabNavigator;
