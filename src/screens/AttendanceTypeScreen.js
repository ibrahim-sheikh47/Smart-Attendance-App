import React from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  SafeAreaView,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors } from "../constants/colors";
import { useNavigation } from "@react-navigation/native";

const AttendanceTypeScreen = () => {
  const navigation = useNavigation();

  const handleCheckIn = () => {
    navigation.navigate("QRScanner", { attendanceType: "check-in" });
  };

  const handleCheckOut = () => {
    navigation.navigate("QRScanner", { attendanceType: "check-out" });
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <MaterialCommunityIcons name="arrow-left" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Scan QR Code</Text>
        <View style={styles.placeholder} />
      </View>

      <View style={styles.content}>
        <TouchableOpacity
          style={[styles.optionCard, styles.checkInCard]}
          onPress={handleCheckIn}
        >
          <View style={[styles.scanIcon, styles.checkInIcon]}>
            <MaterialCommunityIcons name="qrcode-scan" size={30} color={colors.green} />
          </View>
          <Text style={[styles.optionText, styles.checkInText]}>Check-in</Text>
        </TouchableOpacity>

        <View style={styles.orContainer}>
          <View style={styles.orLine} />
          <Text style={styles.orText}>or</Text>
          <View style={styles.orLine} />
        </View>

        <TouchableOpacity
          style={[styles.optionCard, styles.checkOutCard]}
          onPress={handleCheckOut}
        >
          <View style={[styles.scanIcon, styles.checkOutIcon]}>
            <MaterialCommunityIcons name="qrcode-scan" size={30} color="#E74C3C" />
          </View>
          <Text style={[styles.optionText, styles.checkOutText]}>Check-out</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "600",
    fontFamily: "PublicSans-SemiBold",
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  optionCard: {
    height: 180,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
  },
  checkInCard: {
    backgroundColor: "#E6F7F1",
    borderColor: colors.green,
  },
  checkOutCard: {
    backgroundColor: "#FDEDEC",
    borderColor: "#E74C3C",
  },
  scanIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  checkInIcon: {
    backgroundColor: "#FFFFFF",
  },
  checkOutIcon: {
    backgroundColor: "#FFFFFF",
  },
  optionText: {
    fontSize: 18,
    fontWeight: "600",
    fontFamily: "PublicSans-SemiBold",
  },
  checkInText: {
    color: colors.green,
  },
  checkOutText: {
    color: "#E74C3C",
  },
  orContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 24,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#E0E0E0",
  },
  orText: {
    marginHorizontal: 16,
    color: "#7F8C8D",
    fontSize: 16,
    fontFamily: "PublicSans-Regular",
  },
});

export default AttendanceTypeScreen;