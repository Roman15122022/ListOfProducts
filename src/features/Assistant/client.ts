import type { Attachment } from "./media";
import { parseAnswer, type Answer, type Task } from "./model";

const remote = import.meta.env.VITE_ASSISTANT_URL?.trim();
export const endpoint = remote || (import.meta.env.DEV ? "/api/assistant" : "");
export const requiresPassword = Boolean(remote);
let sessionPassword = "";

export const getSessionPassword = (): string => sessionPassword;

export async function askAssistant(
  request: {
    question: string;
    task: Task;
    language: string;
    context: string;
    media?: Attachment;
  },
  password: string,
  signal: AbortSignal,
): Promise<Answer> {
  if (!endpoint || (remote && !remote.startsWith("https://"))) throw new Error("503");
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      ...(remote ? { Authorization: "Bearer " + password } : {}),
    },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok) throw new Error(String(response.status));
  const answer = parseAnswer(await response.json());
  if (remote) sessionPassword = password;
  return answer;
}
