import React, { createContext, useContext } from "react";

interface AddWordModalContextValue {
  openAddWord: () => void;
}

const AddWordModalContext = createContext<AddWordModalContextValue>({
  openAddWord: () => {},
});

export function AddWordModalProvider({
  openAddWord,
  children,
}: {
  openAddWord: () => void;
  children: React.ReactNode;
}) {
  return (
    <AddWordModalContext.Provider value={{ openAddWord }}>
      {children}
    </AddWordModalContext.Provider>
  );
}

export function useAddWordModal() {
  return useContext(AddWordModalContext);
}
