import React from 'react';

export const Footer = () => {
  return (
    <footer className="bg-[#050e1a] text-white border-t-4 border-[#d4af37] mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
          <div>
            <h3 className="text-amber-400 font-serif font-bold text-base mb-2 tracking-wide">BISHOP HEBER COLLEGE (AUTONOMOUS)</h3>
            <p className="text-gray-300 text-xs leading-relaxed">
              Nationally Re-accredited with 'A++' Grade by NAAC with CGPA 3.69 out of 4.<br/>
              Affiliated to Bharathidasan University.<br/>
              Tiruchirappalli – 620 017, Tamil Nadu, India.
            </p>
          </div>
          <div>
            <h3 className="text-amber-400 font-serif font-bold text-base mb-2 tracking-wide">CLUB ATTENDANCE PORTAL</h3>
            <p className="text-gray-300 text-xs leading-relaxed">
              Official Club Attendance Recommendation & On-Duty (OD) Management System for all 32 College Clubs, Extension Activities, and Deaneries.
            </p>
          </div>
          <div>
            <h3 className="text-amber-400 font-serif font-bold text-base mb-2 tracking-wide">CONTACT SUPPORT</h3>
            <p className="text-gray-300 text-xs leading-relaxed">
              Deanery of Extension Activities & IT Support<br/>
              Email: enquiry@bhc.edu.in | Phone: +91 - 431 - 2770136<br/>
              Official Website: <a href="https://www.bhc.edu.in" target="_blank" rel="noreferrer" className="text-amber-300 underline hover:text-white">www.bhc.edu.in</a>
            </p>
          </div>
        </div>
        <div className="border-t border-white/10 mt-6 pt-4 text-center text-xs text-gray-400 flex flex-col sm:flex-row justify-between items-center gap-2">
          <span>&copy; 2026 Bishop Heber College (Autonomous). All Rights Reserved.</span>
          <span className="text-amber-400 font-semibold">Developed for Bishop Heber College, Tiruchirappalli</span>
        </div>
      </div>
    </footer>
  );
};
