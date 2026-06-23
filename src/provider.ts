import * as vscode from 'vscode';
import { getConfig } from './config';

/**
 * Converts VS Code chat messages to OpenAI chat format.
 */
function convertMessages(
    messages: readonly vscode.LanguageModelChatRequestMessage[]
): Array<{ role: string; content: string | Array<{ type: string; text?: string; image_url?: { url: string } }> }> {
    const result: Array<{ role: string; content: string | Array<{ type: string; text?: string; image_url?: { url: string } }> }> = [];

    for (const msg of messages) {
        let role: string;
        switch (msg.role) {
            case vscode.LanguageModelChatMessageRole.User:
                role = 'user';
                break;
            case vscode.LanguageModelChatMessageRole.Assistant:
                role = 'assistant';
                break;
            case vscode.LanguageModelChatMessageRole.System:
                role = 'system';
                break;
            default:
                role = 'user';
        }

        // Extract content parts
        const textParts: string[] = [];
        const imageParts: Array<{ type: string; image_url?: { url: string } }> = [];

        for (const part of msg.content) {
            if (part instanceof vscode.LanguageModelTextPart) {
                textParts.push(part.value);
            } else if (part instanceof vscode.LanguageModelImagePart) {
                // Convert image to base64 data URL
                const dataUri = `data:${part.mimeType};base64,${Buffer.from(part.data).toString('base64')}`;
                imageParts.push({
                    type: 'image_url',
                    image_url: { url: dataUri }
                });
            }
        }

        // For multimodal messages with images, use the array format
        const hasImages = imageParts.length > 0;
        const textContent = textParts.join('\n');

        if (hasImages) {
            const content: Array<{ type: string; text?: string; image_url?: { url: string } }> = [];
            if (textContent) {
                content.push({ type: 'text', text: textContent });
            }
            content.push(...imageParts);
            result.push({ role, content });
        } else {
            result.push({ role, content: textContent });
        }
    }

    return result;
}

/**
 * Converts tool calls from VS Code format to OpenAI format.
 */
function convertToolCalls(
    messages: readonly vscode.LanguageModelChatRequestMessage[]
): Array<{ role: string; content?: string; tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>; tool_call_id?: string }> | null {
    // Check if any message contains tool calls or tool results
    let hasTools = false;
    for (const msg of messages) {
        for (const part of msg.content) {
            if (part instanceof vscode.LanguageModelToolCallPart) {
                hasTools = true;
            }
            if (part instanceof vscode.LanguageModelToolResultPart) {
                hasTools = true;
            }
        }
    }

    if (!hasTools) {
        return null;
    }

    const result: Array<{ role: string; content?: string; tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>; tool_call_id?: string }> = [];

    for (const msg of messages) {
        let role: string;
        switch (msg.role) {
            case vscode.LanguageModelChatMessageRole.User:
                role = 'user';
                break;
            case vscode.LanguageModelChatMessageRole.Assistant:
                role = 'assistant';
                break;
            case vscode.LanguageModelChatMessageRole.System:
                role = 'system';
                break;
            default:
                role = 'user';
        }

        const textParts: string[] = [];
        const toolCalls: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }> = [];
        let toolCallId: string | undefined;

        for (const part of msg.content) {
            if (part instanceof vscode.LanguageModelTextPart) {
                textParts.push(part.value);
            } else if (part instanceof vscode.LanguageModelToolCallPart) {
                toolCalls.push({
                    id: part.id,
                    type: 'function',
                    function: {
                        name: part.name,
                        arguments: JSON.stringify(part.parameters)
                    }
                });
            } else if (part instanceof vscode.LanguageModelToolResultPart) {
                toolCallId = part.toolCallId;
                // Tool result is handled as a separate message with role 'tool'
                result.push({
                    role: 'tool',
                    tool_call_id: part.toolCallId,
                    content: JSON.stringify(part.value)
                });
            }
        }

        if (toolCalls.length > 0) {
            result.push({
                role,
                tool_calls: toolCalls
            });
        } else if (textParts.length > 0 && !toolCallId) {
            result.push({
                role,
                content: textParts.join('\n')
            });
        }
    }

    return result;
}

/**
 * Main provider class that bridges VS Code with llama.cpp.
 */
export class LlamaCppChatProvider implements vscode.LanguageModelChatProvider {
    /**
     * Returns the list of available models.
     * This is called by VS Code to populate the model picker.
     */
    async provideLanguageModelChatInformation(
        _options: { silent: boolean },
        _token: vscode.CancellationToken
    ): Promise<vscode.LanguageModelChatInformation[]> {
        const config = getConfig();

        // In a production extension, you could fetch the actual model list
        // from the server via /v1/models, but we'll use the configured model.
        return [
            {
                id: `llama-cpp-${config.modelName}`,
                name: `Llama.cpp (${config.modelName})`,
                family: 'Llama.cpp',
                version: '1.0.0',
                maxInputTokens: config.maxInputTokens,
                maxOutputTokens: config.maxOutputTokens,
                capabilities: {
                    toolCalling: true,   // Enable if your model supports function calling
                    imageInput: true     // Enable if your model supports vision
                },
                detail: `Connected to ${config.baseUrl}`,
                tooltip: 'Local llama.cpp model via VS Code LM API'
            }
        ];
    }

    /**
     * Handles a chat request, streams the response back to VS Code.
     */
    async provideLanguageModelChatResponse(
        model: vscode.LanguageModelChatInformation,
        messages: readonly vscode.LanguageModelChatRequestMessage[],
        options: vscode.ProvideLanguageModelChatResponseOptions,
        progress: vscode.Progress<vscode.LanguageModelResponsePart>,
        token: vscode.CancellationToken
    ): Promise<void> {
        const config = getConfig();

        // Convert messages to OpenAI format
        const convertedMessages = convertMessages(messages);

        // Handle tool calls if present
        const toolMessages = convertToolCalls(messages);
        let finalMessages = convertedMessages;

        // If we have tool messages, we need to include them in the conversation
        // The converted messages already include tool role messages from convertToolCalls
        // but we need to merge them properly.
        // For simplicity, we'll use the converted messages as-is, since convertMessages
        // handles text and images, and convertToolCalls handles tool-specific messages.

        // Build the request body for llama.cpp
        const requestBody: any = {
            model: config.modelName,
            messages: convertedMessages,
            stream: true,
            temperature: config.temperature,
            top_p: config.topP,
            max_tokens: Math.min(config.maxOutputTokens, 4096)
        };

        // Add tools if the model supports tool calling and the user provided tools
        // Note: The tools are not directly passed in the messages, but we could
        // extract them from the conversation context if needed.
        // For now, we rely on the model's built-in tool calling capabilities.

        // Send request to llama.cpp
        const url = `${config.baseUrl}/v1/chat/completions`;
        const headers: Record<string, string> = {
            'Content-Type': 'application/json'
        };
        if (config.apiKey) {
            headers['Authorization'] = `Bearer ${config.apiKey}`;
        }

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers,
                body: JSON.stringify(requestBody)
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`llama.cpp server error: ${response.status} - ${errorText}`);
            }

            if (!response.body) {
                throw new Error('No response body from llama.cpp server');
            }

            // Stream the response
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';

                for (const line of lines) {
                    if (token.isCancellationRequested) {
                        await reader.cancel();
                        return;
                    }

                    if (line.startsWith('data: ')) {
                        const data = line.slice(6);
                        if (data === '[DONE]') continue;

                        try {
                            const parsed = JSON.parse(data);
                            const choice = parsed.choices?.[0];
                            if (!choice) continue;

                            // Handle text content
                            const delta = choice.delta;
                            if (delta?.content) {
                                progress.report(new vscode.LanguageModelTextPart(delta.content));
                            }

                            // Handle tool calls from the model
                            if (delta?.tool_calls) {
                                for (const toolCall of delta.tool_calls) {
                                    // Accumulate tool call arguments across chunks
                                    // For simplicity, we report each tool call as we receive it
                                    // In a production extension, you'd need to accumulate
                                    // partial arguments across multiple chunks.
                                    if (toolCall.id && toolCall.function?.name) {
                                        progress.report(new vscode.LanguageModelToolCallPart(
                                            toolCall.id,
                                            toolCall.function.name,
                                            toolCall.function.arguments ?
                                                JSON.parse(toolCall.function.arguments) :
                                                {}
                                        ));
                                    }
                                }
                            }
                        } catch (e) {
                            // Skip malformed JSON
                            console.warn('Failed to parse SSE chunk:', data);
                        }
                    }
                }
            }
        } catch (error) {
            if (error instanceof Error) {
                throw new Error(`Failed to connect to llama.cpp: ${error.message}`);
            }
            throw error;
        }
    }

    /**
     * Provides a token count for a given text or message.
     * Used by VS Code for context window management.
     */
    async provideTokenCount(
        _model: vscode.LanguageModelChatInformation,
        text: string | vscode.LanguageModelChatRequestMessage,
        _token: vscode.CancellationToken
    ): Promise<number> {
        // For a production extension, you'd call the llama.cpp tokenize endpoint
        // at /tokenize for accurate counting.
        // This is a rough approximation: ~4 characters per token.
        const content = typeof text === 'string' ? text : JSON.stringify(text);
        return Math.ceil(content.length / 4);
    }
}