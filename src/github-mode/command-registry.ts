import { COMMANDS, type CommandDefinition } from "./commands/definitions";
import { DeepMindError } from "../shared/errors";

export function getCommands(): readonly CommandDefinition[] {
  return COMMANDS;
}

export function getCommand(id: string): CommandDefinition | undefined {
  return COMMANDS.find((c) => c.id === id);
}

/**
 * Builds the exact text inserted into the chat composer.
 *   /debug
 *   /add-feature Create a user authentication system
 *   /troubleshoot
 *   <multi-line context>
 */
export function buildCommandText(id: string, context = ""): string {
  const def = getCommand(id);
  if (!def) throw new DeepMindError("UNKNOWN_REQUEST", `unknown command "${id}"`);
  const ctx = context.replace(/\r\n/g, "\n").trim();
  if (def.input === "required" && !ctx) {
    throw new DeepMindError("INVALID_COMMAND", `${def.command} needs a description`);
  }
  if (!ctx || def.input === "none") return def.command;
  return ctx.includes("\n") ? `${def.command}\n${ctx}` : `${def.command} ${ctx}`;
}

/** True when the composer text already starts with a DeepMind command (so a new command replaces it). */
export function startsWithKnownCommand(text: string): boolean {
  const first = text.trimStart().split(/\s/, 1)[0] ?? "";
  return COMMANDS.some((c) => c.command === first);
}
