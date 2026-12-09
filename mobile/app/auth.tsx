import { Button, Card, RadioGroup, Radio } from "heroui-native";
import { useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LANGUAGES, useI18n } from "@/i18n";
import { DEMO_ACCOUNTS, useSession, type DemoRole } from "@/session";
import { Icon, tap } from "@/ui";

export default function Auth() {
  const { t, lang, setLang } = useI18n();
  const { signIn } = useSession();
  const [role, setRole] = useState<DemoRole>("student");
  return (
    <SafeAreaView className="flex-1 bg-background px-5">
      <View className="flex-row justify-end gap-2 pt-2">
        {LANGUAGES.map((l) => (
          <Button key={l.code} size="sm" variant={l.code === lang ? "secondary" : "ghost"} onPress={() => setLang(l.code)}>
            <Button.Label>{l.code.toUpperCase()}</Button.Label>
          </Button>
        ))}
      </View>
      <View className="flex-1 justify-center gap-6">
        <View className="items-center gap-3">
          <View className="h-16 w-16 rounded-3xl bg-accent items-center justify-center">
            <Icon name="school" size={32} color="#fff" />
          </View>
          <Text className="text-3xl font-bold text-foreground">Student TM</Text>
          <Text className="text-muted text-center">{t("m.offlineDemo")}</Text>
        </View>
        <Text className="text-sm text-muted px-1">{t("m.chooseRole")}</Text>
        <RadioGroup value={role} onValueChange={(v) => { tap(); setRole(v as DemoRole); }} className="gap-3">
          {DEMO_ACCOUNTS.map((a) => (
            <Card key={a.role}>
              <Card.Body>
                <RadioGroup.Item value={a.role}>
                  <View className="flex-row items-center gap-3 flex-1">
                    <View className="h-10 w-10 rounded-full items-center justify-center" style={{ backgroundColor: a.color + "22" }}>
                      <Icon name={a.role === "student" ? "person" : a.role === "teacher" ? "easel" : "shield-checkmark"} color={a.color} />
                    </View>
                    <View className="flex-1">
                      <Text className="text-foreground font-semibold capitalize">{a.role}</Text>
                      <Text className="text-muted text-xs">{a.email}</Text>
                    </View>
                  </View>
                  <Radio />
                </RadioGroup.Item>
              </Card.Body>
            </Card>
          ))}
        </RadioGroup>
      </View>
      <Button size="lg" className="mb-4" onPress={() => signIn(role)}>
        <Button.Label>{t("m.continue")}</Button.Label>
      </Button>
    </SafeAreaView>
  );
}
