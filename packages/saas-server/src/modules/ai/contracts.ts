/** @aiPurpose Describe a text request and its required provider capability, without binding lookup. */
export type AiBinding = Env["AI"];

/** @aiPurpose Request assistant text from a supplied binding. @aiUsage A null result means the provider returned no supported text field. */
export interface RunAiTextInput {
  AI: AiBinding;
  prompt: string;
  maxTokens?: number;
}
