import { shoppingUnits, type ShoppingUnit } from "../../domain/types";

export const tasks = [
  "shopping",
  "cook",
  "offers",
  "fridge",
  "recipe",
  "swap",
  "insights",
  "missing",
] as const;
export type Task = (typeof tasks)[number];
export type Product = { name: string; quantity: number; unit: ShoppingUnit; note: string };
export type Answer = { title: string; message: string; products: Product[] };
export type ChatEntry = {
  id: string;
  createdAt: number;
  task: Task;
  question: string;
  answer: Answer;
  image?: string;
  favorite: boolean;
};

export function parseAnswer(value: unknown): Answer {
  if (!value || typeof value !== "object") throw new Error("Invalid answer");
  const { title, message, products } = value as Partial<Answer>;
  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 160 ||
    typeof message !== "string" ||
    message.length > 5000 ||
    !Array.isArray(products) ||
    products.length > 80
  )
    throw new Error("Invalid answer");

  const validated = products.map((product: Partial<Product>) => {
    if (
      !product ||
      typeof product.name !== "string" ||
      !product.name.trim() ||
      product.name.length > 120 ||
      typeof product.quantity !== "number" ||
      !Number.isFinite(product.quantity) ||
      product.quantity <= 0 ||
      product.quantity > 100000 ||
      !product.unit ||
      !shoppingUnits.includes(product.unit) ||
      typeof product.note !== "string" ||
      product.note.length > 240
    )
      throw new Error("Invalid product");
    return {
      name: product.name.trim(),
      quantity: product.quantity,
      unit: product.unit,
      note: product.note,
    };
  });
  return { title, message, products: validated };
}
