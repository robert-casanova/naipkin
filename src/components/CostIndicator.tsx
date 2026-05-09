interface Props {
  totalCostUsd: number;
}

export default function CostIndicator({ totalCostUsd }: Props) {
  const fmt = (n: number) =>
    n < 0.001 ? "~$0.000" : `~$${n.toFixed(3)}`;

  return (
    <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
      {fmt(totalCostUsd)} est.
    </div>
  );
}
