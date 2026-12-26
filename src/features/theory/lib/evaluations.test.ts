import { describe, expect, it } from "vitest";

import { beltRange, defaultOptions, formatScore, questionError } from "./evaluations";

const q = (type: "single" | "multiple" | "true_false", options: [string, boolean][]) => ({
  type,
  text: "¿Qué es el dobok?",
  options: options.map(([text, is_correct]) => ({ text, is_correct })),
});

describe("questionError", () => {
  it("accepts valid questions of each type", () => {
    expect(
      questionError(
        q("single", [
          ["a", true],
          ["b", false],
        ]),
      ),
    ).toBeNull();
    expect(
      questionError(
        q("multiple", [
          ["a", true],
          ["b", true],
        ]),
      ),
    ).toBeNull();
    expect(
      questionError({ type: "true_false", text: "x", options: defaultOptions("true_false") }),
    ).toBeNull();
  });

  it("explains what is missing", () => {
    expect(
      questionError({
        ...q("single", [
          ["a", true],
          ["b", false],
        ]),
        text: " ",
      }),
    ).toMatch(/Escribe/);
    expect(questionError(q("single", [["a", true]]))).toMatch(/dos opciones/);
    expect(
      questionError(
        q("single", [
          ["a", true],
          ["", false],
        ]),
      ),
    ).toMatch(/tener texto/);
    expect(
      questionError(
        q("single", [
          ["a", true],
          ["A ", false],
        ]),
      ),
    ).toMatch(/repetidas/);
    expect(
      questionError(
        q("single", [
          ["a", true],
          ["b", true],
        ]),
      ),
    ).toMatch(/exactamente una/);
    expect(
      questionError(
        q("multiple", [
          ["a", false],
          ["b", false],
        ]),
      ),
    ).toMatch(/al menos una/);
  });
});

describe("labels", () => {
  it("shows one belt or the range", () => {
    expect(beltRange({ belt_min_name: "Blanco", belt_max_name: "Blanco" })).toBe("Blanco");
    expect(beltRange({ belt_min_name: "Blanco", belt_max_name: "Verde" })).toBe("Blanco a Verde");
  });
  it("formats scores", () => {
    expect(formatScore(100)).toBe("100 %");
    expect(formatScore(66.67)).toMatch(/^66[.,]7 %$/);
  });
});
