// Styles loaded globally via app/layout.tsx (Next.js allows global CSS only there).

/* Figma Ask TeamBaze AI banner: greeting, prompt pill, model tag, action chips. */
export function AiBanner() {
  return (
    <section className="tb-ai" aria-labelledby="tb-ai-title">
      <div className="tb-ai__head">
        <h2 className="tb-ai__title" id="tb-ai-title">
          Good morning, Alex
        </h2>
        <span className="tb-ai__live">Ask TeamBaze — Demo</span>
      </div>
      <p className="tb-ai__prompt">
        Your squads, fixtures, fees and compliance at a glance. Ask anything to get started with
        your club operations today.
      </p>
      <div className="tb-ai__chips" aria-label="Suggested actions (non-functional demo)">
        <span className="tb-ai__chip">Who is unavailable this weekend?</span>
        <span className="tb-ai__chip">Create a training session</span>
        <span className="tb-ai__chip">Show outstanding member fees</span>
        <span className="tb-ai__chip">Summarise expiring medical records</span>
      </div>
    </section>
  );
}
