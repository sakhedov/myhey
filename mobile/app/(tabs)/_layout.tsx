import { BlurView } from "expo-blur";
import { Tabs } from "expo-router";
import { Platform, StyleSheet } from "react-native";
import { useCSSVariable } from "uniwind";
import { useI18n } from "@/i18n";
import { Icon, tap, type IconName } from "@/ui";

const TABS: { name: string; key: string; icon: IconName }[] = [
  { name: "index", key: "nav.home", icon: "home" },
  { name: "schedule", key: "nav.schedule", icon: "calendar" },
  { name: "grades", key: "nav.grades", icon: "stats-chart" },
  { name: "tasks", key: "nav.tasks", icon: "checkbox" },
  { name: "more", key: "nav.more", icon: "grid" },
];

export default function TabsLayout() {
  const { t } = useI18n();
  const accent = useCSSVariable("--color-accent") as string;
  const muted = useCSSVariable("--color-muted") as string;
  return (
    <Tabs
      screenListeners={{ tabPress: tap }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: accent,
        tabBarInactiveTintColor: muted,
        tabBarStyle: { position: "absolute", borderTopWidth: 0, elevation: 0, backgroundColor: Platform.OS === "ios" ? "transparent" : undefined },
        tabBarBackground: Platform.OS === "ios" ? () => <BlurView tint="systemChromeMaterial" intensity={100} style={StyleSheet.absoluteFill} /> : undefined,
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{ title: t(tab.key), tabBarIcon: ({ color, size }) => <Icon name={tab.icon} color={color} size={size} /> }}
        />
      ))}
    </Tabs>
  );
}
