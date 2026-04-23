import React from "react";
import { StatusBar } from "expo-status-bar";
import MissionScreen from "./screens/MissionScreen";

export default function AppEntry() {
  return (
    <>
      <StatusBar style="light" />
      <MissionScreen />
    </>
  );
}
