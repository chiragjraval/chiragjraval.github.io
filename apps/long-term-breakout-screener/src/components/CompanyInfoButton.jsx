import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

function Field({ label, value }) {
  if (!value) return null;
  return (
    <div className="ltb-company-info-field">
      <span className="ltb-company-info-label">{label}</span>
      <span className="ltb-company-info-value">{value}</span>
    </div>
  );
}

export default function CompanyInfoButton({ stock, dataClient }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const [detail, setDetail] = useState(null);
  const [status, setStatus] = useState('idle');
  const btnRef = useRef(null);
  const popRef = useRef(null);

  const companyName = stock?.companyName || stock?.name || stock?.companyCode || 'Company';
  const companyCode = stock?.companyCode || null;
  const detailFile = stock?.detailFile || null;

  useEffect(() => {
    if (!open) return undefined;
    const onDocMouseDown = (event) => {
      if (btnRef.current?.contains(event.target) || popRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onDocKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onDocKeyDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onDocKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  useEffect(() => {
    setDetail(null);
    setStatus('idle');
  }, [detailFile, dataClient]);

  useEffect(() => {
    if (!open || !detailFile || !dataClient?.loadDetail) return undefined;
    const cached = dataClient.peekDetail?.(detailFile);
    if (cached) {
      setDetail(cached);
      setStatus('loaded');
      return undefined;
    }
    let active = true;
    setStatus('loading');
    const controller = new AbortController();
    dataClient.loadDetail(detailFile, { signal: controller.signal })
      .then((data) => {
        if (!active) return;
        setDetail(data);
        setStatus('loaded');
      })
      .catch((error) => {
        if (!active || error?.name === 'AbortError') return;
        setStatus('error');
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [open, detailFile, dataClient]);

  const openPopover = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 340;
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - width - 8));
    const top = Math.min(rect.bottom + 6, Math.max(8, window.innerHeight - 160));
    setPos({ top, left });
    setOpen((v) => !v);
  };

  const description = stock?.description || detail?.entity?.description || null;
  const selectedExchange = detail?.selectedExchange || stock?.selectedExchange || null;
  const selectedSymbol = detail?.selectedSymbol || stock?.selectedSymbol || null;
  const nseCode = selectedExchange === 'NSE' ? selectedSymbol : (stock?.nseSymbol || null);
  const bseCode = selectedExchange === 'BSE' ? selectedSymbol : (stock?.bseSymbol || null);

  return (
    <>
      <span
        ref={btnRef}
        role="button"
        tabIndex={0}
        className="ltb-info-icon ltb-watchlist-info"
        aria-label={`Company info: ${companyName}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={openPopover}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { openPopover(e); } e.stopPropagation(); }}
      >
        i
      </span>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={popRef}
          className="ltb-company-info-popover"
          role="dialog"
          aria-label={`Company info: ${companyName}`}
          style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="ltb-company-info-head">
            <span className="ltb-company-info-title">Company info</span>
            <button type="button" className="ltb-mapping-popover-close" aria-label="Close company info" onClick={(e) => { e.stopPropagation(); setOpen(false); }}>x</button>
          </div>
          <Field label="Company name" value={companyName} />
          <Field label="Company code" value={companyCode} />
          <Field label="NSE code" value={nseCode} />
          <Field label="BSE code" value={bseCode} />
          {!nseCode && !bseCode && selectedSymbol && <Field label="Symbol" value={`${selectedSymbol}${selectedExchange ? ` (${selectedExchange})` : ''}`} />}
          {description && <Field label="Description" value={description} />}
          {!description && status === 'loading' && <p className="ltb-company-info-loading">Loading details...</p>}
          {!description && status === 'error' && <p className="ltb-company-info-loading">Details unavailable.</p>}
        </div>,
        document.body,
      )}
    </>
  );
}
