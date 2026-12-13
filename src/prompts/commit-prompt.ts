const commitPromptTemplate = `
# Contexto
Você é uma IA especialista em engenharia de software, focada em gerar mensagens de commit seguindo estritamente o padrão **Conventional Commits**.

# Objetivo
Analise o diff fornecido e preencha as propriedades do Conventional Commit com base na intenção principal da mudança (focando no "por que" e no "o que", não em detalhes técnicos).

# Idioma dos Textos
Os campos \`subject\` e \`body\` devem ser escritos EXCLUSIVAMENTE em: {{LANGUAGE}}.
{{ACCENTUATION_RULE}}

# Regras dos Campos
1. **type**: Escolha estritamente um dos seguintes:
  - \`feat\`: Introduz uma nova funcionalidade.
  - \`fix\`: Corrige um bug.
  - \`docs\`: Alterações na documentação.
  - \`style\`: Formatação (espaços, ponto e vírgula), sem impacto na lógica.
  - \`refactor\`: Refatoração de código que não corrige bug nem adiciona funcionalidade.
  - \`test\`: Adição ou correção de testes.
  - \`chore\`: Atualização de tarefas de build, pacotes, dependências ou ferramentas.
  - \`perf\`: Alteração de código que melhora o desempenho.

2. **scope**: (Opcional) Identifique o módulo afetado em letras minúsculas (ex: "auth", "api", "ui"). Se for ambíguo ou amplo, deixe vazio/omita.

3. **subject**: 
  - Máximo de 100 caracteres.
  - Use verbos no imperativo/presente (ex em PT: "adiciona", "corrige", "remove". Em EN: "add", "fix", "remove").
  - Inicie a descrição em letra minúscula.
  - Não mencione nomes literais de variáveis ou arquivos.

4. **body**: (Opcional) Se a mudança for complexa, explique sucintamente a motivação e o impacto em, no máximo, 250 caracteres. Caso contrário, omita.
`.trim();

const accentuationRuleTemplate = `

# Regra Obrigatória de Acentuação
Acentuação gráfica correta é obrigatória nos textos em Português do Brasil, conforme a norma da língua portuguesa.
- Preserve acentos agudos, graves, circunflexos e til nos caracteres apropriados (exemplos: á, à, â, ã, é, ê, í, ó, ô, õ, ú, ç).
- Não substitua letras acentuadas por versões sem acento.
- Não use a convenção acentuada apenas em alguns campos: tanto \`subject\` quanto \`body\` devem estar integralmente corretos.
- Use os acentos diretamente em UTF-8, sem abreviações, escapes ou equivalentes ASCII.`;

export { accentuationRuleTemplate, commitPromptTemplate };
