import { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CAMERA_EASE, EXIT_EASE, DURATIONS } from '../motion/motionConfig';

const Modal = ({ isOpen, onClose, title, children, maxWidth = '540px' }) => {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          data-studio-modal="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: DURATIONS.overlayIn, ease: CAMERA_EASE } }}
          exit={{ opacity: 0, transition: { duration: DURATIONS.overlayOut, ease: EXIT_EASE } }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'var(--overlay-bg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: { duration: DURATIONS.overlayIn, ease: CAMERA_EASE },
            }}
            exit={{
              opacity: 0,
              scale: 0.97,
              y: 6,
              transition: { duration: DURATIONS.overlayOut, ease: EXIT_EASE },
            }}
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              padding: '28px 32px',
              width: '100%',
              maxWidth,
              maxHeight: '90vh',
              overflowY: 'auto',
              border: '1px solid var(--gray-border-strong)',
              borderRadius: '0',
              position: 'relative',
              color: 'var(--text-color)',
              boxSizing: 'border-box',
              willChange: 'transform, opacity',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '24px',
                paddingBottom: '16px',
                borderBottom: '1px solid var(--gray-border)',
              }}
            >
              <h2
                style={{
                  fontSize: '10.5px',
                  fontWeight: '600',
                  fontFamily: 'var(--font-mono)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.22em',
                  margin: 0,
                  color: 'var(--text-pure)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <span style={{ display: 'inline-block', width: '7px', height: '7px', background: 'var(--accent-color)' }} />
                {title}
              </h2>
              <button
                onClick={onClose}
                style={{
                  background: 'none',
                  border: '1px solid transparent',
                  color: 'var(--text-dim)',
                  fontSize: '18px',
                  lineHeight: 1,
                  width: '30px',
                  height: '30px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '0',
                  cursor: 'pointer',
                  transition: 'color 0.14s ease, border-color 0.14s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.color = 'var(--text-pure)';
                  e.currentTarget.style.borderColor = 'var(--gray-border-strong)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.color = 'var(--text-dim)';
                  e.currentTarget.style.borderColor = 'transparent';
                }}
                title="Kapat (Esc)"
              >
                &times;
              </button>
            </div>

            {/* Modal Body */}
            <div>{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default Modal;
