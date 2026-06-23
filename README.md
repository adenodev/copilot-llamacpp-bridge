# Llama.cpp Chat Provider for VS Code

This extension allows you to use models served by a `llama.cpp` server directly in VS Code's native chat interface, including GitHub Copilot Chat.

## Features

- Use any model served by `llama.cpp` in VS Code Copilot Chat
- Streaming responses (token-by-token)
- Tool calling (function calling) support
- Multimodal support (images, when model supports it)
- Configurable server URL, API key, and model parameters

## Prerequisites

- VS Code 1.103.0 or higher
- A running `llama.cpp` server with the OpenAI-compatible API enabled

## Installation

1. Clone this repository
2. Run `npm install`
3. Run `npm run compile`
4. Press `F5` to launch the Extension Development Host

## Configuration

Configure the extension in VS Code settings (`Ctrl+,`):

| Setting | Description | Default |
|---------|-------------|---------|
| `llamaCpp.baseUrl` | Base URL of your llama.cpp server | `http://localhost:8080` |
| `llamaCpp.apiKey` | API key for authentication | `""` |
| `llamaCpp.modelName` | Model name to use | `"llama"` |
| `llamaCpp.defaultMaxInputTokens` | Maximum input tokens | `8192` |
| `llamaCpp.defaultMaxOutputTokens` | Maximum output tokens | `4096` |
| `llamaCpp.temperature` | Temperature for generation | `0.7` |
| `llamaCpp.topP` | Top-p sampling parameter | `0.95` |

## Usage

1. Start your `llama.cpp` server with the OpenAI-compatible endpoint enabled:
   ```bash
   ./llama-server -m your-model.gguf --host 0.0.0.0 --port 8080