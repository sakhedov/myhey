import "../global.css";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { HeroUINativeProvider } from "heroui-native";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { I18nProvider } from "@/i18n";
import { SessionProvider, useSession } from "@/session";

function Gate() {
  const { ready, role, theme } = useSession();
  const segments = useSegments();
  const router = useRouter();
  useEffect(() => {
    if (!ready) return;
    const inAuth = segments[0] === "auth";
    if (!role && !inAuth) router.replace("/auth");
    else if (role && inAuth) router.replace("/");
  }, [ready, role, segments, router]);
  return (
    <>
      <StatusBar style={theme === "light" ? "dark" : theme === "dark" ? "light" : "auto"} />
      <Stack screenOptions={{ headerLargeTitle: true, headerTransparent: true, headerBlurEffect: "systemChromeMaterial", headerShadowVisible: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen name="s/[id]" options={{ title: "" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider>
        <I18nProvider>
          <SessionProvider>
            <Gate />
          </SessionProvider>
        </I18nProvider>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
