"use client";

export default function Loading() {
  return (
    <main className="sg-loading" aria-label="Loading page" aria-busy="true">
      <div className="sg-loading-inner">
        <div className="sg-skeleton sg-loading-brand" />
        <div className="sg-loading-heading">
          <div className="sg-skeleton sg-loading-title" />
          <div className="sg-skeleton sg-loading-subtitle" />
        </div>
        <div className="sg-loading-toolbar">
          <div className="sg-skeleton sg-loading-control" />
          <div className="sg-skeleton sg-loading-control sg-loading-control-short" />
        </div>
        <div className="sg-loading-stats">
          {[0, 1, 2].map((item) => (
            <div className="sg-loading-stat" key={item}>
              <div className="sg-skeleton sg-loading-stat-label" />
              <div className="sg-skeleton sg-loading-stat-value" />
            </div>
          ))}
        </div>
        <div className="sg-loading-section">
          <div className="sg-skeleton sg-loading-section-title" />
          <div className="sg-loading-cards">
            {[0, 1, 2, 3].map((item) => (
              <div className="sg-loading-card" key={item}>
                <div className="sg-skeleton sg-loading-thumb" />
                <div className="sg-loading-card-copy">
                  <div className="sg-skeleton sg-loading-card-title" />
                  <div className="sg-skeleton sg-loading-card-line" />
                  <div className="sg-skeleton sg-loading-card-line sg-loading-card-line-short" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
