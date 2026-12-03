"use client";

type DashboardTab = "home" | "opportunities" | "production" | "assistants" | "account";

type Props = {
  activeTab: DashboardTab;
  menuOpen: boolean;
  onSelect: (tab: DashboardTab) => void;
  onClose: () => void;
};

// Navigation structure is ported from PMNDRS' official react-three-examples
// gallery Layout.tsx. Only the five destination labels/actions belong to this app.
const items: { id: DashboardTab; label: string; icon: string }[] = [
  { id: "home", label: "خانه", icon: "⌂" },
  { id: "opportunities", label: "فرصت‌های درآمد", icon: "⌕" },
  { id: "production", label: "تولید و سفارش‌ها", icon: "▧" },
  { id: "assistants", label: "دستیارها", icon: "✳" },
  { id: "account", label: "حساب من", icon: "◎" },
];

export default function PMNDRSGallerySidebar({ activeTab, menuOpen, onSelect, onClose }: Props) {
  return (
    <>
      {menuOpen && <button type="button" className="pmndrs-gallery-backdrop" aria-label="بستن منو" onClick={onClose} />}
      <aside className={`pmndrs-gallery-sidebar ${menuOpen ? "is-open" : ""}`} dir="rtl">
        <div className="pmndrs-gallery-brand">
          <span className="pmndrs-gallery-mark">✳</span>
          <span><strong>AI Creative Earnings</strong><small>WORKSPACE</small></span>
          <button type="button" className="pmndrs-gallery-close" aria-label="بستن منو" onClick={onClose}>×</button>
        </div>
        <div className="pmndrs-gallery-section-label">منوی اصلی</div>
        <nav className="pmndrs-gallery-nav" aria-label="منوی اصلی">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={activeTab === item.id ? "page" : undefined}
              className={`pmndrs-gallery-link ${activeTab === item.id ? "is-active" : ""}`}
              onClick={() => { onSelect(item.id); onClose(); }}
            >
              <span className="pmndrs-gallery-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="pmndrs-gallery-footer">
          <span className="pmndrs-gallery-avatar">AI</span>
          <span><strong>AI Creative Earnings</strong><small>فضای کاری شخصی</small></span>
        </div>
      </aside>
    </>
  );
}
