"use client";

import { Canvas } from "@react-three/fiber";
import { Container, Fullscreen, Text } from "@react-three/uikit";
import { Button } from "@react-three/uikit-default";

type DashboardTab = "home" | "opportunities" | "production" | "assistants" | "account";

type Props = {
  activeTab: DashboardTab;
  onNavigate: (tab: DashboardTab) => void;
  onClose: () => void;
};

const navigation: { id: DashboardTab; label: string; symbol: string }[] = [
  { id: "home", label: "خانه", symbol: "⌂" },
  { id: "opportunities", label: "فرصت‌های درآمد", symbol: "✧" },
  { id: "production", label: "تولید و سفارش‌ها", symbol: "▣" },
  { id: "assistants", label: "دستیارها", symbol: "✳" },
  { id: "account", label: "حساب من", symbol: "◉" },
];

export default function DashboardUIKitMenu({ activeTab, onNavigate, onClose }: Props) {
  return (
    <Canvas
      className="uikit-menu-canvas"
      dpr={[1, 1.5]}
      gl={{ alpha: false, antialias: true, powerPreference: "low-power", localClippingEnabled: true }}
      camera={{ position: [0, 0, 5], fov: 50 }}
      style={{ width: "100%", height: "100%", touchAction: "none" }}
    >
      <ambientLight intensity={0.8} />
      <Fullscreen
        flexDirection="column"
        alignItems="stretch"
        padding={18}
        gap={12}
        backgroundColor="#0e131c"
      >
        <Container flexDirection="row" alignItems="center" gap={10} paddingBottom={18} borderBottomWidth={1} borderColor="#293345">
          <Container width={42} height={42} borderRadius={13} backgroundColor="#5541a2" alignItems="center" justifyContent="center">
            <Text fontSize={25} color="#ffffff">✳</Text>
          </Container>
          <Container flexDirection="column" flexGrow={1} gap={2}>
            <Text fontSize={17} fontWeight="bold" color="#f2f4fb">CreativeOps</Text>
            <Text fontSize={9} letterSpacing={1.4} color="#9aa6bb">AI EARNINGS STUDIO</Text>
          </Container>
          <Button size="icon" variant="ghost" onClick={onClose}>
            <Text color="#cbd5e1" fontSize={19}>×</Text>
          </Button>
        </Container>

        <Text color="#8592a8" fontSize={10} fontWeight="bold" letterSpacing={1.3} marginTop={5} marginBottom={2}>
          منوی اصلی
        </Text>

        <Container flexDirection="column" gap={7} flexGrow={1}>
          {navigation.map((item) => (
            <Button
              key={item.id}
              variant={activeTab === item.id ? "secondary" : "ghost"}
              size="lg"
              width="100%"
              justifyContent="flex-start"
              paddingX={14}
              paddingY={13}
              onClick={() => onNavigate(item.id)}
            >
              <Container flexDirection="row" alignItems="center" gap={13}>
                <Text fontSize={20} color={activeTab === item.id ? "#d4c5ff" : "#aab5c6"}>{item.symbol}</Text>
                <Text fontSize={14} color={activeTab === item.id ? "#f0eaff" : "#b5c0d0"}>{item.label}</Text>
              </Container>
            </Button>
          ))}
        </Container>

        <Container flexDirection="row" alignItems="center" gap={11} paddingTop={16} borderTopWidth={1} borderColor="#293345">
          <Container width={38} height={38} borderRadius={19} backgroundColor="#26364c" alignItems="center" justifyContent="center">
            <Text fontSize={12} fontWeight="bold" color="#b8d3ff">AI</Text>
          </Container>
          <Container flexDirection="column" gap={2}>
            <Text fontSize={12} fontWeight="bold" color="#f1f4fa">AI Creative Earnings</Text>
            <Text fontSize={10} color="#8e9bb0">فضای کاری شخصی</Text>
          </Container>
        </Container>
      </Fullscreen>
    </Canvas>
  );
}
