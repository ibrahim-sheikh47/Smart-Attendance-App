"use client";

import { useState, useEffect } from "react";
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
import { auth, firestoreDb } from "../config/firebaseConfig";
import { doc, getDoc } from "firebase/firestore";

const AttendanceTypeScreen = () => {
  const navigation = useNavigation();
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [loading, setLoading] = useState(true);

  // Check if current user is a supervisor
  useEffect(() => {
    const checkUserRole = async () => {
      try {
        setLoading(true);
        const currentUser = auth.currentUser;

        if (!currentUser) {
          console.log("No authenticated user found");
          setLoading(false);
          return;
        }

        // Check if user exists in supervisors collection
        const supervisorRef = doc(firestoreDb, "supervisors", currentUser.uid);
        const supervisorSnap = await getDoc(supervisorRef);

        if (supervisorSnap.exists()) {
          console.log("User is a supervisor");
          setIsSupervisor(true);
        } else {
          console.log("User is not a supervisor");
          setIsSupervisor(false);
        }
      } catch (error) {
        console.error("Error checking user role:", error);
      } finally {
        setLoading(false);
      }
    };

    checkUserRole();
  }, []);

  const handleCheckIn = () => {
    navigation.navigate("QRScanner", {
      attendanceType: "check-in",
      isSupervisor: isSupervisor,
    });
  };

  const handleCheckOut = () => {
    navigation.navigate("QRScanner", {
      attendanceType: "check-out",
      isSupervisor: isSupervisor,
    });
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

      {isSupervisor && (
        <View style={styles.supervisorModeContainer}>
          <MaterialCommunityIcons
            name="account-group"
            size={24}
            color={colors.green}
          />
          <Text style={styles.supervisorModeText}>
            You are marking attendance for your team members
          </Text>
        </View>
      )}

      <View style={styles.content}>
        <TouchableOpacity
          style={[styles.optionCard, styles.checkInCard]}
          onPress={handleCheckIn}
        >
          <View style={[styles.scanIcon, styles.checkInIcon]}>
            <MaterialCommunityIcons
              name="qrcode-scan"
              size={30}
              color={colors.green}
            />
          </View>
          <Text style={[styles.optionText, styles.checkInText]}>Check-in</Text>
          {isSupervisor && <Text style={styles.teamModeText}>Team Member</Text>}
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
            <MaterialCommunityIcons
              name="qrcode-scan"
              size={30}
              color="#E74C3C"
            />
          </View>
          <Text style={[styles.optionText, styles.checkOutText]}>
            Check-out
          </Text>
          {isSupervisor && (
            <Text style={[styles.teamModeText, styles.teamModeTextRed]}>
              Team Member
            </Text>
          )}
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
    color: "#000000",
  },
  placeholder: {
    width: 40,
  },
  supervisorModeContainer: {
    backgroundColor: "#E6F7F1",
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  supervisorModeText: {
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "PublicSans-SemiBold",
    marginLeft: 8,
    color: colors.green,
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
  teamModeText: {
    marginTop: 8,
    fontSize: 14,
    color: colors.green,
    fontFamily: "PublicSans-Medium",
  },
  teamModeTextRed: {
    color: "#E74C3C",
  },
});

export default AttendanceTypeScreen;
