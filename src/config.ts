import * as vscode from 'vscode';

export interface LlamaCppConfig {
    baseUrl: string;
    apiKey: string;
    modelName: string;
    maxInputTokens: number;
    maxOutputTokens: number;
    temperature: number;
    topP: number;
}

export function getConfig(): LlamaCppConfig {
    const config = vscode.workspace.getConfiguration('llamaCpp');
    return {
        baseUrl: config.get<string>('baseUrl', 'http://localhost:8080'),
        apiKey: config.get<string>('apiKey', ''),
        modelName: config.get<string>('modelName', 'llama'),
        maxInputTokens: config.get<number>('defaultMaxInputTokens', 8192),
        maxOutputTokens: config.get<number>('defaultMaxOutputTokens', 4096),
        temperature: config.get<number>('temperature', 0.7),
        topP: config.get<number>('topP', 0.95),
    };
}