"use client";

import { useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableWithoutFeedback,
  Keyboard,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { colors } from "../../constants/colors";
import { useNavigation, useRoute } from "@react-navigation/native";
import {
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from "firebase/auth";
import { auth, firestoreDb } from "../../config/firebaseConfig";
import { doc, updateDoc } from "firebase/firestore";

const ChangePassword = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { userId, userType = "employee" } = route.params || {};

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [currentPasswordVisible, setCurrentPasswordVisible] = useState(false);
  const [newPasswordVisible, setNewPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const togglePasswordVisibility = (field) => {
    switch (field) {
      case "current":
        setCurrentPasswordVisible(!currentPasswordVisible);
        break;
      case "new":
        setNewPasswordVisible(!newPasswordVisible);
        break;
      case "confirm":
        setConfirmPasswordVisible(!confirmPasswordVisible);
        break;
    }
  };

  const handleChangePassword = async () => {
    // Validate input
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError("All fields are required");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("New passwords don't match");
      return;
    }

    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters");
      return;
    }

    if (newPassword === currentPassword) {
      setError("New password must be different from the current password");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const user = auth.currentUser;

      // Reauthenticate the user first
      const credential = EmailAuthProvider.credential(
        user.email,
        currentPassword
      );
      await reauthenticateWithCredential(user, credential);

      // Update the password
      await updatePassword(user, newPassword);

      // Determine which collection to update based on userType
      const collectionName =
        userType === "supervisor" ? "supervisors" : "employees";

      // Update the isPasswordSet field directly in Firestore
      const userRef = doc(firestoreDb, collectionName, user.uid);
      await updateDoc(userRef, {
        isPasswordSet: true,
        passwordLastChanged: new Date(),
      });

      Alert.alert("Success", "Your password has been changed successfully", [
        {
          text: "OK",
          onPress: () => {
            // Navigate to the appropriate dashboard based on user type
            if (userType === "supervisor") {
              navigation.navigate("SupervisorTabNavigator");
            } else {
              navigation.navigate("TabNavigator");
            }
          },
        },
      ]);
    } catch (err) {
      console.error("Password Change Error:", err.message);
      if (err.code === "auth/wrong-password") {
        setError("Current password is incorrect");
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <ScrollView contentContainerStyle={styles.scrollContainer}>
          <View style={styles.headerContainer}>
            <Text style={styles.headerText}>Change Password</Text>
            <Text style={styles.subHeaderText}>
              For your security, please update your default password
            </Text>
          </View>

          <View style={styles.formContainer}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Current Password</Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="Enter your current password"
                  placeholderTextColor="#BBBBBB"
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  secureTextEntry={!currentPasswordVisible}
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={styles.eyeIcon}
                  onPress={() => togglePasswordVisibility("current")}
                >
                  <Feather
                    name={currentPasswordVisible ? "eye" : "eye-off"}
                    size={24}
                    color="#BBBBBB"
                  />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>New Password</Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="Enter new password"
                  placeholderTextColor="#BBBBBB"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry={!newPasswordVisible}
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={styles.eyeIcon}
                  onPress={() => togglePasswordVisibility("new")}
                >
                  <Feather
                    name={newPasswordVisible ? "eye" : "eye-off"}
                    size={24}
                    color="#BBBBBB"
                  />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Confirm New Password</Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="Confirm new password"
                  placeholderTextColor="#BBBBBB"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!confirmPasswordVisible}
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={styles.eyeIcon}
                  onPress={() => togglePasswordVisibility("confirm")}
                >
                  <Feather
                    name={confirmPasswordVisible ? "eye" : "eye-off"}
                    size={24}
                    color="#BBBBBB"
                  />
                </TouchableOpacity>
              </View>
            </View>

            {error && <Text style={styles.errorText}>{error}</Text>}

            <Text style={styles.passwordRequirements}>
              Password requirements:{"\n"}• At least 6 characters long{"\n"}•
              Different from your current password
            </Text>

            <TouchableOpacity
              style={[
                styles.changeButton,
                (!(currentPassword && newPassword && confirmPassword) ||
                  loading) && { opacity: 0.5 },
              ]}
              disabled={
                !(currentPassword && newPassword && confirmPassword) || loading
              }
              onPress={handleChangePassword}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.changeButtonText}>Change Password</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => navigation.goBack()}
              disabled={loading}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  scrollContainer: {
    flexGrow: 1,
    paddingHorizontal: 24,
  },
  headerContainer: {
    marginTop: 60,
    marginBottom: 30,
  },
  headerText: {
    fontSize: 28,
    fontFamily: "PublicSans-Bold",
    color: colors.green,
  },
  subHeaderText: {
    fontSize: 16,
    marginTop: 8,
    color: "#666666",
    fontFamily: "PublicSans-Regular",
  },
  formContainer: {
    marginTop: 20,
  },
  inputGroup: {
    marginBottom: 24,
  },
  inputLabel: {
    fontSize: 16,
    marginBottom: 8,
    color: "#545454",
    fontFamily: "PublicSans-Regular",
  },
  passwordContainer: {
    flexDirection: "row",
    backgroundColor: "#F5F5F5",
    borderRadius: 10,
    alignItems: "center",
    borderColor: "#0000000D",
    borderWidth: 1,
  },
  passwordInput: {
    flex: 1,
    padding: 16,
    fontSize: 16,
  },
  eyeIcon: {
    padding: 10,
  },
  passwordRequirements: {
    fontSize: 14,
    color: "#666666",
    marginBottom: 20,
    fontFamily: "PublicSans-Regular",
  },
  changeButton: {
    backgroundColor: colors.green,
    borderRadius: 10,
    padding: 16,
    alignItems: "center",
    marginTop: 10,
  },
  changeButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "PublicSans-SemiBold",
  },
  cancelButton: {
    backgroundColor: "#F5F5F5",
    borderRadius: 10,
    padding: 16,
    alignItems: "center",
    marginTop: 10,
  },
  cancelButtonText: {
    color: "#666666",
    fontSize: 16,
    fontFamily: "PublicSans-Regular",
  },
  errorText: {
    color: "red",
    textAlign: "left",
    marginBottom: 10,
    fontSize: 14,
  },
});

export default ChangePassword;
