"use client";

import { useState, useEffect } from "react";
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
import StatusCard from "../components/StatusCard";
import TeamAttendanceItem from "../components/TeamAttendanceItem";
import SupervisorProfileHeader from "../components/SupervisorProfileHeader";
import { colors } from "../constants/colors";
import { auth, firestoreDb } from "../config/firebaseConfig";
import {
  collection,
  query,
  where,
  getDocs,
  Timestamp,
  doc,
  getDoc,
} from "firebase/firestore";
import { useNavigation, useRoute } from "@react-navigation/native";

const SupervisorHomeScreen = () => {
  // State variables
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [teamAttendanceData, setTeamAttendanceData] = useState([]);
  const [todayCheckIn, setTodayCheckIn] = useState(null);
  const [todayCheckOut, setTodayCheckOut] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [teamMembers, setTeamMembers] = useState([]);
  const [teamStats, setTeamStats] = useState({
    checkedIn: 0,
    checkedOut: 0,
    onTimePercentage: 0,
    workingHours: 0,
  });

  const navigation = useNavigation();
  const route = useRoute();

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

  // Fetch supervisor data and team attendance records
  const fetchData = async () => {
    try {
      setLoading(true);
      const currentUser = auth.currentUser;

      if (!currentUser) {
        setError("User not authenticated");
        setLoading(false);
        return;
      }

      // Fetch supervisor profile
      const supervisorRef = doc(firestoreDb, "supervisors", currentUser.uid);
      const supervisorSnap = await getDoc(supervisorRef);

      if (!supervisorSnap.exists()) {
        setError("Supervisor profile not found");
        setLoading(false);
        return;
      }

      const supervisorData = supervisorSnap.data();
      setUserProfile(supervisorData);

      // Get today's start and end
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      // Extract team member IDs from supervisor data
      const teamMemberIds =
        supervisorData.teamMembers?.map((member) => member.employeeId) || [];

      if (teamMemberIds.length === 0) {
        console.log("No team members found for this supervisor");
        setTeamMembers([]);
        setTeamAttendanceData([]);
        setTeamStats({
          checkedIn: 0,
          checkedOut: 0,
          onTimePercentage: 0,
          workingHours: 0,
        });
        setLoading(false);
        return;
      }

      console.log(
        `Found ${teamMemberIds.length} team members for this supervisor`
      );

      // Fetch team members from the main employees collection
      const teamMembersList = [];

      // Use Promise.all to fetch all team members in parallel
      const teamMemberPromises = teamMemberIds.map(async (employeeId) => {
        try {
          const employeeRef = doc(firestoreDb, "employees", employeeId);
          const employeeSnap = await getDoc(employeeRef);

          if (employeeSnap.exists()) {
            const data = employeeSnap.data();
            return {
              id: employeeSnap.id,
              name: `${data.firstName} ${data.lastName}`,
              ...data,
            };
          }
          return null;
        } catch (error) {
          console.error(`Error fetching employee ${employeeId}:`, error);
          return null;
        }
      });

      const fetchedTeamMembers = await Promise.all(teamMemberPromises);
      const validTeamMembers = fetchedTeamMembers.filter(
        (member) => member !== null
      );

      setTeamMembers(validTeamMembers);
      console.log(
        `Successfully fetched ${validTeamMembers.length} team members`
      );

      // Fetch team attendance data
      if (teamMemberIds.length > 0) {
        try {
          // Fetch today's check-ins for team members
          const teamCheckInsRef = collection(firestoreDb, "CheckIns");

          // We need to handle the case where there might be more than 10 team members
          // Firestore "in" queries are limited to 10 items, so we'll batch the requests if needed
          const batchSize = 10;
          const checkInBatches = [];

          for (let i = 0; i < teamMemberIds.length; i += batchSize) {
            const batchIds = teamMemberIds.slice(i, i + batchSize);
            const batchQuery = query(
              teamCheckInsRef,
              where("employeeId", "in", batchIds),
              where("checkInTime", ">=", today),
              where("checkInTime", "<", tomorrow)
            );
            checkInBatches.push(getDocs(batchQuery));
          }

          const checkInSnapshots = await Promise.all(checkInBatches);

          const teamCheckIns = [];
          let onTimeCount = 0;

          checkInSnapshots.forEach((snapshot) => {
            snapshot.forEach((doc) => {
              const data = doc.data();
              const checkInTime = convertTimestampToDate(data.checkInTime);

              if (!checkInTime) return;

              // Find employee name
              const employee = validTeamMembers.find(
                (member) => member.id === data.employeeId
              );
              const employeeName = employee
                ? `${employee.firstName} ${employee.lastName}`
                : "Unknown Employee";

              // Check if on time
              if (!data.isLate) {
                onTimeCount++;
              }

              // Create record for attendance list
              const record = {
                id: doc.id,
                type: "in",
                employeeId: data.employeeId,
                employeeName: employeeName,
                date: format(checkInTime, "MMMM dd, yyyy"),
                time: format(checkInTime, "HH:mm"),
                // status: data.isLate
                //   ? "Late " + (data.lateMinutes || 0) + " mins"
                //   : "Early " + (data.earlyMinutes || 0) + " mins",
                timestamp: checkInTime,
              };

              teamCheckIns.push(record);
            });
          });

          // Fetch today's check-outs for team members using the same batching approach
          const teamCheckOutsRef = collection(firestoreDb, "CheckOuts");
          const checkOutBatches = [];

          for (let i = 0; i < teamMemberIds.length; i += batchSize) {
            const batchIds = teamMemberIds.slice(i, i + batchSize);
            const batchQuery = query(
              teamCheckOutsRef,
              where("employeeId", "in", batchIds),
              where("checkOutTime", ">=", today),
              where("checkOutTime", "<", tomorrow)
            );
            checkOutBatches.push(getDocs(batchQuery));
          }

          const checkOutSnapshots = await Promise.all(checkOutBatches);

          const teamCheckOuts = [];

          checkOutSnapshots.forEach((snapshot) => {
            snapshot.forEach((doc) => {
              const data = doc.data();
              const checkOutTime = convertTimestampToDate(data.checkOutTime);

              if (!checkOutTime) return;

              // Find employee name
              const employee = validTeamMembers.find(
                (member) => member.id === data.employeeId
              );
              const employeeName = employee
                ? `${employee.firstName} ${employee.lastName}`
                : "Unknown Employee";

              // Create record for attendance list
              const record = {
                id: doc.id,
                type: "out",
                employeeId: data.employeeId,
                employeeName: employeeName,
                date: format(checkOutTime, "MMMM dd, yyyy"),
                time: format(checkOutTime, "HH:mm"),
                // status: data.isEarly
                //   ? "Early " + (data.earlyMinutes || 0) + " mins"
                //   : "Late " + (data.lateMinutes || 0) + " mins",
                timestamp: checkOutTime,
              };

              teamCheckOuts.push(record);
            });
          });

          // Calculate team stats
          const checkedInCount = teamCheckIns.length;
          const checkedOutCount = teamCheckOuts.length;
          const onTimePercentage =
            checkedInCount > 0
              ? Math.round((onTimeCount / checkedInCount) * 100)
              : 0;

          // Calculate average working hours
          let totalWorkingHours = 0;
          let employeesWithCompleteAttendance = 0;

          // For each employee who checked in and out, calculate their working hours
          teamMemberIds.forEach((employeeId) => {
            const checkIn = teamCheckIns.find(
              (record) => record.employeeId === employeeId
            );
            const checkOut = teamCheckOuts.find(
              (record) => record.employeeId === employeeId
            );

            if (checkIn && checkOut) {
              const workingHours =
                (checkOut.timestamp - checkIn.timestamp) / (1000 * 60 * 60);
              totalWorkingHours += workingHours;
              employeesWithCompleteAttendance++;
            }
          });

          const avgWorkingHours =
            employeesWithCompleteAttendance > 0
              ? Math.round(totalWorkingHours / employeesWithCompleteAttendance)
              : 0;

          setTeamStats({
            checkedIn: checkedInCount,
            checkedOut: checkedOutCount,
            onTimePercentage: onTimePercentage,
            workingHours: avgWorkingHours,
          });

          // Combine and sort records
          const combinedRecords = [...teamCheckIns, ...teamCheckOuts]
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, 10); // Limit to 10 most recent records

          setTeamAttendanceData(combinedRecords);
          setError(null);

          console.log(
            `Successfully processed ${teamCheckIns.length} check-ins and ${teamCheckOuts.length} check-outs`
          );
        } catch (error) {
          console.error("Error fetching team attendance records:", error);
          setError("Failed to load team attendance records: " + error.message);
        }
      }
    } catch (err) {
      console.error("Error fetching team attendance data:", err);
      setError("Failed to load team attendance data: " + err.message);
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

  // Inside the component, add this effect to handle refresh from navigation params
  useEffect(() => {
    // Listen for navigation focus events to refresh data when coming back to this screen
    const unsubscribe = navigation.addListener("focus", () => {
      // Check if we need to refresh data (coming from QR scanner)
      const refresh = route.params?.refresh || false;

      if (refresh) {
        console.log(
          "Refreshing supervisor home screen data after attendance marking"
        );
        fetchData();

        // Clear the refresh parameter
        navigation.setParams({ refresh: undefined });
      }
    });

    return unsubscribe;
  }, [navigation, route]);

  // Empty view for FlatList
  const EmptyAttendanceView = () => (
    <View style={styles.emptyContainer}>
      <MaterialCommunityIcons
        name="account-group"
        size={60}
        color={colors.green}
      />
      <Text style={styles.emptyText}>No team attendance records found</Text>
    </View>
  );

  if (loading && !refreshing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.green} />
        <Text style={styles.loadingText}>Loading team attendance data...</Text>
      </View>
    );
  }

  return (
    <View style={styles.androidSafeArea}>
      <SafeAreaView style={styles.container}>
        {/* Supervisor Profile Header Component */}
        <SupervisorProfileHeader />

        {/* Status Section */}
        <View style={styles.statusSection}>
          <View style={styles.statusHeader}>
            <Text style={styles.statusTitle}>Today's Status</Text>
            <Text style={styles.dateText}>{formattedDate}</Text>
          </View>

          {/* Status Cards Row 1 */}
          <View style={styles.statusRow}>
            <StatusCard
              title={teamStats.checkedIn.toString().padStart(2, "0")}
              subtitle="Checked In"
              icon="login"
              iconColor={colors.green}
              backgroundColor="#E6F7F1"
              textColor={colors.green}
            />
            <StatusCard
              title={teamStats.checkedOut.toString().padStart(2, "0")}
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
              title={`${teamStats.onTimePercentage}%`}
              subtitle="On Time"
              icon="check-circle"
              iconColor="#7F8C8D"
              backgroundColor="#F8F9F9"
              textColor="#7F8C8D"
            />
            <StatusCard
              title={teamStats.workingHours.toString()}
              subtitle="Working Hours"
              icon="clock-outline"
              iconColor="#7F8C8D"
              backgroundColor="#F8F9F9"
              textColor="#7F8C8D"
            />
          </View>
        </View>

        {/* Team Attendance Section */}
        <View style={styles.attendanceSection}>
          <View style={styles.attendanceHeader}>
            <Text style={styles.attendanceTitle}>Staff Attendance</Text>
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
              data={teamAttendanceData}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => <TeamAttendanceItem item={item} />}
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

export default SupervisorHomeScreen;
