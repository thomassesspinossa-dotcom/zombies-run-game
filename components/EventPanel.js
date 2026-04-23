import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export default function EventPanel({ event, onSelectChoice }) {
  if (!event) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Eventos</Text>
        <Text style={styles.text}>Esperando proximo evento dinamico...</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{event.title}</Text>
      <Text style={styles.text}>{event.text}</Text>
      {event.locationHint ? <Text style={styles.location}>Zona: {event.locationHint}</Text> : null}
      {Array.isArray(event.choices) && event.choices.length > 0 ? (
        <View style={styles.choiceList}>
          {event.choices.map((choice) => (
            <Pressable
              key={choice.id}
              style={({ pressed }) => [styles.choiceButton, pressed && styles.choicePressed]}
              onPress={() => onSelectChoice(choice.id)}
            >
              <Text style={styles.choiceLabel}>{choice.label}</Text>
              <Text style={styles.choiceDescription}>{choice.description}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#0F1728",
    borderColor: "#24324D",
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    padding: 14
  },
  title: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800"
  },
  text: {
    color: "#D2DEF4",
    fontSize: 14,
    lineHeight: 21
  },
  location: {
    color: "#9CC2FF",
    fontSize: 12,
    fontWeight: "700"
  },
  choiceList: {
    gap: 8
  },
  choiceButton: {
    backgroundColor: "#17263F",
    borderColor: "#2E4870",
    borderRadius: 12,
    borderWidth: 1,
    gap: 3,
    padding: 10
  },
  choicePressed: {
    transform: [{ scale: 0.99 }]
  },
  choiceLabel: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700"
  },
  choiceDescription: {
    color: "#AFC4E9",
    fontSize: 12
  }
});
