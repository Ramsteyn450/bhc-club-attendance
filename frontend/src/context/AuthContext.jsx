import React, { createContext, useState, useEffect } from 'react';
import { api } from '../services/api';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [club, setClub] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('bhc_token') || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedUser = localStorage.getItem('bhc_user');
    const savedClub = localStorage.getItem('bhc_club');
    if (savedUser) {
      setUser(JSON.parse(savedUser));
    }
    if (savedClub) {
      setClub(JSON.parse(savedClub));
    }
    setLoading(false);
  }, []);

  const applyAuthSession = (res) => {
    if (res && res.token) {
      setToken(res.token);
      setUser(res.user);
      setClub(res.club || null);
      localStorage.setItem('bhc_token', res.token);
      localStorage.setItem('bhc_user', JSON.stringify(res.user));
      if (res.club) {
        localStorage.setItem('bhc_club', JSON.stringify(res.club));
      } else {
        localStorage.removeItem('bhc_club');
      }
    }
    return res;
  };

  const login = async (email, password) => {
    const res = await api.login(email, password);
    if (res.requires_password_change) {
      return res;
    }
    return applyAuthSession(res);
  };

  const completeTemporaryPasswordChange = async (changeToken, newPassword, confirmPassword) => {
    const res = await api.completeTemporaryPasswordChange(changeToken, newPassword, confirmPassword);
    return applyAuthSession(res);
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setClub(null);
    localStorage.removeItem('bhc_token');
    localStorage.removeItem('bhc_user');
    localStorage.removeItem('bhc_club');
  };

  return (
    <AuthContext.Provider value={{ user, club, token, login, completeTemporaryPasswordChange, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};
