import * as vscode from 'vscode';
import { registerChangeLanguageCommand } from './commands/change-language';
import { registerChangeModelCommand } from './commands/change-model';
import { registerGenerateCommitCommand } from './commands/generate-commit';
import { ConfigService } from './services/config.service';
import { EXTENSION_NAME } from './constants/extension';

// This method is called when your extension is activated
export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    registerGenerateCommitCommand(context.secrets),
    registerChangeLanguageCommand(),
    registerChangeModelCommand(),
    vscode.commands.registerCommand(`${EXTENSION_NAME}.configureApiKey`, async () => {
      try {
        await new ConfigService(context.secrets).configureApiKey();
      } catch (error) {
        vscode.window.showErrorMessage(
          `Não foi possível salvar a chave: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    })
  );
}

// This method is called when your extension is deactivated
export function deactivate(): void {}
