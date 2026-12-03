export const metadata = {
  title: "AI Creative Earnings · 3D Glass UI Preview",
};

export default function UiPreviewPage() {
  return (
    <main style={{ position: "fixed", inset: 0, background: "#030717" }}>
      <iframe
        title="AI Creative Earnings 3D Glass UI"
        src="/ai-creative-earnings-ui.html"
        style={{ width: "100%", height: "100%", border: 0, display: "block" }}
        allow="clipboard-write"
      />
    </main>
  );
}
