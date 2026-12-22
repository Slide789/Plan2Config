import { createContext, useContext } from 'react';

/** True if the user wants to see explanations next to configurations and findings. */
export const ExplanationsContext = createContext(true);

export const useExplanations = (): boolean => useContext(ExplanationsContext);
