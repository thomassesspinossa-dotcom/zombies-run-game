import React from "react";
import { StyleSheet, Text, View } from "react-native";

export default function SpeedIndicator({ speedKmh, dangerThreshold, escapeThreshold }) {
  let statusText = "Ritmo estable";
  let statusColor = "#7CE3AE";

  if (speedKmh < dangerThreshold) {
    statusText = "Muy lento";
    statusColor = "#FF7C7C";
  } else if (speedKmh >= escapeThreshold) {
    statusText = "Ritmo de escape";
    statusColor = "#A7F35D";
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Velocidad</Text>
      <Text style={styles.value}>{speedKmh.toFixed(1)} km/h</Text>
      <Text style={[styles.hint, { color: statusColor }]}>{statusText}</Text>
      <Text style={styles.rule}>Peligro: &lt; {dangerThreshold} km/h</Text>
      <Text style={styles.rule}>Escape: &gt;= {escapeThreshold} km/h</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#121B2D",
    borderColor: "#24324D",
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
    padding: 14
  },
  title: {
    color: "#8BA3CC",
    fontSize: 13,
    fontWeight: "600",
    textTransform: "uppercase"
  },
  value: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "800"
  },
  hint: {
    fontSize: 15,
    fontWeight: "700"
  },
  rule: {
    color: "#8BA3CC",
    fontSize: 12
  }
});
