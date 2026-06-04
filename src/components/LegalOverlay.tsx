import { useEffect, useRef, useState } from 'react';
import type { AnimationEvent } from 'react';
import { createPortal } from 'react-dom';

type LegalDoc = { title: string; body: string[] };

// Placeholder copy. Replace the body strings with the real legal text later — this object is the only thing you need to edit.
const LEGAL_DOCS: Record<string, LegalDoc> = {
  'terms-of-service': {
    title: 'Terms of Service',
    body: [
      'This text is placeholder. The final Terms of Service will be entered here before launch.',
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.',
    ],
  },
  'privacy-policy': {
    title: 'Privacy Policy',
    body: [
      'This text is placeholder. The final Privacy Policy will be entered here before launch.',
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
    ],
  },
  'contact': {
    title: 'Contact',
    body: [
      'This text is placeholder. Contact details will be entered here before launch.',
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
    ],
  },
  'ai-use': {
    title: 'AI Use',
    body: [
      'This text is placeholder. The final AI Use statement will be entered here before launch.',
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
    ],
  },
  'terms-of-disclosure': {
    title: 'Terms of Disclosure',
    body: [
      'This text is placeholder. The final Terms of Disclosure will be entered here before launch.',
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
    ],
  },
  'api-use': {
    title: 'API Use',
    body: [
      'This text is placeholder. The final API Use terms will be entered here before launch.',
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
    ],
  },
};

type Props = { doc: string | null; onClose: () => void };

export default function LegalOverlay({ doc, onClose }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);

  // Reset the closing flag whenever a new doc opens.
  useEffect(() => { setClosing(false); }, [doc]);

  useEffect(() => {
    if (!doc) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const isInsidePanel = (target: EventTarget | null) =>
      !!(panelRef.current && target instanceof Node && panelRef.current.contains(target));

    const onWheelOrTouch = (e: Event) => {
      if (!isInsidePanel(e.target)) e.preventDefault();
      e.stopImmediatePropagation();
    };

    const navKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); setClosing(true); return; }
      if (navKeys.has(e.key)) e.stopImmediatePropagation();
    };

    window.addEventListener('wheel', onWheelOrTouch, { capture: true, passive: false });
    window.addEventListener('touchmove', onWheelOrTouch, { capture: true, passive: false });
    window.addEventListener('keydown', onKeyDown, true);

    panelRef.current?.focus();

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('wheel', onWheelOrTouch, true);
      window.removeEventListener('touchmove', onWheelOrTouch, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [doc]);

  if (!doc) return null;
  const entry = LEGAL_DOCS[doc];
  if (!entry) return null;

  // When the closing fade-out finishes on the backdrop itself, actually unmount.
  const handleAnimEnd = (e: AnimationEvent<HTMLDivElement>) => {
    if (closing && e.target === e.currentTarget) onClose();
  };

  return createPortal(
    <div
      className={`legal-overlay-backdrop${closing ? ' is-closing' : ''}`}
      role="presentation"
      onAnimationEnd={handleAnimEnd}
    >
      <button type="button" className="legal-overlay-close" onClick={() => setClosing(true)} aria-label="Close">
        &times;
      </button>
      <div
        className="legal-overlay-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-overlay-title"
        tabIndex={-1}
        ref={panelRef}
      >
        <div className="legal-overlay-inner">
          <div className="legal-overlay-eyebrow">Loravo</div>
          <h2 className="legal-overlay-title" id="legal-overlay-title">{entry.title}</h2>
          <div className="legal-overlay-rule" aria-hidden="true" />
          <div className="legal-overlay-body">
            {entry.body.map((p, i) => (<p key={i}>{p}</p>))}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
