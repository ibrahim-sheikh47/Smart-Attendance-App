import { StyleSheet, View, Text } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors } from "../constants/colors";

const AttendanceItem = ({ item }) => {
  const isCheckIn = item.type === "in";

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.iconContainer,
          { backgroundColor: isCheckIn ? "#E6F7F1" : "#FDEDEC" },
        ]}
      >
        <MaterialCommunityIcons
          name={isCheckIn ? "login" : "logout"}
          size={24}
          color={isCheckIn ? colors.green : "#E74C3C"}
        />
      </View>

      <View style={styles.detailsContainer}>
        <Text style={styles.typeText}>
          {isCheckIn ? "Checked In" : "Checked Out"}
        </Text>
        <Text style={styles.dateText}>{item.date}</Text>
      </View>

      <View style={styles.timeContainer}>
        <Text style={styles.timeText}>{item.time}</Text>
        {/* <Text
          style={[
            styles.statusText,
            { color: item.status.includes("Early") ? "#E74C3C" : "#E74C3C" },
          ]}
        >
          {item.status}
        </Text> */}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#F2F2F2",
  },
  iconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
  },
  detailsContainer: {
    flex: 1,
    marginLeft: 15,
  },
  typeText: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 5,
    fontFamily: "PublicSans-SemiBold",

    color: "#000000",
  },
  dateText: {
    fontSize: 14,
    color: "#7F8C8D",
    fontFamily: "PublicSans-Regular",
  },
  timeContainer: {
    alignItems: "flex-end",
  },
  timeText: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 5,
    fontFamily: "PublicSans-Bold",
  },
  statusText: {
    fontSize: 14,
    fontFamily: "PublicSans-Regular",
  },
});

export default AttendanceItem;
