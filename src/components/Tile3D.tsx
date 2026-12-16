import React, { useRef, useState } from 'react';

export interface TileAnnotation {
  title: string;
  detail: string;
  badge?: string;
}

interface Tile3DProps {
  children: React.ReactNode;
  annotation: TileAnnotation;
  maxTilt?: number;
  className?: string;
  onSelect?: () => void;
}

export function Tile3D({
  children,
  annotation,
  maxTilt = 8,
  className = '',
  onSelect,
}: Tile3DProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  const [pinnedNote, setPinnedNote] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    const ry = (px - 0.5) * 2 * maxTilt;
    const rx = (0.5 - py) * 2 * maxTilt;

    setTilt({
      rx,
      ry,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt((prev) => ({ ...prev, rx: 0, ry: 0, gx: 50, gy: 50, active: false }));
  };

  const handleClick = () => {
    setPinnedNote((prev) => !prev);
    onSelect?.();
  };

  const showAnnotation = tilt.active || pinnedNote;

  return (
    <div className={`tga-3d-wrap ${className}`}>
      <div
        ref={cardRef}
        className={`tga-3d-card ${tilt.active ? 'is-hovered' : ''} ${pinnedNote ? 'is-pinned' : ''}`}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        style={
          {
            transform: `perspective(1100px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateZ(${tilt.active ? '10px' : '0px'})`,
            '--gx': `${tilt.gx}%`,
            '--gy': `${tilt.gy}%`,
          } as React.CSSProperties
        }
      >
        <div className="tga-3d-glare" aria-hidden="true" />
        <div className="tga-3d-content">{children}</div>

        <button
          type="button"
          className="tga-3d-pin-btn"
          aria-expanded={showAnnotation}
          aria-label={pinnedNote ? 'Unpin annotation' : 'Pin annotation'}
          onClick={(e) => {
            e.stopPropagation();
            setPinnedNote((prev) => !prev);
          }}
        >
          {pinnedNote ? 'Pinned • i' : 'i'}
        </button>
      </div>

      {showAnnotation && (
        <aside className="tga-3d-annotation" role="note">
          <div className="tga-3d-annotation-head">
            <strong>{annotation.title}</strong>
            {annotation.badge && <span className="tga-3d-badge">{annotation.badge}</span>}
          </div>
          <p>{annotation.detail}</p>
          <span className="tga-3d-hint">
            {pinnedNote ? 'Click tile or badge to unpin' : 'Click tile to pin note'}
          </span>
        </aside>
      )}
    </div>
  );
}
