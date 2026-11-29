const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatDate(value) {
  return dateFormatter.format(new Date(`${value}T00:00:00Z`));
}

function formatQuarter(value) {
  const [year, month] = value.split('-');
  return `${year} Q${Math.ceil(Number(month) / 3)}`;
}

function formatPercent(value) {
  return Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function ReturnPill({ value }) {
  if (!Number.isFinite(value)) {
    return <span className="nhb-return-pill is-na">N/A</span>;
  }

  const rounded = Math.abs(value) < 0.005 ? 0 : value;
  const direction = rounded > 0 ? 'is-positive' : rounded < 0 ? 'is-negative' : 'is-neutral';
  const arrow = rounded > 0 ? '▲' : rounded < 0 ? '▼' : '—';
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';

  return (
    <span className={`nhb-return-pill ${direction}`}>
      <span aria-hidden="true">{arrow}</span>
      {sign}{formatPercent(rounded)}%
    </span>
  );
}

function SeriesLabel({ row, isFull }) {
  const meta = isFull && row.firstDate && row.latestDate
    ? `${formatQuarter(row.firstDate)} → ${formatQuarter(row.latestDate)}`
    : row.firstDate
      ? `from ${formatQuarter(row.firstDate)}`
      : null;

  return (
    <th scope="row" className="nhb-return-series-cell">
      <span className="nhb-return-series">
        <span
          className={`nhb-series-swatch${row.isBenchmark ? ' is-benchmark' : ''}`}
          style={{ '--swatch-color': row.color }}
          aria-hidden="true"
        />
        <span className="nhb-return-series-copy">
          <span className="nhb-return-series-name">{row.label}</span>
          {meta && <span className="nhb-return-series-meta">{meta}</span>}
        </span>
      </span>
    </th>
  );
}

export default function ReturnAnalysisPanel({ analysis, onClear }) {
  if (!analysis) {
    return null;
  }

  const isPoint = analysis.mode === 'point';
  const isFull = analysis.mode === 'full';

  return (
    <section
      className="nhb-return-card"
      aria-live="polite"
      aria-labelledby="nhb-return-heading"
    >
      <div className="nhb-return-header">
        <div>
          <h2 id="nhb-return-heading">Return analysis</h2>
          <p className="nhb-muted">
            {isPoint ? (
              <>
                Selected <strong>{formatQuarter(analysis.selectedDate)}</strong>
                {' '}({formatDate(analysis.selectedDate)}) · latest{' '}
                <strong>{formatQuarter(analysis.latestDate)}</strong>
                {' '}({formatDate(analysis.latestDate)})
              </>
            ) : isFull ? (
              <>
                <strong>Full period</strong> · first to last available observation
                for each series
              </>
            ) : (
              <>
                Window <strong>{formatQuarter(analysis.startDate)}</strong>
                {' '}→ <strong>{formatQuarter(analysis.endDate)}</strong>
                {' '}({formatDate(analysis.startDate)} – {formatDate(analysis.endDate)})
              </>
            )}
          </p>
        </div>
        {onClear && (
          <button type="button" className="nhb-action-button" onClick={onClear}>
            Clear selection
          </button>
        )}
      </div>

      <div className="nhb-return-table-wrap">
        <table className="nhb-return-table">
          <thead>
            <tr>
              <th scope="col">Series</th>
              {isPoint ? (
                <>
                  <th scope="col">Inception → selected</th>
                  <th scope="col">Selected → latest</th>
                </>
              ) : (
                <th scope="col">{isFull ? 'Full-period return' : 'Window return'}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {analysis.rows.map((row) => (
              <tr key={row.id}>
                <SeriesLabel row={row} isFull={isFull} />
                {isPoint ? (
                  <>
                    <td data-label="Inception → selected">
                      <ReturnPill value={row.inceptionToSelected} />
                    </td>
                    <td data-label="Selected → latest">
                      <ReturnPill value={row.selectedToLatest} />
                    </td>
                  </>
                ) : (
                  <td data-label={isFull ? 'Full-period return' : 'Window return'}>
                    <ReturnPill value={row.returnPct} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="nhb-return-note">
        {isFull
          ? 'Default view compares each series’ first and last available observation. N/A means the series has no usable observations.'
          : 'Returns use the first available value for each series. “Latest” is the last plotted quarter. N/A means no observation is available at that quarter.'}
      </p>
    </section>
  );
}
