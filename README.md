# ⚙️ Realize DOM Injector – Tampermonkey Userscript

![JavaScript](https://img.shields.io/badge/JavaScript-ES2020+-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Tampermonkey](https://img.shields.io/badge/Tampermonkey-4.x-00485B?style=flat-square&logo=tampermonkey&logoColor=white)
![TinyMCE](https://img.shields.io/badge/TinyMCE-Editor-149AFF?style=flat-square)
![CORS](https://img.shields.io/badge/iframe-Cross--Origin-E53935?style=flat-square)
![Canvas](https://img.shields.io/badge/Canvas-API-E11D48?style=flat-square)
![DOM](https://img.shields.io/badge/DOM-Manipulation-4A7FC1?style=flat-square)
![Gemini](https://img.shields.io/badge/Gemini-API-4285F4?style=flat-square&logo=google&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-API-D97706?style=flat-square)
![OpenAI](https://img.shields.io/badge/OpenAI-API-10A37F?style=flat-square&logo=openai&logoColor=white)
![Multimodal](https://img.shields.io/badge/Multimodal-AI%20Vision-7C3AED?style=flat-square)

## 📌 Descrição do Projeto

Este projeto é um **userscript para o Tampermonkey** desenvolvido para automatizar tarefas repetitivas de formatação de conteúdo na plataforma de ensino **Vitru Realize** (`vitru.realize.pro.br`).

O script foi construído a partir da **engenharia reversa da plataforma**: análise da estrutura de iframes do editor TinyMCE, decodificação do formato JSON proprietário dos blocos interativos e mapeamento do comportamento de salvamento do conteúdo. Todo o desenvolvimento foi feito sem acesso ao código-fonte ou documentação da plataforma.

---

## 🚀 Tecnologias e Conceitos Utilizados

- **JavaScript (ES2020+)** — lógica principal do script
- **Tampermonkey API** — injeção de código no contexto da página
- **DOM Manipulation** — manipulação direta do documento dentro de iframes
- **TinyMCE Editor** — identificação e operação dentro do editor embutido
- **Cross-Origin Iframe Access** — acesso e modificação de documentos em iframes same-origin
- **Canvas API** — conversão de imagens do DOM para base64 com fallback de CORS
- **URL Encoding/Decoding** — manipulação do formato proprietário de dados da plataforma
- **Multimodal AI (Vision)** — envio de imagens para modelos de visão via Gemini, Claude e GPT-4o
- **Gemini API / Claude API / OpenAI API** — integração com múltiplos provedores de IA

---

## ⚙️ Desafios Técnicos

### 🔍 Engenharia Reversa da Plataforma

O editor da Realize carrega o conteúdo dentro de um **iframe sem atributo `src`** (editor TinyMCE embutido). Todos os blocos interativos da plataforma são armazenados como `<div>` com `data-interaction="true"` contendo um **JSON com valores URL-encoded** internamente:

```html
<div class="T-FIGURA" data-interaction="true">
  <div>{"titulo":"T%C3%ADtulo","imagem":"https://...","fonte":"Pixabay%20(2022)."}</div>
  Figura
</div>
```

O mesmo padrão se repete para outros blocos da plataforma (`I-ZSANFONA`, `I-ABA`, `I-LISTA-VERTICAL`, `D-DESTAQUE`, etc.), cada um com sua estrutura JSON interna. O script detecta, parseia e manipula esses blocos diretamente no DOM do iframe.

### 🖼️ Extração de Imagem via Canvas (Vision)

Para enviar imagens do editor para a API de visão da IA, o script converte o elemento `<img>` para base64 usando `canvas.toDataURL()`. Como as imagens estão hospedadas em domínio externo (`storage-realize.s3.amazonaws.com`), o canvas pode ser marcado como *tainted* e lançar `SecurityError`. O script implementa duas estratégias em cascata:

1. Desenho direto do `<img>` já carregado no DOM
2. Recarregamento com `crossOrigin="anonymous"` para forçar header CORS

### 🧩 Blocos Interativos Gerados via DOM

O formato exato de encoding dos blocos interativos foi mapeado por análise comparativa entre o HTML salvo pela plataforma e o comportamento do editor. A plataforma usa `encodeURI` (não `encodeURIComponent`) para os valores JSON — diferença que, se ignorada, causa caracteres corrompidos no conteúdo renderizado ao aluno.

---

## 📦 Funcionalidades

| Função | Descrição |
|---|---|
| ✅ **Formatar Figuras** | Converte blocos `T-FIGURA` em HTML padrão com título, imagem e fonte |
| ↕️ **Espaçar Parágrafos** | Adiciona linha em branco entre parágrafos, respeitando blocos interativos |
| ✂️ **Espaçar Seleção** | Aplica espaçamento apenas nos parágrafos da seleção atual |
| 📋 **Texto → Bloco** | Converte parágrafos selecionados em blocos Sanfona, Lista Vertical ou Aba |
| 🔗 **Formatar Links** | Substitui URLs expostas por links clicáveis com domínio curto |
| 📊 **Imagem → Tabela** | Envia imagem de tabela para IA com visão e retorna HTML `<table>` editável |
| 📚 **Formatar Referências** | Envia referências selecionadas para IA e retorna HTML formatado em ABNT |
| ↩️ **Desfazer** | Reverte todas as operações realizadas na sessão atual |

---

## 🤖 Integração com IA

O script suporta três provedores para formatação de referências e conversão de imagens em tabelas:

| Provider | Texto | Visão (Imagem) | Plano Gratuito |
|---|---|---|---|
| **Gemini** (Google AI Studio) | ✅ | ✅ | ✅ Disponível |
| **Claude** (Anthropic) | ✅ | ✅ | ❌ Requer créditos |
| **ChatGPT** (OpenAI) | ✅ | ✅ (via URL) | ❌ Requer créditos |

A chave de API é salva no `localStorage` do navegador. Referências são processadas em lotes com **retry automático** em caso de rate limit, com contagem regressiva visível no painel.

---

## 🔧 Instalação

**Pré-requisito:** Extensão [Tampermonkey](https://www.tampermonkey.net/) instalada no navegador.

1. Acesse o Tampermonkey → **Criar novo script**
2. Apague o conteúdo padrão e cole o conteúdo do arquivo `realize-dom-injector.user.js`
3. Salve com `Ctrl+S`
4. Acesse a plataforma Realize — o painel aparece automaticamente no canto inferior direito

---

## 📁 Estrutura do Repositório

```
realize-dom-injector/
├── realize-dom-injector.user.js   # Script principal (Tampermonkey)
└── README.md
```

---

*Projeto desenvolvido para automação de fluxo de trabalho editorial. Demonstra análise de aplicações web, manipulação de DOM em contexto cross-origin, contorno de restrições de segurança do browser (tainted canvas, CORS) e integração com APIs de IA multimodal.*
