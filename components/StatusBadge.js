import React from "react";
import { StyleSheet, Text, View } from "react-native";

export default function StatusBadge({ status }) {
  const isDanger = status === "peligro";

  return (
    <View style={[styles.card, isDanger ? styles.dangerCard : styles.safeCard]}>
      <Text style={styles.label}>Estado</Text>
      <Text style={styles.value}>{isDanger ? "PELIGRO" : "SEGURO"}</Text>
      <Text style={styles.info}>
        {isDanger ? "Aumenta ritmo o usa decision de escape." : "Mantente atento al siguiente evento."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
    minHeight: 118,
    padding: 14
  },
  safeCard: {
    backgroundColor: "#0F2821",
    borderColor: "#1C4C40"
  },
  dangerCard: {
    backgroundColor: "#2D1414",
    borderColor: "#6E2727"
  },
  label: {
    color: "#AFC1E3",
    fontSize: 13,
    fontWeight: "600",
    textTransform: "uppercase"
  },
  value: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800"
  },
  info: {
    color: "#C8D4EE",
    fontSize: 12
  }
});
