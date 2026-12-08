/**
 * Visualisasi grafik SVG bersih bertoken tunggal (tanpa library berat).
 * Cocok untuk tren harian/mingguan pada Ringkasan Bisnis & Platform Admin.
 */

export type BarDatum = {
  label: string;
  value: number;
  hint?: string;
};

export function MiniBarChart({
  data,
  tone = "accent",
  height = 148,
  emptyLabel = "Belum ada data tren"
}: {
  data: BarDatum[];
  tone?: "accent" | "live";
  height?: number;
  emptyLabel?: string;
}) {
  if (!data.length) {
    return (
      <div
        className="card card--flat"
        style={{
          padding: "var(--space-xl)",
          textAlign: "center",
          color: "var(--color-muted)",
          fontSize: "var(--text-sm)"
        }}
      >
        {emptyLabel}
      </div>
    );
  }

  const max = Math.max(1, ...data.map(d => d.value));
  const color = tone === "live" ? "var(--color-emerald)" : "var(--color-accent)";

  return (
    <div className="mini-chart" style={{ minHeight: height }}>
      <div className="mini-chart__bars" style={{ height: height - 28 }}>
        {data.map((item, idx) => {
          const pct = Math.max(item.value > 0 ? 8 : 2, Math.round((item.value / max) * 100));
          return (
            <div key={`${item.label}-${idx}`} className="mini-chart__col" title={item.hint ?? `${item.label}: ${item.value}`}>
              <div className="mini-chart__track">
                <div
                  className="mini-chart__fill"
                  style={{
                    height: `${pct}%`,
                    background: item.value > 0 ? color : "var(--color-rule)"
                  }}
                />
              </div>
              <span className="mini-chart__label fig">{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
