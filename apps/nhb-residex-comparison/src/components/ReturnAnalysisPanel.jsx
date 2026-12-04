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

function formatQuarterShort(value) {
  if (!value) {
    return '';
  }
  const [year, month] = value.split('-');
  return `${year.slice(-2)} Q${Math.ceil(Number(month) / 3)}`;
}

function formatQuarterRange(start, end) {
  if (!start || !end) {
    return 'Selected window';
  }
  return `${formatQuarterShort(start)} → ${formatQuarterShort(end)}`;
}

function earliestDate(rows, key) {
  return rows
    .map((row) => row[key])
    .filter(Boolean)
    .sort()[0] ?? null;
}

function latestDate(rows, key) {
  return rows
    .map((row) => row[key])
    .filter(Boolean)
    .sort()
    .at(-1) ?? null;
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
  const inceptionDate = earliestDate(analysis.rows, 'firstDate');
  const latestObservationDate = latestDate(analysis.rows, 'latestDate')
    ?? analysis.latestDate
    ?? analysis.endDate;
  const toLatestHeader = formatQuarterRange(analysis.selectedDate, latestObservationDate);
  const fromInceptionHeader = formatQuarterRange(inceptionDate, analysis.selectedDate);
  const windowHeader = formatQuarterRange(analysis.startDate, analysis.endDate);
  const fullPeriodHeader = formatQuarterRange(inceptionDate, latestObservationDate);
  const pointFullPeriodLatestDate = latestDate(analysis.rows, 'fullPeriodLatestDate')
    ?? latestObservationDate;
  const pointFullPeriodHeader = formatQuarterRange(inceptionDate, pointFullPeriodLatestDate);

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
          <button
            type="button"
            className="nhb-action-button"
            onClick={onClear}
            disabled={isFull}
          >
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
                  <th scope="col">{fromInceptionHeader}</th>
                  <th scope="col">{toLatestHeader}</th>
                  <th scope="col">{pointFullPeriodHeader}</th>
                </>
              ) : (
                <>
                  {!isFull && <th scope="col">{windowHeader}</th>}
                  <th scope="col">{fullPeriodHeader}</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {analysis.rows.map((row) => (
              <tr key={row.id}>
                <SeriesLabel row={row} isFull={isFull} />
                {isPoint ? (
                  <>
                    <td data-label={fromInceptionHeader}>
                      <ReturnPill value={row.inceptionToSelected} />
                    </td>
                    <td data-label={toLatestHeader}>
                      <ReturnPill value={row.selectedToLatest} />
                    </td>
                    <td data-label={pointFullPeriodHeader}>
                      <ReturnPill value={row.fullPeriodReturnPct} />
                    </td>
                  </>
                ) : (
                  <>
                    {!isFull && (
                      <td data-label={windowHeader}>
                        <ReturnPill value={row.returnPct} />
                      </td>
                    )}
                    <td data-label={fullPeriodHeader}>
                      <ReturnPill value={isFull ? row.returnPct : row.fullPeriodReturnPct} />
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="nhb-return-note">
        {isFull
          ? 'Full period compares each series’ first and last available observation. N/A means no usable observation.'
          : isPoint
            ? 'Columns show inception→selected, selected→latest, and inception→latest. N/A means no observation.'
            : 'Window covers selected quarters; full period compares first and latest. N/A means no observation.'}
      </p>
    </section>
  );
}
