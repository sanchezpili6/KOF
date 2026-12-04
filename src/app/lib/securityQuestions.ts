export const SECURITY_QUESTIONS = [
  "¿Quién es la persona que peor te cae?",
  "¿Quién es la persona que mejor te cae?",
  "¿Qué canción le dedicarías a quien te cae mal?",
  "¿Qué canción le dedicarías a quien te cae bien?",
] as const;

export type SecurityQuestion = (typeof SECURITY_QUESTIONS)[number];
