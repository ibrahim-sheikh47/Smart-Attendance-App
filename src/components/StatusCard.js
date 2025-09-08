import { StyleSheet, View, Text } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

const StatusCard = ({
  title,
  subtitle,
  icon,
  iconColor,
  backgroundColor,
  textColor,
}) => {
  return (
    <View style={[styles.card, { backgroundColor }]}>
      <View style={styles.contentContainer}>
        <Text style={[styles.title, { color: textColor }]}>{title}</Text>
        <View style={styles.iconContainer}>
          <MaterialCommunityIcons name={icon} size={24} color={iconColor} />
        </View>
      </View>

      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: "48%",
    borderRadius: 12,
    padding: 15,
    height: 85,
  },
  contentContainer: {
    flexDirection: "row",

    justifyContent: "space-between",
  },
  title: {
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 5,
    fontFamily: "PublicSans-Bold",
    color: "#000000",
  },
  subtitle: {
    fontSize: 16,
    marginTop: 5,
    color: "#7F8C8D",
    fontFamily: "PublicSans-Regular",
  },
});

export default StatusCard;
