import Anthropic from "@anthropic-ai/sdk";
import { client, MODEL } from "./client";

export type ToolDispatcher = (
    name: string,
    input: Record<string, unknown>
) => Promise<unknown>;

export interface AgentConfig {
    tools: Anthropic.Tool[];
    dispatcher: ToolDispatcher;
    system: string;
    model?: string;
    maxTokens?: number;
    onToolCall?: (name: string, input: Record<string, unknown>) => void;
}

export async function runTurn(
    userMessage: string,
    history: Anthropic.MessageParam[],
    config: AgentConfig,
): Promise<string> {
    const maxTokens = config.maxTokens ?? 4096;
    const model = config.model ?? MODEL;

    // Snapshot history length so we can roll back any pushes this turn makes
    // if anything below throws. Keeps the session in a valid shape for retry.
    const historyStart = history.length;
    history.push({ role: "user", content: userMessage });

    try {
        let response = await client.messages.create({
            model,
            max_tokens: maxTokens,
            system: config.system,
            tools: config.tools,
            messages: history,
        });

        while (response.stop_reason === "tool_use") {
            const toolUses = response.content.filter(
                (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
            );

            const toolResults: Anthropic.ToolResultBlockParam[] = [];
            for (const toolUse of toolUses) {
                config.onToolCall?.(
                    toolUse.name,
                    toolUse.input as Record<string, unknown>,
                );

                const result = await config.dispatcher(
                    toolUse.name,
                    toolUse.input as Record<string, unknown>,
                );

                toolResults.push({
                    type: "tool_result",
                    tool_use_id: toolUse.id,
                    content: JSON.stringify(result),
                });
            }

            history.push({ role: "assistant", content: response.content });
            history.push({ role: "user", content: toolResults });

            response = await client.messages.create({
                model,
                max_tokens: maxTokens,
                system: config.system,
                tools: config.tools,
                messages: history,
            });
        }

        // If we exit the loop but the final response still contains tool_use
        // blocks, the model was cut off mid-generation (usually max_tokens).
        // Persisting those to history would orphan them — the next turn would
        // send them without tool_result blocks and the API would reject it.
        const hasOrphanedToolUse = response.content.some(
            (b) => b.type === "tool_use",
        );
        if (hasOrphanedToolUse) {
            throw new Error(
                `Model emitted tool_use blocks with stop_reason=${response.stop_reason} ` +
                `(commonly max_tokens hit mid-generation). Bump config.maxTokens ` +
                `or narrow the turn. History has been rolled back so you can retry.`,
            );
        }

        history.push({ role: "assistant", content: response.content });

        const textBlock = response.content.find(
            (b): b is Anthropic.TextBlock => b.type === "text",
        );
        return textBlock?.text ?? "";
    } catch (err) {
        history.length = historyStart;
        throw err;
    }
}
