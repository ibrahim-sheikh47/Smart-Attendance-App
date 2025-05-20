"use client";

import { useState, useRef, useEffect } from "react";
import {
  StyleSheet,
  Text,
  View,
  Alert,
  ActivityIndicator,
  TouchableOpacity,
  AppState,
  SafeAreaView,
  Linking,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { auth, firestoreDb } from "../config/firebaseConfig";
import {
  collection,
  addDoc,
  serverTimestamp,
  query,
  where,
  getDocs,
  collectionGroup,
  getDoc,
  doc,
} from "firebase/firestore";
import { colors } from "../constants/colors";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";

const QRCodeScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const attendanceType = route.params?.attendanceType || "check-in";
  const isSupervisor = route.params?.isSupervisor || false;

  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [loading, setLoading] = useState(false);
  const [scanMessage, setScanMessage] = useState("");
  const [facing, setFacing] = useState("back");
  const [indexError, setIndexError] = useState(null);
  const [employeeInfo, setEmployeeInfo] = useState(null);
  const [supervisorData, setSupervisorData] = useState(null);

  // Use refs to track processing state across renders
  const isProcessingRef = useRef(false);
  const lastScannedQR = useRef(null);
  const lastScannedTime = useRef(0);
  const appState = useRef(AppState.currentState);

  // Fetch supervisor data if the user is a supervisor
  useEffect(() => {
    const fetchSupervisorData = async () => {
      if (!isSupervisor) return;

      try {
        const currentUser = auth.currentUser;
        if (!currentUser) return;

        const supervisorRef = doc(firestoreDb, "supervisors", currentUser.uid);
        const supervisorSnap = await getDoc(supervisorRef);

        if (supervisorSnap.exists()) {
          setSupervisorData(supervisorSnap.data());
        }
      } catch (error) {
        console.error("Error fetching supervisor data:", error);
      }
    };

    fetchSupervisorData();
  }, [isSupervisor]);

  // Monitor app state to reset processing state when app comes to foreground
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      if (
        appState.current.match(/inactive|background/) &&
        nextAppState === "active"
      ) {
        // App has come to the foreground, reset processing state
        isProcessingRef.current = false;
        setScanned(false);
        setScanMessage("");
        setIndexError(null);
        setEmployeeInfo(null);
      }
      appState.current = nextAppState;
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Function to find the employee in admin subcollections
  const findEmployeeData = async (uid) => {
    try {
      // First try to use collectionGroup to query across all admin subcollections
      // This is the preferred approach - checking for employees in the new structure
      try {
        const employeesQuery = query(
          collectionGroup(firestoreDb, "employees"),
          where("uid", "==", uid)
        );
        const employeeSnapshot = await getDocs(employeesQuery);

        if (!employeeSnapshot.empty) {
          // Get the first matching employee document
          const employeeDoc = employeeSnapshot.docs[0];
          const employeeData = employeeDoc.data();

          // Get the admin ID from the reference path
          const pathSegments = employeeDoc.ref.path.split("/");
          const adminId = pathSegments[1]; // Format is "admins/{adminId}/employees/{employeeId}"

          console.log("Found employee in admin subcollection:", adminId);
          return {
            ...employeeData,
            id: employeeDoc.id,
            adminId: adminId,
          };
        }
      } catch (error) {
        console.error("Error with collection group query:", error);

        // Check if it's an index error and extract the URL
        if (error.message && error.message.includes("index")) {
          const indexUrl = error.message.match(
            /https:\/\/console\.firebase\.google\.com[^\s]+/
          );
          if (indexUrl) {
            setIndexError(indexUrl[0]);
          }
        }

        // Continue to the manual approach
      }

      // If collection group query fails, try a manual approach
      // Query each admin document and check their employees subcollection
      console.log("Trying manual approach to find employee");
      const adminsRef = collection(firestoreDb, "admins");
      const adminsSnapshot = await getDocs(adminsRef);

      for (const adminDoc of adminsSnapshot.docs) {
        const adminId = adminDoc.id;
        const employeesRef = collection(
          firestoreDb,
          "admins",
          adminId,
          "employees"
        );
        const employeesQuery = query(employeesRef, where("uid", "==", uid));

        try {
          const employeesSnapshot = await getDocs(employeesQuery);

          if (!employeesSnapshot.empty) {
            const employeeDoc = employeesSnapshot.docs[0];
            console.log(
              "Found employee using manual approach under admin:",
              adminId
            );
            return {
              ...employeeDoc.data(),
              id: employeeDoc.id,
              adminId: adminId,
            };
          }
        } catch (error) {
          console.log(`Error checking admin ${adminId} employees:`, error);
          // Continue checking other admins
        }
      }

      // Only check the legacy employees collection as a last resort
      // We should avoid finding employees here if possible
      try {
        const employeeDoc = await getDoc(doc(firestoreDb, "employees", uid));
        if (employeeDoc.exists()) {
          console.log("WARNING: Found employee in legacy employees collection");
          Alert.alert(
            "Legacy Employee Record",
            "Your employee record is using an outdated format. Please contact your administrator to update your profile."
          );

          // Try to determine if this employee has any admin association
          // This is a best-effort approach to find the correct adminId
          const checkInsRef = collection(firestoreDb, "CheckIns");
          const recentCheckIns = await getDocs(
            query(checkInsRef, where("employeeId", "==", uid))
          );

          // Look for a recent check-in with a valid adminId
          let foundAdminId = null;
          for (const checkInDoc of recentCheckIns.docs) {
            const checkInData = checkInDoc.data();
            if (checkInData.adminId && checkInData.adminId !== "legacy") {
              foundAdminId = checkInData.adminId;
              break;
            }
          }

          return {
            ...employeeDoc.data(),
            id: employeeDoc.id,
            // Use any found adminId or ask the user which admin they belong to
            adminId: foundAdminId || "unknown_admin",
          };
        }
      } catch (error) {
        console.log("Error checking legacy employees collection:", error);
      }

      console.log("No employee found with uid:", uid);
      return null;
    } catch (error) {
      console.error("Error finding employee data:", error);
      return null;
    }
  };

  // Find employee by direct employeeId (from QR code)
  const findEmployeeByDirectId = async (employeeId, adminId) => {
    try {
      console.log(
        `Looking for employee with ID: ${employeeId} under admin: ${adminId}`
      );

      // First, try with the provided adminId (most direct path)
      if (adminId) {
        const employeeDocRef = doc(firestoreDb, "employees", employeeId);
        const employeeDoc = await getDoc(employeeDocRef);

        if (employeeDoc.exists()) {
          console.log("Found employee under specified admin");
          return {
            ...employeeDoc.data(),
            id: employeeDoc.id,
            adminId: adminId,
          };
        }
      }

      // If not found or no adminId provided, search across all admins
      console.log("Admin ID search failed, searching across all admins");
      const adminsRef = collection(firestoreDb, "admins");
      const adminsSnapshot = await getDocs(adminsRef);

      for (const adminDoc of adminsSnapshot.docs) {
        const currentAdminId = adminDoc.id;
        const employeeDocRef = doc(
          firestoreDb,
          "admins",
          currentAdminId,
          "employees",
          employeeId
        );

        try {
          const employeeDoc = await getDoc(employeeDocRef);
          if (employeeDoc.exists()) {
            console.log(`Found employee under admin: ${currentAdminId}`);
            return {
              ...employeeDoc.data(),
              id: employeeDoc.id,
              adminId: currentAdminId,
            };
          }
        } catch (error) {
          console.log(
            `Error checking for employee under admin ${currentAdminId}:`,
            error
          );
        }
      }

      // As a last resort, check the legacy collection
      try {
        const legacyEmployeeRef = doc(firestoreDb, "employees", employeeId);
        const legacyDoc = await getDoc(legacyEmployeeRef);

        if (legacyDoc.exists()) {
          console.log("Found employee in legacy collection");
          return {
            ...legacyDoc.data(),
            id: legacyDoc.id,
            adminId: "legacy",
          };
        }
      } catch (error) {
        console.log("Error checking legacy collection:", error);
      }

      console.log("Employee not found in any collection");
      return null;
    } catch (error) {
      console.error("Error finding employee by direct ID:", error);
      return null;
    }
  };

  const handleBarcodeScanned = async ({ type, data }) => {
    // Reset any previous index errors
    setIndexError(null);
    setEmployeeInfo(null);

    // Implement multiple levels of duplicate prevention
    // 1. Check if we're already processing a scan
    if (isProcessingRef.current) {
      console.log("Already processing a scan, ignoring this one");
      return;
    }

    // 2. Check if this is a duplicate scan (same QR code scanned within 10 seconds)
    const now = Date.now();
    if (
      lastScannedQR.current === data &&
      now - lastScannedTime.current < 10000
    ) {
      console.log("Duplicate scan detected, ignoring");
      return;
    }

    // 3. Set processing flags immediately
    isProcessingRef.current = true;
    setScanned(true);
    setLoading(true);

    // 4. Update last scanned data
    lastScannedQR.current = data;
    lastScannedTime.current = now;

    // Log scan attempt with timestamp for debugging
    console.log(`QR Code scan attempt at ${new Date().toISOString()}:`, data);

    try {
      setScanMessage(
        `Processing ${
          attendanceType === "check-in" ? "check-in" : "check-out"
        }...`
      );

      // Parse QR code data
      let qrData;
      try {
        qrData = JSON.parse(data);
      } catch (error) {
        console.error("Error parsing QR data:", error);
        Alert.alert(
          "Invalid QR Code",
          "This QR code is not valid for attendance."
        );
        resetScanState();
        return;
      }

      // UPDATED: Handle employee QR codes - these should have type "attendance" from AddNewStaff.jsx
      if (qrData.type !== "attendance") {
        console.log("Invalid QR data type:", qrData.type);
        Alert.alert(
          "Invalid QR Code",
          "This QR code is not valid for attendance."
        );
        resetScanState();
        return;
      }

      // UPDATED: Validate employee QR code format
      if (!qrData.employeeId || !qrData.adminId) {
        console.log("Missing required employee data in QR code:", qrData);
        Alert.alert(
          "Invalid Employee QR Code",
          "This QR code is missing required employee information."
        );
        resetScanState();
        return;
      }

      // Check if QR code is expired
      if (qrData.expiry) {
        const expiryTime = new Date(qrData.expiry).getTime();
        const currentTime = new Date().getTime();
        if (currentTime > expiryTime) {
          Alert.alert(
            "Expired QR Code",
            "This employee QR code has expired. Please ask for a new one."
          );
          resetScanState();
          return;
        }
      }

      // Get current user (admin or supervisor who is scanning)
      const currentUser = auth.currentUser;
      if (!currentUser) {
        Alert.alert(
          "Authentication Error",
          "You must be logged in to scan attendance QR codes."
        );
        resetScanState();
        return;
      }

      // UPDATED: Get employee data directly from the QR code info
      const employeeData = await findEmployeeByDirectId(
        qrData.employeeId,
        qrData.adminId
      );

      if (!employeeData) {
        Alert.alert(
          "Employee Not Found",
          "Could not find the employee associated with this QR code. The employee may have been deleted or moved."
        );
        resetScanState();
        return;
      }

      // Set employee info for display
      setEmployeeInfo({
        name:
          qrData.employeeName ||
          `${employeeData.firstName || ""} ${employeeData.lastName || ""}`,
        id: qrData.employeeId,
      });

      // If supervisor is scanning, check if the employee is in their team
      if (isSupervisor) {
        // Check if supervisor is trying to mark their own attendance
        if (qrData.employeeId === currentUser.uid) {
          Alert.alert(
            "Cannot Mark Own Attendance",
            "As a supervisor, you can only mark attendance for your team members, not for yourself.",
            [{ text: "OK", onPress: resetScanState }]
          );
          return;
        }

        // Check if the employee is in the supervisor's team
        if (supervisorData) {
          const teamMembers = supervisorData.teamMembers || [];
          const isTeamMember = teamMembers.some(
            (member) => member.employeeId === qrData.employeeId
          );

          if (!isTeamMember) {
            Alert.alert(
              "Not Your Team Member",
              "This employee is not in your team. You can only mark attendance for your team members.",
              [{ text: "OK", onPress: resetScanState }]
            );
            return;
          }
        }
      } else {
        // Regular employee can only mark their own attendance
        if (qrData.employeeId !== currentUser.uid) {
          Alert.alert(
            "Wrong QR Code",
            "You can only mark your own attendance. Please scan your own QR code.",
            [{ text: "OK", onPress: resetScanState }]
          );
          return;
        }
      }

      // UPDATED: Process attendance for the employee in the QR code
      if (attendanceType === "check-in") {
        // Check if already checked in today
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        try {
          const checkInsRef = collection(firestoreDb, "CheckIns");
          // Query to find check-ins for this specific employee today
          const checkInsSnapshot = await getDocs(
            query(checkInsRef, where("employeeId", "==", qrData.employeeId))
          );

          // Filter results manually to check for today's check-ins
          const todayCheckIns = checkInsSnapshot.docs.filter((doc) => {
            const data = doc.data();
            if (!data.checkInTime) return false;

            let checkInTime;
            if (data.checkInTime.toDate) {
              checkInTime = data.checkInTime.toDate();
            } else if (data.checkInTime.seconds) {
              checkInTime = new Date(data.checkInTime.seconds * 1000);
            } else {
              checkInTime = new Date(data.checkInTime);
            }

            return checkInTime >= today && checkInTime < tomorrow;
          });

          if (todayCheckIns.length > 0) {
            Alert.alert(
              "Already Checked In",
              `${employeeData.firstName} ${employeeData.lastName} has already checked in today.`
            );
            setScanMessage("Employee already checked in today");
            resetScanState();
            return;
          }
        } catch (error) {
          console.error("Error checking for existing check-ins:", error);
          // Continue with check-in even if there's an error checking for duplicates
        }

        // Record check-in in Firestore
        const checkInData = {
          employeeId: qrData.employeeId,
          employeeName:
            qrData.employeeName ||
            `${employeeData.firstName} ${employeeData.lastName}`,
          department: employeeData.department || "Not specified",
          designation: employeeData.designation || "Not specified",
          checkInTime: serverTimestamp(),
          verificationCode: qrData.verificationCode || "none",
          status: "present",
          deviceTimestamp: new Date().toISOString(),
          isLate: new Date().getHours() >= 9, // Assuming 9 AM is the start time
          lateMinutes:
            new Date().getHours() >= 9
              ? (new Date().getHours() - 9) * 60 + new Date().getMinutes()
              : 0,
          earlyMinutes:
            new Date().getHours() < 9
              ? (9 - new Date().getHours() - 1) * 60 +
                (60 - new Date().getMinutes())
              : 0,
          adminId: employeeData.adminId, // Store the admin ID
          scannedBy: currentUser.uid, // Record who scanned this QR code
          scannedByName: currentUser.displayName || currentUser.email,
          isSupervisorScan: isSupervisor, // Flag if a supervisor scanned this
          supervisorId: isSupervisor ? currentUser.uid : null,
          sessionId: `${qrData.employeeId}-${
            new Date().toISOString().split("T")[0]
          }`,
        };

        await addDoc(collection(firestoreDb, "CheckIns"), checkInData);
        console.log(
          "Successfully added check-in record for employee",
          qrData.employeeId
        );

        // Success message
        setScanMessage("Check-in successful!");

        // Navigate based on user role
        if (isSupervisor) {
          Alert.alert(
            "Success",
            `Check-in recorded for ${employeeData.firstName} ${employeeData.lastName}`,
            [
              {
                text: "OK",
                onPress: () =>
                  navigation.navigate("SupervisorTabNavigator", {
                    screen: "Home",
                    refresh: true,
                  }),
              },
            ]
          );
        } else {
          Alert.alert(
            "Success",
            `Check-in recorded for ${employeeData.firstName} ${employeeData.lastName}`,
            [{ text: "OK", onPress: () => navigation.navigate("Home") }]
          );
        }
      } else {
        // Check-out logic
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        try {
          // Check if already checked out today
          const checkOutsRef = collection(firestoreDb, "CheckOuts");
          const checkOutsSnapshot = await getDocs(
            query(checkOutsRef, where("employeeId", "==", qrData.employeeId))
          );

          // Filter results manually to check for today's check-outs
          const todayCheckOuts = checkOutsSnapshot.docs.filter((doc) => {
            const data = doc.data();
            if (!data.checkOutTime) return false;

            let checkOutTime;
            if (data.checkOutTime.toDate) {
              checkOutTime = data.checkOutTime.toDate();
            } else if (data.checkOutTime.seconds) {
              checkOutTime = new Date(data.checkOutTime.seconds * 1000);
            } else {
              checkOutTime = new Date(data.checkOutTime);
            }

            return checkOutTime >= today && checkOutTime < tomorrow;
          });

          if (todayCheckOuts.length > 0) {
            Alert.alert(
              "Already Checked Out",
              `${employeeData.firstName} ${employeeData.lastName} has already checked out today.`
            );
            setScanMessage("Employee already checked out today");
            resetScanState();
            return;
          }

          // Check if user has checked in today
          const checkInsRef = collection(firestoreDb, "CheckIns");
          const checkInsSnapshot = await getDocs(
            query(checkInsRef, where("employeeId", "==", qrData.employeeId))
          );

          // Filter results manually to check for today's check-ins
          const todayCheckIns = checkInsSnapshot.docs.filter((doc) => {
            const data = doc.data();
            if (!data.checkInTime) return false;

            let checkInTime;
            if (data.checkInTime.toDate) {
              checkInTime = data.checkInTime.toDate();
            } else if (data.checkInTime.seconds) {
              checkInTime = new Date(data.checkInTime.seconds * 1000);
            } else {
              checkInTime = new Date(data.checkInTime);
            }

            return checkInTime >= today && checkInTime < tomorrow;
          });

          if (todayCheckIns.length === 0) {
            Alert.alert(
              "No Check-in Found",
              `${employeeData.firstName} ${employeeData.lastName} needs to check in before checking out.`
            );
            setScanMessage("No check-in found for today");
            resetScanState();
            return;
          }

          // Get the session ID from the check-in record
          const sessionId =
            todayCheckIns[0].data().sessionId ||
            `${qrData.employeeId}-${new Date().toISOString().split("T")[0]}`;

          // Record check-out in Firestore
          const checkOutData = {
            employeeId: qrData.employeeId,
            employeeName:
              qrData.employeeName ||
              `${employeeData.firstName} ${employeeData.lastName}`,
            department: employeeData.department || "Not specified",
            designation: employeeData.designation || "Not specified",
            checkOutTime: serverTimestamp(),
            verificationCode: qrData.verificationCode || "none",
            deviceTimestamp: new Date().toISOString(),
            isEarly: new Date().getHours() < 17, // Assuming 5 PM is the end time
            earlyMinutes:
              new Date().getHours() < 17
                ? (17 - new Date().getHours() - 1) * 60 +
                  (60 - new Date().getMinutes())
                : 0,
            lateMinutes:
              new Date().getHours() >= 17
                ? (new Date().getHours() - 17) * 60 + new Date().getMinutes()
                : 0,
            adminId: employeeData.adminId, // Store the admin ID
            scannedBy: currentUser.uid, // Record who scanned this QR code
            scannedByName: currentUser.displayName || currentUser.email,
            isSupervisorScan: isSupervisor, // Flag if a supervisor scanned this
            supervisorId: isSupervisor ? currentUser.uid : null,
            sessionId: sessionId, // Use the same session ID as the check-in
          };

          await addDoc(collection(firestoreDb, "CheckOuts"), checkOutData);
          console.log(
            "Successfully added check-out record for employee",
            qrData.employeeId
          );

          // Success message
          setScanMessage("Check-out successful!");

          // Navigate based on user role
          if (isSupervisor) {
            Alert.alert(
              "Success",
              `Check-out recorded for ${employeeData.firstName} ${employeeData.lastName}`,
              [
                {
                  text: "OK",
                  onPress: () =>
                    navigation.navigate("SupervisorTabNavigator", {
                      screen: "Home",
                      refresh: true,
                    }),
                },
              ]
            );
          } else {
            Alert.alert(
              "Success",
              `Check-out recorded for ${employeeData.firstName} ${employeeData.lastName}`,
              [{ text: "OK", onPress: () => navigation.navigate("Home") }]
            );
          }
        } catch (error) {
          console.error(`Error marking ${attendanceType}:`, error);

          // Check if it's a missing index error
          if (error.message && error.message.includes("requires an index")) {
            const indexUrl = error.message.match(
              /https:\/\/console\.firebase\.google\.com[^\s]+/
            );

            if (indexUrl) {
              Alert.alert(
                "Database Setup Required",
                "Your database needs additional setup. Please contact your administrator with this information.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Open Setup Link",
                    onPress: () => Linking.openURL(indexUrl[0]),
                  },
                ]
              );
            } else {
              Alert.alert(
                "Error",
                `Failed to mark ${attendanceType}. Database index required.`
              );
            }
          } else {
            Alert.alert(
              "Error",
              `Failed to mark ${attendanceType}. Please try again.`
            );
          }

          resetScanState();
        }
      }
    } catch (error) {
      console.error(`Error marking ${attendanceType}:`, error);
      Alert.alert(
        "Error",
        `Failed to mark ${attendanceType}. Please try again.`
      );
      resetScanState();
    } finally {
      setLoading(false);
    }
  };

  const resetScanState = () => {
    setLoading(false);
    // Use setTimeout to prevent immediate re-scanning
    setTimeout(() => {
      isProcessingRef.current = false;
      setScanned(false);
    }, 3000);
  };

  const resetScanner = () => {
    setScanned(false);
    isProcessingRef.current = false;
    setScanMessage("");
    setIndexError(null);
    setEmployeeInfo(null);
  };

  const toggleCameraFacing = () => {
    setFacing((prev) => (prev === "back" ? "front" : "back"));
  };

  if (!permission) {
    return (
      <View style={styles.container}>
        <Text style={styles.permissionText}>
          Requesting camera permission...
        </Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <Text style={styles.permissionText}>No access to camera</Text>
        <Text style={styles.permissionSubText}>
          Please enable camera permissions in your device settings.
        </Text>
        <TouchableOpacity
          style={styles.permissionButton}
          onPress={requestPermission}
        >
          <Text style={styles.permissionButtonText}>Request Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <MaterialCommunityIcons name="arrow-left" size={24} color="white" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isSupervisor ? "Team Member " : ""}
          {attendanceType === "check-in" ? "Check-in" : "Check-out"}
        </Text>
        <View style={styles.placeholder} />
      </SafeAreaView>

      {indexError && (
        <View style={styles.indexErrorContainer}>
          <Text style={styles.indexErrorText}>
            Database index required for employee lookup
          </Text>
          <TouchableOpacity
            style={styles.indexErrorButton}
            onPress={() => Linking.openURL(indexError)}
          >
            <Text style={styles.indexErrorButtonText}>Open Setup Link</Text>
          </TouchableOpacity>
        </View>
      )}

      <CameraView
        style={styles.camera}
        facing={facing}
        onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
        barcodeScannerSettings={{
          barcodeTypes: ["qr"],
        }}
      >
        <View style={styles.overlay}>
          <View style={styles.unfilled} />
          <View style={styles.rowContainer}>
            <View style={styles.unfilled} />
            <View style={styles.scanArea}>
              <View
                style={[
                  styles.cornerTL,
                  attendanceType === "check-out" && styles.redCorner,
                ]}
              />
              <View
                style={[
                  styles.cornerTR,
                  attendanceType === "check-out" && styles.redCorner,
                ]}
              />
              <View
                style={[
                  styles.cornerBL,
                  attendanceType === "check-out" && styles.redCorner,
                ]}
              />
              <View
                style={[
                  styles.cornerBR,
                  attendanceType === "check-out" && styles.redCorner,
                ]}
              />
            </View>
            <View style={styles.unfilled} />
          </View>
          <View style={styles.unfilled} />
        </View>
      </CameraView>

      <View style={styles.infoContainer}>
        {isSupervisor && (
          <View style={styles.teamModeIndicator}>
            <MaterialCommunityIcons
              name="account-group"
              size={20}
              color={colors.green}
            />
            <Text style={styles.teamModeText}>Team Member Mode</Text>
          </View>
        )}

        {employeeInfo ? (
          <Text style={styles.employeeInfoText}>
            Employee: {employeeInfo.name}{" "}
            {employeeInfo.id ? `(ID: ${employeeInfo.id})` : ""}
          </Text>
        ) : (
          <Text style={styles.infoText}>
            {scanMessage ||
              `Scan ${isSupervisor ? "team member" : "your"} QR code to mark ${
                attendanceType === "check-in" ? "check-in" : "check-out"
              }`}
          </Text>
        )}

        {loading && (
          <ActivityIndicator
            size="large"
            color={attendanceType === "check-in" ? colors.green : "#E74C3C"}
            style={styles.loader}
          />
        )}

        {scanned && !loading && (
          <TouchableOpacity
            style={[
              styles.scanAgainButton,
              attendanceType === "check-out" && styles.redButton,
            ]}
            onPress={resetScanner}
          >
            <Text style={styles.scanAgainButtonText}>Tap to Scan Again</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.buttonContainer}>
        <TouchableOpacity style={styles.button} onPress={toggleCameraFacing}>
          <Text style={styles.buttonText}>Flip Camera</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "rgba(0,0,0,0.7)",
    zIndex: 10,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "white",
    fontFamily: "PublicSans-SemiBold",
  },
  placeholder: {
    width: 40,
  },
  indexErrorContainer: {
    backgroundColor: "#FEF3C7",
    padding: 12,
    borderRadius: 8,
    margin: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    zIndex: 20,
  },
  indexErrorText: {
    color: "#92400E",
    fontSize: 14,
    fontFamily: "PublicSans-Medium",
    flex: 1,
  },
  indexErrorButton: {
    backgroundColor: "#F59E0B",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    marginLeft: 8,
  },
  indexErrorButtonText: {
    color: "white",
    fontSize: 12,
    fontFamily: "PublicSans-Medium",
  },
  camera: {
    flex: 1,
  },
  overlay: {
    position: "absolute",
    height: "100%",
    width: "100%",
  },
  rowContainer: {
    flex: 1,
    flexDirection: "row",
  },
  unfilled: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  scanArea: {
    aspectRatio: 1,
    backgroundColor: "transparent",
    borderColor: "transparent",
    position: "relative",
  },
  cornerTL: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 40,
    height: 40,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderColor: colors.green,
    borderTopLeftRadius: 10,
  },
  cornerTR: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 40,
    height: 40,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderColor: colors.green,
    borderTopRightRadius: 10,
  },
  cornerBL: {
    position: "absolute",
    bottom: 0,
    left: 0,
    width: 40,
    height: 40,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderColor: colors.green,
    borderBottomLeftRadius: 10,
  },
  cornerBR: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 40,
    height: 40,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderColor: colors.green,
    borderBottomRightRadius: 10,
  },
  redCorner: {
    borderColor: "#E74C3C",
  },
  infoContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "white",
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    alignItems: "center",
  },
  teamModeIndicator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E6F7F1",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    marginBottom: 10,
  },
  teamModeText: {
    fontSize: 14,
    color: colors.green,
    fontFamily: "PublicSans-Medium",
    marginLeft: 5,
  },
  infoText: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 20,
    color: "#333",
    fontFamily: "PublicSans-Regular",
  },
  employeeInfoText: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 20,
    color: "#333",
    fontFamily: "PublicSans-Medium",
    fontWeight: "500",
  },
  loader: {
    marginBottom: 20,
  },
  scanAgainButton: {
    backgroundColor: colors.green,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  redButton: {
    backgroundColor: "#E74C3C",
  },
  scanAgainButtonText: {
    color: "white",
    fontSize: 16,
    fontFamily: "PublicSans-Medium",
  },
  permissionText: {
    fontSize: 20,
    fontFamily: "PublicSans-Bold",
    color: "white",
    textAlign: "center",
    marginTop: 100,
  },
  permissionSubText: {
    fontSize: 16,
    fontFamily: "PublicSans-Regular",
    color: "white",
    textAlign: "center",
    marginTop: 10,
    marginHorizontal: 40,
  },
  permissionButton: {
    backgroundColor: colors.green,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    marginTop: 30,
    alignSelf: "center",
  },
  permissionButtonText: {
    color: "white",
    fontSize: 16,
    fontFamily: "PublicSans-Medium",
  },
  buttonContainer: {
    position: "absolute",
    bottom: 100,
    width: "100%",
    alignItems: "center",
    zIndex: 10,
  },
  button: {
    backgroundColor: "rgba(0,0,0,0.5)",
    padding: 12,
    borderRadius: 10,
  },
  buttonText: {
    fontSize: 18,
    color: "white",
    fontFamily: "PublicSans-Medium",
  },
});

export default QRCodeScreen;
