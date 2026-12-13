import * as vscode from 'vscode';
import { EXTENSION_NAME, EXTENSION_PUBLISHER } from '../constants/extension';
import { AIModel } from '../enums/ai-model';

export class ConfigService {
  constructor(
    private readonly secrets?: vscode.SecretStorage,
    private readonly resource?: vscode.Uri
  ) {}

  private get config(): vscode.WorkspaceConfiguration {
    return vscode.workspace.getConfiguration(EXTENSION_NAME, this.resource);
  }

  async getApiKey(): Promise<string | undefined> {
    if (!this.secrets) throw new Error('SecretStorage não está disponível.');
    const config = this.config;
    const legacy = config.inspect<string>('apiKey');
    const workspaceId =
      vscode.workspace.workspaceFile?.toString() ??
      vscode.workspace.workspaceFolders?.map(folder => folder.uri.toString()).join('|');
    const folderId =
      this.resource && vscode.workspace.getWorkspaceFolder(this.resource)?.uri.toString();
    const scopes = [
      {
        id: folderId && `folder:${folderId}`,
        value: legacy?.workspaceFolderValue,
        target: vscode.ConfigurationTarget.WorkspaceFolder
      },
      {
        id: workspaceId && `workspace:${workspaceId}`,
        value: legacy?.workspaceValue,
        target: vscode.ConfigurationTarget.Workspace
      },
      { id: 'global', value: legacy?.globalValue, target: vscode.ConfigurationTarget.Global }
    ];
    for (const scope of scopes) {
      if (scope.value !== undefined) {
        if (!scope.id) throw new Error('Não foi possível identificar o escopo da chave antiga.');
        const storageKey = `${EXTENSION_NAME}.apiKey:${scope.id}`;
        const stored = await this.secrets.get(storageKey);
        if (stored && scope.value && stored !== scope.value) {
          throw new Error(
            'A chave antiga difere da chave segura no mesmo escopo. Remova a configuração antiga após verificá-la.'
          );
        }
        if (!stored && scope.value) {
          await this.secrets.store(storageKey, scope.value);
        }
        await config.update('apiKey', undefined, scope.target);
      }
    }
    for (const scope of scopes) {
      if (scope.id) {
        const key = await this.secrets.get(`${EXTENSION_NAME}.apiKey:${scope.id}`);
        if (key) return key;
      }
    }
    return undefined;
  }

  async configureApiKey(): Promise<void> {
    if (!this.secrets) throw new Error('SecretStorage não está disponível.');
    await this.getApiKey();
    const workspaceId =
      vscode.workspace.workspaceFile?.toString() ??
      vscode.workspace.workspaceFolders?.map(folder => folder.uri.toString()).join('|');
    const scopes: { label: string; id: string; resource?: vscode.Uri }[] = [
      { label: 'Global', id: 'global' },
      ...(workspaceId ? [{ label: 'Área de trabalho atual', id: `workspace:${workspaceId}` }] : []),
      ...(vscode.workspace.workspaceFolders ?? []).map(folder => ({
        label: `Pasta: ${folder.name}`,
        id: `folder:${folder.uri.toString()}`,
        resource: folder.uri
      }))
    ];
    const scope =
      scopes.length === 1
        ? scopes[0]
        : await vscode.window.showQuickPick(scopes, {
            placeHolder: 'Selecione onde usar a chave de API'
          });
    if (!scope) return;
    if (scope.resource) await new ConfigService(this.secrets, scope.resource).getApiKey();
    const key = await vscode.window.showInputBox({
      prompt: 'Informe sua chave de API do Google AI',
      password: true,
      ignoreFocusOut: true,
      validateInput: value => (value.trim() ? undefined : 'Informe uma chave de API.')
    });
    if (key === undefined) return;
    await this.secrets.store(`${EXTENSION_NAME}.apiKey:${scope.id}`, key.trim());
    vscode.window.showInformationMessage('Chave de API salva no armazenamento seguro.');
  }

  getLanguage(): string {
    return this.config.get<string>('language') ?? 'pt-BR';
  }

  getAIModel(): AIModel {
    return this.config.get<AIModel>('aiModel') ?? AIModel.GEMINI_3_FLASH_PREVIEW;
  }

  async updateLanguage(value: string): Promise<void> {
    await this.config.update('language', value, vscode.ConfigurationTarget.Global);
  }

  async updateAIModel(value: AIModel): Promise<void> {
    await this.config.update('aiModel', value, vscode.ConfigurationTarget.Global);
  }

  async openSettings(): Promise<void> {
    await vscode.commands.executeCommand(
      'workbench.action.openSettings',
      `@ext:${EXTENSION_PUBLISHER}.${EXTENSION_NAME}`
    );
  }
}
