"use client";

import { useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableWithoutFeedback,
  Keyboard,
  ActivityIndicator,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { colors } from "../../constants/colors";
import { useNavigation } from "@react-navigation/native";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../../config/firebaseConfig";
import { doc, getDoc } from "firebase/firestore";
import { firestoreDb } from "../../config/firebaseConfig"; // make sure you export Firestore as `db`


const SignIn = () => {
  const navigation = useNavigation();
  const [email, setEmail] = useState("testinguser@gmail.com");
  const [password, setPassword] = useState("123123123");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const togglePasswordVisibility = () => {
    setPasswordVisible(!passwordVisible);
  };

const handleSignIn = async () => {
  setLoading(true);
  setError(null);
  try {
    // Step 1: Sign in with Firebase Auth
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    // Step 2: Check if user exists in 'employees' collection
    const employeeRef = doc(firestoreDb, "employees", user.uid);
    const employeeSnap = await getDoc(employeeRef);

    if (employeeSnap.exists()) {
      // ✅ Employee exists — allow login
      alert("Login successful!");
      navigation.navigate("TabNavigator");
    } else {
      // ❌ Not an employee — sign out and show error
      await auth.signOut();
      setError("Access denied. You are not an employee.");
    }
  } catch (err) {
    console.error("Login Error:", err.message);
    setError("Invalid email or password.");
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
            <Text style={styles.welcomeText}>Welcome Back!</Text>
          </View>

          <View style={styles.illustrationContainer}>
            <Image
              source={require("../../assets/login-illustration.png")}
              style={styles.illustration}
              resizeMode="contain"
            />
          </View>

          <View style={styles.formContainer}>
            <Text style={styles.loginTitle}>Login to your Account</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Registered Email</Text>
              <TextInput
                style={styles.input}
                placeholder="abc@email.com"
                placeholderTextColor="#BBBBBB"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Password</Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="Enter Password"
                  placeholderTextColor="#BBBBBB"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!passwordVisible}
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={styles.eyeIcon}
                  onPress={togglePasswordVisibility}
                >
                  <Feather
                    name={passwordVisible ? "eye" : "eye-off"}
                    size={24}
                    color="#BBBBBB"
                  />
                </TouchableOpacity>
              </View>
            </View>

            {error && (
              <Text style={styles.errorText}>{error}</Text>
            )}

            <TouchableOpacity
              style={[
                styles.signInButton,
                (!(email && password) || loading) && { opacity: 0.5 },
              ]}
              disabled={!(email && password) || loading}
              onPress={handleSignIn}
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.green} />
              ) : (
                <Text style={styles.signInText}>Sign in</Text>
              )}
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.forgotPasswordContainer}>
            <Text style={styles.forgotPasswordText}>Forgot Your Password?</Text>
          </TouchableOpacity>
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
    alignItems: "center",
  },
  welcomeText: {
    fontSize: 32,
    fontFamily: "PublicSans-Bold",
    color: colors.green,
    textAlign: "center",
  },
  illustrationContainer: {
    alignItems: "center",
    marginVertical: 30,
  },
  illustration: {
    width: 300,
    height: 200,
  },
  formContainer: {
    marginTop: 10,
  },
  loginTitle: {
    fontSize: 24,
    fontFamily: "PublicSans-SemiBold",
    marginBottom: 30,
    textAlign: "center",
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
  input: {
    backgroundColor: "#F5F5F5",
    borderRadius: 10,
    padding: 16,
    fontSize: 16,
    borderColor: "#0000000D",
    borderWidth: 1,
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
  signInButton: {
    borderColor: colors.green,
    borderWidth: 2,
    backgroundColor: "#3DC29610",
    borderRadius: 10,
    padding: 16,
    alignItems: "center",
    marginTop: 10,
  },
  signInText: {
    color: colors.green,
    fontSize: 16,
    fontFamily: "PublicSans-Regular",
  },
  forgotPasswordContainer: {
    marginTop: 30,
    alignItems: "center",
  },
  forgotPasswordText: {
    fontSize: 16,
    color: "#555555",
    fontFamily: "PublicSans-Medium",
    marginTop: 20,
  },
  errorText: {
    color: "red",
    textAlign: "center",
    marginBottom: 10,
    fontSize: 14,
  },
});

export default SignIn;
