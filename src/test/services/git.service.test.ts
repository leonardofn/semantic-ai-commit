import assert from 'assert';
import * as sinon from 'sinon';
import * as vscode from 'vscode';
import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { GitService } from '../../services/git.service';

suite('GitService', function () {
  teardown(function () {
    sinon.restore();
  });

  suite('getAPI', function () {
    test('retorna undefined se a extensão git não estiver disponível', function () {
      sinon.stub(vscode.extensions, 'getExtension').returns(undefined);
      assert.strictEqual(GitService.getAPI(), undefined);
    });

    test('retorna a API se a extensão estiver disponível', function () {
      const mockAPI = { repositories: [] };
      const mockExtension = {
        exports: { getAPI: sinon.stub().returns(mockAPI) }
      };
      sinon
        .stub(vscode.extensions, 'getExtension')
        .returns(mockExtension as unknown as vscode.Extension<any>);

      assert.deepStrictEqual(GitService.getAPI(), mockAPI);
    });
  });

  suite('getStagedDiff', function () {
    let repo: string;
    let errorMessage: sinon.SinonStub;

    setup(function () {
      repo = mkdtempSync(join(tmpdir(), 'semantic-ai-commit-test-'));
      execFileSync('git', ['init', '--quiet', repo]);
      sinon.stub(vscode.window, 'showWarningMessage').resolves(undefined);
      errorMessage = sinon.stub(vscode.window, 'showErrorMessage').resolves(undefined);
    });

    teardown(function () {
      rmSync(repo, { recursive: true, force: true });
    });

    function stage(name: string, content: string): void {
      writeFileSync(join(repo, name), content);
      execFileSync('git', ['-C', repo, 'add', '--', name]);
    }

    test('exclui arquivos sensíveis e oculta credenciais em outros arquivos', async function () {
      stage('.env', 'API_KEY=not-for-provider\n');
      stage(
        'app.ts',
        'const apiKey = "super-secret-value";\nconst token = "another-secret";\nconst normal = 42;\n'
      );
      const diff = await GitService.getStagedDiff(repo);
      assert.ok(diff?.includes('const normal = 42;'));
      assert.ok(diff?.includes('[REDACTED]'));
      assert.ok(!diff?.includes('super-secret-value'));
      assert.ok(!diff?.includes('another-secret'));
      assert.ok(!diff?.includes('not-for-provider'));
      assert.ok(!diff?.includes('.env'));
    });

    test('oculta blocos de chave privada em arquivos não classificados como sensíveis', async function () {
      stage('app.txt', '-----BEGIN PRIVATE KEY-----\nprivate-data\n-----END PRIVATE KEY-----\n');
      const diff = await GitService.getStagedDiff(repo);
      assert.ok(diff?.includes('[REDACTED]'));
      assert.ok(!diff?.includes('private-data'));
    });

    test('seleciona arquivos completos sem truncar o diff', async function () {
      stage('large.txt', 'x'.repeat(26000));
      stage('small.txt', 'small change\n');
      const choose = sinon.stub().callsFake(async (items: vscode.QuickPickItem[]) => {
        return items.filter(item => item.label === 'small.txt');
      });

      sinon.stub(vscode.window, 'showQuickPick').callsFake(choose);
      const diff = await GitService.getStagedDiff(repo);
      assert.ok(diff?.includes('small change'));
      assert.ok(!diff?.includes('large.txt'));
      assert.ok(!diff?.includes('truncado'));
    });

    test('aceita exatamente 25.000 caracteres sem solicitar seleção', async function () {
      stage('boundary.txt', 'x\n');
      const base = execFileSync(
        'git',
        [
          '-C',
          repo,
          'diff',
          '--staged',
          '--no-renames',
          '--no-ext-diff',
          '--',
          ':(literal)boundary.txt'
        ],
        { encoding: 'utf8' }
      ).length;
      stage('boundary.txt', `${'x'.repeat(25001 - base)}\n`);
      const picker = sinon.stub(vscode.window, 'showQuickPick');
      const diff = await GitService.getStagedDiff(repo);
      assert.strictEqual(diff?.length, 25000);
      assert.ok(picker.notCalled);
    });

    test('não envia um arquivo selecionado que exceda o limite', async function () {
      stage('large.txt', 'x'.repeat(26000));
      const choose = sinon.stub().callsFake(async (items: vscode.QuickPickItem[]) => items);
      sinon.stub(vscode.window, 'showQuickPick').callsFake(choose);
      assert.strictEqual(await GitService.getStagedDiff(repo), undefined);
      assert.ok(errorMessage.calledOnce);
    });
  });

  suite('selectRepository', function () {
    test('retorna null se não houver repositórios', async function () {
      const result = await GitService.selectRepository([]);
      assert.strictEqual(result, null);
    });

    test('retorna o único repositório sem exibir QuickPick', async function () {
      const showQuickPickStub = sinon.stub(vscode.window, 'showQuickPick');
      const mockRepo = { rootUri: { fsPath: '/project' } } as any;

      const result = await GitService.selectRepository([mockRepo]);

      assert.strictEqual(result, mockRepo);
      assert.ok(showQuickPickStub.notCalled, 'QuickPick não deve ser exibido');
    });

    test('exibe QuickPick quando há múltiplos repositórios e retorna o selecionado', async function () {
      const repos = [
        { rootUri: { fsPath: '/project-a' } },
        { rootUri: { fsPath: '/project-b' } }
      ] as any[];

      const selectedItem = { label: 'project-b', repo: repos[1] };
      sinon.stub(vscode.window, 'showQuickPick').resolves(selectedItem as any);

      const result = await GitService.selectRepository(repos);
      assert.strictEqual(result, repos[1]);
    });

    test('retorna null se o usuário cancelar o QuickPick', async function () {
      const repos = [
        { rootUri: { fsPath: '/project-a' } },
        { rootUri: { fsPath: '/project-b' } }
      ] as any[];

      sinon.stub(vscode.window, 'showQuickPick').resolves(undefined);

      const result = await GitService.selectRepository(repos);
      assert.strictEqual(result, null);
    });
  });

  suite('resolveRepositoryFromSourceControl', function () {
    test('retorna o repositório cujo rootUri bate com o sourceControl', function () {
      const repos = [
        { rootUri: { fsPath: '/a', toString: () => 'file:///a' } },
        { rootUri: { fsPath: '/b', toString: () => 'file:///b' } }
      ] as any[];

      const sourceControl = { rootUri: { toString: () => 'file:///b' } };
      const result = GitService.resolveRepositoryFromSourceControl(sourceControl, repos);

      assert.strictEqual(result, repos[1]);
    });

    test('retorna undefined se nenhum repositório bater', function () {
      const repos = [{ rootUri: { fsPath: '/a', toString: () => 'file:///a' } }] as any[];

      const sourceControl = { rootUri: { toString: () => 'file:///z' } };
      const result = GitService.resolveRepositoryFromSourceControl(sourceControl, repos);

      assert.strictEqual(result, undefined);
    });
  });
});
