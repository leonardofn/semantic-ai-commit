import { simpleGit, SimpleGit } from 'simple-git';
import * as vscode from 'vscode';
import { Messages } from '../constants/messages';
import { API, GitExtension, Repository } from '../types/git';
import { isSensitiveFile, redactSecrets } from './diff-sanitizer';

const MAX_DIFF_CHARS = 25000;

export class GitService {
  static getAPI(): API | undefined {
    const extension = vscode.extensions.getExtension<GitExtension>('vscode.git');
    return extension?.exports?.getAPI(1);
  }

  static async getStagedDiff(repoPath: string): Promise<string | null | undefined> {
    try {
      const git: SimpleGit = simpleGit(repoPath);
      const filters = [
        ':(exclude)*.lock',
        ':(exclude)*-lock.*',
        ':(exclude)*.min.*',
        ':(exclude)dist/*'
      ];
      const names = await git.diff([
        '--staged',
        '--no-renames',
        '--name-only',
        '-z',
        '--',
        ...filters
      ]);
      const paths = names.split('\0').filter(Boolean);
      const sensitive = paths.filter(isSensitiveFile);
      const files: { label: string; diff: string; redacted: boolean }[] = [];
      let binaryCount = 0;
      for (const path of paths.filter(path => !isSensitiveFile(path))) {
        const diff = await git.diff([
          '--staged',
          '--no-renames',
          '--no-ext-diff',
          '--',
          `:(literal)${path}`
        ]);
        if (/^Binary files .* differ$/m.test(diff)) {
          binaryCount++;
          continue;
        }
        if (!diff.trim()) continue;
        const sanitized = redactSecrets(diff);
        files.push({ label: path, diff: sanitized.text, redacted: sanitized.redacted });
      }
      if (sensitive.length) {
        vscode.window.showWarningMessage(
          `${sensitive.length} arquivo(s) sensível(is) foram excluídos do envio à IA.`
        );
      }
      if (binaryCount) {
        vscode.window.showWarningMessage(
          `${binaryCount} arquivo(s) binário(s) foram excluídos do envio à IA.`
        );
      }
      if (!files.length) {
        if (sensitive.length || binaryCount) {
          vscode.window.showWarningMessage(
            'Não há diffs elegíveis após excluir arquivos sensíveis ou binários.'
          );
        }
        return sensitive.length || binaryCount ? undefined : null;
      }
      let selected = files;
      if (files.map(file => file.diff).join('\n').length > MAX_DIFF_CHARS) {
        const picked = await vscode.window.showQuickPick(
          files.map(file => ({
            label: file.label,
            description: `${file.diff.length} caracteres`,
            picked: false,
            file
          })),
          { canPickMany: true, placeHolder: Messages.git.diffTooLarge }
        );
        if (!picked?.length) return undefined;
        selected = picked.map(item => item.file);
      }
      const result = selected.map(file => file.diff).join('\n');
      if (result.length > MAX_DIFF_CHARS) {
        vscode.window.showErrorMessage(
          `Os arquivos selecionados excedem ${MAX_DIFF_CHARS} caracteres. Selecione menos arquivos.`
        );
        return undefined;
      }
      if (selected.some(file => file.redacted)) {
        vscode.window.showWarningMessage(
          'Possíveis credenciais foram ocultadas no diff. A detecção automática não é infalível.'
        );
      }
      return result;
    } catch (error) {
      vscode.window.showErrorMessage(Messages.git.diffError);
      process.stderr.write(`${Messages.git.diffErrorLog}: ${error}\n`);
      return undefined;
    }
  }

  static resolveRepositoryFromSourceControl(
    sourceControl: any,
    repositories: Repository[]
  ): Repository | undefined {
    const uri = sourceControl._rootUri || sourceControl.rootUri;
    if (!uri) return undefined;

    return repositories.find(r => r.rootUri.toString() === uri.toString());
  }

  static async selectRepository(repositories: Repository[]): Promise<Repository | null> {
    if (repositories.length === 0) return null;
    if (repositories.length === 1) return repositories[0];

    const items = repositories.map(repo => ({
      label: repo.rootUri.fsPath.split(/[\\/]/).pop() ?? Messages.git.unknownRepo,
      description: repo.rootUri.fsPath,
      repo
    }));

    const selected = await vscode.window.showQuickPick(items, {
      placeHolder: Messages.git.selectRepo
    });

    return selected?.repo ?? null;
  }
}
