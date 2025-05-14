// EarningsCard.js
import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

const EarningsCard = ({ value, label, iconName, iconColor = "#555" }) => {
  return (
    <View style={styles.earningsCard}>
      <View style={styles.earningsCardContent}>
        <Text style={styles.earningsCardValue}>{value}</Text>
        <MaterialCommunityIcons name={iconName} size={24} color={iconColor} />
      </View>
      <Text style={styles.earningsCardLabel}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  earningsCard: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    padding: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  earningsCardContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 5,
  },
  earningsCardValue: {
    fontSize: 22,
    fontFamily: "PublicSans-Bold",
    color: "#333",
  },
  earningsCardLabel: {
    fontSize: 14,
    fontFamily: "PublicSans-Regular",
    color: "#7F8C8D",
  },
});

export default EarningsCard;
