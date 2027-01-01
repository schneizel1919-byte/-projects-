import Modal from './Modal';

const ConfirmModal = ({
  isOpen,
  title = 'İŞLEMİ ONAYLA',
  message = 'Bu işlemi gerçekleştirmek istediğinize emin misiniz?',
  confirmLabel = 'SİL',
  cancelLabel = 'İPTAL',
  danger = true,
  onConfirm,
  onClose,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="440px">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <p
          style={{
            margin: 0,
            fontSize: '13.5px',
            lineHeight: 1.65,
            color: 'var(--text-muted)',
          }}
        >
          {message}
        </p>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '10px',
            paddingTop: '16px',
            borderTop: '1px solid var(--gray-border)',
          }}
        >
          <button type="button" className="btn-outline" onClick={onClose}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={danger ? 'btn-danger' : 'btn-primary'}
            style={{ padding: '10px 20px' }}
            onClick={() => {
              onConfirm?.();
              onClose?.();
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default ConfirmModal;
