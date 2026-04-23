import React from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import EventPanel from "../components/EventPanel";
import PrimaryButton from "../components/PrimaryButton";
import SpeedIndicator from "../components/SpeedIndicator";
import StatusBadge from "../components/StatusBadge";
import { useMissionEngine } from "../hooks/useMissionEngine";
import { SPEED_RULES } from "../services/eventService";

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const sec = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${mins}:${sec}`;
}

export default function MissionScreen() {
  const {
    isRunning,
    testingMode,
    permissionState,
    status,
    speedKmh,
    distanceMeters,
    elapsedSec,
    geoContext,
    currentEvent,
    missionLog,
    startMission,
    stopMission,
    toggleTestingMode,
    chooseDecision
  } = useMissionEngine();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Zombie Run Inmersivo</Text>
        <Text style={styles.subtitle}>
          GPS: {permissionState} | Zona: {geoContext.label}
        </Text>

        <View style={styles.buttonsRow}>
          <PrimaryButton
            label={isRunning ? "Detener mision" : "Iniciar mision"}
            onPress={isRunning ? stopMission : startMission}
          />
          <PrimaryButton
            label={testingMode ? "Testing ON" : "Modo testing"}
            onPress={toggleTestingMode}
            variant="secondary"
          />
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metricCol}>
            <SpeedIndicator
              speedKmh={speedKmh}
              dangerThreshold={SPEED_RULES.dangerKmh}
              escapeThreshold={SPEED_RULES.escapeKmh}
            />
          </View>
          <View style={styles.metricCol}>
            <StatusBadge status={status} />
          </View>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statTitle}>Resumen</Text>
          <Text style={styles.statLine}>Tiempo: {formatDuration(elapsedSec)}</Text>
          <Text style={styles.statLine}>Distancia: {(distanceMeters / 1000).toFixed(2)} km</Text>
        </View>

        <EventPanel event={currentEvent} onSelectChoice={chooseDecision} />

        <View style={styles.logCard}>
          <Text style={styles.logTitle}>Bitacora de mision</Text>
          {missionLog.map((line, index) => (
            <Text style={styles.logLine} key={`${line}-${index}`}>
              {line}
            </Text>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    backgroundColor: "#090F1B",
    flex: 1
  },
  container: {
    gap: 12,
    padding: 16,
    paddingBottom: 40
  },
  title: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "900"
  },
  subtitle: {
    color: "#A9BDDF",
    fontSize: 13,
    fontWeight: "600"
  },
  buttonsRow: {
    flexDirection: "row",
    gap: 10
  },
  metricsRow: {
    flexDirection: "row",
    gap: 10
  },
  metricCol: {
    flex: 1
  },
  statCard: {
    backgroundColor: "#0F1728",
    borderColor: "#24324D",
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
    padding: 14
  },
  statTitle: {
    color: "#DAE6FB",
    fontSize: 15,
    fontWeight: "700"
  },
  statLine: {
    color: "#AFC4E9",
    fontSize: 14
  },
  logCard: {
    backgroundColor: "#0F1728",
    borderColor: "#24324D",
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
    padding: 14
  },
  logTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700"
  },
  logLine: {
    color: "#B9CCE9",
    fontSize: 12,
    lineHeight: 18
  }
});
