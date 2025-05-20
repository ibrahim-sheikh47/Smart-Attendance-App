"use client";

import { useState, useEffect } from "react";
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  Image,
  SafeAreaView,
  RefreshControl,
  Platform,
} from "react-native";
import { collection, query, where, getDocs } from "firebase/firestore";
import { auth, firestoreDb } from "../config/firebaseConfig";
import { colors } from "../constants/colors";
import {
  format,
  differenceInMinutes,
  isToday,
  startOfWeek,
  endOfWeek,
} from "date-fns";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import ProfileHeader from "../components/ProfileHeader";
import EarningsCard from "../components/EarningsCard";
import { StatusBar } from "expo-status-bar";

const HistoryScreen = () => {
  const [activeTab, setActiveTab] = useState("attendance"); // 'attendance' or 'earnings'
  const [attendanceHistory, setAttendanceHistory] = useState([]);
  const [earningsHistory, setEarningsHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState("Feb");
  const [selectedTimeframe, setSelectedTimeframe] = useState("Daily");

  // Earnings summary data - will be calculated dynamically
  const [earningsSummary, setEarningsSummary] = useState({
    hourlyRate: 0,
    todaysEarning: 0,
    overtimeEarnings: 0,
    totalEarningsThisWeek: 0,
    weeklyWorkingHours: 0,
    currentWorkedHours: 0,
  });

  useEffect(() => {
    fetchUserProfile();
  }, []);

  useEffect(() => {
    if (userProfile) {
      fetchAttendanceHistory();
    }
  }, [userProfile]);

  const fetchUserProfile = async () => {
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      const userRef = collection(firestoreDb, "employees");
      const q = query(userRef, where("uid", "==", currentUser.uid));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const userData = querySnapshot.docs[0].data();
        setUserProfile(userData);
      }
    } catch (error) {
      console.error("Error fetching user profile:", error);
      setError("Failed to load user profile");
    }
  };

  const fetchAttendanceHistory = async () => {
    try {
      setLoading(true);
      const currentUser = auth.currentUser;
      if (!currentUser) {
        setError("User not authenticated");
        setLoading(false);
        return;
      }

      // Fetch check-ins
      const checkInsRef = collection(firestoreDb, "CheckIns");
      const checkInsQuery = query(
        checkInsRef,
        where("employeeId", "==", currentUser.uid)
      );

      const checkInsSnapshot = await getDocs(checkInsQuery);
      const checkIns = {};

      checkInsSnapshot.forEach((doc) => {
        const data = doc.data();
        let checkInTime;

        if (data.checkInTime) {
          if (data.checkInTime.toDate) {
            checkInTime = data.checkInTime.toDate();
          } else if (data.checkInTime.seconds) {
            checkInTime = new Date(data.checkInTime.seconds * 1000);
          } else {
            checkInTime = new Date(data.checkInTime);
          }

          const dateKey = format(checkInTime, "yyyy-MM-dd");
          checkIns[dateKey] = {
            id: doc.id,
            date: format(checkInTime, "MMMM dd, yyyy"),
            checkInTime: format(checkInTime, "HH:mm"),
            checkInTimestamp: checkInTime,
            isLate: data.isLate,
            timestamp: checkInTime,
          };
        }
      });

      // Fetch check-outs
      const checkOutsRef = collection(firestoreDb, "CheckOuts");
      const checkOutsQuery = query(
        checkOutsRef,
        where("employeeId", "==", currentUser.uid)
      );

      const checkOutsSnapshot = await getDocs(checkOutsQuery);

      checkOutsSnapshot.forEach((doc) => {
        const data = doc.data();
        let checkOutTime;

        if (data.checkOutTime) {
          if (data.checkOutTime.toDate) {
            checkOutTime = data.checkOutTime.toDate();
          } else if (data.checkOutTime.seconds) {
            checkOutTime = new Date(data.checkOutTime.seconds * 1000);
          } else {
            checkOutTime = new Date(data.checkOutTime);
          }

          const dateKey = format(checkOutTime, "yyyy-MM-dd");

          if (checkIns[dateKey]) {
            checkIns[dateKey].checkOutTime = format(checkOutTime, "HH:mm");
            checkIns[dateKey].checkOutTimestamp = checkOutTime;

            // Calculate if on time based on check-in and check-out times
            const isOnTime = !checkIns[dateKey].isLate && !data.isEarly;
            checkIns[dateKey].status = isOnTime ? "On Time" : "Late";
          }
        }
      });

      // Convert to array and sort by date (newest first)
      const combinedHistory = Object.values(checkIns)
        .filter((item) => item.checkInTime && item.checkOutTime) // Only include complete records
        .sort((a, b) => b.timestamp - a.timestamp);

      setAttendanceHistory(combinedHistory);

      // Calculate earnings based on attendance history
      calculateEarnings(combinedHistory);

      setError(null);
    } catch (error) {
      console.error("Error fetching attendance history:", error);
      setError("Failed to load attendance history");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const calculateEarnings = (attendanceRecords) => {
    if (!userProfile || !attendanceRecords.length) return;

    const hourlyRate = userProfile.hourlyRate || 0;
    const overtimeRate = userProfile.overtimeRate || 1.5; // Default to 1.5x if not specified
    const weeklyWorkingHours = userProfile.workingHours || 40; // Weekly working hours
    const standardDailyHours = weeklyWorkingHours / 5; // Simple approximation for daily hours

    let totalEarnings = 0;
    let totalOvertimeEarnings = 0;
    let todaysEarning = 0;
    let currentWeekHours = 0;

    // Get current week date range
    const now = new Date();
    const weekStart = startOfWeek(now, { weekStartsOn: 1 }); // Week starts on Monday
    const weekEnd = endOfWeek(now, { weekStartsOn: 1 });

    // Weekly earnings calculation
    let weeklyEarnings = 0;

    const earningsData = attendanceRecords.map((record) => {
      const checkInTime = record.checkInTimestamp;
      const checkOutTime = record.checkOutTimestamp;
      const recordDate = new Date(checkInTime);

      // Calculate hours worked (including partial hours)
      const totalMinutes = differenceInMinutes(checkOutTime, checkInTime);
      const hoursWorked = totalMinutes / 60;

      // Calculate overtime hours (based on daily standard)
      const overtimeHours = Math.max(0, hoursWorked - standardDailyHours);
      const regularHours = Math.min(standardDailyHours, hoursWorked);

      // Calculate earnings
      const regularEarnings = regularHours * hourlyRate;
      const overtimeEarnings = overtimeHours * (hourlyRate * overtimeRate);
      const totalDailyEarnings = regularEarnings + overtimeEarnings;

      // Add to totals
      totalEarnings += totalDailyEarnings;
      totalOvertimeEarnings += overtimeEarnings;

      // Check if this is today's record
      if (isToday(recordDate)) {
        todaysEarning = totalDailyEarnings;
      }

      // Check if record is from current week
      if (recordDate >= weekStart && recordDate <= weekEnd) {
        weeklyEarnings += totalDailyEarnings;
        currentWeekHours += hoursWorked;
      }

      return {
        id: record.id,
        date: record.date,
        regularHours: regularHours.toFixed(1),
        overtimeHours: overtimeHours.toFixed(1),
        totalHours: hoursWorked.toFixed(1),
        regularEarnings: regularEarnings.toFixed(1),
        overtimeEarnings: overtimeEarnings.toFixed(1),
        totalEarnings: totalDailyEarnings.toFixed(1),
        status: "Present",
      };
    });

    // Update earnings summary
    setEarningsSummary({
      hourlyRate: hourlyRate,
      todaysEarning: todaysEarning.toFixed(1),
      overtimeEarnings: totalOvertimeEarnings.toFixed(1),
      totalEarningsThisWeek: weeklyEarnings.toFixed(1),
      weeklyWorkingHours: weeklyWorkingHours,
      currentWorkedHours: currentWeekHours.toFixed(1),
    });

    // Update earnings history
    setEarningsHistory(earningsData);
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchUserProfile();
  };

  const renderAttendanceItem = ({ item }) => (
    <View style={styles.attendanceItem}>
      <View style={styles.dateContainer}>
        <MaterialCommunityIcons name="clock-outline" size={20} color="#555" />
        <Text style={styles.dateText}>{item.date}</Text>
      </View>

      {/* <View style={styles.statusBadge}>
        <Text style={styles.statusText}>
          {item.status === "On Time" ? "On Time" : "Late"}
        </Text>
      </View> */}

      <View style={styles.timeContainer}>
        <View style={styles.timeBlock}>
          <Text style={styles.timeLabel}>Checked In</Text>
          <Text style={styles.timeValue}>{item.checkInTime}</Text>
        </View>

        <View style={styles.timeBlock}>
          <Text style={styles.timeLabel}>Checked Out</Text>
          <Text style={styles.timeValue}>{item.checkOutTime}</Text>
        </View>
      </View>
    </View>
  );

  const renderEarningsItem = ({ item }) => (
    <View style={styles.earningsItem}>
      <View style={styles.dateContainer}>
        <MaterialCommunityIcons name="clock-outline" size={20} color="#555" />
        <Text style={styles.dateText}>{item.date}</Text>
      </View>

      <View style={styles.statusBadge}>
        <Text style={[styles.statusText, styles.presentText]}>Present</Text>
      </View>

      <View style={styles.earningsDetails}>
        <View style={styles.earningsBlock}>
          <Text style={styles.earningsLabel}>Regular:</Text>
          <Text style={styles.earningsValue}>{item.regularHours} hrs</Text>
        </View>

        <View style={styles.earningsBlock}>
          <Text style={styles.earningsLabel}>OT:</Text>
          <Text style={styles.earningsValue}>{item.overtimeHours} hrs</Text>
        </View>
      </View>

      <View style={[styles.earningsDetails, { marginTop: 10 }]}>
        <View style={styles.earningsBlock}>
          <Text style={styles.earningsLabel}>Reg. Pay:</Text>
          <Text style={styles.earningsValue}>D {item.regularEarnings}</Text>
        </View>

        <View style={styles.earningsBlock}>
          <Text style={styles.earningsLabel}>OT Pay:</Text>
          <Text style={styles.earningsValue}>D {item.overtimeEarnings}</Text>
        </View>
      </View>

      <View
        style={[
          styles.earningsDetails,
          {
            marginTop: 10,
            borderTopWidth: 1,
            borderTopColor: "#eee",
            paddingTop: 8,
          },
        ]}
      >
        <View style={styles.earningsBlock}>
          <Text
            style={[styles.earningsLabel, { fontFamily: "PublicSans-Medium" }]}
          >
            Total:
          </Text>
          <Text style={[styles.earningsValue, { color: colors.green }]}>
            D {item.totalEarnings}
          </Text>
        </View>
      </View>
    </View>
  );

  const renderEmptyList = () => (
    <View style={styles.emptyContainer}>
      <MaterialCommunityIcons
        name="calendar-clock"
        size={60}
        color={colors.green}
      />
      <Text style={styles.emptyText}>
        No {activeTab === "attendance" ? "attendance" : "earnings"} records
        found
      </Text>
    </View>
  );

  const renderError = () => (
    <View style={styles.errorContainer}>
      <MaterialCommunityIcons name="alert-circle" size={40} color="#E74C3C" />
      <Text style={styles.errorText}>{error}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={onRefresh}>
        <Text style={styles.retryButtonText}>Retry</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.androidSafeArea}>
      <SafeAreaView style={styles.container}>
        {/* Profile Header */}
        <ProfileHeader />
        <View style={styles.divider} />

        {/* Tab Selector */}
        <View style={styles.tabSelector}>
          <TouchableOpacity
            style={[
              styles.tabButton,
              activeTab === "attendance" && styles.activeTabButton,
            ]}
            onPress={() => setActiveTab("attendance")}
          >
            <Text
              style={[
                styles.tabButtonText,
                activeTab === "attendance" && styles.activeTabButtonText,
              ]}
            >
              Attendance
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabButton,
              activeTab === "earnings" && styles.activeTabButton,
            ]}
            onPress={() => setActiveTab("earnings")}
          >
            <Text
              style={[
                styles.tabButtonText,
                activeTab === "earnings" && styles.activeTabButtonText,
              ]}
            >
              Earnings
            </Text>
          </TouchableOpacity>
        </View>

        {/* Attendance Tab Content */}
        {activeTab === "attendance" ? (
          <>
            <View style={styles.historyHeader}>
              <Text style={styles.historyTitle}>Attendance History</Text>
              <TouchableOpacity style={styles.filterButton}>
                <Text style={styles.filterText}>{selectedMonth}</Text>
                <MaterialCommunityIcons
                  name="chevron-down"
                  size={20}
                  color="#000"
                />
              </TouchableOpacity>
            </View>

            {loading && !refreshing ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.green} />
                <Text style={styles.loadingText}>
                  Loading attendance history...
                </Text>
              </View>
            ) : error ? (
              renderError()
            ) : (
              <FlatList
                data={attendanceHistory}
                renderItem={renderAttendanceItem}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContainer}
                ListEmptyComponent={renderEmptyList}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    colors={[colors.green]}
                  />
                }
              />
            )}
          </>
        ) : (
          /* Earnings Tab Content */
          <>
            {/* Earnings Summary Cards */}
            <View style={styles.earningsCards}>
              <View style={styles.earningsCardRow}>
                <EarningsCard
                  value={`D ${earningsSummary.hourlyRate}`}
                  label="Per Hour Rate"
                  iconName="cash-multiple"
                />

                <EarningsCard
                  value={`${earningsSummary.currentWorkedHours} hrs`}
                  label="Hours This Week"
                  iconName="clock-outline"
                />
              </View>

              <View style={styles.earningsCardRow}>
                <EarningsCard
                  value={`D ${earningsSummary.overtimeEarnings}`}
                  label="Overtime Earnings"
                  iconName="cash-plus"
                />
                <EarningsCard
                  value={`D ${earningsSummary.totalEarningsThisWeek}`}
                  label="Weekly Earnings"
                  iconName="calendar-week"
                />
              </View>
              <View style={styles.totalEarningsCard}>
                <View style={styles.totalEarningsContent}>
                  <View>
                    <Text style={styles.totalEarningsLabel}>
                      Total Earnings
                    </Text>
                    <Text style={styles.totalEarningsValue}>
                      D {earningsSummary.totalEarningsThisWeek}
                    </Text>
                  </View>
                  <MaterialCommunityIcons
                    name="wallet"
                    size={36}
                    color={colors.green}
                  />
                </View>
              </View>
            </View>

            <View style={styles.historyHeader}>
              <Text style={styles.historyTitle}>Earnings History</Text>
              <TouchableOpacity style={styles.filterButton}>
                <Text style={styles.filterText}>{selectedTimeframe}</Text>
                <MaterialCommunityIcons
                  name="chevron-down"
                  size={20}
                  color="#000"
                />
              </TouchableOpacity>
            </View>

            {loading && !refreshing ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.green} />
                <Text style={styles.loadingText}>
                  Loading earnings history...
                </Text>
              </View>
            ) : (
              <FlatList
                data={earningsHistory}
                renderItem={renderEarningsItem}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContainer}
                ListEmptyComponent={renderEmptyList}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    colors={[colors.green]}
                  />
                }
              />
            )}
          </>
        )}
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
    backgroundColor: "#f5f5f5",
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 15,
  },
  profileInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  profileImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 12,
  },
  nameText: {
    fontSize: 20,
    fontWeight: "bold",
    fontFamily: "PublicSans-Bold",
  },
  empIdText: {
    fontSize: 16,
    color: "#7F8C8D",
    fontFamily: "PublicSans-Regular",
  },
  divider: {
    height: 1,
    backgroundColor: "#F2F2F2",
  },
  tabSelector: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginVertical: 15,
    borderRadius: 10,
    backgroundColor: "#fff",
    padding: 4,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    borderRadius: 8,
  },
  activeTabButton: {
    backgroundColor: "#E6F7F1",
  },
  tabButtonText: {
    fontSize: 16,
    fontFamily: "PublicSans-Medium",
    color: "#555",
  },
  activeTabButtonText: {
    color: colors.green,
  },
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    marginTop: 10,
    marginBottom: 15,
  },
  historyTitle: {
    fontSize: 20,
    fontFamily: "PublicSans-Bold",
    color: "#333",
  },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  filterText: {
    fontSize: 14,
    fontFamily: "PublicSans-Medium",
    marginRight: 4,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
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
  listContainer: {
    paddingHorizontal: 20,
    paddingBottom: 100, // Extra space for bottom navigation
  },
  attendanceItem: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    marginBottom: 15,
    padding: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  dateContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  dateText: {
    fontSize: 16,
    fontFamily: "PublicSans-Medium",
    color: "#333",
    marginLeft: 8,
  },
  statusBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 14,
    fontFamily: "PublicSans-Medium",
    color: "#E74C3C",
  },
  presentText: {
    color: colors.green,
    backgroundColor: "#E6F7F1",
    paddingHorizontal: 15,
    paddingVertical: 5,
    borderRadius: 20,
  },
  timeContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 5,
  },
  timeBlock: {
    flex: 1,
  },
  timeLabel: {
    fontSize: 14,
    fontFamily: "PublicSans-Regular",
    color: "#7F8C8D",
    marginBottom: 4,
  },
  timeValue: {
    fontSize: 20,
    fontFamily: "PublicSans-Bold",
    color: "#333",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    marginTop: 50,
  },
  emptyText: {
    fontSize: 16,
    color: "#7F8C8D",
    marginTop: 10,
    fontFamily: "PublicSans-Regular",
    textAlign: "center",
  },
  // Earnings tab styles
  earningsCards: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  earningsCardRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 15,
  },
  totalEarningsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    padding: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
    borderLeftWidth: 4,
    borderLeftColor: colors.green,
  },
  totalEarningsContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  totalEarningsLabel: {
    fontSize: 16,
    fontFamily: "PublicSans-Medium",
    color: "#7F8C8D",
  },
  totalEarningsValue: {
    fontSize: 26,
    fontFamily: "PublicSans-Bold",
    color: colors.green,
    marginTop: 5,
  },
  earningsItem: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    marginBottom: 15,
    padding: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  earningsDetails: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 5,
  },
  earningsBlock: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  earningsLabel: {
    fontSize: 14,
    fontFamily: "PublicSans-Regular",
    color: "#7F8C8D",
    marginRight: 5,
  },
  earningsValue: {
    fontSize: 18,
    fontFamily: "PublicSans-Bold",
    color: "#333",
  },
});

export default HistoryScreen;
