import { platform, Text, View } from "nsh";
import { Button, Tooltip } from "nsh-ui";
import { Icon } from "nsh-icon";

export const touch = platform.os === "android" || platform.os === "ios";
export function Action(p: {
  label: string;
  icon: string;
  press: () => void;
  selected?: boolean;
  disabled?: boolean;
}) {
  return (
    <Button
      variant={p.selected ? "default" : "ghost"}
      selected={p.selected}
      class={touch ? "size-12" : "size-9"}
      iconOnly
      disabled={p.disabled}
      accessibilityLabel={p.label}
      tooltip={touch ? undefined : <Tooltip>{p.label}</Tooltip>}
      onPress={p.press}
    >
      <Icon icon={p.icon} size={touch ? 21 : 18} />
    </Button>
  );
}
export function Row(p: { icon: string; label: string; count?: number; active?: boolean; press: () => void }) {
  return (
    <Button
      variant={p.active ? "secondary" : "ghost"}
      selected={p.active}
      onPress={p.press}
      class={(touch ? "h-12" : "h-10") + (p.active ? " bg-accent text-accent-foreground" : "")}
      accessibilityLabel={p.label}
    >
      <View class="flex-row flex-1 items-center gap-3 min-w-0">
        <Icon icon={p.icon} size={17} />
        <Text class={p.active ? "flex-1 truncate font-semibold" : "flex-1 truncate"}>{p.label}</Text>
        <If when={!!p.count}>
          <Text class="text-xs text-muted-foreground">{String(p.count)}</Text>
        </If>
      </View>
    </Button>
  );
}
