import { useEffect, useState, useRef } from 'react';
import miloImg from '../../assets/milo.png';

const PERIODIC_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes
const AUTO_HIDE_MS = 7500;

export default function MiloTutorPeek({
  isDark,
  topicName,
  tutorEvent,
  onAskFocus,
}) {
  const [showBubble, setShowBubble] = useState(false);
  const [caption, setCaption] = useState('Ask me anytime.');
  const hideTimerRef = useRef(null);

  const scheduleHide = (ms = AUTO_HIDE_MS) => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setShowBubble(false), ms);
  };

  // Brief greeting on first mount so user sees Milo right away inside the card
  useEffect(() => {
    const enterTimer = setTimeout(() => {
      setCaption(`Ask me anything about ${topicName || 'this topic'}.`);
      setShowBubble(true);
      scheduleHide(6500);
    }, 450);
    return () => {
      clearTimeout(enterTimer);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // React to question/audio events from TeachingMentorPanel
  useEffect(() => {
    if (!tutorEvent || !tutorEvent.id) return;
    setCaption(tutorEvent.message || `Helping with ${topicName || 'this topic'}.`);
    setShowBubble(true);
    if (tutorEvent.persist) {
      if (hideTimerRef.current) { clearTimeout(hideTimerRef.current); hideTimerRef.current = null; }
    } else {
      scheduleHide(7000);
    }
  }, [tutorEvent?.id, tutorEvent?.message, tutorEvent?.persist, topicName]); // eslint-disable-line react-hooks/exhaustive-deps

  // Periodic gentle check-in once every 5 minutes
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setCaption(`Quick check-in on ${topicName || 'this topic'}.`);
      setShowBubble(true);
      scheduleHide(AUTO_HIDE_MS);
    }, PERIODIC_INTERVAL_MS);

    return () => {
      clearInterval(id);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [topicName]);

  const border = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(9,9,11,0.12)';
  const bubbleBg = isDark ? '#18181C' : '#F4F4F6';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const hatFill = '#09090B';
  const hatBand = isDark ? '#A78BFA' : '#7C3AED';
  const caneColor = isDark ? '#D4A85E' : '#92400E';
  const ferruleColor = isDark ? '#F4F4F5' : '#18181B';

  return (
    <div className="relative shrink-0 flex items-center gap-2.5">
      {/* Compact Speech Bubble to the LEFT of Milo (stays strictly inside the box) */}
      <div
        role="status"
        aria-live="polite"
        className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl max-w-[230px] transition-gpu ${
          showBubble
            ? 'opacity-100 translate-x-0 pointer-events-auto'
            : 'opacity-0 translate-x-2 pointer-events-none'
        }`}
        style={{
          background: bubbleBg,
          border: `1px solid ${border}`,
          color: textPri,
          transitionProperty: 'opacity, transform',
          transitionDuration: '280ms',
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <span className="text-[11px] leading-snug">{caption}</span>
        <button
          type="button"
          onClick={() => setShowBubble(false)}
          className="shrink-0 w-4 h-4 rounded flex items-center justify-center cursor-pointer opacity-60 hover:opacity-100"
          aria-label="Hide Milo tip"
        >
          <span className="material-symbols-outlined !text-[12px]">close</span>
        </button>
      </div>

      {/* Milo Tutor Avatar with Top Hat + Teaching Cane */}
      <button
        type="button"
        onClick={() => {
          onAskFocus?.();
          setCaption('Go ahead — type or speak below.');
          setShowBubble(true);
          scheduleHide(4000);
        }}
        className="relative shrink-0 w-16 h-16 cursor-pointer bg-transparent border-0 p-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        title="Ask Milo Tutor"
        aria-label="Ask Milo Tutor"
      >
        <div className="milo-bob relative w-full h-full flex items-end justify-center">
          {/* Tilted Tutor Top Hat SVG */}
          <svg
            viewBox="0 0 64 30"
            className="absolute -top-2.5 left-1/2 w-12 h-6 z-10 pointer-events-none"
            style={{ transform: 'translateX(-50%) rotate(-8deg)' }}
            aria-hidden="true"
          >
            <rect x="17" y="4" width="30" height="17" rx="3" fill={hatFill} stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
            <rect x="17" y="15.5" width="30" height="3.6" fill={hatBand} />
            <ellipse cx="32" cy="22" rx="25" ry="4" fill={hatFill} stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
          </svg>

          {/* Real Milo Cat Mascot */}
          <img
            src={miloImg}
            alt="Milo tutor"
            className="w-12 h-12 rounded-xl object-contain bg-white/95 p-0.5"
            style={{
              border: `1px solid ${border}`,
              boxShadow: isDark
                ? '0 8px 20px -10px rgba(0,0,0,0.8)'
                : '0 6px 16px -10px rgba(9,9,11,0.18)',
            }}
          />

          {/* Wooden Teaching Cane / Pointer Stick SVG */}
          <svg
            viewBox="0 0 24 56"
            className="milo-cane absolute -left-1.5 bottom-0 w-5 h-12 z-10 pointer-events-none"
            aria-hidden="true"
          >
            <path
              d="M17 9 C17 3.5, 9 3.5, 9 9 L9 51"
              fill="none"
              stroke={caneColor}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle cx="9" cy="51.5" r="2.1" fill={ferruleColor} />
          </svg>
        </div>
      </button>
    </div>
  );
}
