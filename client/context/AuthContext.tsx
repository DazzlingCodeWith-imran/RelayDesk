import React, { createContext, useCallback, useContext, useState } from 'react';
import {
  EngineerUser,
  SessionRecord,
  setEngineerToken,
  setParticipantToken,
} from '../services/api.ts';

export interface ActiveCustomerSession {
  token: string;
  participantId: string;
  displayName: string;
  session: SessionRecord;
}

interface AuthContextValue {
  engineer: EngineerUser | null;
  engineerToken: string | null;
  customerSession: ActiveCustomerSession | null;
  setEngineerAuth: (token: string, user: EngineerUser) => void;
  updateEngineerProfile: (user: EngineerUser) => void;
  logoutEngineer: () => void;
  setCustomerAuth: (data: ActiveCustomerSession) => void;
  clearCustomerAuth: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [engineer, setEngineer] = useState<EngineerUser | null>(null);
  const [engineerToken, setEngineerTokenState] = useState<string | null>(null);
  const [customerSession, setCustomerSession] = useState<ActiveCustomerSession | null>(null);

  const setEngineerAuth = useCallback((token: string, user: EngineerUser) => {
    setEngineerToken(token);
    setEngineerTokenState(token);
    setEngineer(user);
  }, []);

  const updateEngineerProfile = useCallback((user: EngineerUser) => {
    setEngineer(user);
  }, []);

  const logoutEngineer = useCallback(() => {
    setEngineerToken(null);
    setEngineerTokenState(null);
    setEngineer(null);
  }, []);

  const setCustomerAuth = useCallback((data: ActiveCustomerSession) => {
    setParticipantToken(data.token);
    setCustomerSession(data);
  }, []);

  const clearCustomerAuth = useCallback(() => {
    setParticipantToken(null);
    setCustomerSession(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        engineer,
        engineerToken,
        customerSession,
        setEngineerAuth,
        updateEngineerProfile,
        logoutEngineer,
        setCustomerAuth,
        clearCustomerAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
