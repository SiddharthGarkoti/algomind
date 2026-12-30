import { useEffect, useState, useRef } from 'react';
import miloImg from '../../assets/milo.png';

const PERIODIC_RAISE_MS = 5 * 60 * 1000; // Every 5 minutes

/**
 * Pure mascot gimmick inside the top-right corner of the Teaching box.
 * Transparent cat + teacher top hat + wooden teaching staff.
 * Zero text, zero background box — simply raises the staff whenever a question is asked.
 */
export default function MiloTutorPeek({
  isDark,
  tutorEvent,
  onAskFocus,
}) {
  const [staffRaised, setStaffRaised] = useState(false);
  const raiseTimerRef = useRef(null);

  const raiseStaff = (durationMs = 1900) => {
    setStaffRaised(true);
    if (raiseTimerRef.current) clearTimeout(raiseTimerRef.current);
    raiseTimerRef.current = setTimeout(() => setStaffRaised(false), durationMs);
  };

  // Raise staff whenever a question is asked / Milo is thinking or speaking
  useEffect(() => {
    if (!tutorEvent || !tutorEvent.id) return;
    raiseStaff(tutorEvent.persist ? 2600 : 1800);
  }, [tutorEvent?.id, tutorEvent?.persist]);

  // Subtle periodic staff lift once every 5 minutes
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') raiseStaff(1800);
    }, PERIODIC_RAISE_MS);
    return () => {
      clearInterval(id);
      if (raiseTimerRef.current) clearTimeout(raiseTimerRef.current);
    };
  }, []);

  const hatFill = isDark ? '#0A0A0C' : '#18181B';
  const hatStroke = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(9,9,11,0.35)';
  const hatBand = isDark ? '#A78BFA' : '#7C3AED';
  const staffColor = isDark ? '#D4A85E' : '#92400E';
  const tipColor = isDark ? '#F4F4F5' : '#18181B';

  return (
    <button
      type="button"
      onClick={() => {
        raiseStaff(1600);
        onAskFocus?.();
      }}
      aria-label="Milo teacher mascot"
      className="relative shrink-0 w-16 h-16 bg-transparent border-0 p-0 cursor-pointer select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 rounded-xl"
      style={{ background: 'transparent' }}
    >
      <div className="milo-bob relative w-full h-full flex items-end justify-center">
        {/* Teacher Top Hat SVG perched over Milo's ears */}
        <svg
          viewBox="0 0 64 30"
          className="absolute -top-2 left-1/2 w-11 h-5 z-10 pointer-events-none"
          style={{ transform: 'translateX(-50%) rotate(-8deg)' }}
          aria-hidden="true"
        >
          <rect x="17" y="4" width="30" height="17" rx="3" fill={hatFill} stroke={hatStroke} strokeWidth="1.2" />
          <rect x="17" y="15.5" width="30" height="3.6" fill={hatBand} />
          <ellipse cx="32" cy="22" rx="25" ry="4" fill={hatFill} stroke={hatStroke} strokeWidth="1.2" />
        </svg>

        {/* Transparent Milo Cat Mascot (zero white box, zero border) */}
        <img
          src={miloImg}
          alt="Milo"
          draggable={false}
          className="w-12 h-12 object-contain pointer-events-none"
          style={{
            background: 'transparent',
            filter: isDark ? 'drop-shadow(0 6px 12px rgba(0,0,0,0.45))' : 'drop-shadow(0 4px 10px rgba(9,9,11,0.16))',
          }}
        />

        {/* Wooden Teaching Staff SVG — pulls smoothly upward when a question is asked */}
        <svg
          viewBox="0 0 24 62"
          className={`milo-staff${staffRaised ? ' milo-staff-raised' : ''} absolute -left-1.5 bottom-0 w-5 h-14 z-10 pointer-events-none`}
          aria-hidden="true"
        >
          <path
            d="M17 10 C17 4, 9 4, 9 10 L9 57"
            fill="none"
            stroke={staffColor}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="9" cy="57.5" r="2.2" fill={tipColor} />
        </svg>
      </div>
    </button>
  );
}
