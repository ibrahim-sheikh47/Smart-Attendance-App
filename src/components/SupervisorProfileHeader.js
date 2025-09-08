"use client"

import { useState, useEffect } from "react"
import { StyleSheet, View, Text, Image, TouchableOpacity } from "react-native"
import { collection, query, where, getDocs } from "firebase/firestore"
import { auth, firestoreDb } from "../config/firebaseConfig"
import { colors } from "../constants/colors"
import {
  MaterialCommunityIcons,
  MaterialIcons,
  Ionicons,
} from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native"

const SupervisorProfileHeader = () => {
  const navigation = useNavigation();
  const [userProfile, setUserProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchUserProfile()
  }, [])

  const fetchUserProfile = async () => {
    try {
      const currentUser = auth.currentUser
      if (!currentUser) {
        setLoading(false)
        return
      }

      // Query the supervisors collection instead of employees
      const userRef = collection(firestoreDb, "supervisors")
      const q = query(userRef, where("uid", "==", currentUser.uid))
      const querySnapshot = await getDocs(q)

      if (!querySnapshot.empty) {
        const userData = querySnapshot.docs[0].data()
        setUserProfile(userData)
      }
    } catch (error) {
      console.error("Error fetching supervisor profile:", error)
    } finally {
      setLoading(false)
    }
  }

  // Helper to grab initials
  const getInitials = () => {
    if (!userProfile) return ""
    const { firstName = "", lastName = "" } = userProfile
    return firstName.charAt(0).toUpperCase() + lastName.charAt(0).toUpperCase()
  }

  if (loading) {
    return <Text style={{ padding: 20 , color: colors.green }}>Loading profile…</Text>
  }

  return (
    <>
      <View style={styles.profileHeader}>
        <View style={styles.profileInfo}>
          {userProfile?.photoURL ? (
            <Image source={{ uri: userProfile.photoURL }} style={styles.profileImage} />
          ) : (
            <View style={styles.initialsContainer}>
              <Text style={styles.initialsText}>{getInitials()}</Text>
            </View>
          )}

          <View style={styles.nameContainer}>
            <Text style={styles.nameText}>
              {userProfile ? `${userProfile.firstName} ${userProfile.lastName}` : "No name"}
            </Text>
            <Text style={styles.roleText}>Supervisor</Text>
          </View>
        </View>
        <TouchableOpacity onPress={() => {navigation.navigate("ProfileScreen")}}>

        <MaterialCommunityIcons  name="account-outline" size={32} color={colors.green}/>
        </TouchableOpacity>
      </View>

      <View style={styles.divider} />
    </>
  )
}

const styles = StyleSheet.create({
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  profileInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  profileImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  initialsContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center",
  },
  initialsText: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "bold",
  },
  nameContainer: {
    marginLeft: 15,
  },
  nameText: {
    fontSize: 22,
    fontWeight: "bold",
    fontFamily: "PublicSans-Bold",
    color:"#000000"
  },
  roleText: {
    fontSize: 16,
    color: "#7F8C8D",
    fontFamily: "PublicSans-Regular",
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
})

export default SupervisorProfileHeader
