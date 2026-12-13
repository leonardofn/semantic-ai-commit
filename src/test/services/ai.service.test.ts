import assert from 'assert';
import * as sinon from 'sinon';
import { Messages } from '../../constants/messages';
import { AIModel } from '../../enums/ai-model';
import { ICommitResponse } from '../../interfaces/ai-client';
import { AIService } from '../../services/ai.service';

async function makeService(
  response: unknown
): Promise<{ service: AIService; createStub: sinon.SinonStub }> {
  const { GoogleGenAI } = await import('@google/genai');
  const interactions = new GoogleGenAI({ apiKey: 'fake-api-key' }).interactions;
  const createStub = sinon.stub(Object.getPrototypeOf(interactions), 'create').resolves(response);

  return {
    service: new AIService('fake-api-key', AIModel.GEMINI_3_FLASH_PREVIEW, 'pt-BR'),
    createStub
  };
}

function makeCommitData(overrides: Partial<ICommitResponse> = {}): ICommitResponse {
  return {
    type: 'feat',
    scope: '',
    subject: 'add feature',
    body: '',
    ...overrides
  };
}

suite('AIService', function () {
  teardown(function () {
    sinon.restore();
  });

  test('lança erro se a resposta não tiver texto', async function () {
    const { service } = await makeService({ status: 'completed', output_text: undefined });

    await assert.rejects(
      () => service.generateCommitMessage('diff content'),
      (err: Error) => {
        assert.strictEqual(
          err.message,
          'Erro inesperado: O modelo completou a execução, mas nenhum texto foi emitido.'
        );
        return true;
      }
    );
  });

  test('retorna a mensagem de commit sem escopo', async function () {
    const { service } = await makeService({
      status: 'completed',
      output_text: JSON.stringify(
        makeCommitData({
          type: 'feat',
          subject: 'add new feature',
          scope: ''
        })
      )
    });

    const result = await service.generateCommitMessage('diff content');
    assert.strictEqual(result, 'feat: add new feature');
  });

  test('retorna a mensagem de commit com escopo', async function () {
    const { service } = await makeService({
      status: 'completed',
      output_text: JSON.stringify(
        makeCommitData({
          type: 'feat',
          scope: 'auth',
          subject: 'add login'
        })
      )
    });

    const result = await service.generateCommitMessage('diff content');
    assert.strictEqual(result, 'feat(auth): add login');
  });

  test('retorna a mensagem de commit com body', async function () {
    const { service } = await makeService({
      status: 'completed',
      output_text: JSON.stringify(
        makeCommitData({
          type: 'fix',
          subject: 'correct bug',
          body: 'explains why'
        })
      )
    });

    const result = await service.generateCommitMessage('diff content');
    assert.strictEqual(result, 'fix: correct bug\n\nexplains why');
  });

  test('lança erro contextualizado quando a interação falha', async function () {
    const { service } = await makeService({ status: 'failed' });

    await assert.rejects(
      () => service.generateCommitMessage('diff content'),
      (err: Error) => {
        assert.strictEqual(
          err.message,
          'Erro inesperado: A interação falhou internamente no servidor do Gemini.'
        );
        return true;
      }
    );
  });

  test('inclui o total de tokens quando a interação fica incompleta', async function () {
    const { service } = await makeService({
      status: 'incomplete',
      usage: { total_output_tokens: 5000 }
    });

    await assert.rejects(
      () => service.generateCommitMessage('diff content'),
      (err: Error) => {
        assert.strictEqual(
          err.message,
          'Erro inesperado: A geração foi incompleta (tokens insuficientes ou corte de segurança). Tokens gerados: 5000'
        );
        return true;
      }
    );
  });

  test('lança erro quando o JSON retornado é inválido', async function () {
    const { service } = await makeService({ status: 'completed', output_text: '{invalid json' });

    await assert.rejects(
      () => service.generateCommitMessage('diff content'),
      (err: Error) => {
        assert.ok(
          err.message.startsWith('Erro inesperado: Falha ao decodificar o JSON retornado:')
        );
        return true;
      }
    );
  });

  test('lança erro quando faltam os campos obrigatórios', async function () {
    const { service } = await makeService({
      status: 'completed',
      output_text: JSON.stringify({ type: 'feat', subject: '' })
    });

    await assert.rejects(
      () => service.generateCommitMessage('diff content'),
      (err: Error) => {
        assert.strictEqual(
          err.message,
          'Erro inesperado: A resposta da IA não respeita o formato de Conventional Commits.'
        );
        return true;
      }
    );
  });

  test('converte erros HTTP do SDK em mensagens específicas', async function () {
    const { ApiError } = await import('@google/genai');
    const { service, createStub } = await makeService({ status: 'completed', output_text: '{}' });
    createStub.rejects(new ApiError({ status: 401, message: 'Unauthorized' }));

    await assert.rejects(
      () => service.generateCommitMessage('diff content'),
      (err: Error) => {
        assert.strictEqual(err.message, 'Chave de API inválida ou ausente (GEMINI_API_KEY).');
        return true;
      }
    );
  });

  test('envolve erros comuns da chamada ao SDK', async function () {
    const { service, createStub } = await makeService({ status: 'completed', output_text: '{}' });
    createStub.rejects(new Error('network failure'));

    await assert.rejects(
      () => service.generateCommitMessage('diff content'),
      (err: Error) => {
        assert.strictEqual(err.message, 'Erro inesperado: network failure');
        return true;
      }
    );
  });

  test('rejeita campos inválidos antes de formatar o commit', async function () {
    const { service, createStub } = await makeService({});
    const invalid = [
      { type: 'unknown' },
      { subject: 'x'.repeat(101) },
      { subject: 'ok\ninjected' },
      { subject: 'Começa com maiúscula' },
      { scope: 'auth): inject' },
      { scope: 42 },
      { body: 'x'.repeat(251) },
      { body: null }
    ];
    for (const fields of invalid) {
      createStub.resolves({
        status: 'completed',
        output_text: JSON.stringify({ ...makeCommitData(), ...fields })
      });

      await assert.rejects(() => service.generateCommitMessage('diff'), /não respeita o formato/);
    }
  });

  test('aceita assunto e corpo nos limites de 100 e 250 caracteres', async function () {
    const subject = 'a'.repeat(100);
    const body = 'b'.repeat(250);
    const { service } = await makeService({
      status: 'completed',
      output_text: JSON.stringify(makeCommitData({ subject, body }))
    });
    assert.strictEqual(await service.generateCommitMessage('diff'), `feat: ${subject}\n\n${body}`);
  });

  test('repete falhas temporárias com backoff e não repete erros permanentes', async function () {
    const { ApiError } = await import('@google/genai');
    const { service, createStub } = await makeService({});
    createStub.onFirstCall().rejects(new ApiError({ status: 503, message: 'unavailable' }));
    createStub.onSecondCall().resolves({
      status: 'completed',
      output_text: JSON.stringify(makeCommitData())
    });
    const pending = service.generateCommitMessage('diff');
    assert.strictEqual(await pending, 'feat: add feature');
    assert.strictEqual(createStub.callCount, 2);
    createStub.resetHistory();
    createStub.resetBehavior();
    createStub.rejects(new ApiError({ status: 401, message: 'unauthorized' }));
    await assert.rejects(() => service.generateCommitMessage('diff'), /Chave de API inválida/);
    assert.strictEqual(createStub.callCount, 1);
  });

  test('informa alta demanda do modelo após esgotar as tentativas para HTTP 503', async function () {
    this.timeout(5000);
    const { ApiError } = await import('@google/genai');
    const { service, createStub } = await makeService({});
    createStub.rejects(
      new ApiError({
        status: 503,
        message: 'gemini-3-flash-preview is currently experiencing high demand'
      })
    );

    await assert.rejects(
      () => service.generateCommitMessage('diff'),
      error =>
        error instanceof Error &&
        error.message === Messages.ai.modelOverloaded(AIModel.GEMINI_3_FLASH_PREVIEW)
    );
    assert.strictEqual(createStub.callCount, 3);
  });

  test('distingue erro interno de indisponibilidade sem incluir detalhes na mensagem', async function () {
    this.timeout(8000);
    const { ApiError } = await import('@google/genai');
    const { service, createStub } = await makeService({});
    for (const [status, message] of [
      [500, Messages.ai.serverError],
      [503, Messages.ai.serviceUnavailable(AIModel.GEMINI_3_FLASH_PREVIEW)]
    ] as const) {
      createStub.rejects(new ApiError({ status, message: 'detalhe sensível' }));
      await assert.rejects(
        () => service.generateCommitMessage('diff'),
        error => error instanceof Error && error.message === message
      );
    }
  });

  test('cancela a espera entre tentativas', async function () {
    const { ApiError } = await import('@google/genai');
    const { service, createStub } = await makeService({});
    createStub.rejects(new ApiError({ status: 503, message: 'unavailable' }));
    const controller = new AbortController();
    const pending = service.generateCommitMessage('diff', controller.signal);
    const result = assert.rejects(pending, /cancelada/);
    await new Promise(resolve => setTimeout(resolve, 50));
    controller.abort();
    await result;
    assert.strictEqual(createStub.callCount, 1);
  });

  test('interrompe a requisição em andamento ao cancelar', async function () {
    const { service, createStub } = await makeService({});
    createStub.callsFake(
      (_request, options: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () => reject(new Error('aborted')), {
            once: true
          });
        })
    );
    const controller = new AbortController();
    const pending = service.generateCommitMessage('diff', controller.signal);
    const result = assert.rejects(pending, /cancelada/);
    await new Promise(resolve => setTimeout(resolve, 50));
    controller.abort();
    await result;
    assert.strictEqual(createStub.callCount, 1);
  });

  test('envia o modelo, o diff e as configurações esperadas para o SDK', async function () {
    const { service, createStub } = await makeService({
      status: 'completed',
      output_text: JSON.stringify(makeCommitData({ type: 'chore', subject: 'update deps' }))
    });

    await service.generateCommitMessage('my diff');

    assert.ok(createStub.calledOnce, 'interactions.create deve ser chamado uma vez');
    const callArg = createStub.firstCall.args[0] as {
      model: AIModel;
      input: string;
      system_instruction: string;
      generation_config: { temperature: number; max_output_tokens: number };
      store: boolean;
    };
    assert.strictEqual(callArg.model, AIModel.GEMINI_3_FLASH_PREVIEW);
    assert.ok(callArg.input.includes('my diff'), 'A entrada deve conter o diff');
    assert.ok(callArg.system_instruction.includes(Messages.language.portuguese));
    assert.strictEqual(callArg.generation_config.temperature, 0.2);
    assert.strictEqual(callArg.generation_config.max_output_tokens, 5000);
    assert.strictEqual(callArg.store, false);
    const options = createStub.firstCall.args[1] as {
      signal: AbortSignal;
      retries: { strategy: string };
    };
    assert.ok(options.signal instanceof AbortSignal);
    assert.strictEqual(options.retries.strategy, 'none');
  });

  test('exige acentuação correta no prompt em Português do Brasil', async function () {
    const { service, createStub } = await makeService({
      status: 'completed',
      output_text: JSON.stringify(makeCommitData({ subject: 'corrige ação' }))
    });

    await service.generateCommitMessage('diff');

    const callArg = createStub.firstCall.args[0] as { system_instruction: string };
    assert.ok(callArg.system_instruction.includes('# Regra Obrigatória de Acentuação'));
    assert.ok(callArg.system_instruction.includes('Acentuação gráfica correta'));
    assert.ok(callArg.system_instruction.includes('á, à, â, ã, é, ê, í, ó, ô, õ, ú, ç'));
  });

  test('normaliza acentos Unicode no assunto e no corpo do commit', async function () {
    const decomposedSubject = 'corrige a a\u0301rea';
    const decomposedBody = 'mantem a acentua\u0327a\u0303o correta';
    const { service } = await makeService({
      status: 'completed',
      output_text: JSON.stringify(
        makeCommitData({ subject: decomposedSubject, body: decomposedBody })
      )
    });

    const result = await service.generateCommitMessage('diff');

    assert.strictEqual(
      result,
      `feat: ${decomposedSubject.normalize('NFC')}\n\n${decomposedBody.normalize('NFC')}`
    );
  });
});
