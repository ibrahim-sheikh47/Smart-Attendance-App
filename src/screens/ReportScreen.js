import {
  SafeAreaView,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Platform,
} from "react-native";
import React, { useState, useEffect } from "react";
import ProfileHeader from "../components/ProfileHeader";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  doc,
} from "firebase/firestore";
import { auth, firestoreDb } from "../config/firebaseConfig";
import {
  format,
  addMonths,
  subMonths,
  getDaysInMonth,
  getDay,
  isWeekend,
  isSameDay,
  isSameMonth,
  isAfter,
  isBefore,
  isToday,
} from "date-fns";
import { colors } from "../constants/colors";
import { StatusBar } from "expo-status-bar";

const ReportScreen = () => {
  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const [attendanceData, setAttendanceData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState({
    workingDays: 0,
    present: 0,
    absent: 0,
    holidays: 0,
  });
  const [userJoinDate, setUserJoinDate] = useState(null);

  useEffect(() => {
    fetchUserJoinDate();
  }, []);

  useEffect(() => {
    if (userJoinDate) {
      fetchAttendanceData();
    }
  }, [selectedMonth, userJoinDate]);

  const fetchUserJoinDate = async () => {
    try {
      const currentUser = auth.currentUser;

      if (!currentUser) {
        setError("User not authenticated");
        setLoading(false);
        return;
      }

      // Get user data from Firestore to find when they were created
      const userDocRef = doc(firestoreDb, "users", currentUser.uid);
      const userDoc = await getDoc(userDocRef);

      if (userDoc.exists()) {
        const userData = userDoc.data();
        let createdAt;

        // Try to find a creation date field
        if (userData.createdAt) {
          if (userData.createdAt.toDate) {
            createdAt = userData.createdAt.toDate();
          } else if (userData.createdAt.seconds) {
            createdAt = new Date(userData.createdAt.seconds * 1000);
          } else {
            createdAt = new Date(userData.createdAt);
          }
        } else if (userData.joinDate) {
          // Fallback to joinDate if available
          if (userData.joinDate.toDate) {
            createdAt = userData.joinDate.toDate();
          } else if (userData.joinDate.seconds) {
            createdAt = new Date(userData.joinDate.seconds * 1000);
          } else {
            createdAt = new Date(userData.joinDate);
          }
        } else {
          // Last resort: use the Firebase auth user creation time
          createdAt = new Date(currentUser.metadata.creationTime);
        }

        console.log("User join date:", createdAt);
        setUserJoinDate(createdAt);
      } else {
        // If user document doesn't exist, fall back to Firebase auth creation time
        const createdAt = new Date(currentUser.metadata.creationTime);
        console.log("Fallback user join date:", createdAt);
        setUserJoinDate(createdAt);
      }
    } catch (error) {
      console.error("Error fetching user join date:", error);
      // Fallback to Firebase auth creation time if there's an error
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.metadata.creationTime) {
        const createdAt = new Date(currentUser.metadata.creationTime);
        console.log("Error fallback user join date:", createdAt);
        setUserJoinDate(createdAt);
      } else {
        setError("Could not determine user join date");
        setLoading(false);
      }
    }
  };

  const fetchAttendanceData = async () => {
    try {
      setLoading(true);
      const currentUser = auth.currentUser;

      if (!currentUser) {
        setError("User not authenticated");
        setLoading(false);
        return;
      }

      // Simplified query - just get all check-ins for this user
      const checkInsRef = collection(firestoreDb, "CheckIns");
      const q = query(checkInsRef, where("employeeId", "==", currentUser.uid));

      const querySnapshot = await getDocs(q);

      // Process check-ins
      const checkInDates = [];
      querySnapshot.forEach((doc) => {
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

          // Only add dates from the selected month
          if (isSameMonth(checkInTime, selectedMonth)) {
            checkInDates.push(checkInTime);
          }
        }
      });

      console.log(`Found ${checkInDates.length} check-ins for selected month`);

      // Generate calendar data
      const year = selectedMonth.getFullYear();
      const month = selectedMonth.getMonth();
      const daysInMonth = getDaysInMonth(selectedMonth);
      const calendarData = [];
      let workingDays = 0;
      let presentDays = 0;
      let absentDays = 0;
      let holidayDays = 0;

      // Get current date for limiting future dates
      const today = new Date();

      for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month, day);
        const dayOfWeek = getDay(date);
        const isHoliday = isWeekend(date);

        // Skip dates before user joined
        const isBeforeJoinDate =
          isBefore(date, userJoinDate) && !isSameDay(date, userJoinDate);

        // Skip future dates (after today)
        const isFutureDate = isAfter(date, today) && !isToday(date);

        // Check if user checked in on this day
        const isPresent = checkInDates.some((checkInDate) =>
          isSameDay(checkInDate, date)
        );

        // Determine status based on various conditions
        let status;

        if (isBeforeJoinDate) {
          // Before user joined - not applicable
          status = "notApplicable";
        } else if (isFutureDate) {
          // Future date - not applicable
          status = "notApplicable";
        } else if (isHoliday) {
          status = "holiday";
          holidayDays++;
        } else if (isPresent) {
          status = "present";
          presentDays++;
          workingDays++;
        } else {
          status = "absent";
          absentDays++;
          workingDays++;
        }

        calendarData.push({
          date,
          day,
          dayOfWeek,
          status,
          isBeforeJoinDate,
          isFutureDate,
        });
      }

      // Update state
      setAttendanceData(calendarData);
      setSummary({
        workingDays,
        present: presentDays,
        absent: absentDays,
        holidays: holidayDays,
      });

      setError(null);
    } catch (error) {
      console.error("Error fetching attendance data:", error);
      setError(`Failed to load attendance data: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const getDayName = (dayOfWeek) => {
    const days = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ];
    return days[dayOfWeek];
  };

  const getStatusStyle = (status) => {
    switch (status) {
      case "present":
        return styles.presentDay;
      case "absent":
        return styles.absentDay;
      case "holiday":
        return styles.holidayDay;
      case "notApplicable":
        return styles.notApplicableDay;
      default:
        return {};
    }
  };

  const handlePreviousMonth = () => {
    setSelectedMonth((prevMonth) => subMonths(prevMonth, 1));
  };

  const handleNextMonth = () => {
    setSelectedMonth((prevMonth) => addMonths(prevMonth, 1));
  };

  const renderCalendarGrid = () => {
    // Create rows with appropriate number of days per row
    const rows = [];
    let currentRow = [];

    // Add empty cells for days before the 1st of the month
    const firstDayOfMonth = new Date(
      selectedMonth.getFullYear(),
      selectedMonth.getMonth(),
      1
    );
    const firstDayOfWeek = firstDayOfMonth.getDay(); // 0 = Sunday, 1 = Monday, etc.

    for (let i = 0; i < firstDayOfWeek; i++) {
      currentRow.push(null);
    }

    // Add days of the month
    attendanceData.forEach((day) => {
      currentRow.push(day);

      if (currentRow.length === 7) {
        rows.push([...currentRow]);
        currentRow = [];
      }
    });

    // Add remaining empty cells for the last row
    if (currentRow.length > 0) {
      while (currentRow.length < 7) {
        currentRow.push(null);
      }
      rows.push([...currentRow]);
    }

    return rows.map((row, rowIndex) => (
      <View key={`row-${rowIndex}`} style={styles.calendarRow}>
        {row.map((day, colIndex) =>
          day ? (
            <View
              key={`day-${day.day}`}
              style={[styles.calendarDay, getStatusStyle(day.status)]}
            >
              <Text
                style={[
                  styles.dayNumber,
                  day.status === "notApplicable" && styles.notApplicableText,
                ]}
              >
                {day.day}
              </Text>
              <Text
                style={[
                  styles.dayName,
                  day.status === "notApplicable" && styles.notApplicableText,
                ]}
              >
                {getDayName(day.dayOfWeek).substring(0, 3)}
              </Text>
            </View>
          ) : (
            <View
              key={`empty-${rowIndex}-${colIndex}`}
              style={styles.emptyDay}
            />
          )
        )}
      </View>
    ));
  };

  return (
    <View style={styles.androidSafeArea}>
      <SafeAreaView style={styles.container}>
        {/* Profile Header */}
        <ProfileHeader />
        <View style={styles.divider} />

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.header}>
            <Text style={styles.title}>Attendance Report</Text>
            <View style={styles.monthSelector}>
              <TouchableOpacity onPress={handlePreviousMonth}>
                <MaterialCommunityIcons
                  name="chevron-left"
                  size={24}
                  color="#333"
                />
              </TouchableOpacity>
              <Text style={styles.monthText}>
                {format(selectedMonth, "MMM yyyy")}
              </Text>
              <TouchableOpacity onPress={handleNextMonth}>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={24}
                  color="#333"
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Summary Cards */}
          <View style={styles.summaryContainer}>
            <View style={styles.summaryCard}>
              <View style={styles.summaryIconContainer}>
                <Text style={styles.summaryLabel}>Presents</Text>
                <MaterialCommunityIcons
                  name="check-circle"
                  size={20}
                  color={colors.green}
                />
              </View>
              <Text style={[styles.summaryValue, { color: colors.green }]}>
                {summary.present}
              </Text>
            </View>

            <View style={styles.summaryCard}>
              <View style={styles.summaryIconContainer}>
                <Text style={styles.summaryLabel}>Absents</Text>
                <MaterialCommunityIcons
                  name="close-circle"
                  size={20}
                  color="#E74C3C"
                />
              </View>
              <Text style={[styles.summaryValue, { color: "#E74C3C" }]}>
                {summary.absent.toString().padStart(2, "0")}
              </Text>
            </View>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.green} />
              <Text style={styles.loadingText}>Loading attendance data...</Text>
            </View>
          ) : error ? (
            <View style={styles.errorContainer}>
              <MaterialCommunityIcons
                name="alert-circle"
                size={40}
                color="#E74C3C"
              />
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={fetchAttendanceData}
              >
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View
              style={[
                styles.calendarContainer,
                { marginTop: 0, paddingTop: 10 },
              ]}
            >
              {renderCalendarGrid()}
            </View>
          )}

          {/* Legend */}
          <View style={styles.legendContainer}>
            <View style={styles.legendItem}>
              <View
                style={[styles.legendDot, { backgroundColor: colors.green }]}
              />
              <Text style={styles.legendText}>Present</Text>
            </View>
            <View style={styles.legendItem}>
              <View
                style={[styles.legendDot, { backgroundColor: "#E74C3C" }]}
              />
              <Text style={styles.legendText}>Absent</Text>
            </View>
            <View style={styles.legendItem}>
              <View
                style={[styles.legendDot, { backgroundColor: "#CCCCCC" }]}
              />
              <Text style={styles.legendText}>Holiday</Text>
            </View>
            <View style={styles.legendItem}>
              <View
                style={[styles.legendDot, { backgroundColor: "#F0F0F0" }]}
              />
              <Text style={styles.legendText}>N/A</Text>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

export default ReportScreen;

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
  divider: {
    height: 1,
    backgroundColor: "#F2F2F2",
  },
  scrollContent: {
    padding: 12,
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: "bold",
    fontFamily: "PublicSans-Bold",
    color: "#333",
  },
  monthSelector: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  monthText: {
    fontSize: 16,
    fontWeight: "bold",
    marginHorizontal: 5,
    fontFamily: "PublicSans-Bold",
    color: "#333",
  },
  summaryContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
    gap: 10,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  summaryIconContainer: {
    marginBottom: 5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  summaryLabel: {
    fontSize: 14,
    color: "#7F8C8D",
    fontFamily: "PublicSans-Regular",
  },
  summaryValue: {
    fontSize: 24,
    fontWeight: "bold",
    fontFamily: "PublicSans-Bold",
    marginTop: 5,
  },
  calendarContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    padding: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
    marginBottom: 10,
  },
  weekdayHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
    paddingHorizontal: 5,
  },
  weekdayText: {
    width: 40,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "bold",
    color: "#7F8C8D",
    fontFamily: "PublicSans-Medium",
  },
  calendarRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  calendarDay: {
    width: 40,
    height: 50,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E0E0E0",
    marginHorizontal: 2,
  },
  emptyDay: {
    width: 40,
    height: 50,
    marginHorizontal: 2,
  },
  presentDay: {
    borderColor: colors.green,
    borderWidth: 2,
  },
  absentDay: {
    borderColor: "#E74C3C",
    borderWidth: 2,
  },
  holidayDay: {
    backgroundColor: "#F8F9F9",
    borderColor: "#E0E0E0",
  },
  notApplicableDay: {
    backgroundColor: "#F0F0F0",
    borderColor: "#E0E0E0",
  },
  notApplicableText: {
    color: "#AAAAAA",
  },
  dayNumber: {
    fontSize: 14,
    fontWeight: "bold",
    fontFamily: "PublicSans-Bold",
    color: "#333",
  },
  dayName: {
    fontSize: 10,
    color: "#7F8C8D",
    fontFamily: "PublicSans-Regular",
  },
  loadingContainer: {
    padding: 40,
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
    padding: 40,
    justifyContent: "center",
    alignItems: "center",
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
  legendContainer: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 20,
    flexWrap: "wrap",
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 10,
    marginBottom: 5,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 5,
  },
  legendText: {
    fontSize: 14,
    color: "#7F8C8D",
    fontFamily: "PublicSans-Regular",
  },
});
