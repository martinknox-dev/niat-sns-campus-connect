'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Image from 'next/image';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Check,
  Move,
  Loader2,
  Camera,
} from 'lucide-react';
import { toast } from 'sonner';

interface AvatarCropDialogProps {
  isOpen: boolean;
  imageFile: File | null;
  onClose: () => void;
  onCropComplete: (croppedFile: File) => void;
}

const VIEWPORT_SIZE = 280;
const EXPORT_SIZE = 512;

export function AvatarCropDialog({
  isOpen,
  imageFile,
  onClose,
  onCropComplete,
}: AvatarCropDialogProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; startOffsetX: number; startOffsetY: number } | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setNaturalSize(null);
    if (!imageFile) {
      setImageUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(imageFile);
    setImageUrl(objectUrl);
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [imageFile]);

  // Compute base cover scale so image always fills the circular viewport cleanly
  const baseScale = naturalSize
    ? Math.max(VIEWPORT_SIZE / naturalSize.w, VIEWPORT_SIZE / naturalSize.h)
    : 1;

  const effectiveScale = baseScale * zoom;

  const clampOffset = useCallback(
    (nextX: number, nextY: number, currentZoom: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const scale = Math.max(VIEWPORT_SIZE / naturalSize.w, VIEWPORT_SIZE / naturalSize.h) * currentZoom;
      const renderedW = naturalSize.w * scale;
      const renderedH = naturalSize.h * scale;
      const maxOffsetX = Math.max(0, (renderedW - VIEWPORT_SIZE) / 2);
      const maxOffsetY = Math.max(0, (renderedH - VIEWPORT_SIZE) / 2);

      return {
        x: Math.min(maxOffsetX, Math.max(-maxOffsetX, nextX)),
        y: Math.min(maxOffsetY, Math.max(-maxOffsetY, nextY)),
      };
    },
    [naturalSize]
  );

  const handleZoomChange = (newZoom: number) => {
    const clampedZoom = Math.min(3, Math.max(1, newZoom));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startOffsetX: offset.x,
      startOffsetY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(
      clampOffset(
        dragStartRef.current.startOffsetX + dx,
        dragStartRef.current.startOffsetY + dy,
        zoom
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleApplyCrop = async () => {
    if (!imageRef.current || !naturalSize || !imageFile) return;
    setIsExporting(true);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = EXPORT_SIZE;
      canvas.height = EXPORT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      // Clean white/transparent base for PNGs or non-opaque images
      ctx.clearRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);

      // Map viewport coordinates to high-resolution 512x512 output
      const ratio = EXPORT_SIZE / VIEWPORT_SIZE;
      const drawWidth = naturalSize.w * effectiveScale * ratio;
      const drawHeight = naturalSize.h * effectiveScale * ratio;
      const centerX = EXPORT_SIZE / 2 + offset.x * ratio;
      const centerY = EXPORT_SIZE / 2 + offset.y * ratio;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        imageRef.current,
        centerX - drawWidth / 2,
        centerY - drawHeight / 2,
        drawWidth,
        drawHeight
      );

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', 0.92)
      );

      const finalBlob =
        blob ||
        (await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
        ));

      if (!finalBlob) {
        throw new Error('Could not generate cropped image.');
      }

      const ext = finalBlob.type === 'image/webp' ? 'webp' : 'jpg';
      const baseName = imageFile.name.replace(/\.[^/.]+$/, '') || 'avatar';
      const croppedFile = new File([finalBlob], `${baseName}-cropped.${ext}`, {
        type: finalBlob.type,
      });

      onCropComplete(croppedFile);
    } catch (err) {
      console.error('Avatar crop error:', err);
      toast.error('Could not process this image. Please try another photo.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
            <Camera className="w-4 h-4 text-primary" />
            <span>Frame Profile Picture</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            Drag to position and zoom to crop your photo.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center space-y-4 py-2">
          {/* Interactive Circular Viewport */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
            className="relative rounded-2xl overflow-hidden bg-zinc-950 select-none touch-none cursor-grab active:cursor-grabbing border border-outline-variant/50 shadow-inner flex items-center justify-center"
          >
            {imageUrl && (
              <Image
                ref={imageRef}
                src={imageUrl}
                alt="Crop preview"
                width={naturalSize?.w || VIEWPORT_SIZE}
                height={naturalSize?.h || VIEWPORT_SIZE}
                unoptimized
                draggable={false}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                  }
                }}
                onError={() => {
                  toast.error('Could not load image preview.');
                }}
                style={{
                  width: naturalSize ? `${naturalSize.w * effectiveScale}px` : 'auto',
                  height: naturalSize ? `${naturalSize.h * effectiveScale}px` : 'auto',
                  maxWidth: 'none',
                  maxHeight: 'none',
                  transform: `translate(${offset.x}px, ${offset.y}px)`,
                }}
                className={`pointer-events-none select-none shrink-0 transition-opacity duration-150 ${
                  naturalSize ? 'opacity-100' : 'opacity-0'
                }`}
              />
            )}

            {imageUrl && !naturalSize && (
              <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/70">
                <Loader2 className="w-6 h-6 animate-spin text-white/80" />
              </div>
            )}

            {/* Circular Cutout Overlay */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle 126px at center, transparent 125px, rgba(0, 0, 0, 0.62) 126px)',
              }}
            />

            {/* Crisp Circular Guide Ring */}
            <div
              className="absolute pointer-events-none rounded-full border-2 border-white/85 shadow-sm"
              style={{ width: 252, height: 252 }}
            />

            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 pointer-events-none px-2.5 py-0.5 rounded-full bg-black/65 text-white/90 font-mono text-[10px] flex items-center gap-1 backdrop-blur-xs">
              <Move className="w-3 h-3" />
              <span>Drag to position</span>
            </div>
          </div>

          {/* Zoom Slider & Reset */}
          <div className="w-full max-w-[300px] flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.15)}
              className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
              title="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <input
              type="range"
              min={1}
              max={3}
              step={0.02}
              value={zoom}
              onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
              aria-label="Zoom level"
              className="flex-1 accent-primary cursor-pointer h-1.5 rounded-full"
            />

            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.15)}
              className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
              title="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
              title="Reset alignment"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-outline-variant/40">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isExporting}
            className="rounded-xl text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleApplyCrop}
            disabled={isExporting || !naturalSize}
            className="rounded-xl text-xs bg-primary text-on-primary font-semibold gap-1.5"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Apply &amp; Upload</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
