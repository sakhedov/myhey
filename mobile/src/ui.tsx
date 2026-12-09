import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { Card, Chip, ListGroup, PressableFeedback } from "heroui-native";
import type { ComponentProps, ReactNode } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useState } from "react";
import Svg, { Circle } from "react-native-svg";
import { useCSSVariable } from "uniwind";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const fg = useCSSVariable("--color-foreground") as string | undefined;
  return <Ionicons name={name} size={size} color={color ?? fg ?? "#fff"} />;
}

export const tap = () => void Haptics.selectionAsync();

/** Scrollable page with large title and pull-to-refresh. */
export function Screen({ title, subtitle, children }: { title?: string; subtitle?: string; children: ReactNode }) {
  const [refreshing, setRefreshing] = useState(false);
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="px-4 pb-28 pt-2 gap-4"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); setTimeout(() => setRefreshing(false), 600); }}
        />
      }
    >
      {title ? (
        <View className="pt-2">
          <Text className="text-3xl font-bold text-foreground">{title}</Text>
          {subtitle ? <Text className="text-muted mt-1">{subtitle}</Text> : null}
        </View>
      ) : null}
      {children}
    </ScrollView>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text className="text-xs uppercase tracking-wider text-muted px-1 mt-2">{children}</Text>;
}

export type Row = {
  key: string;
  title: string;
  description?: string;
  icon?: IconName;
  iconColor?: string;
  right?: ReactNode;
  onPress?: () => void;
};

export function List({ rows }: { rows: Row[] }) {
  return (
    <ListGroup>
      {rows.map((r) => (
        <ListGroup.Item key={r.key} onPress={r.onPress ? () => { tap(); r.onPress!(); } : undefined}>
          {r.icon ? (
            <ListGroup.ItemPrefix>
              <View className="h-9 w-9 rounded-xl items-center justify-center" style={{ backgroundColor: (r.iconColor ?? "#3B82F6") + "22" }}>
                <Icon name={r.icon} size={18} color={r.iconColor ?? "#3B82F6"} />
              </View>
            </ListGroup.ItemPrefix>
          ) : null}
          <ListGroup.ItemContent>
            <ListGroup.ItemTitle>{r.title}</ListGroup.ItemTitle>
            {r.description ? <ListGroup.ItemDescription>{r.description}</ListGroup.ItemDescription> : null}
          </ListGroup.ItemContent>
          {r.right ?? (r.onPress ? <ListGroup.ItemSuffix /> : null)}
        </ListGroup.Item>
      ))}
    </ListGroup>
  );
}

export function StatusChip({ label, color }: { label: string; color: "accent" | "default" | "success" | "warning" | "danger" }) {
  return (
    <Chip size="sm" variant="soft" color={color}>
      <Chip.Label>{label}</Chip.Label>
    </Chip>
  );
}

export function Stat({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <Card className="flex-1">
      <Card.Body className="gap-1">
        <Text className="text-2xl font-bold" style={{ color: color }}>
          <Text className={color ? "" : "text-foreground"}>{value}</Text>
        </Text>
        <Text className="text-muted text-xs">{label}</Text>
      </Card.Body>
    </Card>
  );
}

export function ProgressBar({ value, color = "#3B82F6" }: { value: number; color?: string }) {
  return (
    <View className="h-2 rounded-full bg-default overflow-hidden">
      <View style={{ width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: color }} className="h-full rounded-full" />
    </View>
  );
}

/** Focus element: progress ring. */
export function Ring({ progress, size = 132, color = "#3B82F6", children }: { progress: number; size?: number; color?: string; children?: ReactNode }) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color + "33"} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, progress)))} />
      </Svg>
      {children}
    </View>
  );
}

export function Tile({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  return (
    <PressableFeedback className="w-[31%]" onPress={() => { tap(); onPress(); }}>
      <Card>
        <Card.Body className="items-center gap-2 py-1">
          <View className="h-10 w-10 rounded-2xl items-center justify-center" style={{ backgroundColor: color + "22" }}>
            <Icon name={icon} color={color} />
          </View>
          <Text numberOfLines={1} className="text-xs text-foreground">{label}</Text>
        </Card.Body>
      </Card>
    </PressableFeedback>
  );
}
