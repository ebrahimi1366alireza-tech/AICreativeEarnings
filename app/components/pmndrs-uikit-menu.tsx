"use client";

import { Canvas } from "@react-three/fiber";
import { Fullscreen, Text } from "@react-three/uikit";
import { Tabs, TabsList, TabsTrigger } from "@react-three/uikit-default";
import Dashboard3DIcons from "./dashboard-3d-icons";

type DashboardTab = "home" | "opportunities" | "production" | "assistants" | "account";

type Props = {
  activeTab: DashboardTab;
  onSelect: (tab: DashboardTab) => void;
  onClose: () => void;
};

const items: { id: DashboardTab; label: string }[] = [
  { id: "home", label: "خانه" },
  { id: "opportunities", label: "فرصت‌های درآمد" },
  { id: "production", label: "تولید و سفارش‌ها" },
  { id: "assistants", label: "دستیارها" },
  { id: "account", label: "حساب من" },
];

export default function PMNDRSUikitMenu({ activeTab, onSelect, onClose }: Props) {
  return (
    <div className="pmndrs-uikit-menu" dir="rtl">
      <Dashboard3DIcons />
      <div className="pmndrs-uikit-menu-tabs">
        <Canvas
          dpr={1}
          gl={{ localClippingEnabled: true, alpha: true, antialias: true }}
          camera={{ position: [0, 0, 18], fov: 35 }}
          style={{ width: "100%", height: "100%", touchAction: "pan-y" }}
        >
          <Fullscreen flexDirection="column" width="100%" height="100%" padding={8}>
            <Tabs
              value={activeTab}
              onValueChange={(value) => {
                if (items.some((item) => item.id === value)) {
                  onSelect(value as DashboardTab);
                  onClose();
                }
              }}
              flexDirection="column"
              width="100%"
              gap={8}
            >
              <TabsList flexDirection="column" width="100%" gap={8}>
                {items.map((item) => (
                  <TabsTrigger
                    key={item.id}
                    value={item.id}
                    width="100%"
                    paddingX={14}
                    paddingY={13}
                    justifyContent="flex-start"
                  >
                    <Text fontSize={15} lineHeight="22px" textAlign="right">
                      {item.label}
                    </Text>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </Fullscreen>
        </Canvas>
      </div>
    </div>
  );
}
