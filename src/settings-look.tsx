import { Monitor, Moon, Sun } from "lucide-react";
import { Group } from "./settings-parts";
import { setTheme, useTheme, type Theme } from "./theme";
import { Segmented } from "./ui";

export function Look() {
  const { theme } = useTheme();
  return (
    <Group title="Giao diện" hint="Áp dụng cho trình duyệt này.">
      <Segmented<Theme>
        label="Giao diện"
        cards
        value={theme}
        onChange={setTheme}
        options={[
          { value: "system", label: "Theo máy", hint: "Đổi sáng tối cùng thiết bị", icon: <Monitor /> },
          { value: "light", label: "Sáng", icon: <Sun /> },
          { value: "dark", label: "Tối", icon: <Moon /> },
        ]}
      />
    </Group>
  );
}
