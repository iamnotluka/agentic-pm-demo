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
    history.push({ role: "user", content: userMessage });

    let response = await client.messages.create({
        model: config.model ?? MODEL,
        max_tokens: config.maxTokens ?? 1024,
        system: config.system,
        tools: config.tools,
        messages: history
    });

    while (response.stop_reason === "tool_use") {
        const toolUses = response.content.filter(
            (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
        );

        const toolResults: Anthropic.ToolResultBlockParam[] = [];
        for (const toolUse of toolUses) {
            config.onToolCall?.(toolUse.name, toolUse.input as Record<string, unknown>);

            const result = await config.dispatcher(
                toolUse.name,
                toolUse.input as Record<string, unknown>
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
            model: config.model ?? MODEL,
            max_tokens: config.maxTokens ?? 1024,
            system: config.system,
            tools: config.tools,
            messages: history
        });
    }
    
    const textBlock = response.content.find(
        (b): b is Anthropic.TextBlock => b.type === "text"
    );

    history.push({ role: "assistant", content: response.content });
    return textBlock?.text ?? "";
}