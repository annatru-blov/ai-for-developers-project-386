// PROTOTYPE: floating variant switcher. Throwaway, never merge into main.
import { useEffect } from "react";
import { useSearchParams } from "react-router";

export function PrototypeSwitcher({ variants }: { variants: { key: string; name: string }[] }) {
  const [params, setParams] = useSearchParams();
  const current = params.get("variant") ?? variants[0].key;
  const index = Math.max(
    0,
    variants.findIndex((v) => v.key === current),
  );

  const go = (delta: number) => {
    const next = variants[(index + delta + variants.length) % variants.length];
    const p = new URLSearchParams(params);
    p.set("variant", next.key);
    setParams(p, { replace: true });
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: prototype
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, params]);

  if (import.meta.env.PROD) return null;

  const btn: React.CSSProperties = {
    background: "transparent",
    color: "white",
    border: "none",
    fontSize: 18,
    cursor: "pointer",
    padding: "0 8px",
  };
  return (
    <div
      style={{
        position: "fixed",
        bottom: 16,
        left: "50%",
        transform: "translateX(-50%)",
        background: "#111",
        color: "white",
        borderRadius: 999,
        padding: "6px 10px",
        display: "flex",
        alignItems: "center",
        gap: 8,
        boxShadow: "0 6px 24px rgba(0,0,0,.35)",
        zIndex: 1000,
        fontFamily: "monospace",
        fontSize: 13,
      }}
    >
      <button type="button" style={btn} onClick={() => go(-1)}>
        ←
      </button>
      <span>
        {variants[index].key} ({variants[index].name})
      </span>
      <button type="button" style={btn} onClick={() => go(1)}>
        →
      </button>
    </div>
  );
}
