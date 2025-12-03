import React from 'react';

interface BubbleProps {
  text: string;
  subText?: string;
  isVisible: boolean;
  position: { x: number; y: number }; // Percentage relative to container
  color: string;
  isRightSide?: boolean;
}

const Bubble: React.FC<BubbleProps> = ({ text, subText, isVisible, position, color, isRightSide }) => {
  if (!isVisible) return null;

  return (
    <div
      className="absolute z-10 flex flex-col items-center pointer-events-none transition-all duration-300 ease-out transform origin-bottom"
      style={{
        left: `${position.x}%`,
        top: `${position.y}%`,
        transform: `translate(-50%, -100%) scale(${isVisible ? 1 : 0.8})`,
        opacity: isVisible ? 1 : 0,
        maxWidth: '80%' // Prevent overflow
      }}
    >
      <div 
        className="relative bg-white border-4 border-black rounded-2xl p-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,0.5)] text-center min-w-[150px]"
      >
        <p className="comic-font text-lg font-bold leading-tight text-black mb-1">
          {text}
        </p>
        {subText && (
          <div 
            className="text-sm font-medium p-1 rounded mt-1 border-t-2 border-gray-100"
            style={{ backgroundColor: color, color: '#000000' }}
          >
            {subText}
          </div>
        )}
        
        {/* Triangle Tail */}
        <div 
          className="absolute w-0 h-0 border-l-[15px] border-r-[15px] border-t-[20px] border-l-transparent border-r-transparent border-t-white"
          style={{
            bottom: '-16px',
            left: '50%',
            transform: 'translateX(-50%)',
            filter: 'drop-shadow(0px 4px 0px rgba(0,0,0,1))' // Fake border for tail
          }}
        />
        {/* Inner Tail to cover border artifact if needed, simplified here */}
      </div>
    </div>
  );
};

export default Bubble;