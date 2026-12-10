import { useState, type ReactNode } from "react";
import { NavContext, type Selection } from "./notification-navigation";
export function NotificationNavigationProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<Selection | null>(null);
  return (
    <NavContext.Provider
      value={{
        selection,
        select: (d) => setSelection((old) => ({ ...d, sequence: (old?.sequence ?? 0) + 1 })),
        clear: () => setSelection(null),
      }}
    >
      {children}
    </NavContext.Provider>
  );
}
