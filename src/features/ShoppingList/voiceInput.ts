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
