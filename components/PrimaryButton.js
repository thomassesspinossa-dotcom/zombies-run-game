import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";

export default function PrimaryButton({
  label,
  onPress,
  disabled = false,
  variant = "primary"
}) {
  const isSecondary = variant === "secondary";

  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        isSecondary ? styles.secondary : styles.primary,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed
      ]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={[styles.label, isSecondary ? styles.secondaryLabel : styles.primaryLabel]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    borderRadius: 12,
    justifyContent: "center",
    minHeight: 46,
    minWidth: 146,
    paddingHorizontal: 16
  },
  primary: {
    backgroundColor: "#F44336"
  },
  secondary: {
    backgroundColor: "#1A2438",
    borderColor: "#2B3A58",
    borderWidth: 1
  },
  disabled: {
    opacity: 0.45
  },
  pressed: {
    transform: [{ scale: 0.98 }]
  },
  label: {
    fontSize: 15,
    fontWeight: "700"
  },
  primaryLabel: {
    color: "#FFFFFF"
  },
  secondaryLabel: {
    color: "#C9D4EA"
  }
});
