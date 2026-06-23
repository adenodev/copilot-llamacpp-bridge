import * as vscode from 'vscode';
import { LlamaCppChatProvider } from './provider';
import { getConfig } from './config';

export function activate(context: vscode.ExtensionContext) {
    // Register the language model provider
    const provider = new LlamaCppChatProvider();
    const disposable = vscode.lm.registerLanguageModelChatProvider(
        'llama-cpp-provider',
        provider
    );
    context.subscriptions.push(disposable);

    // Register the management command
    const manageCommand = vscode.commands.registerCommand(
        'llama-cpp-provider.manage',
        async () => {
            // Open the settings UI for the provider
            await vscode.commands.executeCommand(
                'workbench.action.openSettings',
                'llamaCpp'
            );
            // Show a notification with connection info
            const config = getConfig();
            vscode.window.showInformationMessage(
                `Llama.cpp Provider: Connected to ${config.baseUrl} (model: ${config.modelName})`
            );
        }
    );
    context.subscriptions.push(manageCommand);

    // Check connection on activation
    checkConnection();

    // Re-check when configuration changes
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration('llamaCpp')) {
                checkConnection();
            }
        })
    );
}

async function checkConnection() {
    const config = getConfig();
    try {
        const response = await fetch(`${config.baseUrl}/v1/models`, {
            method: 'GET',
            headers: config.apiKey ? { 'Authorization': `Bearer ${config.apiKey}` } : {}
        });
        if (response.ok) {
            console.log(`Llama.cpp Provider: Connected to ${config.baseUrl}`);
        } else {
            console.warn(`Llama.cpp Provider: Server responded with ${response.status}`);
        }
    } catch (error) {
        console.warn(`Llama.cpp Provider: Could not connect to ${config.baseUrl}`);
    }
}

export function deactivate() {
    // Cleanup
}