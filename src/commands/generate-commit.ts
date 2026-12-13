import * as vscode from 'vscode';
import { EXTENSION_NAME } from '../constants/extension';
import { Messages } from '../constants/messages';
import { AIService } from '../services/ai.service';
import { ConfigService } from '../services/config.service';
import { GitService } from '../services/git.service';

export function registerGenerateCommitCommand(secrets: vscode.SecretStorage): vscode.Disposable {
  return vscode.commands.registerCommand(
    `${EXTENSION_NAME}.generateCommitMessage`,
    async (sourceControl?: any) => {
      const gitApi = GitService.getAPI();
      if (!gitApi) {
        vscode.window.showErrorMessage(Messages.git.apiNotFound);
        return;
      }

      // Resolve o repositório: via SCM, seleção manual ou único disponível
      let repo = gitApi.repositories[0];

      if (sourceControl) {
        const resolved = GitService.resolveRepositoryFromSourceControl(
          sourceControl,
          gitApi.repositories
        );
        repo = resolved ?? repo;
      } else if (gitApi.repositories.length > 1) {
        const selected = await GitService.selectRepository(gitApi.repositories);
        if (!selected) return;
        repo = selected;
      }

      if (!repo) {
        vscode.window.showErrorMessage(Messages.git.noRepoFound);
        return;
      }

      const configService = new ConfigService(secrets, repo.rootUri);
      let apiKey: string | undefined;
      try {
        apiKey = await configService.getApiKey();
      } catch (error) {
        vscode.window.showErrorMessage(
          `Não foi possível acessar a chave de API: ${error instanceof Error ? error.message : String(error)}`
        );
        return;
      }
      if (!apiKey) {
        const action = Messages.apiKey.configureAction;
        const result = await vscode.window.showErrorMessage(Messages.apiKey.notConfigured, action);
        if (result === action) {
          await vscode.commands.executeCommand(`${EXTENSION_NAME}.configureApiKey`);
        }
        return;
      }

      const diff = await GitService.getStagedDiff(repo.rootUri.fsPath);
      if (diff === undefined) return;
      if (!diff) {
        vscode.window.showInformationMessage(Messages.commit.noStagedChanges);
        return;
      }

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: Messages.commit.generating,
          cancellable: true
        },
        async (_progress, token) => {
          try {
            const aiService = new AIService(
              apiKey,
              configService.getAIModel(),
              configService.getLanguage()
            );

            const controller = new AbortController();
            const cancellation = token.onCancellationRequested(() => controller.abort());
            if (token.isCancellationRequested) controller.abort();
            let commitMessage: string | null;
            try {
              commitMessage = await aiService.generateCommitMessage(diff, controller.signal);
            } finally {
              cancellation.dispose();
            }
            if (token.isCancellationRequested) return;
            if (commitMessage) {
              repo.inputBox.value = commitMessage;
            } else {
              vscode.window.showErrorMessage(Messages.commit.generateFailed);
            }
          } catch (error) {
            if (token.isCancellationRequested) return;
            const message = error instanceof Error ? error.message : Messages.commit.unknownError;
            vscode.window.showErrorMessage(message);
          }
        }
      );
    }
  );
}
