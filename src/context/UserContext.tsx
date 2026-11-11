import React, { createContext, useContext, useState, useEffect } from 'react';
import { getCurrentDemoUser, setCurrentDemoUser } from '../api/client';
import { DEMO_USERS, DemoUser, Role } from '../types';

interface UserContextType {
  currentUser: DemoUser;
  switchUser: (userId: string) => void;
  canApprove: boolean;
  canReject: boolean;
  canVerify: boolean;
  isAdmin: boolean;
  isRequester: boolean;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export const UserProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setUserState] = useState<DemoUser>(getCurrentDemoUser());

  useEffect(() => {
    const handleStorageChange = () => {
      setUserState(getCurrentDemoUser());
    };
    window.addEventListener('demo-user-changed', handleStorageChange);
    return () => window.removeEventListener('demo-user-changed', handleStorageChange);
  }, []);

  const switchUser = (userId: string) => {
    const found = DEMO_USERS.find((u) => u.id === userId) || DEMO_USERS[0];
    setCurrentDemoUser(found);
    setUserState(found);
  };

  const role: Role = currentUser.role;
  const canApprove = role === 'verifier' || role === 'admin';
  const canReject = role === 'verifier' || role === 'admin';
  const canVerify = role === 'verifier' || role === 'admin';
  const isAdmin = role === 'admin';
  const isRequester = role === 'requester';

  return (
    <UserContext.Provider
      value={{
        currentUser,
        switchUser,
        canApprove,
        canReject,
        canVerify,
        isAdmin,
        isRequester,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

export function useUser(): UserContextType {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}

