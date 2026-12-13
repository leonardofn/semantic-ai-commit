# Semantic AI Commit

![Version](https://img.shields.io/badge/version-0.4.1-blue.svg) ![VS Code](https://img.shields.io/badge/VS%20Code-1.91.0%2B-blue.svg) ![License](https://img.shields.io/badge/license-MIT-green.svg) ![Contributors](https://img.shields.io/badge/contributors-1-orange.svg)

![Logo](https://raw.githubusercontent.com/leonardofn/semantic-ai-commit/main/assets/images/logo.png)

Gere mensagens de commit semânticas automaticamente, seguindo o padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/v1.0.0/), com o poder da IA. Esta extensão integra-se ao VS Code e ao Git para facilitar a criação de mensagens de commit claras, concisas e padronizadas.

## Funcionalidades

- Geração automática de mensagens de commit semânticas com a IA.
- Suporte à seleção do modelo de IA nas configurações.
- Segue o padrão Conventional Commits.
- Suporte para mensagens em português do Brasil e inglês, com foco em clareza e concisão.
- Comando disponível na barra de ações do Git (SCM) e paleta de comandos.

## Requisitos

- VS Code v1.91.0 ou superior
- Conta e chave de API de IA

## Configuração da Extensão

Esta extensão contribui com as seguintes configurações:

- `semantic-ai-commit.aiModel`: **Modelo de IA**. Permite selecionar o modelo de IA a ser utilizado.
- `semantic-ai-commit.language`: **Idioma da mensagem**.

Execute **Semantic AI Commit: Configurar Chave de API** e informe a chave em um campo protegido. Ela é armazenada no SecretStorage do VS Code, não em `settings.json`. A chave antiga em `semantic-ai-commit.apiKey` é migrada automaticamente quando o comando de configuração ou geração acessa esse escopo, e removida das configurações somente após o armazenamento seguro. Chaves de pastas são migradas ao gerar um commit naquela pasta. Chaves em diferentes escopos mantêm a precedência pasta, área de trabalho e global; selecione o escopo correspondente para alterá-las. Caso a chave antiga tenha sido versionada ou compartilhada, revogue-a e gere outra.

O modelo padrão é `gemini-3.8-flash`; o modelo e o idioma podem ser alterados nas configurações do VS Code ou pelos comandos da extensão.

Antes do envio ao Google, arquivos com nomes conhecidos de credenciais (como `.env`, `.npmrc` e arquivos de chave privada) são excluídos e padrões comuns de segredos no diff são ocultados. Essa detecção é heurística e **não garante** que todos os dados sensíveis serão encontrados: revise as alterações preparadas antes de usar a extensão. Diffs acima de 25.000 caracteres exigem a seleção de arquivos completos dentro desse limite, sem truncamento. O cancelamento interrompe a espera local e a requisição, mas não garante o cancelamento do processamento ou da cobrança pelo provedor.

Se o Google informar alta demanda para o modelo selecionado (HTTP 503), aguarde alguns minutos ou selecione outro modelo disponível na sua conta.

## Como Usar

1. Faça alterações e prepare (stage) os arquivos no Git.
2. Clique no botão "Semantic AI Commit: Gerar Mensagem de Commit" na barra do SCM ou execute o comando pela paleta (`Ctrl+Shift+P` > "Semantic AI Commit: Gerar Mensagem de Commit").
3. A mensagem gerada será preenchida automaticamente no campo de commit.

### Menu SCM

![Demo SCM](https://raw.githubusercontent.com/leonardofn/semantic-ai-commit/main/assets/demos/scm.gif)

### Paleta de Comandos

![Demo Command Palette](https://raw.githubusercontent.com/leonardofn/semantic-ai-commit/main/assets/demos/command-palette.gif)

## Comandos Disponíveis

- `Semantic AI Commit: Gerar Mensagem de Commit`: Gera uma mensagem de commit semântica usando IA e preenche o campo de commit automaticamente. O comando também está disponível no menu do SCM quando o provedor Git está ativo.
- `Semantic AI Commit: Alterar Idioma`: Alterna entre português do Brasil e inglês para as mensagens de commit geradas.
- `Semantic AI Commit: Alterar Modelo de IA`: Permite escolher o modelo de IA a ser utilizado para geração das mensagens.
- `Semantic AI Commit: Configurar Chave de API`: Salva a chave no armazenamento seguro do VS Code.

---

## Contribuindo

Pull requests são bem-vindos! Para sugestões, abra uma issue.

---

## Testes

O projeto conta com testes automatizados para as principais funcionalidades e utilitários exportados. Para rodar os testes:

```bash
npm run test
```

---

**Desfrute de commits mais inteligentes!**
