import assert from 'assert';
import * as sinon from 'sinon';
import * as vscode from 'vscode';
import { AIModel } from '../../enums/ai-model';
import { ConfigService } from '../../services/config.service';

suite('ConfigService', function () {
  let configService: ConfigService;
  let configStub: { get: sinon.SinonStub; update: sinon.SinonStub; inspect: sinon.SinonStub };
  let secrets: { get: sinon.SinonStub; store: sinon.SinonStub };

  setup(function () {
    configStub = {
      get: sinon.stub(),
      update: sinon.stub().resolves(),
      inspect: sinon.stub()
    };
    const stored = new Map<string, string>();
    secrets = {
      get: sinon.stub().callsFake(async (key: string) => stored.get(key)),
      store: sinon.stub().callsFake(async (key: string, value: string) => {
        stored.set(key, value);
      })
    };
    sinon
      .stub(vscode.workspace, 'getConfiguration')
      .returns(configStub as unknown as vscode.WorkspaceConfiguration);

    configService = new ConfigService(secrets as unknown as vscode.SecretStorage);
  });

  teardown(function () {
    sinon.restore();
  });

  test('migra a chave global antes de removê-la das configurações', async function () {
    configStub.inspect.withArgs('apiKey').returns({ globalValue: 'my-api-key' });
    assert.strictEqual(await configService.getApiKey(), 'my-api-key');
    assert.ok(secrets.store.calledOnceWith('semantic-ai-commit.apiKey:global', 'my-api-key'));
    assert.ok(configStub.update.calledWith('apiKey', undefined, vscode.ConfigurationTarget.Global));
    assert.ok(secrets.store.calledBefore(configStub.update));
  });

  test('não remove a chave antiga se o armazenamento seguro falhar', async function () {
    configStub.inspect.returns({ globalValue: 'my-api-key' });
    secrets.store.rejects(new Error('storage error'));
    await assert.rejects(() => configService.getApiKey(), /storage error/);
    assert.ok(configStub.update.notCalled);
  });

  test('preserva o valor antigo quando ele conflita com um segredo existente', async function () {
    configStub.inspect.returns({ globalValue: 'old-key' });
    await secrets.store('semantic-ai-commit.apiKey:global', 'new-key');
    await assert.rejects(() => configService.getApiKey(), /difere da chave segura/);
    assert.ok(configStub.update.notCalled);
  });

  test('migra e mantém a precedência de pasta, workspace e global', async function () {
    const folder = vscode.Uri.file('/project');
    sinon
      .stub(vscode.workspace, 'workspaceFile')
      .get(() => vscode.Uri.file('/project.code-workspace'));
    sinon.stub(vscode.workspace, 'getWorkspaceFolder').returns({
      uri: folder,
      name: 'project',
      index: 0
    });
    configStub.inspect.returns({
      globalValue: 'global-key',
      workspaceValue: 'workspace-key',
      workspaceFolderValue: 'folder-key'
    });
    configService = new ConfigService(secrets as unknown as vscode.SecretStorage, folder);
    assert.strictEqual(await configService.getApiKey(), 'folder-key');
    assert.strictEqual(secrets.store.callCount, 3);
    assert.strictEqual(configStub.update.callCount, 3);
  });

  test('getApiKey retorna undefined se não configurada', async function () {
    assert.strictEqual(await configService.getApiKey(), undefined);
  });

  test('getLanguage retorna pt-BR por padrão', function () {
    configStub.get.withArgs('language').returns(undefined);
    assert.strictEqual(configService.getLanguage(), 'pt-BR');
  });

  test('getLanguage retorna o idioma configurado', function () {
    configStub.get.withArgs('language').returns('en');
    assert.strictEqual(configService.getLanguage(), 'en');
  });

  test('getAIModel retorna o modelo padrão se não configurado', function () {
    configStub.get.withArgs('aiModel').returns(undefined);
    assert.strictEqual(configService.getAIModel(), AIModel.GEMINI_3_FLASH_PREVIEW);
  });

  test('getAIModel retorna o modelo configurado', function () {
    configStub.get.withArgs('aiModel').returns(AIModel.GEMINI_3_8_FLASH);
    assert.strictEqual(configService.getAIModel(), AIModel.GEMINI_3_8_FLASH);
  });

  test('updateLanguage chama config.update com os parâmetros corretos', async function () {
    await configService.updateLanguage('en');
    assert.ok(configStub.update.calledWith('language', 'en', vscode.ConfigurationTarget.Global));
  });

  test('updateAIModel chama config.update com os parâmetros corretos', async function () {
    await configService.updateAIModel(AIModel.GEMINI_3_6_FLASH);
    assert.ok(
      configStub.update.calledWith(
        'aiModel',
        AIModel.GEMINI_3_6_FLASH,
        vscode.ConfigurationTarget.Global
      )
    );
  });
});
