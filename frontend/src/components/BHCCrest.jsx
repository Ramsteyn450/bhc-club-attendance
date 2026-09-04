import React from 'react';

export const BHCCrest = ({ className = "", variant = "dark" }) => {
  const isLight = variant === "light";

  return (
    <div className={`flex items-center gap-3 ${className}`} style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
      {/* Official High-Res BHC Crest Logo Uploaded by User */}
      <img 
        src="/bhc_official_logo.png" 
        alt="Bishop Heber College Official Crest" 
        style={{
          height: '58px',
          width: 'auto',
          objectFit: 'contain',
          filter: isLight ? 'drop-shadow(0 2px 4px rgba(0,0,0,0.1))' : 'drop-shadow(0 2px 8px rgba(0,0,0,0.4))'
        }}
      />

      {/* College Title & Autonomous Designation */}
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <h1 
          style={{ 
            fontSize: '20px', 
            fontWeight: '700', 
            color: isLight ? '#0B192E' : '#ffffff', 
            fontFamily: "'Cinzel', 'Playfair Display', Georgia, serif", 
            letterSpacing: '0.5px',
            margin: 0, 
            lineHeight: '1.1'
          }}
        >
          BISHOP HEBER COLLEGE
        </h1>
        <div style={{ display: 'flex', itemsCenter: 'center', gap: '8px', marginTop: '3px' }}>
          <span 
            style={{ 
              fontSize: '10px', 
              fontWeight: '700', 
              color: '#d4af37', 
              fontFamily: "system-ui, -apple-system, sans-serif",
              letterSpacing: '2px',
              textTransform: 'uppercase'
            }}
          >
            AUTONOMOUS &bull; TIRUCHIRAPPALLI
          </span>
        </div>
      </div>
    </div>
  );
};
