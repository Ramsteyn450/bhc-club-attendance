import React, { useEffect, useState } from 'react';

export const BHCSplashScreen = ({ onComplete, duration = 1200 }) => {
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFadeOut(true);
      setTimeout(() => {
        if (onComplete) onComplete();
      }, 400);
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onComplete]);

  return (
    <div 
      className={`fixed inset-0 z-[100] bg-[#0A192F] flex flex-col items-center justify-center transition-opacity duration-400 ease-in-out ${
        fadeOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundColor: '#0A192F',
        zIndex: 99999
      }}
    >
      {/* Animated Circular Gold Ring Container */}
      <div className="relative flex items-center justify-center mb-6">
        {/* Glowing Spinning Gold Ring */}
        <div 
          className="absolute w-44 h-44 rounded-full border-2 border-transparent border-t-[#d4af37] border-b-[#d4af37] animate-spin"
          style={{ animationDuration: '2.5s' }}
        ></div>
        
        {/* Subtle Outer Static Gold Circle Ring */}
        <div className="w-40 h-40 rounded-full border border-[#d4af37]/40 flex items-center justify-center bg-[#071324]/50 shadow-2xl p-3">
          {/* High-Resolution Crest Emblem */}
          <img 
            src="/bhc_official_logo.png" 
            alt="Bishop Heber College Crest" 
            className="h-32 w-auto object-contain drop-shadow-xl"
          />
        </div>
      </div>

      {/* College Name & Designation */}
      <div className="text-center space-y-1.5 px-4">
        <h1 className="text-2xl md:text-3xl font-serif font-bold text-white tracking-wide">
          Bishop Heber College
        </h1>
        <p className="text-xs md:text-sm font-semibold text-[#d4af37] tracking-[0.3em] uppercase">
          AUTONOMOUS
        </p>
      </div>

      {/* Animated Expanding Gold Progress Bar */}
      <div className="w-48 h-1 bg-[#050E1A] rounded-full overflow-hidden mt-8 border border-[#d4af37]/30">
        <div className="h-full bg-gradient-to-r from-[#b8860b] via-[#d4af37] to-[#f59e0b] animate-pulse rounded-full w-full"></div>
      </div>
    </div>
  );
};
