import React, { useRef, useEffect, useState } from 'react';

interface DraggableMarkerProps {
  x: number;
  y: number;
  label: string;
  color: string;
  onDragEnd: (x: number, y: number) => void;
  containerRef: React.RefObject<HTMLDivElement>;
}

const DraggableMarker: React.FC<DraggableMarkerProps> = ({ x, y, label, color, onDragEnd, containerRef }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [pos, setPos] = useState({ x, y });
  const ref = useRef<HTMLDivElement>(null);

  // Sync internal state if props change (e.g. init)
  useEffect(() => {
    setPos({ x, y });
  }, [x, y]);

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    setIsDragging(true);
    const container = containerRef.current;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const newX = ((moveEvent.clientX - containerRect.left) / containerRect.width) * 100;
      const newY = ((moveEvent.clientY - containerRect.top) / containerRect.height) * 100;
      
      // Clamp values
      const clampedX = Math.max(0, Math.min(100, newX));
      const clampedY = Math.max(0, Math.min(100, newY));

      setPos({ x: clampedX, y: clampedY });
    };

    const handlePointerUp = (upEvent: PointerEvent) => {
      setIsDragging(false);
      // Determine final position
      const newX = ((upEvent.clientX - containerRect.left) / containerRect.width) * 100;
      const newY = ((upEvent.clientY - containerRect.top) / containerRect.height) * 100;
      onDragEnd(Math.max(0, Math.min(100, newX)), Math.max(0, Math.min(100, newY)));
      
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerup', handlePointerUp);
    };

    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', handlePointerUp);
  };

  return (
    <div
      ref={ref}
      onPointerDown={handlePointerDown}
      className={`absolute w-12 h-12 -ml-6 -mt-6 cursor-move z-50 flex items-center justify-center rounded-full border-4 border-white shadow-lg transition-transform hover:scale-110 active:scale-95`}
      style={{
        left: `${pos.x}%`,
        top: `${pos.y}%`,
        backgroundColor: color,
      }}
      title={`Drag to position ${label}`}
    >
      <span className="font-bold text-xs text-black pointer-events-none">{label.substring(0, 2).toUpperCase()}</span>
      
      {/* Label Tooltip always visible during drag or hover */}
      <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap bg-black text-white text-xs px-2 py-1 rounded">
        {label}
      </div>
    </div>
  );
};

export default DraggableMarker;