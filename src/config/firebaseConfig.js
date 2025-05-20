import { initializeApp, getApp, getApps } from "firebase/app";
import {
  getAuth,
  initializeAuth,
  getReactNativePersistence,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import AsyncStorage from "@react-native-async-storage/async-storage";


// Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyBC9Hg3gxmocaYQom4pSy8rWc9FyaUXItI",
  authDomain: "hoc-smart-attendance.firebaseapp.com",
  projectId: "hoc-smart-attendance",
  storageBucket: "hoc-smart-attendance.firebasestorage.app",
  messagingSenderId: "75763552277",
  appId: "1:75763552277:web:43ab0c3a8df76cde62be1c",
  measurementId: "G-4FWJN1ZPBM",
};

// Initialize Firebase app (only if it hasn't been initialized already)
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// Initialize Firebase Auth
const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage), // Use AsyncStorage for persistence
});

// Initialize Firestore and Storage
const firestoreDb = getFirestore(app);
const storage = getStorage(app);

// Export necessary Firebase modules
export { auth, firestoreDb, storage };
