import { useEffect, useRef, useState } from 'react';

export function useContainerWidth(options = {}) {
  const {
    minWidth = 300,
    maxWidth = Infinity,
    fallbackWidth = 760,
  } = options;
  const ref = useRef(null);
  const [width, setWidth] = useState(fallbackWidth);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return undefined;
    }

    function updateWidth(measured) {
      if (!Number.isFinite(measured) || measured <= 0) {
        return;
      }
      const nextWidth = Math.max(minWidth, Math.min(maxWidth, Math.floor(measured)));
      setWidth((current) => (current === nextWidth ? current : nextWidth));
    }

    updateWidth(element.getBoundingClientRect().width);
    let observer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        updateWidth(entries[0]?.contentRect?.width);
      });
      observer.observe(element);
    }
    const handleWindowResize = () => updateWidth(element.getBoundingClientRect().width);
    window.addEventListener('resize', handleWindowResize);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', handleWindowResize);
    };
  }, [minWidth, maxWidth, fallbackWidth]);

  return [ref, width];
}

export default useContainerWidth;
