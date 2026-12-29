import { describe, expect, it } from "vitest";

import { parseShoppingInput } from "../../lib/parseShoppingInput";
import { appendVoiceInput, formatVoiceInput } from "./voiceInput";

describe("voice input", () => {
  it.each([
    ["Молоко 1,5 л запятая хлеб и сыр.", "Молоко 1,5 л, хлеб, сыр"],
    ["Хлеб та молоко и сир", "Хлеб, молоко, сир"],
    ["Хліб та молоко і сир", "Хліб, молоко, сир"],
    ["Milk, bread, and orange juice!", "Milk, bread, orange juice"],
  ])("formats %s for the shopping parser", (speech, expected) => {
    const products = formatVoiceInput(speech);
    expect(products).toBe(expected);
    expect(parseShoppingInput(products)).toHaveLength(3);
  });

  it("keeps the typed draft and separates successive phrases", () => {
    expect(appendVoiceInput("", "milk")).toBe("milk");
    expect(appendVoiceInput("bread, ", "milk")).toBe("bread, milk");
    expect(appendVoiceInput("bread", "milk")).toBe("bread, milk");
  });
});
