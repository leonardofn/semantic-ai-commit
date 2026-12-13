export const Messages = {
  git: {
    apiNotFound: 'A API do Git não foi encontrada.',
    noRepoFound: 'Nenhum repositório Git encontrado.',
    unknownRepo: 'Repositório desconhecido',
    selectRepo: 'Selecione o repositório para gerar o commit',
    diffTooLarge:
      'Diff muito grande: selecione arquivos completos para enviar à IA (máx. 25.000 caracteres).',
    diffError: 'Erro ao obter diff.',
    diffErrorLog: 'Erro ao obter diff:'
  },
  commit: {
    noStagedChanges: 'Nenhuma alteração preparada (staged) para o commit.',
    generating: 'Gerando mensagem de commit com IA...',
    generateFailed: 'Não foi possível gerar a mensagem de commit. Por favor, tente novamente.',
    unknownError: 'Erro desconhecido ao gerar commit.',
    noValidResponse: 'O modelo não retornou uma resposta válida. Por favor, tente novamente.',
    aiError: 'Erro ao gerar a mensagem de commit com a IA. Por favor, tente novamente.'
  },
  apiKey: {
    notConfigured:
      'A chave de API de IA não está configurada. Configure-a no armazenamento seguro.',
    configureAction: 'Configurar Chave de API'
  },
  language: {
    selectPlaceholder: 'Selecione o idioma das mensagens de commit',
    changed: (label: string) => `Idioma do Semantic AI Commit alterado para: ${label}`,
    english: 'Inglês',
    portuguese: 'Português do Brasil'
  },
  model: {
    selectPlaceholder: 'Selecione o modelo de IA para gerar commits',
    changed: (label: string) => `Modelo de IA alterado para: ${label}`
  },
  schema: {
    typeDescription: 'O tipo do commit: feat, fix, chore, docs, refactor, style, test ou perf.',
    scopeDescription:
      'O escopo da mudança (opcional, em letras minúsculas). Deixe vazio se não houver um claro.',
    subjectDescription: 'A descrição curta e imperativa do commit (máx. 100 caracteres).',
    bodyDescription: 'Uma descrição do PORQUÊ da mudança (opcional, máx. 250 caracteres).'
  },
  ai: {
    invalidOutputText: 'O modelo completou a execução, mas nenhum texto foi emitido.',
    interactionFailed: 'A interação falhou internamente no servidor do Gemini.',
    interactionCancelled: 'A interação foi cancelada antes de concluir.',
    interactionIncomplete: (tokens: number) =>
      `A geração foi incompleta (tokens insuficientes ou corte de segurança). Tokens gerados: ${tokens}`,
    unexpectedStatus: (status: string) => `Status inesperado recebido: ${status}`,
    invalidJson: (message: string) => `Falha ao decodificar o JSON retornado: ${message}`,
    invalidResponse: 'A resposta da IA não respeita o formato de Conventional Commits.',
    missingRequiredFields: 'JSON retornado não cumpre os campos obrigatórios.',
    invalidApiParams:
      'Parâmetros inválidos enviados para a API (ex: schema ou configs incorretas).',
    invalidApiKey: 'Chave de API inválida ou ausente (GEMINI_API_KEY).',
    forbiddenAccess: 'Acesso negado ao modelo ou projeto especificado.',
    modelNotFound: 'Modelo não encontrado ou ID de interação anterior inválido.',
    rateLimitExceeded:
      'Limite de requisições excedido (Rate limit/Quota). Tente novamente mais tarde.',
    modelOverloaded: (model: string) =>
      `O modelo ${model} está com alta demanda (HTTP 503). Aguarde alguns minutos ou selecione outro modelo de IA.`,
    serviceUnavailable: (model: string) =>
      `Serviço do Google indisponível para o modelo ${model} (HTTP 503). Tente novamente mais tarde ou selecione outro modelo.`,
    serverError:
      'O servidor do Google encontrou um erro interno (HTTP 500). Tente novamente mais tarde.',
    apiError: (status: number, message: string) => `Erro na API Gemini (${status}): ${message}`,
    unexpectedError: (message: string) => `Erro inesperado: ${message}`
  }
};
