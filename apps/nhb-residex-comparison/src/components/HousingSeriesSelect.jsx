import { useEffect, useRef, useState } from 'react';

export default function HousingSeriesSelect({ options, selectedIds, onToggle }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const selected = options.filter((item) => selectedIds.includes(item.id));

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handleDocumentPointerDown(event) {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleDocumentKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown);
    document.addEventListener('keydown', handleDocumentKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown);
      document.removeEventListener('keydown', handleDocumentKeyDown);
    };
  }, [open]);

  return (
    <div className="nhb-field nhb-series-field">
      <span className="form-label" id="nhb-series-label">Housing price series</span>
      <div className="nhb-multiselect" ref={rootRef}>
        <button
          type="button"
          className="nhb-multiselect-trigger"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby="nhb-series-label nhb-series-value"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="nhb-multiselect-value" id="nhb-series-value">
            {selected.length === 0 && <span className="nhb-multiselect-placeholder">Select series</span>}
            {selected.map((item) => (
              <span className="nhb-multiselect-chip" key={item.id}>
                <span
                  className="nhb-series-color"
                  style={{ '--series-color': item.color }}
                  aria-hidden="true"
                />
                {item.shortLabel ?? item.label}
              </span>
            ))}
          </span>
          <span className="nhb-multiselect-caret" aria-hidden="true">▾</span>
        </button>

        {open && (
          <div className="nhb-multiselect-menu" role="listbox" aria-multiselectable="true">
            <p className="nhb-muted nhb-multiselect-hint">
              Select one or more carpet-area series. Values are in INR per sq. ft.
            </p>
            {options.map((item) => (
              <label className="nhb-series-option" key={item.id}>
                <input
                  type="checkbox"
                  checked={selectedIds.includes(item.id)}
                  onChange={() => onToggle(item.id)}
                />
                <span
                  className="nhb-series-color"
                  style={{ '--series-color': item.color }}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
