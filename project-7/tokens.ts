import Anthropic from "@anthropic-ai/sdk";

export function estimateTokens(content: Anthropic.MessageParam["content"]): number {
  if (typeof content === "string") return Math.ceil(content.length / 4);
  if (Array.isArray(content)) {
    return content.reduce((sum, block) => {
      if ("text" in block) return sum + Math.ceil(block.text.length / 4);
      return sum + 50;
    }, 0);
  }
  return Math.ceil(JSON.stringify(content).length / 4);
}

export function countMessageTokens(messages: Anthropic.MessageParam[]): number {
  return messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
}