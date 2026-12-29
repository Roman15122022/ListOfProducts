export const formatVoiceInput = (transcript: string): string =>
  transcript
    .trim()
    .replace(/[.!?,;]+$/u, "")
    .replace(/(?:,?\s+)(?:and|и|і|й|та|запятая|кома|comma)\s+/giu, ", ")
    .trim();

export const appendVoiceInput = (draft: string, products: string): string => {
  const currentInput = draft.trimEnd();
  if (!currentInput) return products;

  const separator = /[,;|]$/u.test(currentInput) ? " " : ", ";
  return currentInput + separator + products;
};

export const prepareKeyboardDraft = (input: string, originalDraft: string | null): string => {
  if (originalDraft === null || !input.startsWith(originalDraft)) return input;

  const products = formatVoiceInput(input.slice(originalDraft.length).replace(/^[,;\s]+/u, ""));
  return products ? appendVoiceInput(originalDraft, products) : input;
};
