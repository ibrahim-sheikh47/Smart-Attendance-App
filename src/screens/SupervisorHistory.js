"use client"

import { useState, useEffect } from "react"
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
} from "react-native"
import { collection, query, where, getDocs, Timestamp, doc, getDoc } from "firebase/firestore"
import { getStorage, ref, getDownloadURL, listAll } from "firebase/storage"
import { auth, firestoreDb } from "../config/firebaseConfig"
import { colors } from "../constants/colors"
import { format, subMonths, getMonth } from "date-fns"
import { MaterialCommunityIcons } from "@expo/vector-icons"
import SupervisorProfileHeader from "../components/SupervisorProfileHeader"

const SupervisorHistory = () => {
  // Get current month abbreviation
  const getCurrentMonthAbbr = () => {
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    const currentMonth = new Date().getMonth() // 0-11
    return monthNames[currentMonth]
  }

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [userProfile, setUserProfile] = useState(null)
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthAbbr()) // Set to current month
  const [attendanceRecords, setAttendanceRecords] = useState([])
  const [allRecords, setAllRecords] = useState([]) // Store all records
  const [teamMembers, setTeamMembers] = useState([])
  const [currentDate, setCurrentDate] = useState(format(new Date(), "MMMM dd, yyyy"))
  const [monthPickerVisible, setMonthPickerVisible] = useState(false)
  const [profileImageUrls, setProfileImageUrls] = useState({}) // Store image URLs by UID

  // Months for the dropdown - added "All" option
  const months = ["All", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

  // Helper function to convert Firestore timestamp to Date
  const convertTimestampToDate = (timestamp) => {
    if (!timestamp) return null

    try {
      if (timestamp instanceof Timestamp) {
        return timestamp.toDate()
      } else if (timestamp.seconds) {
        return new Date(timestamp.seconds * 1000)
      } else {
        return new Date(timestamp)
      }
    } catch (error) {
      console.error("Error converting timestamp:", error)
      return null
    }
  }

  // Helper function to get month abbreviation from date
  const getMonthAbbr = (date) => {
    if (!date) return ""
    const monthIndex = getMonth(date)
    return months[monthIndex + 1] // +1 because "All" is at index 0
  }

  // Helper function to get profile image URL from Firebase Storage
  const getProfileImageUrl = async (uid) => {
    if (!uid) return null

    try {
      // Check if we already have this URL cached
      if (profileImageUrls[uid]) {
        return profileImageUrls[uid]
      }

      const storage = getStorage()

      // Try multiple possible paths for the image
      const possiblePaths = [
        `profileImages/${uid}`, // Original path
        `profileImages/${uid}.jpg`, // With jpg extension
        `profileImages/${uid}.jpeg`, // With jpeg extension
        `profileImages/${uid}.png`, // With png extension
        `profileImages/${uid}`, // Camel case folder
        `profileImages/${uid}`, // Underscore folder
        `${uid}`, // Just the UID
      ]

      // Try each path
      for (const path of possiblePaths) {
        try {
          const imageRef = ref(storage, path)
          const url = await getDownloadURL(imageRef)

          // If we get here, we found the image
          console.log(`Found profile image at path: ${path}`)

          // Cache the URL
          setProfileImageUrls((prev) => ({
            ...prev,
            [uid]: url,
          }))

          return url
        } catch (pathError) {
          // Just continue to the next path
          console.log(`Image not found at path: ${path}`)
        }
      }

      // If we get here, we couldn't find the image in any of the paths
      console.log(`Could not find profile image for ${uid} in any of the expected paths`)

      // Try to list all files in the profileimages directory to see what's there
      try {
        const listRef = ref(storage, "profileimages")
        const result = await listAll(listRef)
        console.log(
          "Files in profileimages directory:",
          result.items.map((item) => item.name),
        )
      } catch (listError) {
        console.log("Error listing files in profileimages directory:", listError)
      }

      return null
    } catch (error) {
      console.error(`Error getting profile image for ${uid}:`, error)
      return null
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  // Filter records when selectedMonth changes
  useEffect(() => {
    if (allRecords.length > 0) {
      filterRecordsByMonth()
    }
  }, [selectedMonth, allRecords])

  const filterRecordsByMonth = () => {
    if (selectedMonth === "All") {
      setAttendanceRecords(allRecords)
    } else {
      const filtered = allRecords.filter((record) => record.month === selectedMonth)
      setAttendanceRecords(filtered)
    }
  }

  const fetchData = async () => {
    try {
      setLoading(true)
      const currentUser = auth.currentUser

      if (!currentUser) {
        setError("User not authenticated")
        setLoading(false)
        return
      }

      console.log("Current user ID:", currentUser.uid)

      // Try to fetch supervisor profile from both collections
      let supervisorData = null
      let teamMemberIds = []

      // First try supervisors collection
      const supervisorRef = doc(firestoreDb, "supervisors", currentUser.uid)
      const supervisorSnap = await getDoc(supervisorRef)

      if (supervisorSnap.exists()) {
        console.log("Found supervisor in supervisors collection")
        supervisorData = supervisorSnap.data()

        // Extract team member IDs
        teamMemberIds = supervisorData.teamMembers?.map((member) => member.employeeId) || []
      } else {
        console.log("Supervisor not found in supervisors collection, checking employees collection")

        // Try employees collection
        const employeeRef = doc(firestoreDb, "employees", currentUser.uid)
        const employeeSnap = await getDoc(employeeRef)

        if (employeeSnap.exists()) {
          console.log("Found supervisor in employees collection")
          supervisorData = employeeSnap.data()

          // Check if this employee has teamMembers field
          if (supervisorData.teamMembers && Array.isArray(supervisorData.teamMembers)) {
            teamMemberIds = supervisorData.teamMembers.map((member) =>
              typeof member === "string" ? member : member.employeeId,
            )
          } else {
            console.log("No teamMembers field found in employee data")

            // Try to find employees where supervisorId matches current user
            const employeesRef = collection(firestoreDb, "employees")
            const q = query(employeesRef, where("supervisorId", "==", currentUser.uid))
            const querySnapshot = await getDocs(q)

            if (!querySnapshot.empty) {
              teamMemberIds = querySnapshot.docs.map((doc) => doc.id)
              console.log(`Found ${teamMemberIds.length} employees with this supervisor ID`)
            }
          }
        }
      }

      if (!supervisorData) {
        setError("Supervisor profile not found")
        setLoading(false)
        return
      }

      setUserProfile(supervisorData)

      // If still no team members, try one more approach
      if (teamMemberIds.length === 0) {
        console.log("No team members found, trying to find all employees")

        // Get all employees (for testing)
        const allEmployeesRef = collection(firestoreDb, "employees")
        const allEmployeesSnapshot = await getDocs(allEmployeesRef)

        if (!allEmployeesSnapshot.empty) {
          teamMemberIds = allEmployeesSnapshot.docs.map((doc) => doc.id)
          console.log(`Found ${teamMemberIds.length} total employees in the system`)
        }
      }

      console.log(`Team member IDs:`, teamMemberIds)

      if (teamMemberIds.length === 0) {
        console.log("No team members found for this supervisor")
        setTeamMembers([])
        setAttendanceRecords([])
        setAllRecords([])
        setLoading(false)
        return
      }

      // Fetch team members from the main employees collection
      const teamMemberPromises = teamMemberIds.map(async (employeeId) => {
        try {
          const employeeRef = doc(firestoreDb, "employees", employeeId)
          const employeeSnap = await getDoc(employeeRef)

          if (employeeSnap.exists()) {
            const data = employeeSnap.data()

            // Try to get profile image URL
            const profileImageUrl = await getProfileImageUrl(employeeId)

            return {
              id: employeeSnap.id,
              name: `${data.firstName || ""} ${data.lastName || ""}`.trim() || "Employee",
              empId: data.empId || `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
              profileImage: profileImageUrl,
              ...data,
            }
          }
          return null
        } catch (error) {
          console.error(`Error fetching employee ${employeeId}:`, error)
          return null
        }
      })

      const fetchedTeamMembers = await Promise.all(teamMemberPromises)
      const validTeamMembers = fetchedTeamMembers.filter((member) => member !== null)

      setTeamMembers(validTeamMembers)
      console.log(`Successfully fetched ${validTeamMembers.length} team members`)

      // Get a wider date range - include the past 12 months to ensure we find records
      const now = new Date()
      const twelveMonthsAgo = subMonths(now, 12)

      console.log(`Fetching records from ${format(twelveMonthsAgo, "yyyy-MM-dd")} to ${format(now, "yyyy-MM-dd")}`)

      // Format the current date for display
      setCurrentDate(format(new Date(), "MMMM dd, yyyy"))

      // Fetch attendance records for all employees
      if (validTeamMembers.length > 0) {
        const allAttendanceRecords = []
        const checkInsByEmployee = {}

        // We need to handle the case where there might be more than 10 team members
        // Firestore "in" queries are limited to 10 items, so we'll batch the requests
        const batchSize = 10

        for (let i = 0; i < teamMemberIds.length; i += batchSize) {
          const batchIds = teamMemberIds.slice(i, i + batchSize)
          console.log(`Processing batch ${i / batchSize + 1} with ${batchIds.length} employees`)

          // Fetch check-ins for this batch with a wider date range
          const checkInsRef = collection(firestoreDb, "CheckIns")
          const checkInsQuery = query(
            checkInsRef,
            where("employeeId", "in", batchIds),
            where("checkInTime", ">=", twelveMonthsAgo),
          )

          const checkInsSnapshot = await getDocs(checkInsQuery)
          console.log(`Found ${checkInsSnapshot.size} check-ins for this batch`)

          checkInsSnapshot.forEach((doc) => {
            const data = doc.data()
            const checkInTime = convertTimestampToDate(data.checkInTime)

            if (!checkInTime) return

            const dateKey = format(checkInTime, "yyyy-MM-dd")
            const employee = validTeamMembers.find((member) => member.id === data.employeeId)

            if (!employee) return

            const recordKey = `${data.employeeId}-${dateKey}`

            if (!checkInsByEmployee[recordKey]) {
              checkInsByEmployee[recordKey] = {
                id: doc.id,
                employeeId: data.employeeId,
                employeeName: employee.name,
                empId: employee.empId,
                profileImage: employee.profileImage,
                date: format(checkInTime, "MMMM dd, yyyy"),
                checkInTime: format(checkInTime, "HH:mm"),
                checkInTimestamp: checkInTime,
                isLate: data.isLate,
                timestamp: checkInTime,
                month: getMonthAbbr(checkInTime),
              }
            }
          })

          // Fetch check-outs for this batch with a wider date range
          const checkOutsRef = collection(firestoreDb, "CheckOuts")
          const checkOutsQuery = query(
            checkOutsRef,
            where("employeeId", "in", batchIds),
            where("checkOutTime", ">=", twelveMonthsAgo),
          )

          const checkOutsSnapshot = await getDocs(checkOutsQuery)
          console.log(`Found ${checkOutsSnapshot.size} check-outs for this batch`)

          checkOutsSnapshot.forEach((doc) => {
            const data = doc.data()
            const checkOutTime = convertTimestampToDate(data.checkOutTime)

            if (!checkOutTime) return

            const dateKey = format(checkOutTime, "yyyy-MM-dd")
            const recordKey = `${data.employeeId}-${dateKey}`

            if (checkInsByEmployee[recordKey]) {
              checkInsByEmployee[recordKey].checkOutTime = format(checkOutTime, "HH:mm")
              checkInsByEmployee[recordKey].checkOutTimestamp = checkOutTime

              // Calculate if on time based on check-in and check-out times
              const isOnTime = !checkInsByEmployee[recordKey].isLate && !data.isEarly
              checkInsByEmployee[recordKey].status = isOnTime ? "On Time" : "Late"
            }
          })
        }

        // Add all records to the array, including those with only check-ins
        Object.values(checkInsByEmployee).forEach((record) => {
          // If no check-out time, set a default
          if (!record.checkOutTime) {
            record.checkOutTime = "Not checked out"
            record.status = record.isLate ? "Late" : "On Time"
          }

          allAttendanceRecords.push(record)
        })

        // Sort by date (newest first)
        const sortedRecords = allAttendanceRecords.sort((a, b) => b.timestamp - a.timestamp)
        console.log(`Found ${sortedRecords.length} total attendance records`)

        // Log months found to help with debugging
        const monthsFound = [...new Set(sortedRecords.map((r) => r.month))].join(", ")
        console.log(`Months found: ${monthsFound}`)

        // Store all records
        setAllRecords(sortedRecords)

        // Initial filtering will happen in the useEffect
      }

      setError(null)
    } catch (err) {
      console.error("Error fetching attendance data:", err)
      setError("Failed to load attendance data: " + err.message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const onRefresh = () => {
    setRefreshing(true)
    fetchData()
  }

  const handleMonthChange = (month) => {
    setSelectedMonth(month)
    setMonthPickerVisible(false)
  }

  const renderMonthPicker = () => (
    <TouchableOpacity style={styles.filterButton} onPress={() => setMonthPickerVisible(!monthPickerVisible)}>
      <Text style={styles.filterText}>{selectedMonth}</Text>
      <MaterialCommunityIcons name="chevron-down" size={20} color="#000" />
    </TouchableOpacity>
  )

  const renderMonthPickerModal = () => {
    if (!monthPickerVisible) return null

    return (
      <View style={styles.monthPickerModal}>
        {months.map((month) => (
          <TouchableOpacity
            key={month}
            style={[styles.monthOption, selectedMonth === month && styles.selectedMonthOption]}
            onPress={() => handleMonthChange(month)}
          >
            <Text style={[styles.monthOptionText, selectedMonth === month && styles.selectedMonthOptionText]}>
              {month}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    )
  }

  const renderAttendanceItem = ({ item }) => (
    <View style={styles.attendanceItem}>
      <View style={styles.employeeInfo}>
        <Image
          source={item.profileImage ? { uri: item.profileImage } : require("../assets/image.png")}
          style={styles.employeeImage}
          defaultSource={require("../assets/image.png")}
        />
        <View style={styles.employeeDetails}>
          <Text style={styles.employeeName}>{item.employeeName}</Text>
          <Text style={styles.employeeId}>{item.empId}</Text>
        </View>
        {/* <View style={[styles.statusBadge, item.status === "Late" && styles.lateBadge]}>
          <Text style={[styles.statusText, item.status === "Late" && styles.lateStatusText]}>{item.status}</Text>
        </View> */}
      </View>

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

      <Text style={styles.dateText}>{item.date}</Text>
    </View>
  )

  const renderEmptyList = () => (
    <View style={styles.emptyContainer}>
      <MaterialCommunityIcons name="calendar-clock" size={60} color={colors.green} />
      <Text style={styles.emptyText}>No attendance records found</Text>
      <Text style={styles.emptySubText}>
        {teamMembers.length === 0
          ? "You don't have any employees assigned to you yet."
          : selectedMonth === "All"
            ? "Your employees haven't checked in or out yet."
            : `Your employees haven't checked in or out for ${selectedMonth}.`}
      </Text>

      <TouchableOpacity style={styles.retryButton} onPress={onRefresh}>
        <Text style={styles.retryButtonText}>Refresh</Text>
      </TouchableOpacity>
    </View>
  )

  const renderError = () => (
    <View style={styles.errorContainer}>
      <MaterialCommunityIcons name="alert-circle" size={40} color="#E74C3C" />
      <Text style={styles.errorText}>{error}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={onRefresh}>
        <Text style={styles.retryButtonText}>Retry</Text>
      </TouchableOpacity>
    </View>
  )

  return (
    <View style={styles.androidSafeArea}>
      <SafeAreaView style={styles.container}>
        {/* Profile Header */}
        <SupervisorProfileHeader />
        <View style={styles.divider} />

        {/* Attendance History Header */}
        <View style={styles.historyHeader}>
          <Text style={styles.historyTitle}>Attendance History</Text>
          {renderMonthPicker()}
        </View>

        {/* Month Picker Modal */}
        {renderMonthPickerModal()}

        {/* Current Date */}
        <View style={styles.dateHeaderContainer}>
          <Text style={styles.dateHeaderText}>{currentDate}</Text>
        </View>

        {/* Attendance List */}
        {loading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.green} />
            <Text style={styles.loadingText}>Loading attendance records...</Text>
          </View>
        ) : error ? (
          renderError()
        ) : (
          <FlatList
            data={attendanceRecords}
            renderItem={renderAttendanceItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[styles.listContainer, attendanceRecords.length === 0 && styles.emptyListContainer]}
            ListEmptyComponent={renderEmptyList}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.green]} />}
          />
        )}
      </SafeAreaView>
    </View>
  )
}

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
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    marginTop: 15,
    marginBottom: 10,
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
    color: "#27AE60",
  },
  monthPickerModal: {
    position: "absolute",
    top: 100,
    right: 20,
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 10,
    zIndex: 1000,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  monthOption: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 5,
  },
  selectedMonthOption: {
    backgroundColor: "#E6F7F1",
  },
  monthOptionText: {
    fontSize: 16,
    fontFamily: "PublicSans-Medium",
    color: "#333",
  },
  selectedMonthOptionText: {
    color: "#27AE60",
  },
  dateHeaderContainer: {
    alignItems: "center",
    marginBottom: 15,
  },
  dateHeaderText: {
    fontSize: 14,
    color: "#7F8C8D",
    fontFamily: "PublicSans-Regular",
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
  emptyListContainer: {
    flex: 1,
    justifyContent: "center",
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
  employeeInfo: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 15,
  },
  employeeImage: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
    backgroundColor: "#E0E0E0", // Placeholder color while loading
  },
  employeeDetails: {
    flex: 1,
  },
  employeeName: {
    fontSize: 16,
    fontFamily: "PublicSans-Medium",
    color: "#333",
  },
  employeeId: {
    fontSize: 14,
    fontFamily: "PublicSans-Regular",
    color: "#7F8C8D",
  },
  statusBadge: {
    backgroundColor: "#E6F7F1",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  lateBadge: {
    backgroundColor: "#FDEDEC",
  },
  statusText: {
    fontSize: 14,
    fontFamily: "PublicSans-Medium",
    color: "#27AE60",
  },
  lateStatusText: {
    color: "#E74C3C",
  },
  timeContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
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
  dateText: {
    fontSize: 14,
    fontFamily: "PublicSans-Regular",
    color: "#7F8C8D",
    marginTop: 12,
    textAlign: "right",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    marginTop: 50,
  },
  emptyText: {
    fontSize: 18,
    color: "#333",
    marginTop: 10,
    fontFamily: "PublicSans-Medium",
    textAlign: "center",
  },
  emptySubText: {
    fontSize: 14,
    color: "#7F8C8D",
    marginTop: 5,
    fontFamily: "PublicSans-Regular",
    textAlign: "center",
  },
})

export default SupervisorHistory
