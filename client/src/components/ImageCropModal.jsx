import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Cropper from 'react-easy-crop';
import { getCroppedImgFile } from '../utils/cropImage';
import { CAMERA_EASE, EXIT_EASE, DURATIONS } from '../motion/motionConfig';
import './ImageCropModal.css';

const ImageCropModal = ({
  isOpen,
  imageSrc,
  originalFileName = 'cropped-image.jpg',
  cropShape = 'rect', // 'rect' | 'round'
  aspect = 1, // 1 (square) or 16/5 (banner) or custom
  title = 'Görseli Kadrajla / Kırp',
  onCropComplete,
  onClose,
}) => {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleCropComplete = useCallback((croppedArea, croppedAreaPixels) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const handleConfirm = async () => {
    if (!croppedAreaPixels || !imageSrc) return;
    setIsProcessing(true);
    try {
      const croppedFile = await getCroppedImgFile(
        imageSrc,
        croppedAreaPixels,
        originalFileName
      );
      onCropComplete(croppedFile);
      onClose();
    } catch (error) {
      console.error('Kırpma hatası:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && imageSrc && (
        <motion.div
          className="crop-modal-overlay"
          data-studio-modal="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: DURATIONS.overlayIn, ease: CAMERA_EASE } }}
          exit={{ opacity: 0, transition: { duration: DURATIONS.overlayOut, ease: EXIT_EASE } }}
          onClick={onClose}
        >
          <motion.div
            className="crop-modal-box"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: DURATIONS.overlayIn, ease: CAMERA_EASE } }}
            exit={{ opacity: 0, scale: 0.97, y: 6, transition: { duration: DURATIONS.overlayOut, ease: EXIT_EASE } }}
            onClick={(e) => e.stopPropagation()}
          >
        {/* Header */}
        <div className="crop-modal-header">
          <h3 className="crop-modal-title">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6.13 1L6 16a2 2 0 0 0 2 2h15" />
              <path d="M1 6.13L16 6a2 2 0 0 1 2 2v15" />
            </svg>
            <span>{title}</span>
          </h3>
          <button onClick={onClose} className="crop-modal-close-btn" title="Kapat">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Cropper Stage */}
        <div className="crop-stage-container">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            cropShape={cropShape}
            showGrid={true}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={handleCropComplete}
          />
        </div>

        {/* Zoom Slider */}
        <div className="crop-controls-row">
          <span className="crop-zoom-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
              <line x1="11" y1="8" x2="11" y2="14" />
              <line x1="8" y1="11" x2="14" y2="11" />
            </svg>
            <span>Ölçek</span>
          </span>
          <input
            type="range"
            value={zoom}
            min={1}
            max={3}
            step={0.05}
            aria-labelledby="Zoom"
            onChange={(e) => setZoom(Number(e.target.value))}
            className="crop-zoom-slider"
          />
        </div>

        {/* Footer Actions */}
        <div className="crop-modal-footer">
          <button type="button" onClick={onClose} className="crop-cancel-btn">
            İptal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="crop-confirm-btn"
            disabled={isProcessing}
          >
            {isProcessing ? 'İşleniyor...' : 'Kadrajı Onayla'}
          </button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ImageCropModal;
