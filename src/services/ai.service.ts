import { Messages } from '../constants/messages';
import { AIModel } from '../enums/ai-model';
import { accentuationRuleTemplate, commitPromptTemplate } from '../prompts/commit-prompt';

const COMMIT_TYPES = ['feat', 'fix', 'docs', 'style', 'refactor', 'test', 'chore', 'perf'];

function hasControlCharacters(value: string, multiline: boolean): boolean {
  return [...value].some(char => {
    const code = char.charCodeAt(0);
    return (
      (code < 32 || code === 127) && !(multiline && (code === 9 || code === 10 || code === 13))
    );
  });
}

function parseCommit(text: string): string {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new Error(
      Messages.ai.invalidJson(error instanceof Error ? error.message : String(error))
    );
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(Messages.ai.invalidResponse);
  }
  const fields = data as Record<string, unknown>;
  const { type, scope, subject, body } = fields;
  const normalizedSubject = typeof subject === 'string' ? subject.normalize('NFC') : subject;
  const normalizedBody = typeof body === 'string' ? body.normalize('NFC') : body;
  if (
    typeof type !== 'string' ||
    !COMMIT_TYPES.includes(type) ||
    typeof normalizedSubject !== 'string' ||
    normalizedSubject.length === 0 ||
    normalizedSubject.length > 100 ||
    normalizedSubject !== normalizedSubject.trim() ||
    hasControlCharacters(normalizedSubject, false) ||
    normalizedSubject[0] !== normalizedSubject[0].toLocaleLowerCase() ||
    (scope !== undefined &&
      (typeof scope !== 'string' ||
        (scope !== '' && !/^[a-z0-9]+(?:[._/-][a-z0-9]+)*$/.test(scope)))) ||
    (normalizedBody !== undefined &&
      (typeof normalizedBody !== 'string' ||
        normalizedBody.length > 250 ||
        hasControlCharacters(normalizedBody, true)))
  ) {
    throw new Error(Messages.ai.invalidResponse);
  }
  const header = `${type}${scope ? `(${scope})` : ''}: ${normalizedSubject}`;
  return normalizedBody ? `${header}\n\n${normalizedBody}` : header;
}

function statusOf(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('status' in error && typeof error.status === 'number') return error.status;
  if ('statusCode' in error && typeof error.statusCode === 'number') return error.statusCode;
  return undefined;
}

function isTransient(error: unknown): boolean {
  const status = statusOf(error);
  if (status !== undefined) return status === 408 || status === 429 || status >= 500;
  return (
    error instanceof Error &&
    ([
      'ConnectionError',
      'RequestTimeoutError',
      'APIConnectionError',
      'APIConnectionTimeoutError',
      'TimeoutError'
    ].includes(error.name) ||
      /network|fetch failed|ECONNRESET|ETIMEDOUT/i.test(error.message))
  );
}

function waitForRetry(delay: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error(Messages.ai.interactionCancelled));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }, delay);
    const cancel = () => {
      clearTimeout(timer);
      reject(new Error(Messages.ai.interactionCancelled));
    };
    signal?.addEventListener('abort', cancel, { once: true });
  });
}

export class AIService {
  constructor(
    private readonly apiKey: string,
    private readonly model: AIModel,
    private readonly language: string
  ) {}

  async generateCommitMessage(diff: string, signal?: AbortSignal): Promise<string | null> {
    const { GoogleGenAI, ApiError } = await import('@google/genai');

    try {
      const ai = new GoogleGenAI({ apiKey: this.apiKey });

      const request = {
        model: this.model,
        generation_config: {
          thinking_level: 'low',
          temperature: 0.2, // Baixa criatividade, alta precisão
          max_output_tokens: 5000
        },
        system_instruction: this.buildPrompt(),
        input: `Aqui está o diff para análise:\n\n${diff}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              type: {
                type: 'string',
                enum: COMMIT_TYPES,
                description: Messages.schema.typeDescription
              },
              scope: { type: 'string', description: Messages.schema.scopeDescription },
              subject: { type: 'string', description: Messages.schema.subjectDescription },
              body: { type: 'string', description: Messages.schema.bodyDescription }
            },
            required: ['type', 'subject']
          }
        }
      } as const;
      const createInteraction = (requestSignal: AbortSignal) =>
        ai.interactions.create(request, {
          signal: requestSignal,
          retries: { strategy: 'none' }
        });
      let interaction: Awaited<ReturnType<typeof createInteraction>> | undefined;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (signal?.aborted) throw new Error(Messages.ai.interactionCancelled);
        const controller = new AbortController();
        const cancel = () => controller.abort();
        signal?.addEventListener('abort', cancel, { once: true });
        const timeout = setTimeout(() => controller.abort(), 30000);
        try {
          interaction = await createInteraction(controller.signal);
          break;
        } catch (error) {
          if (signal?.aborted) throw new Error(Messages.ai.interactionCancelled);
          const failure = controller.signal.aborted
            ? new Error('Tempo limite da chamada à IA excedido.', { cause: error })
            : error;
          if (attempt === 2 || (!controller.signal.aborted && !isTransient(error))) throw failure;
          await waitForRetry(500 * 2 ** attempt, signal);
        } finally {
          clearTimeout(timeout);
          signal?.removeEventListener('abort', cancel);
        }
      }
      if (!interaction) throw new Error(Messages.ai.interactionFailed);

      // Validação do Status da Interação
      if (interaction.status !== 'completed') {
        switch (interaction.status) {
          case 'incomplete':
            // Ocorre principalmente quando max_output_tokens é atingido ou se filtros de segurança cortaram a resposta
            throw new Error(
              Messages.ai.interactionIncomplete(interaction.usage?.total_output_tokens ?? 0)
            );
          case 'failed':
            throw new Error(Messages.ai.interactionFailed);
          case 'cancelled':
            throw new Error(Messages.ai.interactionCancelled);
          default:
            throw new Error(Messages.ai.unexpectedStatus(interaction.status));
        }
      }

      // Parse e Integridade dos Dados
      if (!interaction.output_text) {
        throw new Error(Messages.ai.invalidOutputText);
      }

      return parseCommit(interaction.output_text);
    } catch (error: unknown) {
      // Tratamento de Erros da API / SDK
      if (error instanceof ApiError || statusOf(error) !== undefined) {
        const status = statusOf(error);
        const detail = error instanceof Error ? error.message : String(error);
        switch (status) {
          case 400:
            throw new Error(Messages.ai.invalidApiParams);
          case 401:
            throw new Error(Messages.ai.invalidApiKey);
          case 403:
            throw new Error(Messages.ai.forbiddenAccess);
          case 404:
            throw new Error(Messages.ai.modelNotFound);
          case 429:
            // Rate Limit / Quota esgotada
            throw new Error(Messages.ai.rateLimitExceeded);
          case 500:
            throw new Error(Messages.ai.serverError);
          case 503:
            throw new Error(
              /high demand|overloaded|high traffic/i.test(detail)
                ? Messages.ai.modelOverloaded(this.model)
                : Messages.ai.serviceUnavailable(this.model)
            );
          default:
            throw new Error(Messages.ai.apiError(status ?? 0, detail));
        }
      }

      throw new Error(
        Messages.ai.unexpectedError(error instanceof Error ? error.message : String(error))
      );
    }
  }

  private buildPrompt(): string {
    const isPortuguese = this.language !== 'en';
    const language = isPortuguese ? Messages.language.portuguese : Messages.language.english;
    const accentuationRule = isPortuguese ? accentuationRuleTemplate : '';

    return commitPromptTemplate
      .replace('{{LANGUAGE}}', language)
      .replace('{{ACCENTUATION_RULE}}', accentuationRule);
  }
}
