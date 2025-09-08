import React, { useState, useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  SafeAreaView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
  Dimensions,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { auth } from "../config/firebaseConfig";
import { getStorage, ref, getDownloadURL } from "firebase/storage";
import { colors } from "../constants/colors";

const { width } = Dimensions.get("window");

const EmployeeQRCodeScreen = () => {
  const navigation = useNavigation();
  const [qrCodeUrl, setQrCodeUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [employeeName, setEmployeeName] = useState("");

  useEffect(() => {
    fetchEmployeeQRCode();
  }, []);

  const fetchEmployeeQRCode = async () => {
    try {
      setLoading(true);
      setError(null);

      const currentUser = auth.currentUser;
      if (!currentUser) {
        setError("User not authenticated");
        setLoading(false);
        return;
      }

      // Set employee name from auth
      setEmployeeName(
        currentUser.displayName || currentUser.email || "Employee"
      );

      // Get QR code from Firebase Storage
      const storage = getStorage();
      const qrCodeRef = ref(storage, `employee-qrcodes/${currentUser.uid}.png`);

      try {
        const downloadUrl = await getDownloadURL(qrCodeRef);
        setQrCodeUrl(downloadUrl);
      } catch (storageError) {
        console.error("Error fetching QR code:", storageError);

        if (storageError.code === "storage/object-not-found") {
          setError(
            "QR Code not found. Please contact your administrator to generate your QR code."
          );
        } else {
          setError("Failed to load QR code. Please try again.");
        }
      }
    } catch (error) {
      console.error("Error in fetchEmployeeQRCode:", error);
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = () => {
    fetchEmployeeQRCode();
  };

  const handleContactAdmin = () => {
    Alert.alert(
      "Contact Administrator",
      "Please contact your administrator to generate your attendance QR code.",
      [{ text: "OK" }]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <MaterialCommunityIcons name="arrow-left" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My QR Code</Text>
        <TouchableOpacity
          style={styles.refreshButton}
          onPress={handleRetry}
          disabled={loading}
        >
          <MaterialCommunityIcons name="refresh" size={24} color="#000" />
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.green} />
            <Text style={styles.loadingText}>Loading your QR code...</Text>
          </View>
        ) : error ? (
          <View style={styles.errorContainer}>
            <MaterialCommunityIcons
              name="alert-circle-outline"
              size={64}
              color="#E74C3C"
            />
            <Text style={styles.errorTitle}>QR Code Not Available</Text>
            <Text style={styles.errorMessage}>{error}</Text>
            <View style={styles.errorButtons}>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={handleRetry}
              >
                <Text style={styles.retryButtonText}>Try Again</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.contactButton}
                onPress={handleContactAdmin}
              >
                <Text style={styles.contactButtonText}>Contact Admin</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.qrContainer}>
            <View style={styles.qrCodeWrapper}>
              <Image
                source={{ uri: qrCodeUrl }}
                style={styles.qrCodeImage}
                resizeMode="contain"
              />
            </View>
          </View>
        )}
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
  refreshButton: {
    padding: 8,
  },
  content: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 10,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#666",
    fontFamily: "PublicSans-Regular",
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#E74C3C",
    marginTop: 16,
    marginBottom: 8,
    fontFamily: "PublicSans-SemiBold",
  },
  errorMessage: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 24,
    lineHeight: 22,
    fontFamily: "PublicSans-Regular",
  },
  errorButtons: {
    flexDirection: "row",
    gap: 12,
  },
  retryButton: {
    backgroundColor: colors.green,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  retryButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "500",
    fontFamily: "PublicSans-Medium",
  },
  contactButton: {
    backgroundColor: "#E74C3C",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  contactButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "500",
    fontFamily: "PublicSans-Medium",
  },
  qrContainer: {
    flex: 1,
    justifyContent: "center", // ✅ Vertically center
    alignItems: "center", // ✅ Horizontally center
    paddingHorizontal: 10,
    paddingTop: 20,
  },

  qrHeader: {
    alignItems: "center",
    marginBottom: 30,
  },
  employeeName: {
    fontSize: 24,
    fontWeight: "600",
    color: "#333",
    marginTop: 8,
    marginBottom: 4,
    fontFamily: "PublicSans-SemiBold",
  },
  qrSubtitle: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    fontFamily: "PublicSans-Regular",
  },
  qrCodeWrapper: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f8f9fa",
    borderRadius: 16,
    padding: 10,
    marginBottom: 30,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  qrCodeImage: {
    width: width * 0.8,
    height: width * 0.8,
    backgroundColor: "white",
    borderRadius: 8,
  },
  instructionsContainer: {
    backgroundColor: "#f8f9fa",
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
  },
  instructionsTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
    marginBottom: 16,
    fontFamily: "PublicSans-SemiBold",
  },
  instructionItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  instructionText: {
    fontSize: 16,
    color: "#666",
    marginLeft: 12,
    flex: 1,
    lineHeight: 22,
    fontFamily: "PublicSans-Regular",
  },
  scanButton: {
    backgroundColor: colors.green,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  scanButtonText: {
    color: "white",
    fontSize: 18,
    fontWeight: "600",
    marginLeft: 8,
    fontFamily: "PublicSans-SemiBold",
  },
});

export default EmployeeQRCodeScreen;
