"use client";

import { useState, useEffect } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Image,
  ScrollView,
  SafeAreaView,
  Alert,
  ActivityIndicator,
  Platform,
} from "react-native";
import { auth, firestoreDb } from "../config/firebaseConfig";
import { signOut } from "firebase/auth";
import { doc, getDoc, updateDoc, collection } from "firebase/firestore";
import { colors } from "../constants/colors";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import * as ImagePicker from "expo-image-picker";
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { useNavigation } from "@react-navigation/native";
import { CommonActions } from "@react-navigation/native";

const ProfileScreen = () => {
  const navigation = useNavigation();
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [userCollection, setUserCollection] = useState(null);

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      // Check if user exists in 'employees' collection
      const employeeRef = doc(firestoreDb, "employees", currentUser.uid);
      const employeeSnap = await getDoc(employeeRef);

      if (employeeSnap.exists()) {
        setUserData(employeeSnap.data());
        setUserCollection("employees");
      } else {
        // If not in 'employees', check 'supervisors' collection
        const supervisorRef = doc(firestoreDb, "supervisors", currentUser.uid);
        const supervisorSnap = await getDoc(supervisorRef);

        if (supervisorSnap.exists()) {
          setUserData(supervisorSnap.data());
          setUserCollection("supervisors");
        }
      }
    } catch (error) {
      console.error("Error fetching user data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    Alert.alert(
      "Logout",
      "Are you sure you want to logout?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Logout",
          style: "destructive",
          onPress: async () => {
            try {
              // Sign out from Firebase
              await signOut(auth);

              // Reset navigation stack and navigate to signin
              // This prevents users from going back to authenticated screens
              navigation.dispatch(
                CommonActions.reset({
                  index: 0,
                  routes: [
                    {
                      name: "Signin",
                    },
                  ],
                })
              );
            } catch (error) {
              console.error("Error signing out:", error);
              Alert.alert("Error", "Failed to sign out. Please try again.");
            }
          },
        },
      ],
      { cancelable: false }
    );
  };

  const pickImage = async () => {
    try {
      // Request permission
      const { status } =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (status !== "granted") {
        Alert.alert(
          "Permission needed",
          "Please grant camera roll permissions to change your profile picture."
        );
        return;
      }

      // Launch image picker
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        await uploadImage(result.assets[0].uri);
      }
    } catch (error) {
      console.error("Error picking image:", error);
      Alert.alert("Error", "Failed to pick image. Please try again.");
    }
  };

  const uploadImage = async (uri) => {
    try {
      if (!userCollection) {
        Alert.alert(
          "Error",
          "User collection not determined. Please try again later."
        );
        return;
      }

      setUploading(true);
      const currentUser = auth.currentUser;
      if (!currentUser) {
        Alert.alert(
          "Error",
          "You must be logged in to change your profile picture."
        );
        return;
      }

      // Convert image to blob
      const response = await fetch(uri);
      const blob = await response.blob();

      // Upload to Firebase Storage with user's ID as the filename
      const storage = getStorage();
      const fileRef = ref(storage, `profileImages/${currentUser.uid}.jpg`);

      await uploadBytes(fileRef, blob);

      // Get the download URL
      const downloadURL = await getDownloadURL(fileRef);

      // Update Firestore with the new image URL using the correct collection
      const userRef = doc(firestoreDb, userCollection, currentUser.uid);
      await updateDoc(userRef, {
        photoURL: downloadURL,
      });

      // Update local state
      setUserData((prevState) => ({
        ...prevState,
        photoURL: downloadURL,
      }));

      Alert.alert("Success", "Profile picture updated successfully!");
    } catch (error) {
      console.error("Error uploading image:", error);
      Alert.alert("Error", "Failed to upload image. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  if (!userData) {
    return (
      <View style={styles.errorContainer}>
        <Text>Could not load profile data. Please try again later.</Text>
      </View>
    );
  }

  return (
    <SafeAreaView
      style={[
        styles.container,
        { paddingTop: Platform.OS === "android" ? 20 : 0 },
      ]}
    >
      <StatusBar barStyle="dark-content" />
      {userCollection === "supervisors" && (
        <View style={{ marginLeft: 10 }}>
          <MaterialCommunityIcons
            name="arrow-left"
            size={30}
            color={colors.primary}
            onPress={() => navigation.goBack()}
          />
        </View>
      )}
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* User Type Badge */}
        {userCollection && (
          <View style={styles.userTypeBadge}>
            <Text style={styles.userTypeText}>
              {userCollection === "supervisors" ? "Supervisor" : "Employee"}
            </Text>
          </View>
        )}

        {/* Profile Image */}
        <View style={styles.profileImageContainer}>
          <TouchableOpacity
            style={styles.profileImageWrapper}
            onPress={pickImage}
            disabled={uploading}
          >
            {uploading ? (
              <View style={[styles.profileImage, styles.uploadingOverlay]}>
                <ActivityIndicator size="large" color="#fff" />
              </View>
            ) : (
              <>
                <Image
                  source={{
                    uri:
                      userData.photoURL ||
                      "https://ui-avatars.com/api/?name=" +
                        userData.firstName +
                        "+" +
                        userData.lastName +
                        "&background=4CAF50&color=fff",
                  }}
                  style={styles.profileImage}
                />
                <View style={styles.editImageButton}>
                  <MaterialCommunityIcons
                    name="camera"
                    size={18}
                    color="#fff"
                  />
                </View>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Personal Info Section */}
        <View style={styles.infoSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Personal Info</Text>
            <TouchableOpacity style={styles.editButton}>
              <MaterialCommunityIcons name="pencil" size={20} color="#666" />
            </TouchableOpacity>
          </View>
          <View style={styles.divider} />

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Name</Text>
            <Text style={styles.infoValue}>
              {userData.firstName} {userData.lastName}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>EMP ID</Text>
            <Text style={styles.infoValue}>
              {userData.employeeId || "EMP 1234"}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Designation</Text>
            <Text style={styles.infoValue}>{userData.designation}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Department</Text>
            <Text style={styles.infoValue}>{userData.department}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Bio</Text>
            <Text style={styles.infoValue}>
              {userData.bio || "Lorem ipsum dolor sit am..."}
            </Text>
          </View>
        </View>

        {/* Login Info Section */}
        <View style={styles.infoSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Login Info</Text>
          </View>
          <View style={styles.divider} />

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Email</Text>
            <Text style={styles.infoValue}>{userData.email}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Phone</Text>
            <Text style={styles.infoValue}>{userData.phoneNumber}</Text>
          </View>
        </View>
      </ScrollView>
      <TouchableOpacity style={styles.logoutButton} onPress={handleSignOut}>
        <Text style={{ color: "white" }}>Logout</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  scrollContent: {
    paddingBottom: 80, // Space for bottom navigation
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    fontFamily: "PublicSans-Regular",
    color: colors.green 
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  userTypeBadge: {
    alignSelf: "center",
    marginTop: 15,
    paddingHorizontal: 16,
    paddingVertical: 5,
    backgroundColor: colors.primary,
    borderRadius: 20,
  },
  userTypeText: {
    color: "#fff",
    fontFamily: "PublicSans-Medium",
    fontSize: 14,
  },
  profileImageContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 30,
  },
  profileImageWrapper: {
    position: "relative",
  },
  profileImage: {
    width: 140,
    height: 140,
    borderRadius: 10,
  },
  uploadingOverlay: {
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  editImageButton: {
    position: "absolute",
    bottom: 2,
    right: 4,
    backgroundColor: colors.primary,
    width: 30,
    height: 30,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  infoSection: {
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginBottom: 20,
    borderRadius: 10,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 22,
    fontFamily: "PublicSans-Bold",
    color: "#333",
  },
  editButton: {
    padding: 5,
  },
  divider: {
    height: 1,
    backgroundColor: "#eee",
    marginBottom: 15,
  },
  infoRow: {
    marginBottom: 20,
  },
  infoLabel: {
    fontSize: 16,
    color: "#999",
    fontFamily: "PublicSans-Regular",
    marginBottom: 5,
  },
  infoValue: {
    fontSize: 18,
    color: "#333",
    fontFamily: "PublicSans-Medium",
  },
  passwordContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  logoutButton: {
    backgroundColor: "#E74C3C",
    marginHorizontal: 16,
    marginVertical: 32,
    padding: 15,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default ProfileScreen;
