/* Loading state for server-rendered club data. Keeps the Figma frame stable. */
export default function DashboardLoading() {
  return (
    <div className="tb-page" aria-busy="true" aria-label="Loading club data">
      <div className="tb-kpis">
        {[0, 1, 2, 3].map((i) => (
          <div className="tb-skeleton tb-skeleton--kpi" key={i} />
        ))}
      </div>
      <div className="tb-split">
        <div className="tb-stack">
          <div className="tb-skeleton tb-skeleton--card" />
        </div>
        <div className="tb-stack">
          <div className="tb-skeleton tb-skeleton--card" />
        </div>
      </div>
    </div>
  );
}
