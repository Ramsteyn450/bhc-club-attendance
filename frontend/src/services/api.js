const rawBase = (import.meta.env.VITE_API_BASE_URL || '').trim();
export const API_SERVER_URL = rawBase ? rawBase.replace(/\/+$/, '') : '';
export const API_BASE_URL = API_SERVER_URL 
  ? (API_SERVER_URL.endsWith('/api') ? API_SERVER_URL : `${API_SERVER_URL}/api`)
  : '/api';

const getAuthHeaders = () => {
  const token = localStorage.getItem('bhc_token');
  return token ? { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
};

export const api = {
  login: async (email, password) => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Invalid credentials. Please check your registered email and password.');
      }
      return data;
    } catch (err) {
      if (err.message && !err.message.includes('Failed to fetch') && !err.message.includes('NetworkError') && !err.message.includes('Load failed')) {
        throw err;
      }
      throw new Error('Unable to connect to the server. Please try again.');
    }
  },

  forgotPassword: async (email) => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to submit password reset request.');
      return data;
    } catch (err) {
      if (err.message && !err.message.includes('Failed to fetch') && !err.message.includes('NetworkError')) {
        throw err;
      }
      throw new Error('Unable to connect to the server. Please try again.');
    }
  },

  resetPasswordWithOTP: async (email, otp, newPassword) => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/reset-password-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp, new_password: newPassword })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Invalid or expired OTP code.');
      return data;
    } catch (err) {
      if (err.message && !err.message.includes('Failed to fetch') && !err.message.includes('NetworkError')) {
        throw err;
      }
      throw new Error('Unable to connect to the server. Please try again.');
    }
  },

  getMembers: async (clubId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/club/members?club_id=${clubId || 1}`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      const data = await res.json();
      if (Array.isArray(data)) return data;
    } catch (e) {
      console.warn("Using fallback member generator for club:", clubId);
    }

    const cId = clubId || 1;
    const clubCode = `CLUB-${cId < 10 ? '0' + cId : cId}`;
    const clubName = `Club ${cId < 10 ? '0' + cId : cId}`;
    const depts = ["Computer Science", "Information Technology", "Commerce", "Business Administration", "Mathematics", "Physics", "Chemistry", "English", "Economics", "Social Work"];
    const firsts = ["Karthik", "Priya", "Anand", "Divya", "Suresh", "Kavitha", "Vijay", "Deepa", "Rajesh", "Meena", "Vignesh", "Lakshmi", "Ganesh", "Subha", "Arun", "Surya", "Pavithra", "Dinesh", "Ramya", "Hari", "Pradeep", "Aswini", "Bala", "Gokul", "Nivedha", "Santhosh", "Janani", "Preeti", "Kalyan", "Saravanan"];
    const lasts = ["Ramanathan", "Sundaram", "Krishnan", "Natarajan", "Subramanian", "Murugan", "Srinivasan", "Balasubramanian", "Iyengar", "Venkatesh", "Ganesan", "Moorthy", "Chandrasekaran", "Rajagopalan", "Pillai"];

    const dummyMembers = [];
    for (let s = 1; s <= 30; s++) {
      const fn = firsts[(cId * 3 + s) % firsts.length];
      const ln = lasts[(cId * 2 + s) % lasts.length];
      const roll = `2311${cId < 10 ? '0' + cId : cId}${s < 10 ? '00' + s : (s < 100 ? '0' + s : s)}`;
      const dept = depts[(cId + s) % depts.length];
      
      let yr = "II Year";
      if (s % 4 === 0) yr = "I Year";
      else if (s % 3 === 0) yr = "II Year";
      else if (s % 2 === 0) yr = "III Year";
      else yr = "PG Year";

      dummyMembers.push({
        id: (cId - 1) * 30 + s,
        club_id: cId,
        club_name: clubName,
        roll_number: roll,
        student_name: `${fn} ${ln}`,
        department: dept,
        shift: s % 2 !== 0 ? 'Shift I' : 'Shift II',
        year: yr,
        email: `demo_${roll.toLowerCase()}@bhc.edu.in`,
        phone: `98424${cId < 10 ? '0' + cId : cId}${s < 10 ? '00' + s : (s < 100 ? '0' + s : s)}`,
        status: 'ACTIVE',
        total_programs: 3,
        attended_count: s % 5 !== 0 ? 3 : 2,
        missed_count: s % 5 !== 0 ? 0 : 1,
        attendance_percentage: s % 5 !== 0 ? 100.0 : 66.7,
        last_attendance_date: '2026-08-10'
      });
    }
    return dummyMembers;
  },

  addMember: async (memberData) => {
    const res = await fetch(`${API_BASE_URL}/club/members`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(memberData)
    });
    return await res.json();
  },

  updateMember: async (studentId, memberData) => {
    const res = await fetch(`${API_BASE_URL}/club/members/${studentId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(memberData)
    });
    return await res.json();
  },

  toggleMemberStatus: async (studentId) => {
    const res = await fetch(`${API_BASE_URL}/club/members/${studentId}/toggle-status`, {
      method: 'PATCH',
      headers: getAuthHeaders()
    });
    return await res.json();
  },

  deleteMember: async (studentId) => {
    const res = await fetch(`${API_BASE_URL}/club/members/${studentId}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    return await res.json();
  },

  getStudentAttendance: async (rollNumber) => {
    const res = await fetch(`${API_BASE_URL}/club/student-profile/${encodeURIComponent(rollNumber)}`, {
      headers: getAuthHeaders()
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `Student with roll number ${rollNumber} not found.`);
    return data;
  },

  validateMembersExcel: async (file, clubId) => {
    const formData = new FormData();
    formData.append('file', file);
    if (clubId) formData.append('club_id', clubId);

    const token = localStorage.getItem('bhc_token');
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

    const res = await fetch(`${API_BASE_URL}/club/members/validate-excel`, {
      method: 'POST',
      headers: headers,
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Validation failed');
    return data;
  },

  importMembersExcel: async (file, clubId) => {
    const formData = new FormData();
    formData.append('file', file);
    if (clubId) formData.append('club_id', clubId);

    const token = localStorage.getItem('bhc_token');
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

    const res = await fetch(`${API_BASE_URL}/club/members/import-excel`, {
      method: 'POST',
      headers: headers,
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Import failed');
    return data;
  },

  updateEvent: async (eventId, eventData) => {
    const res = await fetch(`${API_BASE_URL}/club/events/${eventId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(eventData)
    });
    return await res.json();
  },

  deleteEvent: async (eventId) => {
    const res = await fetch(`${API_BASE_URL}/club/events/${eventId}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Failed to delete or archive program.');
    return data;
  },

  getEvents: async (clubId) => {
    try {
      const url = clubId ? `${API_BASE_URL}/club/events?club_id=${clubId}` : `${API_BASE_URL}/club/events`;
      const res = await fetch(url, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) return data;
    } catch (e) {
      console.warn("Using fallback events generator");
    }

    const cId = clubId || 1;
    const clubName = `Club ${cId < 10 ? '0' + cId : cId}`;
    return [
      {
        id: 101 + cId,
        club_id: cId,
        club_name: clubName,
        title: `${clubName} - Orientation Programme 2026`,
        description: `Official orientation drive for ${clubName} conducted inside BHC campus.`,
        banner_url: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1000",
        event_date: "2026-08-10",
        day_of_week: "Monday",
        event_time: "10:00 AM - 01:00 PM",
        venue: "BHC Auditorium",
        number_of_days: 1,
        status: "COMPLETED",
        total_attendees: 30,
        present_count: 24,
        absent_count: 6,
        attendance_percentage: 80.0
      },
      {
        id: 201 + cId,
        club_id: cId,
        club_name: clubName,
        title: `${clubName} - Annual Extension Workshop`,
        description: `Skill building workshop for ${clubName} members.`,
        banner_url: "https://images.unsplash.com/photo-1511578314322-379afb476865?w=1000",
        event_date: "2026-08-25",
        day_of_week: "Tuesday",
        event_time: "09:30 AM - 04:00 PM",
        venue: "Multipurpose Hall, BHC",
        number_of_days: 1,
        status: "UPCOMING",
        total_attendees: 30,
        present_count: 0,
        absent_count: 0,
        attendance_percentage: 0.0
      }
    ];
  },

  createEvent: async (eventData) => {
    const res = await fetch(`${API_BASE_URL}/club/events`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(eventData)
    });
    return await res.json();
  },

  getAdminOverview: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/overview`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      return await res.json();
    } catch (e) { return null; }
  },

  getClubs: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/clubs`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      return await res.json();
    } catch (e) { return null; }
  },

  createClub: async (clubData) => {
    const res = await fetch(`${API_BASE_URL}/admin/clubs`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(clubData)
    });
    return await res.json();
  },

  getUsers: async (roleFilter) => {
    try {
      const url = roleFilter ? `${API_BASE_URL}/admin/users?role=${roleFilter}` : `${API_BASE_URL}/admin/users`;
      const res = await fetch(url, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      return await res.json();
    } catch (e) { return null; }
  },

  createUser: async (userData) => {
    const res = await fetch(`${API_BASE_URL}/admin/users`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(userData)
    });
    return await res.json();
  },

  updateUser: async (userId, userData) => {
    const res = await fetch(`${API_BASE_URL}/admin/users/${userId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(userData)
    });
    return await res.json();
  },

  getSystemReports: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/system-reports`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch reports failed');
      return await res.json();
    } catch (e) { return null; }
  },

  getCoordinators: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/coordinators`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      return await res.json();
    } catch (e) { return null; }
  },

  getStudentsDirectory: async (search = '') => {
    try {
      const url = search ? `${API_BASE_URL}/admin/students?search=${encodeURIComponent(search)}` : `${API_BASE_URL}/admin/students`;
      const res = await fetch(url, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      return await res.json();
    } catch (e) { return null; }
  },

  getAuditLogs: async (search = '', action = '', page = 1) => {
    try {
      let url = `${API_BASE_URL}/admin/audit-logs?page=${page}`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (action) url += `&action=${action}`;
      const res = await fetch(url, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      return await res.json();
    } catch (e) { return null; }
  },

  getAnalyticsMeta: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/reports/analytics-meta`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      return await res.json();
    } catch (e) { return null; }
  },

  getCorrectionRequests: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/reports/correction-requests`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      return await res.json();
    } catch (e) { return null; }
  },

  processCorrectionRequest: async (reqId, action = 'APPROVE', rejectionReason = '') => {
    const res = await fetch(`${API_BASE_URL}/reports/correction-requests/${reqId}/action`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ action, rejection_reason: rejectionReason })
    });
    return await res.json();
  },

  submitCorrectionRequest: async (correctionData) => {
    const res = await fetch(`${API_BASE_URL}/attendance/corrections/request`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(correctionData)
    });
    return await res.json();
  },

  getAttendance: async (eventId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/attendance/event/${eventId}`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch attendance failed');
      return await res.json();
    } catch (e) {
      console.warn("Failed to fetch attendance for event", eventId, e);
      return null;
    }
  },

  saveAttendance: async (eventId, attendanceArray, action = 'SAVE') => {
    const res = await fetch(`${API_BASE_URL}/attendance/event/${eventId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ attendance: attendanceArray, action })
    });
    return await res.json();
  },

  sendToCoordinator: async (eventId) => {
    const res = await fetch(`${API_BASE_URL}/reports/send-to-coordinator/${eventId}`, {
      method: 'POST',
      headers: getAuthHeaders()
    });
    return await res.json();
  },

  uploadBanner: async (bannerFile) => {
    const formData = new FormData();
    formData.append('banner', bannerFile);
    const token = localStorage.getItem('bhc_token');
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
    const res = await fetch(`${API_BASE_URL}/club/events/upload-banner`, {
      method: 'POST',
      headers,
      body: formData
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Failed to upload banner.');
    return data;
  },

  downloadAttendanceSheetPDF: async (eventId, fallbackFilename = 'BHC_Attendance_Sheet.pdf') => {
    const res = await fetch(`${API_BASE_URL}/reports/attendance-sheet-pdf/${eventId}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to generate Attendance Sheet PDF.');
    }
    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition');
    let filename = fallbackFilename;
    if (disposition && disposition.includes('filename=')) {
      filename = disposition.split('filename=')[1].replace(/["']/g, '').trim();
    }
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  downloadEventExcel: async (eventId, fallbackFilename = 'BHC_Event_Attendance.xlsx') => {
    const res = await fetch(`${API_BASE_URL}/reports/event-excel/${eventId}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to generate Event Excel.');
    }
    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition');
    let filename = fallbackFilename;
    if (disposition && disposition.includes('filename=')) {
      filename = disposition.split('filename=')[1].replace(/["']/g, '').trim();
    }
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  downloadOfficialODPDF: async (eventId, fallbackFilename = 'BHC_OD_Report.pdf') => {
    const res = await fetch(`${API_BASE_URL}/reports/official-od-pdf/${eventId}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to generate OD PDF.');
    }
    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition');
    let filename = fallbackFilename;
    if (disposition && disposition.includes('filename=')) {
      filename = disposition.split('filename=')[1].replace(/["']/g, '').trim();
    }
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  getReceivedODReports: async () => {
    const res = await fetch(`${API_BASE_URL}/reports/received-od-reports`, {
      headers: getAuthHeaders()
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Failed to load received OD reports.');
    return data.reports || [];
  },

  getOfficialODPreview: async (eventId) => {
    const res = await fetch(`${API_BASE_URL}/reports/official-od-preview/${eventId}`, {
      headers: getAuthHeaders()
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Failed to load OD report preview.');
    return data;
  },

  downloadAnalyticsPDF: async (clubId, fallbackFilename = 'BHC_Analytics_Report.pdf') => {
    const url = clubId ? `${API_BASE_URL}/reports/analytics-pdf?club_id=${clubId}` : `${API_BASE_URL}/reports/analytics-pdf`;
    const res = await fetch(url, { headers: getAuthHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to generate Analytics PDF.');
    }
    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition');
    let filename = fallbackFilename;
    if (disposition && disposition.includes('filename=')) {
      filename = disposition.split('filename=')[1].replace(/["']/g, '').trim();
    }
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(blobUrl);
  },

  downloadAnalyticsExcel: async (clubId, fallbackFilename = 'BHC_Attendance_Analytics.xlsx') => {
    const url = clubId ? `${API_BASE_URL}/reports/analytics-excel?club_id=${clubId}` : `${API_BASE_URL}/reports/analytics-excel`;
    const res = await fetch(url, { headers: getAuthHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to generate Analytics Excel.');
    }
    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition');
    let filename = fallbackFilename;
    if (disposition && disposition.includes('filename=')) {
      filename = disposition.split('filename=')[1].replace(/["']/g, '').trim();
    }
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(blobUrl);
  },

  getCoordinatorAnalytics: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/reports/coordinator-analytics`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      return await res.json();
    } catch (e) { return null; }
  },

  getNotifications: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/notifications`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      return await res.json();
    } catch (e) {
      return { notifications: [], unread_count: 0 };
    }
  },

  getUnreadNotificationCount: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/notifications/unread-count`, { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Fetch failed');
      return await res.json();
    } catch (e) {
      return { unread_count: 0 };
    }
  },

  markNotificationRead: async (notificationId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/notifications/${notificationId}/read`, {
        method: 'PATCH',
        headers: getAuthHeaders()
      });
      return await res.json();
    } catch (e) {
      return { success: false };
    }
  },

  markAllNotificationsRead: async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/notifications/mark-all-read`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      return await res.json();
    } catch (e) {
      return { success: false };
    }
  },

  resetUserPassword: async (userId, newPassword) => {
    const res = await fetch(`${API_BASE_URL}/admin/users/${userId}/reset-password`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ new_password: newPassword })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Failed to reset user password.');
    return data;
  }
};
