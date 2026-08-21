# ⚙️ Realize DOM Injector – Tampermonkey Userscript

![JavaScript](https://img.shields.io/badge/JavaScript-ES2020+-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Tampermonkey](https://img.shields.io/badge/Tampermonkey-4.x-00485B?style=flat-square&logo=tampermonkey&logoColor=white)
![TinyMCE](https://img.shields.io/badge/TinyMCE-Editor-149AFF?style=flat-square)
![CORS](https://img.shields.io/badge/iframe-Cross--Origin-E53935?style=flat-square)
![Canvas](https://img.shields.io/badge/Canvas-API-E11D48?style=flat-square)
![DOM](https://img.shields.io/badge/DOM-Manipulation-4A7FC1?style=flat-square)
![Gemini](https://img.shields.io/badge/Gemini-2.5--flash-4285F4?style=flat-square&logo=google&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-sonnet--4--5-D97706?style=flat-square)
![OpenAI](https://img.shields.io/badge/OpenAI-gpt--4o--mini-10A37F?style=flat-square&logo=openai&logoColor=white)
![Multimodal](https://img.shields.io/badge/Multimodal%20AI%20Vision-7C3AED?style=flat-square)

## 📌 Descrição do Projeto

Este projeto é um **userscript para o Tampermonkey** desenvolvido para automatizar tarefas repetitivas de formatação de conteúdo na plataforma **Realize**.

O script foi construído a partir da **engenharia reversa da plataforma**: análise da estrutura de iframes do editor TinyMCE, decodificação do formato JSON proprietário dos blocos interativos e mapeamento do comportamento de salvamento do conteúdo. Todo o desenvolvimento foi feito sem acesso ao código-fonte ou documentação da plataforma.

O painel roda em um estilo **glassmorphism** flutuante, com botões categorizados por cor (Figuras, Texto, Blocos, Links, IA, Utilitários) e integração intercambiável com três provedores de IA.

---

## 🚀 Tecnologias e Conceitos Utilizados

- **JavaScript (ES2020+)** — lógica principal do script
- **Tampermonkey API** — injeção de código no contexto da página (`GM_xmlhttpRequest`)
- **DOM Manipulation** — manipulação direta do documento dentro de iframes
- **TinyMCE Editor** — identificação e operação dentro do editor embutido
- **Cross-Origin Iframe Access** — acesso e modificação de documentos em iframes same-origin
- **Canvas API** — conversão de imagens do DOM para base64 com fallback de CORS
- **URL Encoding/Decoding** — manipulação do formato proprietário de dados da plataforma (`encodeURI` vs `encodeURIComponent`), decode robusto em múltiplas passagens para textos com encoding duplo
- **Multimodal AI (Vision)** — envio de imagens para modelos de visão via Gemini, Claude e GPT-4o
- **Gemini API / Claude API / OpenAI API** — integração com múltiplos provedores de IA para texto e visão, com detecção e retry automático de rate limit
- **DOMParser** — parse de HTML externo em documento temporário para extração de conteúdo; também utilizado na importação de `.docx` via mammoth.js
- **mammoth.js** — conversão de arquivos `.docx` para HTML no navegador, carregado dinamicamente via CDN
- **Keyboard Event Interception** — captura de `Ctrl+B` dentro de `<textarea>` para toggle de marcação negrito
- **TreeWalker API** — varredura de nós de texto para normalização de `&nbsp;` quebrado sem tocar em blocos interativos ou scripts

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

O mesmo padrão se repete para blocos de questão (`Q-QUESTION`), sanfona (`I-ZSANFONA`), aba (`I-ABA`), lista vertical (`I-LISTA-VERTICAL`), destaques (`D-DESTAQUE`), entre outros — cada um com sua estrutura JSON interna. O script detecta, parseia e manipula esses blocos diretamente no DOM do iframe.

### 🖼️ Extração de Imagem via Canvas (Vision)

Para enviar imagens do editor para a API de visão da IA, o script converte o elemento `<img>` para base64 usando `canvas.toDataURL()`. Como as imagens estão hospedadas em domínio externo, o canvas pode ser marcado como *tainted* e lançar `SecurityError`. O script implementa duas estratégias em cascata:

1. Desenho direto do `<img>` já carregado no DOM
2. Recarregamento com `crossOrigin="anonymous"` para forçar header CORS

Imagens grandes (acima de 1600px de lado ou 4MB) são recomprimidas em JPEG 85% antes do envio à IA, para caber nos limites de payload de cada provedor.

### 🧩 Blocos Interativos Gerados via DOM

O formato exato de encoding dos blocos interativos foi mapeado por análise comparativa entre o HTML salvo pela plataforma e o comportamento do editor. A plataforma usa `encodeURI` (não `encodeURIComponent`) para os valores JSON — diferença que, se ignorada, causa caracteres corrompidos no conteúdo renderizado ao aluno (ex: vírgulas aparecem como `%2C`, barras como `%2F`).

### 🔤 Decode Robusto de Texto

Textos copiados do editor da plataforma frequentemente chegam com encoding parcial ou duplo (ex: `%252C` → `%2C` → `,`). O script implementa um loop de decode token a token que itera até o texto estabilizar, cobrindo qualquer profundidade de encoding sem lançar exceções em textos mistos com caracteres acentuados.

### 🩹 Normalização de `&nbsp;` Quebrado

Em vários pontos do fluxo do editor (importação de Word, edições manuais, re-serializações sucessivas de `innerHTML`), a entidade `&nbsp;` pode acabar sendo escapada de novo e virar literalmente `&amp;nbsp;` no HTML salvo — o que faz o navegador do aluno exibir o texto cru `&nbsp;` colado ao lado de links ou no meio de frases, em vez de um espaço. O script varre tanto o texto visível da página (via `TreeWalker`) quanto os campos JSON codificados dos blocos interativos, desfaz o duplo-escape e converte toda entidade para o caractere `\u00A0` real — que sempre renderiza como espaço, independente de como o campo for reinserido depois.

### 🔗 Formatação de Links em Duas Camadas

Links são formatados tanto na página visível (elementos `<a>` reais no DOM) quanto **dentro do HTML codificado em JSON dos blocos interativos** (Atenção, Saiba Mais, Sanfona, Destaque etc.), que precisa ser decodificado, regex-processado preservando o restante do campo intocado (para não reescapar `&amp;` já existentes em outros hrefs) e recodificado. Parágrafos cujo texto inteiro é uma URL crua — sem nenhuma tag `<a>` — também são detectados e envolvidos automaticamente em uma âncora.

### 📝 Detecção de Separadores para Blocos Interativos

A conversão de texto corrido em blocos sanfona/aba/lista suporta múltiplos padrões de separação título/conteúdo: separador `:`, travessão/hífen (` – `/` - `), e itens de `<ul><li>` (inclusive quando o editor remove o `<p>` interno do `<li>` automaticamente). Casos não reconhecidos são enviados à IA para identificação do título.

### 📄 Importação de .docx com Blocos Interativos

A importação de Word utiliza **mammoth.js** para converter o `.docx` em HTML, que é então processado pelo script para detectar marcadores de bloco Realize no texto (ex: `"Destaque"`, `"Sanfona"`, `"Lista Vertical"`). O parser coleta o conteúdo entre o marcador de abertura e o de fechamento e monta o JSON proprietário da plataforma no formato correto — sem nenhuma interação do servidor, inteiramente no navegador.

### 🆘 Modo Fallback para Rate Limit de IA

Como os provedores gratuitos de IA (principalmente Gemini) têm cota limitada, o script oferece um caminho manual para as funções de IA: **Colar tabela pronta (HTML)** e **Colar HTML pronto (referências)** permitem colar um resultado já gerado (por exemplo, em outra aba/conta) e inseri-lo diretamente no lugar certo do editor, reaproveitando a mesma lógica de localização de elemento (imagem selecionada ou seleção de texto) e de backup para desfazer.

---

## 📦 Funcionalidades

| Categoria | Função | Descrição |
| --- | --- | --- |
| 🪄 Geral | **Formatar padrão** | Roda em sequência: formatar blocos, espaçar parágrafos, remover justificado, remover numeração, formatar links e corrigir `&nbsp;` — com relatório consolidado no painel |
| 🪄 Geral | **Importar .docx** | Converte `.docx` via mammoth.js e insere no cursor, detectando blocos interativos marcados no texto |
| 🪄 Geral | **Desfazer tudo** | Reverte todas as operações realizadas na sessão atual (histórico dedicado por tipo de alteração) |
| 🖼️ Figuras | **Formatar todos os blocos** | Converte blocos `T-FIGURA` em HTML padrão com título, imagem e fonte |
| 🖼️ Figuras | **Centralizar imagens** | Centraliza imagens com título e fonte na seleção ou na página toda; converte headings em `<p>` centralizado |
| 📝 Texto | **Espaçar entre parágrafos** | Adiciona linha em branco após cada parágrafo elegível, respeitando blocos interativos e tabelas |
| 📝 Texto | **Espaçar seleção** | Aplica o mesmo espaçamento apenas nos parágrafos da seleção atual |
| 📝 Texto | **Remover numeração** | Remove prefixos `1.`, `1.2.3` etc. do início de títulos (`h5.e-subtitle` e parágrafos 100% em negrito) |
| 📝 Texto | **Remover justificado** | Remove `text-align: justify` / `align="justify"` de elementos visíveis e dos campos JSON de blocos interativos |
| 📝 Texto | **Corrigir &nbsp; quebrado** | Normaliza entidades `&nbsp;`/`&amp;nbsp;` quebradas em espaços reais, na página e dentro de blocos |
| 🧩 Blocos | **Texto → Bloco selecionado** | Converte parágrafos (ou `<ul><li>`) selecionados em blocos **Sanfona**, **Lista Vertical** ou **Aba**; detecta separadores e usa IA para títulos ambíguos |
| 🔗 Links | **Formatar links** | Converte URLs cruas (em texto ou em `<a>` sem href) em links clicáveis com domínio curto, `target="_blank"` e `rel="noopener"`, tanto na página quanto dentro de blocos interativos |
| 🤖 Tabelas (IA) | **Imagem → Tabela** | Envia imagem de tabela selecionada para IA com visão e substitui pelo `<table>` gerado (`<thead>`/`<tbody>`) |
| 🤖 Tabelas (IA) | **Colar tabela pronta (HTML)** | Insere manualmente um HTML de tabela já gerado (fallback para rate limit) no lugar da imagem selecionada |
| 🤖 Referências (IA) | **Formatar referências** | Envia referências selecionadas para IA e retorna HTML formatado em ABNT (negrito conforme tipo de fonte, links, espaçamento) |
| 🤖 Referências (IA) | **Colar HTML pronto (referências)** | Insere manualmente um HTML de referências já gerado (fallback para rate limit) no lugar da seleção |
| 🤖 Questões (IA) | **Gerar questões** | Cola questões em texto bruto, envia para IA e gera blocos `Q-QUESTION` com enunciado, conteúdo, alternativas e resposta correta |

---

## 📄 Função: Importar Word

Permite importar arquivos `.docx` diretamente no editor da Realize sem copiar e colar manualmente. O script carrega **mammoth.js** via CDN na primeira utilização e o converte para HTML internamente no navegador.

**Fluxo:**

1. Clicar em **Importar .docx** abre o seletor de arquivo
2. Selecionar o arquivo `.docx`
3. O conteúdo é convertido e inserido no cursor atual do editor

**Blocos interativos reconhecidos automaticamente:**

Para que o script crie um bloco interativo a partir do Word, basta envolver o conteúdo entre duas linhas com o nome do bloco entre aspas:

```
"Destaque"
Texto do destaque aqui.
"Destaque"

"Sanfona"
Título do item
Conteúdo do item
"Sanfona"
```

| Marcador no Word   | Bloco gerado          |
| ------------------ | --------------------- |
| `"Destaque"`       | `D-DESTAQUE`          |
| `"Caixa"`          | `D-CAIXA`             |
| `"Cor Única"`      | `D-COR`               |
| `"Técnico"`        | `D-PROGRAMACAO`       |
| `"Recuo"`          | `D-CDIRETA`           |
| `"Saiba Mais"`     | `U-SAIBAMAIS`         |
| `"Atenção"`        | `U-ATENCAO`           |
| `"Interlocução"`   | `U-INTERLOCUCAO`      |
| `"Sanfona"`        | `I-ZSANFONA`          |
| `"Aba"`            | `I-ABA`               |
| `"Lista Vertical"` | `I-LISTA-VERTICAL`    |
| `"Tópico"`         | `E-TOPICO`            |
| `"Subtítulo"`      | `e-subtitle` (`<h5>`) |

A importação de Word (assim como a colagem manual de tabelas/referências) entra no mesmo sistema de **Desfazer** do restante do script.

---

## ❓ Função: Gerar Questões

A função mais complexa do script. Aceita questões coladas em qualquer formato de texto bruto e gera os blocos `Q-QUESTION` nativos da plataforma.

**Fluxo:**

1. Clicar em **Gerar questões** abre um `<textarea>` no painel
2. Colar o texto das questões (uma ou múltiplas)
3. Marcar a alternativa correta com `**negrito**` (via `Ctrl+B` no textarea) ou `( x )`
4. Clicar **Gerar blocos** — a IA parseia e os blocos são inseridos no editor

**Formatos de alternativa suportados:**

| Formato de entrada                    | Resultado                                    |
| -------------------------------------- | --------------------------------------------- |
| `a) (   ) Texto`                       | `a) Texto`                                    |
| `a) ( x ) Texto` *(correta)*           | `a) Texto` + `correct: 1`                     |
| `**a) Texto**` *(correta via Ctrl+B)*  | `a) Texto` + `correct: 1`                     |
| `1. Texto` / `2. Texto`                | Convertido para `a)` / `b)`                   |
| Sem prefixo (linhas sequenciais)       | Atribuído `a)` / `b)` / `c)` / `d)` em ordem  |

**O que vai para o campo `conteudo`:**

- Afirmativas `I-`, `II-`, `III-`
- Linhas com `(   )` para V/F
- Linha `FONTE: ...` da questão
- Linha `Assinale a alternativa...`

**Sanitizações automáticas:**

- `( x )` e `(   )` removidos do texto das alternativas (o layout da plataforma já os renderiza)
- Textos com encoding URL (`%2C`, `%3F` etc.) decodificados antes de enviar à IA
- Parágrafo `&nbsp;` inserido entre cada item do `conteudo` para espaçamento visual

---

## 🤖 Integração com IA

O script suporta três provedores, selecionáveis a qualquer momento no painel (a preferência é salva em `localStorage`), para todas as funções que envolvem IA:

| Provider                      | Modelo              | Texto | Visão (Imagem) | Plano Gratuito    |
| ------------------------------ | -------------------- | ----- | --------------- | ------------------ |
| **Gemini** (Google AI Studio) | `gemini-2.5-flash`   | ✅     | ✅               | ✅ Disponível       |
| **Claude** (Anthropic)        | `claude-sonnet-4-5`  | ✅     | ✅               | ❌ Requer créditos  |
| **ChatGPT** (OpenAI)          | `gpt-4o-mini`        | ✅     | ✅ (via URL)     | ❌ Requer créditos  |

As chamadas usam `GM_xmlhttpRequest` (não `fetch`) para contornar o CSP da página do Realize, que bloqueia requisições diretas a domínios externos como `api.anthropic.com` e `api.openai.com`. Todas as chamadas com IA implementam **retry automático** em caso de rate limit (HTTP 429), com contagem regressiva visível no painel — distinguindo, no caso da OpenAI, entre rate limit temporário e cota/pagamento esgotados (que não adianta tentar de novo).

**Funções que usam IA:**

| Função                 | Uso                                                                    |
| ----------------------- | ------------------------------------------------------------------------ |
| 📊 Imagem → Tabela      | Visão multimodal — extrai tabela da imagem                              |
| 📚 Formatar Referências | Texto — formata em ABNT com negrito e links                             |
| 📋 Texto → Bloco        | Texto — identifica título de parágrafos sem separador reconhecível      |
| ❓ Gerar Questões       | Texto — parseia enunciado, conteúdo, alternativas e resposta correta    |

Para os casos em que a cota se esgota no meio do trabalho, **Colar tabela pronta (HTML)** e **Colar HTML pronto (referências)** permitem inserir manualmente um resultado gerado em outro lugar, sem perder o fluxo.

---

## 🔧 Instalação

**Pré-requisito:** Extensão [Tampermonkey](https://www.tampermonkey.net/) instalada no navegador.

1. Acesse o Tampermonkey → **Criar novo script**
2. Apague o conteúdo padrão e cole o conteúdo do arquivo `realize-dom-injector.user.js`
3. Preencha suas chaves de API na constante `API_KEYS` no início do script (deixe vazio o que não for usar)
4. Salve com `Ctrl+S`
5. Acesse a plataforma Realize (`vitru.realize.pro.br`) — o painel aparece automaticamente no canto inferior direito

> ⚠️ Como é um userscript local, as chaves de API ficam salvas em texto puro no arquivo. Não compartilhe o script com as chaves preenchidas.

---

## 📁 Estrutura do Repositório

```
realize-dom-injector/
├── realize-dom-injector.user.js   # Script principal (Tampermonkey)
└── README.md
```

---

*Projeto desenvolvido para automação de fluxo de trabalho editorial. Demonstra análise de aplicações web, manipulação de DOM em contexto cross-origin, contorno de restrições de segurança do browser (tainted canvas, CORS), integração com APIs de IA multimodal, engenharia reversa de formatos proprietários de dados e conversão de documentos Word para o formato nativo da plataforma.*
