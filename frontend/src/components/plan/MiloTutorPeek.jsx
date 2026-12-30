import { useEffect, useState, useRef } from 'react';
import miloIdleImg from '../../assets/milo-prof-idle.png';
import miloTeachingGif from '../../assets/milo-prof-teaching.gif';

/**
 * Simple two-state Milo professor mascot inside the top-right corner of the Teaching box:
 *  - Standing still (idle PNG) by default
 *  - Teaching animation (trimmed GIF) ONLY while a question is asked / answered
 */
export default function MiloTutorPeek({
  isDark,
  tutorEvent,
  onAskFocus,
}) {
  const [teaching, setTeaching] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!tutorEvent || !tutorEvent.id) return;
    setTeaching(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    // Keep teaching animation active while thinking/speaking, then return to standing still
    const durationMs = tutorEvent.persist ? 6000 : 3200;
    timerRef.current = setTimeout(() => setTeaching(false), durationMs);
  }, [tutorEvent?.id, tutorEvent?.persist]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <button
      type="button"
      onClick={() => onAskFocus?.()}
      aria-label="Milo professor"
      className="relative shrink-0 w-20 h-20 rounded-2xl overflow-hidden border-0 p-0 cursor-pointer select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{
        background: 'transparent',
        boxShadow: isDark
          ? '0 10px 24px -14px rgba(0,0,0,0.85)'
          : '0 8px 20px -14px rgba(9,9,11,0.28)',
      }}
    >
      <img
        src={teaching ? miloTeachingGif : miloIdleImg}
        alt="Milo professor"
        draggable={false}
        className="w-full h-full object-cover pointer-events-none block"
      />
    </button>
  );
}
