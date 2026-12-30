import { useEffect, useState, useRef } from 'react';
import miloIdleImg from '../../assets/milo-prof-idle.png';
import miloTeachingAnim from '../../assets/milo-prof-teaching.webp';

/**
 * Transparent mirrored Milo professor mascot inside the top-right corner of the Teaching box:
 *  - Standing still (idle PNG) by default
 *  - Teaching animation (transparent animated WebP) ONLY when a question is asked / answered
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
      className="relative shrink-0 w-20 h-20 border-0 p-0 cursor-pointer select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 rounded-xl"
      style={{ background: 'transparent' }}
    >
      <img
        src={teaching ? miloTeachingAnim : miloIdleImg}
        alt="Milo professor"
        draggable={false}
        className="w-full h-full object-contain pointer-events-none block"
        style={{
          filter: isDark
            ? 'drop-shadow(0 8px 14px rgba(0,0,0,0.45))'
            : 'drop-shadow(0 6px 12px rgba(9,9,11,0.16))',
        }}
      />
    </button>
  );
}
