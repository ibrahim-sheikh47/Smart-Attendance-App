import React, { useState, useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from "react-native";
import { format } from "date-fns";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import StatusCard from "../../components/StatusCard";
import AttendanceItem from "../../components/AttendanceItem";
import ProfileHeader from "../../components/ProfileHeader";
import { colors } from "../../constants/colors";
import { auth, firestoreDb } from "../../config/firebaseConfig";

import { StatusBar } from "expo-status-bar";
import {
  collection,
  query,
  where,
  getDocs,
  Timestamp,
  doc,
  getDoc,
} from "firebase/firestore";

const HomeScreen = () => {
  // State variables
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [attendanceData, setAttendanceData] = useState([]);
  const [todayCheckIn, setTodayCheckIn] = useState(null);
  const [todayCheckOut, setTodayCheckOut] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [hourlyRate, setHourlyRate] = useState(0);

  // Get current date
  const currentDate = new Date();
  const formattedDate = format(currentDate, "dd MMM yyyy");

  // Format time from timestamp
  const formatTime = (timestamp) => {
    if (!timestamp) return "Not Yet";

    try {
      if (timestamp instanceof Timestamp) {
        return format(timestamp.toDate(), "HH:mm");
      } else if (timestamp.seconds) {
        return format(new Date(timestamp.seconds * 1000), "HH:mm");
      } else {
        return format(new Date(timestamp), "HH:mm");
      }
    } catch (error) {
      console.error("Error formatting time:", error);
      return "Invalid Time";
    }
  };

  // Calculate hours worked today
  const calculateHoursWorked = () => {
    if (!todayCheckIn || !todayCheckOut) return 0;

    try {
      let checkInTime;
      let checkOutTime;

      if (todayCheckIn.checkInTime instanceof Timestamp) {
        checkInTime = todayCheckIn.checkInTime.toDate();
      } else if (todayCheckIn.checkInTime && todayCheckIn.checkInTime.seconds) {
        checkInTime = new Date(todayCheckIn.checkInTime.seconds * 1000);
      } else {
        checkInTime = new Date(todayCheckIn.checkInTime);
      }

      if (todayCheckOut.checkOutTime instanceof Timestamp) {
        checkOutTime = todayCheckOut.checkOutTime.toDate();
      } else if (
        todayCheckOut.checkOutTime &&
        todayCheckOut.checkOutTime.seconds
      ) {
        checkOutTime = new Date(todayCheckOut.checkOutTime.seconds * 1000);
      } else {
        checkOutTime = new Date(todayCheckOut.checkOutTime);
      }

      const diffMs = checkOutTime - checkInTime;
      const diffHrs = diffMs / (1000 * 60 * 60);

      return Math.round(diffHrs * 10) / 10; // Round to 1 decimal place
    } catch (error) {
      console.error("Error calculating hours worked:", error);
      return 0;
    }
  };

  // Calculate earnings based on hours worked and hourly rate
  // REPLACE your existing calculateEarnings function with this:
  const calculateEarnings = () => {
    const hoursWorked = calculateHoursWorked();

    if (hoursWorked === 0) return "0.00";

    // Get overtime rate from user profile (default to 1.5x if not set)
    const overtimeRate = userProfile?.overtimeRate || hourlyRate * 1.5;

    // Define regular work hours (typically 8 hours)
    const regularWorkHours = 8;

    let totalEarnings = 0;

    if (hoursWorked <= regularWorkHours) {
      // No overtime - all hours at regular rate
      totalEarnings = hoursWorked * hourlyRate;
    } else {
      // Has overtime - split calculation
      const regularHours = regularWorkHours;
      const overtimeHours = hoursWorked - regularWorkHours;

      totalEarnings = regularHours * hourlyRate + overtimeHours * overtimeRate;
    }

    return totalEarnings.toFixed(2);
  };

  // Helper function to convert Firestore timestamp to Date
  const convertTimestampToDate = (timestamp) => {
    if (!timestamp) return null;

    try {
      if (timestamp instanceof Timestamp) {
        return timestamp.toDate();
      } else if (timestamp.seconds) {
        return new Date(timestamp.seconds * 1000);
      } else {
        return new Date(timestamp);
      }
    } catch (error) {
      console.error("Error converting timestamp:", error);
      return null;
    }
  };

  // Fetch user data and attendance records
  const fetchData = async () => {
    try {
      setLoading(true);
      const currentUser = auth.currentUser;

      if (!currentUser) {
        setError("User not authenticated");
        setLoading(false);
        return;
      }

      // Fetch user profile
      const userRef = doc(firestoreDb, "employees", currentUser.uid);
      const userSnap = await getDoc(userRef);

      if (userSnap.exists()) {
        const userData = userSnap.data();
        setUserProfile(userData);

        // Get hourly rate from user profile
        if (userData.hourlyRate) {
          setHourlyRate(userData.hourlyRate);
        } else {
          console.warn("Hourly rate not found in user profile");
          setHourlyRate(0);
        }
      }

      // Get today's start and end
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      // Fetch check-ins with simplified query
      try {
        const checkInsRef = collection(firestoreDb, "CheckIns");
        const simpleCheckInsQuery = query(
          checkInsRef,
          where("employeeId", "==", currentUser.uid)
        );

        const checkInsSnapshot = await getDocs(simpleCheckInsQuery);

        // Process check-ins
        const checkInRecords = [];
        let todayCheckInRecord = null;

        checkInsSnapshot.forEach((doc) => {
          const data = doc.data();
          const checkInTime = convertTimestampToDate(data.checkInTime);

          if (!checkInTime) return;

          // Create record for attendance list
          const record = {
            id: doc.id,
            type: "in",
            date: format(checkInTime, "MMMM dd, yyyy"),
            time: format(checkInTime, "HH:mm"),
            status: data.isLate ? "Late" : "Early",
            timestamp: checkInTime,
          };

          checkInRecords.push(record);

          // Check if this is today's check-in
          if (checkInTime >= today && checkInTime < tomorrow) {
            todayCheckInRecord = {
              id: doc.id,
              ...data,
              checkInTime: checkInTime,
            };
          }
        });

        // Set today's check-in if found
        if (todayCheckInRecord) {
          setTodayCheckIn(todayCheckInRecord);
        } else {
          setTodayCheckIn(null);
        }

        // Fetch check-outs with simplified query
        const checkOutsRef = collection(firestoreDb, "CheckOuts");
        const simpleCheckOutsQuery = query(
          checkOutsRef,
          where("employeeId", "==", currentUser.uid)
        );

        const checkOutsSnapshot = await getDocs(simpleCheckOutsQuery);

        // Process check-outs
        const checkOutRecords = [];
        let todayCheckOutRecord = null;

        checkOutsSnapshot.forEach((doc) => {
          const data = doc.data();
          const checkOutTime = convertTimestampToDate(data.checkOutTime);

          if (!checkOutTime) return;

          // Create record for attendance list
          const record = {
            id: doc.id,
            type: "out",
            date: format(checkOutTime, "MMMM dd, yyyy"),
            time: format(checkOutTime, "HH:mm"),
            status: data.isEarly ? "Early" : "Late",
            timestamp: checkOutTime,
          };

          checkOutRecords.push(record);

          // Check if this is today's check-out
          if (checkOutTime >= today && checkOutTime < tomorrow) {
            todayCheckOutRecord = {
              id: doc.id,
              ...data,
              checkOutTime: checkOutTime,
            };
          }
        });

        // Set today's check-out if found
        if (todayCheckOutRecord) {
          setTodayCheckOut(todayCheckOutRecord);
        } else {
          setTodayCheckOut(null);
        }

        // Combine and sort records
        const combinedRecords = [...checkInRecords, ...checkOutRecords]
          .sort((a, b) => b.timestamp - a.timestamp)
          .slice(0, 10); // Limit to 10 most recent records

        setAttendanceData(combinedRecords);
        setError(null);
      } catch (error) {
        console.error("Error fetching attendance data:", error);

        // Handle index error specifically
        if (error.message && error.message.includes("requires an index")) {
          setError(
            "Database index required. Please contact your administrator."
          );

          // In a production app, you might want to log this error to a service
          console.log("Index error:", error.message);
        } else {
          setError("Failed to load attendance data. Please try again.");
        }
      }
    } catch (err) {
      console.error("Error fetching attendance data:", err);
      setError("Failed to load attendance data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Initial data fetch
  useEffect(() => {
    fetchData();
  }, []);

  // Pull to refresh
  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  // Empty view for FlatList
  const EmptyAttendanceView = () => (
    <View style={styles.emptyContainer}>
      <MaterialCommunityIcons
        name="calendar-clock"
        size={60}
        color={colors.green}
      />
      <Text style={styles.emptyText}>No attendance records found</Text>
    </View>
  );

  if (loading && !refreshing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.green} />
        <Text style={styles.loadingText}>Loading attendance data...</Text>
      </View>
    );
  }

  return (
    <View style={styles.androidSafeArea}>
      <SafeAreaView style={styles.container}>
        {/* Profile Header Component */}
        <ProfileHeader />

        {/* Status Section */}
        <View style={styles.statusSection}>
          <View style={styles.statusHeader}>
            <Text style={styles.statusTitle}>Today's Status</Text>
            <Text style={styles.dateText}>{formattedDate}</Text>
          </View>

          {/* Status Cards Row 1 */}
          <View style={styles.statusRow}>
            <StatusCard
              title={
                todayCheckIn ? formatTime(todayCheckIn.checkInTime) : "Not Yet"
              }
              subtitle="Checked In"
              icon="login"
              iconColor={colors.green}
              backgroundColor="#E6F7F1"
              textColor={colors.green}
            />
            <StatusCard
              title={
                todayCheckOut
                  ? formatTime(todayCheckOut.checkOutTime)
                  : "Not Yet"
              }
              subtitle="Checked Out"
              icon="logout"
              iconColor="#E74C3C"
              backgroundColor="#FDEDEC"
              textColor="#E74C3C"
            />
          </View>

          {/* Status Cards Row 2 */}
          <View style={styles.statusRow}>
            <StatusCard
              title={`D ${hourlyRate.toFixed(1)}`}
              subtitle="Per Hour Rate"
              icon="cash-multiple"
              iconColor="#7F8C8D"
              backgroundColor="#F8F9F9"
              textColor="#7F8C8D"
            />
            <StatusCard
              title={`D ${
                todayCheckIn && todayCheckOut ? calculateEarnings() : "0.00"
              }`}
              subtitle="Today's Earning"
              icon="cash"
              iconColor="#7F8C8D"
              backgroundColor="#F8F9F9"
              textColor="#7F8C8D"
            />
          </View>
        </View>

        {/* Attendance Section */}
        <View style={styles.attendanceSection}>
          <View style={styles.attendanceHeader}>
            <Text style={styles.attendanceTitle}>Your Attendances</Text>
            <TouchableOpacity>
              <Text style={styles.seeMoreText}>See More</Text>
            </TouchableOpacity>
          </View>

          {error ? (
            <View style={styles.errorContainer}>
              <MaterialCommunityIcons
                name="alert-circle"
                size={40}
                color="#E74C3C"
              />
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity style={styles.retryButton} onPress={fetchData}>
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={attendanceData}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => <AttendanceItem item={item} />}
              ListEmptyComponent={EmptyAttendanceView}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.attendanceList}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  colors={[colors.green]}
                />
              }
            />
          )}
        </View>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  androidSafeArea: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    paddingTop: Platform.OS === "android" ? 30 : 0,
  },
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: "#7F8C8D",
    fontFamily: "PublicSans-Regular",
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  errorText: {
    marginTop: 10,
    fontSize: 16,
    color: "#E74C3C",
    textAlign: "center",
    fontFamily: "PublicSans-Regular",
  },
  retryButton: {
    marginTop: 20,
    backgroundColor: colors.green,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  retryButtonText: {
    color: "white",
    fontSize: 16,
    fontFamily: "PublicSans-Medium",
  },
  statusSection: {
    padding: 20,
  },
  statusHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  statusTitle: {
    fontSize: 20,
    fontWeight: "bold",
    fontFamily: "PublicSans-Bold",

    color: "#000000",
  },
  dateText: {
    fontSize: 18,
    color: colors.green,
    fontFamily: "PublicSans-Medium",
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 15,
  },
  attendanceSection: {
    flex: 1,
    padding: 20,
    paddingTop: 0,
  },
  attendanceHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  attendanceTitle: {
    fontSize: 20,
    fontWeight: "bold",
    fontFamily: "PublicSans-Bold",

    color: "#000000",
  },
  seeMoreText: {
    fontSize: 16,
    color: colors.green,
    fontFamily: "PublicSans-Medium",
  },
  attendanceList: {
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  emptyText: {
    fontSize: 16,
    color: "#7F8C8D",
    marginTop: 10,
    fontFamily: "PublicSans-Regular",
  },
});

export default HomeScreen;
