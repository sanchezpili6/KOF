import { describe, expect, it } from "vitest";
import { SECURITY_QUESTIONS } from "./securityQuestions";

describe("SECURITY_QUESTIONS", () => {
  it("has exactly 4 predefined questions in the agreed order", () => {
    expect(SECURITY_QUESTIONS).toEqual([
      "¿Quién es la persona que peor te cae?",
      "¿Quién es la persona que mejor te cae?",
      "¿Qué canción le dedicarías a quien te cae mal?",
      "¿Qué canción le dedicarías a quien te cae bien?",
    ]);
  });
});
