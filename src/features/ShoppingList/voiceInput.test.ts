import { describe, expect, it } from "vitest";

import { parseShoppingInput } from "../../lib/parseShoppingInput";
import { appendVoiceInput, formatVoiceInput, prepareKeyboardDraft } from "./voiceInput";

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

  it("formats keyboard dictation without changing the earlier draft", () => {
    expect(prepareKeyboardDraft("Чай и кофе, Хліб та сыр.", "Чай и кофе"))
      .toBe("Чай и кофе, Хліб, сыр");
    expect(prepareKeyboardDraft("Молоко 1,5 л і хлеб.", "")).toBe("Молоко 1,5 л, хлеб");
  });

  it("preserves ordinary input and manual corrections", () => {
    expect(prepareKeyboardDraft("Соль и перец", null)).toBe("Соль и перец");
    expect(prepareKeyboardDraft("Чай и кофе", "Сыр")).toBe("Чай и кофе");
  });

  it("keeps the typed draft and separates successive phrases", () => {
    expect(appendVoiceInput("", "milk")).toBe("milk");
    expect(appendVoiceInput("bread, ", "milk")).toBe("bread, milk");
    expect(appendVoiceInput("bread", "milk")).toBe("bread, milk");
  });
});
