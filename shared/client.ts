import Anthropic from "@anthropic-ai/sdk";

export const client = new Anthropic();
export const MODEL = "claude-sonnet-4-6";
export const HAIKU = "claude-haiku-4-5";