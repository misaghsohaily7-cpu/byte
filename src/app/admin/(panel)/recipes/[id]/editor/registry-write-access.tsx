"use client";

import { createContext, useContext, type ReactNode } from "react";

const RegistryWriteAccess = createContext(true);

export function RegistryWriteAccessProvider({
  canWrite,
  children,
}: {
  canWrite: boolean;
  children: ReactNode;
}) {
  return (
    <RegistryWriteAccess.Provider value={canWrite}>
      <div data-registry-write-access={canWrite ? "true" : "false"} className="contents">
        {children}
      </div>
    </RegistryWriteAccess.Provider>
  );
}

export function useRegistryWriteAccess() {
  return useContext(RegistryWriteAccess);
}
