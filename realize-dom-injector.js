// ==UserScript==
// @name         Realize – Automações
// @namespace    http://tampermonkey.net/
// @version      21.29
// @description  Formata figuras, parágrafos, links, referências e blocos na plataforma Realize
// @match        *://vitru.realize.pro.br/*
// @grant        GM_xmlhttpRequest
// @connect      api.anthropic.com
// @connect      api.openai.com
// @connect      generativelanguage.googleapis.com
// @connect      cdnjs.cloudflare.com
// ==/UserScript==

(function () {
  'use strict';

  // ══════════════════════════════════════════════════════════════════════════
  // ── CONFIGURAÇÃO DE API KEYS ───────────────────────────────────────────────
  // Cole aqui suas chaves de API. Deixe '' (vazio) para os provedores que
  // você não for usar. Assim, para trocar de IA quando os tokens de uma
  // acabarem, basta selecionar outro provedor no painel — sem precisar
  // colar a chave toda vez.
  // ⚠️ Como é um userscript local, as chaves ficam salvas em texto puro
  // neste arquivo. Não compartilhe este script com as chaves preenchidas.
  // ══════════════════════════════════════════════════════════════════════════
  const API_KEYS = {
    gemini:  '',  // https://aistudio.google.com/apikey
    claude:  '',  // https://console.anthropic.com/settings/keys
    chatgpt: '',  // https://platform.openai.com/api-keys
  };

  const backups              = [];
  const backupsParagraf      = [];
  const backupsLinks         = [];
  const backupsTabelas       = [];
  const backupsCentralizar   = []; // histórico para desfazer centralizar imagens

  const SELETOR_BLOCOS = [
    'D-DESTAQUE','D-CAIXA','D-PROGRAMACAO','D-CDIRETA',
    'U-SAIBAMAIS','U-ATENCAO','U-INTERLOCUCAO',
    'I-ZSANFONA','I-ABA','I-LISTA-VERTICAL','T-VIDEO','T-FIGURA'
  ].map(c => `.${c}`).join(',');

  // ── montarInterface(): cria o painel, o botão reabrir e liga todos os eventos ──
  function montarInterface() {

  // ── Estilos ───────────────────────────────────────────────────────────────
  const style = document.createElement('style');
  style.id = 'rz-style';
  style.textContent = `
    #rz-panel {
      position: fixed; bottom: 160px; right: 24px; z-index: 99999;
      display: flex; flex-direction: column;
      max-height: 78vh;
      background: rgba(255,255,255,0.55);
      -webkit-backdrop-filter: blur(24px) saturate(180%);
      backdrop-filter: blur(24px) saturate(180%);
      border: 1px solid rgba(255,255,255,0.5);
      border-radius: 18px;
      box-shadow: 0 8px 32px rgba(31,38,135,0.18), inset 0 1px 0 rgba(255,255,255,0.7);
      padding: 14px;
      font-family: -apple-system, "Segoe UI", Arial, sans-serif; font-size: 13px;
      width: 280px;
    }
    #rz-panel-header { flex: 0 0 auto; }
    #rz-panel h3 {
      margin: 0 0 10px; font-size: 14px; color: #1c1c1e; font-weight: 700;
      border-bottom: 1px solid rgba(0,0,0,0.08); padding-bottom: 10px;
      display: flex; align-items: center; gap: 8px;
    }
    #rz-panel-body {
      flex: 1 1 auto; overflow-y: auto; min-height: 0;
      padding-right: 4px; margin-right: -4px;
    }
    #rz-panel-body::-webkit-scrollbar { width: 6px; }
    #rz-panel-body::-webkit-scrollbar-track { background: transparent; }
    #rz-panel-body::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.18); border-radius: 3px; }
    #rz-panel-body::-webkit-scrollbar-thumb:hover { background: rgba(0,0,0,0.3); }
    #rz-panel-footer { flex: 0 0 auto; padding-top: 8px; }
    #rz-panel .rz-secao {
      font-size: 10px; text-transform: uppercase; letter-spacing: 0.07em;
      color: rgba(60,60,67,0.6); margin: 12px 0 6px; font-weight: 700;
    }
    #rz-panel .rz-secao:first-of-type { margin-top: 4px; }
    #rz-panel button {
      display: flex; align-items: center; gap: 9px;
      width: 100%; margin-bottom: 6px; padding: 9px 12px;
      border: 1px solid rgba(255,255,255,0.35); border-radius: 11px; cursor: pointer;
      font-size: 12.5px; font-weight: 600; text-align: left;
      -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
      box-shadow: 0 1px 3px rgba(0,0,0,0.06), inset 0 1px 0 rgba(255,255,255,0.35);
      transition: transform 0.12s ease, filter 0.12s ease;
    }
    #rz-panel button i { width: 15px; text-align: center; flex: 0 0 auto; font-size: 13px; }
    #rz-panel button:hover { filter: brightness(1.08); }
    #rz-panel button:active { transform: scale(0.98); }
    #btn-formatacao-padrao   { background: linear-gradient(135deg, rgba(139,92,246,0.65), rgba(224,84,105,0.65)); color: #fff; font-weight: 700; }
    /* Categorias de cor (gradiente 135deg, no mesmo estilo do botão "Formatar padrão") */
    #rz-panel button.rz-cat-figuras { background: linear-gradient(135deg, rgba(245,158,11,0.65), rgba(217,119,6,0.65)); color: #fff; }
    #rz-panel button.rz-cat-texto   { background: linear-gradient(135deg, rgba(96,165,250,0.65), rgba(37,99,235,0.65)); color: #fff; }
    #rz-panel button.rz-cat-links   { background: linear-gradient(135deg, rgba(52,211,153,0.65), rgba(5,150,105,0.65)); color: #fff; }
    #rz-panel button.rz-cat-blocos  { background: linear-gradient(135deg, rgba(34,211,238,0.65), rgba(8,145,178,0.65)); color: #fff; }
    #rz-panel button.rz-cat-ia      { background: linear-gradient(135deg, rgba(167,139,250,0.65), rgba(124,58,237,0.65)); color: #fff; }
    #rz-panel button.rz-cat-util    { background: linear-gradient(135deg, rgba(148,163,184,0.65), rgba(71,85,105,0.65)); color: #fff; }
    #rz-bloco-tipo {
      width:100%; box-sizing:border-box; padding:7px 10px;
      border:1px solid rgba(0,0,0,0.1); border-radius:10px; font-size:12px; color:#1c1c1e;
      outline:none; margin-bottom:6px; background: rgba(255,255,255,0.5);
      -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
    }
    #rz-bloco-tipo:focus { border-color: rgba(8,145,178,0.6); }
    #btn-fechar              { background: none; border: none; box-shadow: none; color: rgba(60,60,67,0.6); font-weight: 500; font-size: 11px; margin-bottom: 0; justify-content: center; }
    #rz-api-wrap { margin-bottom: 6px; }
    #rz-api-wrap select {
      width: 100%; box-sizing: border-box; padding: 7px 10px;
      border: 1px solid rgba(0,0,0,0.1); border-radius: 10px; font-size: 12px; color: #1c1c1e; outline: none;
      margin-bottom: 6px; background: rgba(255,255,255,0.5);
      -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
    }
    #rz-api-wrap select:focus { border-color: rgba(139,92,246,0.6); }


    #rz-questoes-wrap { display: none; margin-bottom: 6px; }
    #rz-questoes-wrap textarea {
      width: 100%; box-sizing: border-box; height: 180px; padding: 7px 10px;
      border: 1px solid rgba(0,0,0,0.1); border-radius: 10px; font-size: 11px; color: #1c1c1e;
      outline: none; resize: vertical; font-family: Arial, sans-serif; line-height: 1.4;
      margin-bottom: 6px; background: rgba(255,255,255,0.5);
    }
    #rz-questoes-wrap textarea:focus { border-color: rgba(124,58,237,0.6); }
    #rz-questoes-wrap .rz-q-hint {
      font-size: 10px; color: rgba(60,60,67,0.7); margin-bottom: 6px; line-height: 1.4;
    }
    #btn-gerar-questoes-ok  { background: rgba(22,163,74,0.6); color: #fff; }
    #btn-gerar-questoes-cancelar { background: rgba(170,170,170,0.55); color: #fff; }

    #rz-colar-refs-wrap { display: none; margin-bottom: 6px; }
    #rz-colar-refs-wrap textarea {
      width: 100%; box-sizing: border-box; height: 160px; padding: 7px 10px;
      border: 1px solid rgba(0,0,0,0.1); border-radius: 10px; font-size: 11px; color: #1c1c1e;
      outline: none; resize: vertical; font-family: Arial, sans-serif; line-height: 1.4;
      margin-bottom: 6px; background: rgba(255,255,255,0.5);
    }
    #rz-colar-refs-wrap textarea:focus { border-color: rgba(109,40,217,0.6); }
    #rz-colar-refs-wrap .rz-q-hint {
      font-size: 10px; color: rgba(60,60,67,0.7); margin-bottom: 6px; line-height: 1.4;
    }
    #btn-colar-refs-ok        { background: rgba(22,163,74,0.6); color: #fff; }
    #btn-colar-refs-cancelar  { background: rgba(170,170,170,0.55); color: #fff; }

    #rz-colar-tabela-wrap { display: none; margin-bottom: 6px; }
    #rz-colar-tabela-wrap textarea {
      width: 100%; box-sizing: border-box; height: 160px; padding: 7px 10px;
      border: 1px solid rgba(0,0,0,0.1); border-radius: 10px; font-size: 11px; color: #1c1c1e;
      outline: none; resize: vertical; font-family: Arial, sans-serif; line-height: 1.4;
      margin-bottom: 6px; background: rgba(255,255,255,0.5);
    }
    #rz-colar-tabela-wrap textarea:focus { border-color: rgba(180,83,9,0.6); }
    #rz-colar-tabela-wrap .rz-q-hint {
      font-size: 10px; color: rgba(60,60,67,0.7); margin-bottom: 6px; line-height: 1.4;
    }
    #btn-colar-tabela-ok        { background: rgba(22,163,74,0.6); color: #fff; }
    #btn-colar-tabela-cancelar  { background: rgba(170,170,170,0.55); color: #fff; }

    #rz-word-input           { display: none; }
    #rz-status {
      margin-top: 8px; padding: 8px 10px; border-radius: 10px;
      background: rgba(255,255,255,0.4); color: #3a3a3c; font-size: 11px; line-height: 1.6;
      min-height: 36px; white-space: pre-wrap; max-height: 160px; overflow-y: auto;
      border: 1px solid rgba(255,255,255,0.4);
    }
    #rz-status i { width: 14px; text-align: center; margin-right: 2px; }
  `;
  document.head.appendChild(style);

  // ── FontAwesome (ícones) ────────────────────────────────────────────────────
  if (!document.getElementById('rz-fontawesome')) {
    const fa = document.createElement('link');
    fa.id = 'rz-fontawesome';
    fa.rel = 'stylesheet';
    fa.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css';
    document.head.appendChild(fa);
  }

  // ── Painel ────────────────────────────────────────────────────────────────
  const painel = document.createElement('div');
  painel.id = 'rz-panel';
  painel.innerHTML = `
    <div id="rz-panel-header">
      <h3><i class="fa-solid fa-wand-magic-sparkles"></i> Realize – Automações</h3>
    </div>

    <div id="rz-panel-body">
      <div class="rz-secao"><i class="fa-solid fa-robot"></i> Integração IA</div>
      <div id="rz-api-wrap">
        <select id="rz-api-provider">
          <option value="gemini">Gemini (aistudio.google.com)</option>
          <option value="claude">Claude (console.anthropic.com)</option>
          <option value="chatgpt">ChatGPT (platform.openai.com)</option>
        </select>
        <div id="rz-api-status" style="font-size:10px;color:rgba(60,60,67,0.7);margin-bottom:6px;"></div>
      </div>

      <div class="rz-secao">Geral</div>
      <button id="btn-formatacao-padrao"><i class="fa-solid fa-wand-magic-sparkles"></i> Formatar padrão</button>
      <button id="btn-importar-word" class="rz-cat-util"><i class="fa-solid fa-file-word"></i> Importar .docx</button>
      <input id="rz-word-input" type="file" accept=".docx" />
      <button id="btn-desfazer" class="rz-cat-util"><i class="fa-solid fa-rotate-left"></i> Desfazer tudo</button>

      <div class="rz-secao">Figuras</div>
      <button id="btn-formatar" class="rz-cat-figuras"><i class="fa-solid fa-check"></i> Formatar todos os blocos</button>
      <button id="btn-centralizar-imgs" class="rz-cat-figuras"><i class="fa-solid fa-image"></i> Centralizar imagens</button>

      <div class="rz-secao">Texto</div>
      <button id="btn-espacar-par" class="rz-cat-texto"><i class="fa-solid fa-up-down"></i> Espaçar entre parágrafos</button>
      <button id="btn-espacar-selecao" class="rz-cat-texto"><i class="fa-solid fa-scissors"></i> Espaçar seleção</button>
      <button id="btn-remover-numeracao" class="rz-cat-texto"><i class="fa-solid fa-list-ol"></i> Remover numeração</button>
      <button id="btn-remover-justificado" class="rz-cat-texto"><i class="fa-solid fa-align-left"></i> Remover justificado</button>
      <button id="btn-corrigir-nbsp" class="rz-cat-texto"><i class="fa-solid fa-broom"></i> Corrigir &amp;nbsp; quebrado</button>

      <div class="rz-secao">Blocos interativos</div>
      <select id="rz-bloco-tipo">
        <option value="I-ZSANFONA">Sanfona</option>
        <option value="I-LISTA-VERTICAL">Lista Vertical</option>
        <option value="I-ABA">Aba</option>
      </select>
      <button id="btn-texto-sanfona" class="rz-cat-blocos"><i class="fa-solid fa-clipboard"></i> Texto → Bloco selecionado</button>

      <div class="rz-secao">Links</div>
      <button id="btn-formatar-links" class="rz-cat-links"><i class="fa-solid fa-link"></i> Formatar links</button>

      <div class="rz-secao">Tabelas (IA)</div>
      <button id="btn-img-tabela" class="rz-cat-ia"><i class="fa-solid fa-table"></i> Imagem → Tabela</button>
      <button id="btn-colar-tabela-html" class="rz-cat-ia"><i class="fa-solid fa-file-import"></i> Colar tabela pronta (HTML)</button>
      <div id="rz-colar-tabela-wrap">
        <div class="rz-q-hint">Clique/selecione no editor o parágrafo com a imagem da tabela, cole aqui o HTML já gerado (ex: por rate limit) e clique em Inserir.</div>
        <textarea id="rz-colar-tabela-texto" placeholder="&lt;table&gt;&lt;thead&gt;&lt;tr&gt;&lt;th&gt;&lt;strong&gt;Coluna&lt;/strong&gt;&lt;/th&gt;&lt;/tr&gt;&lt;/thead&gt;&lt;tbody&gt;...&lt;/tbody&gt;&lt;/table&gt;"></textarea>
        <button id="btn-colar-tabela-ok"><i class="fa-solid fa-check"></i> Inserir tabela</button>
        <button id="btn-colar-tabela-cancelar"><i class="fa-solid fa-xmark"></i> Cancelar</button>
      </div>

      <div class="rz-secao">Referências (IA)</div>
      <button id="btn-formatar-refs" class="rz-cat-ia"><i class="fa-solid fa-book"></i> Formatar referências</button>
      <button id="btn-colar-refs-html" class="rz-cat-ia"><i class="fa-solid fa-file-import"></i> Colar HTML pronto (referências)</button>
      <div id="rz-colar-refs-wrap">
        <div class="rz-q-hint">Selecione no editor o texto das referências que será substituído, cole aqui o HTML já gerado (ex: por rate limit) e clique em Inserir.</div>
        <textarea id="rz-colar-refs-texto" placeholder="&lt;p&gt;SILVA, J. &lt;strong&gt;Direito civil&lt;/strong&gt;. São Paulo: Atlas, 2020.&lt;/p&gt;&#10;&lt;p&gt;&lt;br&gt;&lt;/p&gt;&#10;..."></textarea>
        <button id="btn-colar-refs-ok"><i class="fa-solid fa-check"></i> Inserir HTML</button>
        <button id="btn-colar-refs-cancelar"><i class="fa-solid fa-xmark"></i> Cancelar</button>
      </div>

      <div class="rz-secao">Questões (IA)</div>
      <button id="btn-gerar-questoes" class="rz-cat-ia"><i class="fa-solid fa-circle-question"></i> Gerar questões</button>
      <div id="rz-questoes-wrap">
        <div class="rz-q-hint">Cole as questões abaixo.<br>Marque a correta com <strong>( x )</strong> ou <strong>Ctrl+B</strong> na alternativa.</div>
        <textarea id="rz-questoes-texto" placeholder="1 Enunciado da questão...&#10;a) (   ) Alternativa A&#10;b) ( x ) Alternativa correta&#10;c) (   ) Alternativa C&#10;d) (   ) Alternativa D"></textarea>
        <button id="btn-gerar-questoes-ok"><i class="fa-solid fa-check"></i> Gerar blocos</button>
        <button id="btn-gerar-questoes-cancelar"><i class="fa-solid fa-xmark"></i> Cancelar</button>
      </div>
    </div>

    <div id="rz-panel-footer">
      <button id="btn-fechar"><i class="fa-solid fa-xmark"></i> Fechar painel</button>
      <div id="rz-status">Pronto. Aguarde o editor carregar e use os botões acima.</div>
    </div>
  `;
  document.body.appendChild(painel);

  const status       = document.getElementById('rz-status');
  const apiSelect    = document.getElementById('rz-api-provider');
  const apiStatusEl  = document.getElementById('rz-api-status');

  const LABEL_PROVIDER = { gemini: 'Gemini', claude: 'Claude', chatgpt: 'ChatGPT' };

  function obterApiKey() {
    return (API_KEYS[apiSelect.value] || '').trim();
  }

  function atualizarStatusApi() {
    const label = LABEL_PROVIDER[apiSelect.value] || apiSelect.value;
    apiStatusEl.innerHTML = obterApiKey()
      ? `<i class="fa-solid fa-circle-check"></i> Chave de ${label} configurada.`
      : `<i class="fa-solid fa-triangle-exclamation"></i> Nenhuma chave de ${label} definida em API_KEYS.`;
  }

  apiSelect.value = localStorage.getItem('rz_api_provider') || 'gemini';
  apiSelect.addEventListener('change', () => {
    localStorage.setItem('rz_api_provider', apiSelect.value);
    atualizarStatusApi();
  });
  atualizarStatusApi();

  // ── Botão reabrir ─────────────────────────────────────────────────────────
  const btnReabrir = document.createElement('button');
  btnReabrir.id = 'rz-reabrir';
  btnReabrir.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i>';
  btnReabrir.title = 'Abrir Realize – Automações';
  btnReabrir.style.cssText = `
    position: fixed; bottom: 160px; right: 24px; z-index: 99999;
    width: 46px; height: 46px; border-radius: 50%;
    border: 1px solid rgba(255,255,255,0.5);
    background: rgba(139,92,246,0.6);
    -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px);
    color: #fff; font-size: 18px;
    cursor: pointer; box-shadow: 0 4px 16px rgba(31,38,135,0.25), inset 0 1px 0 rgba(255,255,255,0.5);
    display: none; align-items: center; justify-content: center;
    transition: opacity 0.2s;
  `;
  btnReabrir.addEventListener('mouseenter', () => btnReabrir.style.opacity = '0.85');
  btnReabrir.addEventListener('mouseleave', () => btnReabrir.style.opacity = '1');
  btnReabrir.addEventListener('click', () => {
    painel.style.display = 'flex';
    btnReabrir.style.display = 'none';
  });
  document.body.appendChild(btnReabrir);

  document.getElementById('btn-fechar').addEventListener('click', () => {
    painel.style.display = 'none';
    btnReabrir.style.display = 'flex';
  });

  // ── Busca o iframe com mais conteúdo ──────────────────────────────────────
  function getIframeDoc() {
    let melhor = null, maiorP = 0;
    for (const frame of document.querySelectorAll('iframe')) {
      try {
        const doc = frame.contentDocument || frame.contentWindow.document;
        if (!doc || !doc.body) continue;
        const qtdP = doc.querySelectorAll('p').length;
        if (qtdP > maiorP) { maiorP = qtdP; melhor = doc; }
      } catch (e) { /* CORS */ }
    }
    return melhor;
  }

  function ehParagrafoBranco(el) {
    if (!el || el.tagName !== 'P') return false;
    const html     = el.innerHTML.trim();
    const conteudo = el.textContent.trim();
    return conteudo === '' || conteudo === '\u00A0'
      || html === '' || html === '<br>' || html === '&nbsp;'
      || html === '<br data-mce-bogus="1">';
  }

  function ehBlocoInterativo(el) {
    if (!el) return false;
    return el.matches && el.matches(SELETOR_BLOCOS);
  }

  function criarEl(doc, tag, innerHTML, styleStr) {
    const el = doc.createElement(tag);
    el.innerHTML = innerHTML;
    if (styleStr) el.style.cssText = styleStr;
    return el;
  }

  // ── Helper: capitaliza a primeira letra de uma string ─────────────────────
  function capitalizar(str) {
    if (!str) return str;
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  // ── Helper: escapa HTML de conteúdo dinâmico antes de inserir no status
  //    (o status usa innerHTML para permitir ícones do FontAwesome, então
  //    qualquer texto vindo de fora — erros de API, títulos do documento etc.
  //    — precisa ser escapado para não ser interpretado como HTML).
  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // ── Helper: normaliza "&nbsp;" quebrado/duplamente escapado ───────────────
  // Em vários pontos do editor (Word import, edições manuais, re-serializações
  // de innerHTML) a entidade "&nbsp;" pode acabar sendo escapada de novo,
  // virando literalmente "&amp;nbsp;" no HTML salvo. Quando isso acontece, o
  // navegador do aluno não interpreta mais como espaço — ele exibe o texto
  // cru "&nbsp;" na tela (é exatamente o que aparece colado do lado de links
  // e no meio de frases). Esta função corrige isso e ainda troca toda
  // ocorrência de "&nbsp;" (entidade) por um caractere \u00A0 real, que
  // sempre renderiza como espaço, esteja o campo sendo inserido via innerHTML
  // ou via textContent no editor.
  function normalizarNbsp(html) {
    if (!html) return html;
    let s = html;
    // 1) Desfaz o duplo-escape: "&amp;nbsp;" (ou variações com &#38; etc.) → "&nbsp;"
    s = s.replace(/&amp;nbsp;/gi, '&nbsp;');
    // 2) Troca a entidade "&nbsp;" pelo caractere real \u00A0 — assim o espaço
    //    aparece corretamente não importa como o campo for reinserido depois.
    s = s.replace(/&nbsp;/gi, '\u00A0');
    // 3) Colapsa sequências de múltiplos \u00A0/espaços seguidos em um único
    //    espaço (evita "buracos" grandes deixados por &nbsp; empilhados).
    s = s.replace(/[\u00A0 ]{2,}/g, ' ');
    return s;
  }

  // ── Formatar padrão (roda em sequência as formatações mais usadas) ────────
  document.getElementById('btn-formatacao-padrao').addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    const etapas = [
      { nome: 'Formatar todos os blocos',   fn: executarFormatarBlocos },
      { nome: 'Espaçar entre parágrafos',   fn: executarEspacarParagrafos },
      { nome: 'Remover justificado',        fn: executarRemoverJustificado },
      { nome: 'Remover numeração',          fn: executarRemoverNumeracao },
      { nome: 'Formatar links',             fn: executarFormatarLinks },
      { nome: 'Corrigir &nbsp; quebrado',   fn: executarCorrigirNbsp },
    ];

    const relatorio = etapas.map(etapa => {
      etapa.fn();
      return `<strong>${etapa.nome}:</strong> ${status.innerHTML}`;
    });

    status.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> Formatação padrão concluída:\n\n` + relatorio.join('\n\n');
  });

  // ── Formatar figuras ──────────────────────────────────────────────────────
  function executarFormatarBlocos() {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    const blocos = [...iDoc.querySelectorAll('.T-FIGURA')];
    if (blocos.length === 0) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhum bloco T-FIGURA encontrado.'; return; }

    let ok = 0, erros = 0;
    blocos.forEach((bloco) => {
      const dados = parsearBloco(bloco);
      if (!dados) { erros++; return; }

      const titulo    = decodeURIComponent(dados.titulo).trim();
      const imagem    = decodeURIComponent(dados.imagem).trim();
      const acessib   = decodeURIComponent(dados.accessibility || '').trim();
      const fonteHTML = processarFonte(decodeURIComponent(dados.fonte).trim());

      const pAntes  = criarEl(iDoc, 'p', '<br>');
      const pTitulo = criarEl(iDoc, 'p', `<strong>${titulo}</strong>`, 'text-align: center;');
      const pImagem = criarEl(iDoc, 'p', `<img src="${imagem}" alt="${acessib}" style="max-width:100%;height:auto;" />`, 'text-align: center;');
      const pFonte  = criarEl(iDoc, 'p', `<strong>FONTE:</strong> ${fonteHTML}`, 'text-align: center;');
      const pDepois = criarEl(iDoc, 'p', '<br>');

      const novosFilhos = [pAntes, pTitulo, pImagem, pFonte, pDepois];
      const pai     = bloco.parentNode;
      const proximo = bloco.nextSibling;

      novosFilhos.forEach(el => pai.insertBefore(el, bloco));
      pai.removeChild(bloco);

      backups.push({ bloco, pai, proximo, novosFilhos });
      ok++;
    });

    status.innerHTML = ok > 0
      ? `<i class="fa-solid fa-circle-check"></i> ${ok} figura(s) formatada(s)!${erros ? `\n<i class="fa-solid fa-triangle-exclamation"></i> ${erros} com erro.` : ''}`
      : `<i class="fa-solid fa-triangle-exclamation"></i> Nenhuma figura processada.`;
  }
  document.getElementById('btn-formatar').addEventListener('click', executarFormatarBlocos);

  // ══════════════════════════════════════════════════════════════════════════
  // ── CENTRALIZAR IMAGENS (baseado em seleção) ──────────────────────────════
  // ══════════════════════════════════════════════════════════════════════════
  document.getElementById('btn-centralizar-imgs').addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    function textoLimpo(el) {
      return el.textContent.replace(/[\u00A0\s]/g, '');
    }

    function aplicarGrupo(containerImg, pTitulo, pFonte) {
      const snap = {
        pImg:                containerImg,
        pTitulo:             pTitulo,
        pFonte:              pFonte,
        pImgHtmlAnterior:    containerImg.outerHTML,
        pTituloHtmlAnterior: pTitulo ? pTitulo.outerHTML : null,
        pFonteHtmlAnterior:  pFonte  ? pFonte.outerHTML  : null,
        pai: containerImg.parentNode,
      };

      containerImg.style.textAlign = 'center';

      if (pTitulo) {
        const ehHeading = /^H[1-6]$/.test(pTitulo.tagName);
        if (ehHeading) {
          const novoPTitulo = iDoc.createElement('p');
          novoPTitulo.style.textAlign = 'center';
          novoPTitulo.innerHTML = `<strong>${pTitulo.innerHTML}</strong>`;
          pTitulo.parentNode.replaceChild(novoPTitulo, pTitulo);
          snap.pTitulo = novoPTitulo;
        } else {
          pTitulo.style.textAlign = 'center';
          const strong = pTitulo.querySelector('strong');
          const jaInteiro = strong && textoLimpo(pTitulo) === textoLimpo(strong);
          if (!jaInteiro) pTitulo.innerHTML = `<strong>${pTitulo.innerHTML}</strong>`;
        }
      }

      if (pFonte) {
        pFonte.style.textAlign = 'center';
        const semPrefixo = pFonte.textContent.trim().replace(/^fonte\s*:\s*/i, '').trim();
        pFonte.innerHTML = `<strong>FONTE:</strong> ${processarFonte(semPrefixo)}`;
      }

      backupsCentralizar.push(snap);
    }

    const iWin      = iDoc.defaultView || iDoc.parentWindow;
    const selection = iWin.getSelection();
    const temSelecao = selection && selection.rangeCount > 0 && selection.toString().trim() !== '';

    if (temSelecao) {
      const range = selection.getRangeAt(0);

      const todosEls = [...iDoc.querySelectorAll('p, div, figure, section, article, h1, h2, h3, h4, h5, h6')];
      const naSelecao = todosEls.filter(el =>
        range.intersectsNode(el) &&
        !el.closest('.T-FIGURA') &&
        !el.closest('[data-interaction="true"]') &&
        !el.querySelector('p, div, figure, h1, h2, h3, h4, h5, h6')
      );

      if (naSelecao.length === 0) {
        status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhum parágrafo encontrado na seleção.';
        return;
      }

      const comImg = naSelecao.filter(el => el.querySelector('img[src]'));
      const semImg = naSelecao.filter(el => !el.querySelector('img[src]'));

      if (comImg.length === 0) {
        status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhuma imagem na seleção.\nSelecione o bloco completo: título + imagem + fonte.';
        return;
      }

      let ok = 0;
      comImg.forEach(containerImg => {
        const idxImg = naSelecao.indexOf(containerImg);

        let pTitulo = null;
        for (let i = idxImg - 1; i >= 0; i--) {
          if (!semImg.includes(naSelecao[i])) continue;
          const t = naSelecao[i].textContent.trim().toLowerCase();
          if (!t.startsWith('fonte') && textoLimpo(naSelecao[i]) !== '') pTitulo = naSelecao[i];
          break;
        }

        let pFonte = null;
        for (let i = idxImg + 1; i < naSelecao.length; i++) {
          if (!semImg.includes(naSelecao[i])) continue;
          if (naSelecao[i].textContent.trim().toLowerCase().startsWith('fonte')) pFonte = naSelecao[i];
          break;
        }

        aplicarGrupo(containerImg, pTitulo, pFonte);
        ok++;
      });

      selection.removeAllRanges();
      status.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${ok} imagem(ns) centralizada(s)!`;
      return;
    }

    const todasImagens = [...iDoc.querySelectorAll('img[src]')].filter(img =>
      !img.closest('.T-FIGURA') && !img.closest('[data-interaction="true"]')
    );

    if (todasImagens.length === 0) {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhuma imagem encontrada.\nDica: selecione o bloco (título + imagem + fonte) antes de clicar.';
      return;
    }

    const jaProcessados = new Set();
    let ok = 0;

    todasImagens.forEach(imgEl => {
      let container = imgEl.parentElement;
      while (container && container !== iDoc.body) {
        if (['P','DIV','FIGURE','SECTION','ARTICLE'].includes(container.tagName)) break;
        container = container.parentElement;
      }
      if (!container || container === iDoc.body) return;
      if (jaProcessados.has(container)) return;
      jaProcessados.add(container);

      const anterior = container.previousElementSibling;
      const posterior = container.nextElementSibling;

      let pTitulo = null;
      if (anterior && textoLimpo(anterior) !== '') {
        const t = anterior.textContent.trim().toLowerCase();
        const tagOk = /^(P|H[1-6]|DIV)$/.test(anterior.tagName);
        if (tagOk && !anterior.querySelector('img') && !t.startsWith('fonte')) pTitulo = anterior;
      }

      let pFonte = null;
      if (posterior && textoLimpo(posterior) !== '') {
        if (posterior.textContent.trim().toLowerCase().startsWith('fonte')) pFonte = posterior;
      }

      aplicarGrupo(container, pTitulo, pFonte);
      ok++;
    });

    status.innerHTML = ok > 0
      ? `<i class="fa-solid fa-circle-check"></i> ${ok} imagem(ns) centralizada(s)!`
      : '<i class="fa-solid fa-triangle-exclamation"></i> Nenhuma imagem processada.\nDica: selecione o bloco (título + imagem + fonte) antes de clicar.';
  });

  // ── Espaçar parágrafos (página toda) ─────────────────────────────────────
  function executarEspacarParagrafos() {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    // Só parágrafos <p> recebem espaçamento manual. Blocos interativos (Atenção,
    // Saiba Mais, Sanfona etc.) já têm margem própria — não se insere <p><br></p>
    // colado a eles, senão o espaço fica dobrado.
    const todosParagrafos = [...iDoc.querySelectorAll('p')];
    let ignoradosBrancos = 0, ignoradosSeguidos = 0, ignoradosTabela = 0, ignoradosBlocos = 0;
    const paragrafos = [];

    todosParagrafos.forEach(p => {
      if (p.closest('table')) { ignoradosTabela++; return; }
      if (p.closest('[data-interaction="true"]')) { ignoradosBlocos++; return; }
      if (p.classList.contains('quote')) { ignoradosBlocos++; return; }
      if (ehParagrafoBranco(p)) { ignoradosBrancos++; return; }

      const proximo = p.nextElementSibling;
      if (proximo) {
        if (ehParagrafoBranco(proximo)) { ignoradosSeguidos++; return; }
        if (ehBlocoInterativo(proximo)) { ignoradosBlocos++;   return; }
      }
      // Nota: NÃO excluímos o parágrafo só porque o anterior é um bloco — esse
      // parágrafo ainda precisa do seu próprio espaçamento em relação ao que vem
      // depois dele.

      paragrafos.push(p);
    });

    let txt = `<i class="fa-solid fa-chart-simple"></i> Total &lt;p&gt;: ${todosParagrafos.length}\n`;
    txt += `  <i class="fa-solid fa-circle-check"></i> Elegíveis: ${paragrafos.length}\n`;
    txt += `  <i class="fa-regular fa-square"></i> Em branco: ${ignoradosBrancos}\n`;
    txt += `  <i class="fa-solid fa-up-down"></i> Já espaçados: ${ignoradosSeguidos}\n`;
    txt += `  <i class="fa-solid fa-table-list"></i> Em tabela: ${ignoradosTabela}\n`;
    txt += `  <i class="fa-solid fa-puzzle-piece"></i> Em bloco/colado a bloco: ${ignoradosBlocos}\n\n`;

    if (paragrafos.length === 0) { status.innerHTML = txt + '<i class="fa-solid fa-triangle-exclamation"></i> Nenhum parágrafo para espaçar.'; return; }

    const inseridos = [];
    paragrafos.forEach(p => {
      const pBranco = criarEl(iDoc, 'p', '<br>');
      p.parentNode.insertBefore(pBranco, p.nextSibling);
      inseridos.push({ pBranco });
    });

    backupsParagraf.push(...inseridos);
    status.innerHTML = txt + `<i class="fa-solid fa-circle-check"></i> Espaçamento adicionado após ${inseridos.length} parágrafo(s).`;
  }
  document.getElementById('btn-espacar-par').addEventListener('click', executarEspacarParagrafos);

  // ── Espaçar parágrafos (apenas seleção) ───────────────────────────────────
  document.getElementById('btn-espacar-selecao').addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    const iWin      = iDoc.defaultView || iDoc.parentWindow;
    const selection = iWin.getSelection();

    if (!selection || selection.rangeCount === 0 || selection.toString().trim() === '') {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Selecione o texto no editor antes de clicar.';
      return;
    }

    const range = selection.getRangeAt(0);
    const todosParagrafos = [...iDoc.querySelectorAll('p')];
    const paragrafosNaSel = todosParagrafos.filter(p => range.intersectsNode(p));

    if (paragrafosNaSel.length === 0) {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhum parágrafo encontrado na seleção.';
      return;
    }

    let ignorados = 0;
    const inseridos = [];

    paragrafosNaSel.forEach(p => {
      if (p.closest('table')) { ignorados++; return; }
      if (p.closest('[data-interaction="true"]')) { ignorados++; return; }
      if (p.classList.contains('quote')) { ignorados++; return; }
      if (ehParagrafoBranco(p)) { ignorados++; return; }

      const proximo = p.nextElementSibling;
      if (proximo) {
        if (ehParagrafoBranco(proximo)) { ignorados++; return; }
        if (ehBlocoInterativo(proximo)) { ignorados++; return; }
      }
      // Nota: NÃO excluímos o parágrafo só porque o anterior é um bloco.

      const pBranco = criarEl(iDoc, 'p', '<br>');
      p.parentNode.insertBefore(pBranco, p.nextSibling);
      inseridos.push({ pBranco });
    });

    backupsParagraf.push(...inseridos);

    if (inseridos.length === 0) {
      status.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Nenhum parágrafo elegível na seleção (${ignorados} ignorado(s)).`;
    } else {
      status.innerHTML = `<i class="fa-solid fa-circle-check"></i> Espaçamento adicionado após ${inseridos.length} parágrafo(s) da seleção.${ignorados ? `\n  <i class="fa-solid fa-rotate-left"></i> ${ignorados} ignorado(s).` : ''}`;
    }
  });

  // ── Texto → Sanfona / Bloco interativo ────────────────────────────────────
  document.getElementById('btn-texto-sanfona').addEventListener('click', async () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    const iWin      = iDoc.defaultView || iDoc.parentWindow;
    const selection = iWin.getSelection();

    if (!selection || selection.rangeCount === 0 || selection.toString().trim() === '') {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Selecione os parágrafos no editor antes de clicar.';
      return;
    }

    const range = selection.getRangeAt(0);

    // ── 1) Antes de qualquer mutação: identifica, com o range ORIGINAL ainda
    //    intacto, todos os <p> e <ul> de nível superior que estão dentro da
    //    seleção, na ordem do documento. Isso é 100% confiável porque nada
    //    no DOM foi tocado ainda.
    //
    //    Objetos Range podem ficar desalinhados depois que nós são movidos/
    //    removidos (é o que causava a necessidade de clicar duas vezes ao
    //    desembrulhar listas). Por isso, a partir daqui o código NUNCA mais
    //    usa `range` — ele trabalha só com referências reais de elementos do
    //    DOM, que continuam válidas não importa quantas vezes sejam movidas.
    const candidatos = [...iDoc.querySelectorAll('p, ul')].filter(el =>
      range.intersectsNode(el) &&
      !el.closest('[data-interaction="true"]') &&
      !el.closest('table')
    );
    const elementosSelecionados = candidatos.filter(el => {
      // Ignora <p> cujo <ul> pai também está na lista — ele será tratado
      // quando esse <ul> for desembrulhado, não precisa entrar duas vezes.
      if (el.tagName === 'P') {
        const ulPai = el.closest('ul');
        if (ulPai && candidatos.includes(ulPai)) return false;
      }
      return true;
    });

    if (elementosSelecionados.length === 0) {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhum parágrafo ou lista encontrado na seleção.';
      return;
    }

    // ── 2) Desembrulha cada <ul> da seleção, na ordem, coletando os <p>
    //    (soltos ou recém-liberados de dentro de um <li>) como referências
    //    reais de elemento — nunca por meio de um Range recalculado.
    //      Antes:  <ul><li><p>Texto...</p></li></ul>
    //      Depois: <p>Texto...</p>
    let totalLisDesembrulhados = 0;
    const paragrafos = [];

    elementosSelecionados.forEach(el => {
      if (el.tagName === 'UL') {
        const ul  = el;
        const pai = ul.parentNode;
        if (!pai) return;

        const proximo = ul.nextSibling;
        const ulClone = ul.cloneNode(true); // backup completo para desfazer

        const itensLi  = [...ul.children].filter(li => li.tagName === 'LI');
        const novosNos = [];

        itensLi.forEach(li => {
          // Alguns editores (inclusive o do Realize) removem automaticamente
          // o <p> de dentro do <li> ao normalizar o conteúdo, deixando o
          // texto solto direto dentro do <li> (sem wrapper <p>). Por isso
          // não dá pra assumir que sempre existe um <p> pronto lá dentro —
          // é preciso checar e, se não existir, criar um.
          const filhosSignificativos = [...li.childNodes].filter(no =>
            !(no.nodeType === 3 && !no.textContent.trim())
          );
          const unicoFilhoP = (
            filhosSignificativos.length === 1 &&
            filhosSignificativos[0].nodeType === 1 &&
            filhosSignificativos[0].tagName === 'P'
          ) ? filhosSignificativos[0] : null;

          let pFinal;
          if (unicoFilhoP) {
            // Já existe um único <p> dentro do <li> — usa ele diretamente.
            pFinal = unicoFilhoP;
            pai.insertBefore(pFinal, ul);
          } else {
            // Não há <p> pronto — cria um novo <p> e move todo o conteúdo
            // do <li> (texto, negrito, links etc.) para dentro dele.
            pFinal = iDoc.createElement('p');
            while (li.firstChild) pFinal.appendChild(li.firstChild);
            pai.insertBefore(pFinal, ul);
          }

          novosNos.push(pFinal);
          if (!ehParagrafoBranco(pFinal)) paragrafos.push(pFinal);
          totalLisDesembrulhados++;
        });

        pai.removeChild(ul);
        backups.push({ tipo: 'remover-li', alteracoes: [{ pai, proximo, novosNos, ulOriginal: ulClone }] });

      } else if (el.tagName === 'P' && !ehParagrafoBranco(el)) {
        paragrafos.push(el);
      }
    });

    if (paragrafos.length === 0) {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhum parágrafo encontrado na seleção.';
      return;
    }

    const itens = [];
    const semDoisPontos = [];

    paragrafos.forEach((p, idx) => {
      const texto = p.textContent.trim();

      // ── Separador 1: ":" dentro dos primeiros 80 chars ───────────────────
      const posColon = texto.indexOf(':');

      // ── Separador 2: " – " ou " - " (travessão/hífen com espaços) ────────
      const matchTraco = texto.match(/^(.{1,80}?)\s[–\-]\s([\s\S]*)$/);
      const posTraco   = matchTraco ? matchTraco[1].length : -1;

      if (posColon > 0 && posColon < 80 && (posTraco < 0 || posColon <= posTraco)) {
        const titulo   = capitalizar(texto.slice(0, posColon).trim());
        const conteudo = capitalizar(texto.slice(posColon + 1).trim());
        itens.push({ idx, titulo, conteudo, p });

      } else if (posTraco >= 0) {
        const titulo   = capitalizar(matchTraco[1].trim());
        const conteudo = capitalizar(matchTraco[2].trim());
        itens.push({ idx, titulo, conteudo, p });

      } else {
        semDoisPontos.push({ idx, texto, p });
        itens.push({ idx, titulo: null, conteudo: capitalizar(texto), p });
      }
    });

    if (semDoisPontos.length > 0) {
      const apiKey      = obterApiKey();
      const apiProvider = apiSelect.value;

      if (apiKey) {
        status.innerHTML = `<i class="fa-solid fa-hourglass-half"></i> Identificando títulos via IA para ${semDoisPontos.length} parágrafo(s) sem separador...`;

        // Decodifica textos antes de enviar para a IA (remove %2F, %2C etc.)
        function decodeTexto(str) {
          let prev = null, curr = str || '';
          while (curr !== prev) { prev = curr; curr = curr.replace(/%[0-9A-Fa-f]{2}/g, t => { try { return decodeURIComponent(t); } catch(e) { return t; } }); }
          return curr;
        }

        const textoParaIA = semDoisPontos.map((item, i) =>
          `[${i+1}] ${decodeTexto(item.texto)}`
        ).join('\n\n');

        const prompt = `Analise os textos abaixo e identifique o título de cada um.
O título é geralmente o termo, conceito ou nome principal descrito no texto.

Retorne APENAS um JSON array com objetos {"indice": N, "titulo": "..."}.
Sem explicações, sem markdown, apenas o JSON puro.

Textos:
${textoParaIA}`;

        try {
          const resposta = await chamarAPI(apiKey, apiProvider, prompt, 30000);
          const limpo    = resposta.replace(/^```json?\s*/i, '').replace(/```\s*$/i, '').trim();
          const parsed   = JSON.parse(limpo);

          parsed.forEach(({ indice, titulo }) => {
            const item = semDoisPontos[indice - 1];
            if (!item) return;
            const globalItem = itens.find(it => it.idx === item.idx);
            if (globalItem) {
              globalItem.titulo = capitalizar(titulo);
              if (globalItem.conteudo.toLowerCase().startsWith(titulo.toLowerCase())) {
                globalItem.conteudo = globalItem.conteudo.slice(titulo.length).replace(/^[\s:]+/, '').trim();
                globalItem.conteudo = capitalizar(globalItem.conteudo);
              }
            }
          });
        } catch (e) {
          semDoisPontos.forEach((item, i) => {
            const globalItem = itens.find(it => it.idx === item.idx);
            if (globalItem && !globalItem.titulo) {
              globalItem.titulo = `Item ${i + 1}`;
            }
          });
          status.innerHTML += `\n<i class="fa-solid fa-triangle-exclamation"></i> IA não respondeu — títulos genéricos usados.`;
        }
      } else {
        semDoisPontos.forEach((item, i) => {
          const globalItem = itens.find(it => it.idx === item.idx);
          if (globalItem && !globalItem.titulo) globalItem.titulo = `Item ${i + 1}`;
        });
      }
    }

    const tipoBloco = document.getElementById('rz-bloco-tipo')?.value || 'I-ZSANFONA';
    const labelBloco = { 'I-ZSANFONA': 'Sanfona', 'I-LISTA-VERTICAL': 'Lista Vertical', 'I-ABA': 'Aba' }[tipoBloco] || 'Sanfona';

    status.innerHTML = `<i class="fa-solid fa-hourglass-half"></i> Gerando ${itens.length} bloco(s) ${labelBloco}...`;

    // Função de decode robusto reutilizável
    function decodeRobustSanfona(str) {
      let prev = null, curr = str || '';
      while (curr !== prev) { prev = curr; curr = curr.replace(/%[0-9A-Fa-f]{2}/g, t => { try { return decodeURIComponent(t); } catch(e) { return t; } }); }
      return curr;
    }

    const blocosSanfona = itens.map(({ titulo, conteudo }) => {
      const tituloLimpo   = decodeRobustSanfona(titulo || '');
      const conteudoLimpo = decodeRobustSanfona(conteudo || '');
      // encodeURIComponent encoda "/" como %2F — usar encodeURI que preserva /
      const tituloEnc   = encodeURI(tituloLimpo);
      const conteudoEnc = encodeURI(`<p>${conteudoLimpo}</p>`);
      const json        = `{"titulo":"${tituloEnc}","conteudo":"${conteudoEnc}"}`;

      const div        = iDoc.createElement('div');
      div.className    = tipoBloco;
      div.setAttribute('data-interaction', 'true');
      div.innerHTML    = `<div>${json}</div>\n${labelBloco}`;
      return div;
    });

    // ── 3) Substitui os parágrafos coletados pelos novos blocos, mexendo
    //    diretamente nas referências de elemento (sem Range). Um marcador
    //    temporário guarda a posição de inserção; os parágrafos removidos
    //    são clonados antes, para o desfazer.
    const primeiroParagrafo = paragrafos[0];
    const paiFinal          = primeiroParagrafo.parentNode;
    const marcadorPos       = iDoc.createComment('rz-insercao');
    paiFinal.insertBefore(marcadorPos, primeiroParagrafo);

    const paragrafosClones = paragrafos.map(p => p.cloneNode(true));
    paragrafos.forEach(p => { if (p.parentNode) p.parentNode.removeChild(p); });

    blocosSanfona.forEach(bloco => paiFinal.insertBefore(bloco, marcadorPos));

    const proximoFinal = marcadorPos.nextSibling;
    paiFinal.removeChild(marcadorPos);

    backups.push({
      tipo: 'sanfona',
      pai: paiFinal,
      proximo: proximoFinal,
      paragrafosClones,
      blocos: blocosSanfona,
    });

    selection.removeAllRanges();
    const avisoLi = totalLisDesembrulhados > 0 ? `\n  (${totalLisDesembrulhados} item(ns) de lista desembrulhado(s) antes da conversão)` : '';
    status.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${itens.length} bloco(s) ${labelBloco} gerado(s)!${avisoLi}${semDoisPontos.length > 0 ? `\n  (${semDoisPontos.length} título(s) identificado(s) via IA ou gerados automaticamente)` : ''}`;
  });

  // ── Formatar links ────────────────────────────────────────────────────────
  // Formata:
  //  1) <a> visíveis na página, COM ou SEM href (se sem href, mas o texto é
  //     uma URL, o próprio texto vira o href).
  //  2) <a> dentro do HTML codificado em JSON dos blocos interativos
  //     (D-CAIXA, U-ATENCAO, U-SAIBAMAIS, I-ZSANFONA etc.) — precisa
  //     decodificar o campo, achar as âncoras, formatar e recodificar.
  function pareceUrlLink(texto) {
    return /^https?:\/\//i.test((texto || '').trim());
  }

  // Formata uma âncora com base no TEXTO visível (não no href): se o texto é
  // uma URL crua, troca o texto pelo domínio. Só define href quando ele não
  // existir — se já houver um href (mesmo que seja um UUID interno de
  // referência, não uma URL), ele é preservado e não é sobrescrito.
  // Retorna true se alterou algo. Empilha o backup no array informado.
  function formatarAncoraLink(a, arrBackup) {
    const textoOriginal = a.textContent.trim();
    if (!pareceUrlLink(textoOriginal)) return false;

    const hrefOriginal = a.getAttribute('href');
    const semHref = !hrefOriginal || hrefOriginal.trim() === '';

    let dominio;
    try { dominio = new URL(textoOriginal).hostname.replace(/^www\./, ''); }
    catch (e) { dominio = textoOriginal; }

    arrBackup.push({
      el: a, textoAntes: a.textContent,
      hrefAntes:   hrefOriginal,
      targetAntes: a.getAttribute('target') || null,
      relAntes:    a.getAttribute('rel')    || null,
    });

    if (semHref) a.setAttribute('href', textoOriginal);
    a.textContent = dominio;
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener');
    return true;
  }

  // Envolve um <p> cujo texto INTEIRO é uma URL crua (sem <a> nenhum) numa
  // âncora nova, mostrando o domínio. Ignora parágrafos com texto misto
  // (frase + link no meio) — só entra em ação quando o parágrafo é a URL "pura".
  function paragrafoEhUrlPura(p) {
    if (p.querySelector('a')) return false;
    const t = (p.textContent || '').replace(/\u00A0/g, ' ').trim();
    return pareceUrlLink(t) && !/\s/.test(t);
  }

  function envolverUrlEmAncora(p, doc) {
    const url = (p.textContent || '').replace(/\u00A0/g, ' ').trim();
    let dominio;
    try { dominio = new URL(url).hostname.replace(/^www\./, ''); }
    catch (e) { dominio = url; }

    const a = doc.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener');
    a.textContent = dominio;
    p.innerHTML = '';
    p.appendChild(a);
  }

  function executarFormatarLinks() {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    let ok = 0;

    // ── Diagnóstico (para saber exatamente o que foi varrido) ───────────────
    let diagAnchorsPagina  = 0;
    let diagBlocos         = 0;
    let diagBlocosJsonOk   = 0;
    let diagCamposComTag   = 0;
    let diagAnchorsBlocos  = 0;
    let diagErrosDecode    = 0;
    let diagErrosJson      = 0;
    const diagRejeitadas   = [];

    // 1) Links visíveis na página, fora dos blocos interativos
    //    (os de dentro dos blocos não existem como <a> reais no DOM — ver item 2)
    const anchorsFora = [...iDoc.querySelectorAll('a')].filter(a => !a.closest('[data-interaction="true"]'));
    diagAnchorsPagina = anchorsFora.length;
    anchorsFora.forEach(a => { if (formatarAncoraLink(a, backupsLinks)) ok++; });

    // 1b) Parágrafos com URL pura (sem <a> nenhum), fora de blocos
    let diagParagrafosUrlPagina = 0;
    [...iDoc.querySelectorAll('p')]
      .filter(p => !p.closest('[data-interaction="true"]') && paragrafoEhUrlPura(p))
      .forEach(p => {
        diagParagrafosUrlPagina++;
        backups.push({ tipo: 'formatar-links-wrap', p, htmlAntes: p.innerHTML });
        envolverUrlEmAncora(p, iDoc);
        ok++;
      });

    // 2) Links dentro do HTML codificado em JSON dos blocos interativos
    const alteracoesBlocos = [];
    const blocosInterativos = [...iDoc.querySelectorAll('[data-interaction="true"]')]
      .filter(bloco => !bloco.classList.contains('E-IFRAME'));
    diagBlocos = blocosInterativos.length;

    blocosInterativos.forEach(bloco => {
      const jsonDiv = bloco.querySelector('div');
      if (!jsonDiv) return;

      let dados;
      try { dados = JSON.parse(jsonDiv.textContent.trim()); }
      catch (e) { diagErrosJson++; return; }
      diagBlocosJsonOk++;

      let mudouAlgumCampo = false;

      Object.keys(dados).forEach(chave => {
        const valor = dados[chave];
        if (typeof valor !== 'string' || !valor) return;

        let decodificado;
        try { decodificado = decodeURIComponent(valor); }
        catch (e) { diagErrosDecode++; return; }

        if (!decodificado.includes('<')) return; // não é HTML (ex: "pdf":"")
        diagCamposComTag++;

        let contagemCampo = 0;

        // 1) Âncoras já existentes cujo TEXTO é uma URL crua — troca só o texto
        //    e (se faltar) o href, preservando o restante do HTML intocado.
        //    Isso evita reserializar o campo inteiro via DOM (que estava
        //    causando re-escaping de "&amp;" já existentes em outros hrefs).
        let novoHtml = decodificado.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (match, attrsRaw, textoRaw) => {
          const textoLimpo = textoRaw.trim();
          diagAnchorsBlocos++;

          if (!pareceUrlLink(textoLimpo)) {
            diagRejeitadas.push({
              href:  ((attrsRaw.match(/href\s*=\s*"([^"]*)"/i) || attrsRaw.match(/href\s*=\s*'([^']*)'/i) || [])[1]) || null,
              texto: textoLimpo,
            });
            return match;
          }

          const mHref = attrsRaw.match(/href\s*=\s*"([^"]*)"/i) || attrsRaw.match(/href\s*=\s*'([^']*)'/i);
          const hrefFinal = mHref ? mHref[1] : textoLimpo;

          let dominio;
          try { dominio = new URL(textoLimpo.replace(/&amp;/g, '&')).hostname.replace(/^www\./, ''); }
          catch (e) { dominio = textoLimpo; }

          contagemCampo++;
          return `<a href="${hrefFinal}" target="_blank" rel="noopener">${dominio}</a>`;
        });

        // 2) Parágrafos com URL pura (sem <a> nenhum) — envolve com uma âncora
        //    nova, preservando espaços/&nbsp; nas pontas.
        novoHtml = novoHtml.replace(/<p>((?:&nbsp;|\s)*)(https?:\/\/[^\s<]+?)((?:&nbsp;|\s)*)<\/p>/gi, (match, antes, url, depois) => {
          let dominio;
          try { dominio = new URL(url.replace(/&amp;/g, '&')).hostname.replace(/^www\./, ''); }
          catch (e) { dominio = url; }

          contagemCampo++;
          return `<p>${antes}<a href="${url}" target="_blank" rel="noopener">${dominio}</a>${depois}</p>`;
        });

        // 3) Corrige "&nbsp;" colado imediatamente antes/depois de uma âncora
        //    recém-formatada. O editor do Realize costuma inserir essas
        //    entidades como marcadores de posição de cursor ao redor de links;
        //    quando o campo passa de novo por decode/encode ela pode acabar
        //    duplamente escapada ("&amp;nbsp;") e aparecer como texto literal
        //    "&nbsp;" colado no link, em vez de virar um espaço. Convertendo
        //    para \u00A0 real aqui garante que sempre renderize como espaço.
        novoHtml = novoHtml.replace(/(&amp;nbsp;|&nbsp;)\s*(<a\b)/gi, ' $2');
        novoHtml = novoHtml.replace(/(<\/a>)\s*(&amp;nbsp;|&nbsp;)/gi, '$1 ');

        if (contagemCampo > 0) {
          novoHtml = normalizarNbsp(novoHtml);
          dados[chave] = encodeURI(novoHtml);
          mudouAlgumCampo = true;
          ok += contagemCampo;
        }
      });

      if (mudouAlgumCampo) {
        const jsonAntes = jsonDiv.textContent;
        jsonDiv.textContent = JSON.stringify(dados);
        alteracoesBlocos.push({ jsonDiv, jsonAntes });
      }
    });

    if (alteracoesBlocos.length > 0) {
      backups.push({ tipo: 'formatar-links-blocos', alteracoesBlocos });
    }

    const diag = `<i class="fa-solid fa-chart-simple"></i> Diagnóstico:\n`
      + `  &lt;a&gt; na página (fora de blocos): ${diagAnchorsPagina}\n`
      + `  Parágrafos com URL pura envolvidos (página): ${diagParagrafosUrlPagina}\n`
      + `  Blocos interativos encontrados: ${diagBlocos}\n`
      + `  Blocos com JSON válido: ${diagBlocosJsonOk}${diagErrosJson ? ` (${diagErrosJson} com erro de JSON)` : ''}\n`
      + `  Campos decodificados com HTML: ${diagCamposComTag}${diagErrosDecode ? ` (${diagErrosDecode} com erro de decode)` : ''}\n`
      + `  &lt;a&gt; encontradas dentro de blocos: ${diagAnchorsBlocos}\n`
      + (diagRejeitadas.length > 0
          ? `  Rejeitadas (href ≠ texto):\n` + diagRejeitadas.slice(0, 3).map((r, i) =>
              `    [${i+1}] href="${escHtml((r.href || '(nenhum)').slice(0,80))}"\n         texto="${escHtml(r.texto.slice(0,80))}"`
            ).join('\n') + '\n'
          : '')
      + `\n`;

    status.innerHTML = ok > 0
      ? `<i class="fa-solid fa-circle-check"></i> ${ok} link(s) formatado(s).`
      : diag + '<i class="fa-solid fa-triangle-exclamation"></i> Nenhum link para formatar.';
  }
  document.getElementById('btn-formatar-links').addEventListener('click', executarFormatarLinks);

  // ══════════════════════════════════════════════════════════════════════════
  // ── CORRIGIR &nbsp; QUEBRADO (limpeza geral, página inteira + blocos) ─────
  // ══════════════════════════════════════════════════════════════════════════
  // Varre TODO o documento (parágrafos visíveis + campos JSON de todos os
  // blocos interativos) procurando entidades "&nbsp;" quebradas — sejam elas
  // duplamente escapadas ("&amp;nbsp;", que aparece como texto literal
  // "&nbsp;" na página publicada) ou sequências de múltiplas "&nbsp;"
  // seguidas — e normaliza tudo para espaços reais (\u00A0). Roda tanto
  // isoladamente (botão próprio) quanto como última etapa de "Formatar padrão".
  function executarCorrigirNbsp() {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    let corrigidosPagina = 0;
    const alteracoesPagina = [];

    // 1) Texto visível na página (fora de blocos interativos): procura nós de
    //    texto que contenham a entidade "&nbsp;" ou "&amp;nbsp;" como texto
    //    literal (isso só acontece quando o editor já salvou o HTML escapado
    //    incorretamente — nós de texto normais nunca contêm essa sequência,
    //    porque o navegador já teria interpretado como espaço).
    const REGEX_NBSP_LITERAL = /&amp;nbsp;|&nbsp;/i;
    const walker = iDoc.createTreeWalker(iDoc.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.parentElement && node.parentElement.closest('[data-interaction="true"]')) return NodeFilter.FILTER_REJECT;
        if (node.parentElement && node.parentElement.closest('script,style')) return NodeFilter.FILTER_REJECT;
        return REGEX_NBSP_LITERAL.test(node.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    });
    let noTexto;
    while ((noTexto = walker.nextNode())) {
      const antes = noTexto.data;
      const depois = normalizarNbsp(antes);
      if (depois !== antes) {
        alteracoesPagina.push({ noTexto, antes });
        noTexto.data = depois;
        corrigidosPagina++;
      }
    }

    // 2) Campos JSON (HTML codificado) de todos os blocos interativos
    let corrigidosBlocos = 0;
    const alteracoesBlocos = [];
    [...iDoc.querySelectorAll('[data-interaction="true"]')].forEach(bloco => {
      const jsonDiv = bloco.querySelector('div');
      if (!jsonDiv) return;

      let dados;
      try { dados = JSON.parse(jsonDiv.textContent.trim()); }
      catch (e) { return; }

      let mudouAlgumCampo = false;

      Object.keys(dados).forEach(chave => {
        const valor = dados[chave];
        if (typeof valor !== 'string' || !valor) return;

        let decodificado;
        try { decodificado = decodeURIComponent(valor); }
        catch (e) { return; }

        const normalizado = normalizarNbsp(decodificado);
        if (normalizado !== decodificado) {
          dados[chave] = encodeURI(normalizado);
          mudouAlgumCampo = true;
          corrigidosBlocos++;
        }
      });

      if (mudouAlgumCampo) {
        const jsonAntes = jsonDiv.textContent;
        jsonDiv.textContent = JSON.stringify(dados);
        alteracoesBlocos.push({ jsonDiv, jsonAntes });
      }
    });

    if (alteracoesPagina.length > 0 || alteracoesBlocos.length > 0) {
      backups.push({ tipo: 'corrigir-nbsp', alteracoesPagina, alteracoesBlocos });
    }

    status.innerHTML = (corrigidosPagina + corrigidosBlocos) > 0
      ? `<i class="fa-solid fa-circle-check"></i> &nbsp; corrigido(s): ${corrigidosPagina} trecho(s) na página, ${corrigidosBlocos} campo(s) em blocos interativos.`
      : '<i class="fa-solid fa-triangle-exclamation"></i> Nenhum &nbsp; quebrado encontrado.';
  }
  document.getElementById('btn-corrigir-nbsp').addEventListener('click', executarCorrigirNbsp);

  // ── Remover numeração dos títulos ──────────────────────────────────────────
  // Tira prefixos como "1 ", "1.2 ", "1.2.3 " do início de:
  //  - <h5 class="e-subtitle"> (títulos formatados)
  //  - <p><strong>...</strong></p> (títulos em negrito, parágrafo 100% em bold)
  function executarRemoverNumeracao() {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    const REGEX_NUMERACAO = /^\s*\d+(?:\.\d+)*\.?\s+/;

    // Acha o primeiro nó de texto dentro do elemento (mesmo se houver tags aninhadas)
    function primeiroNoDeTexto(el) {
      const walker = iDoc.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
      return walker.nextNode();
    }

    // Remove a numeração do início do primeiro nó de texto do elemento.
    // Retorna { noTexto, antes } se alterou, ou null se não havia numeração.
    function removerNumeracao(el) {
      const noTexto = primeiroNoDeTexto(el);
      if (!noTexto || !REGEX_NUMERACAO.test(noTexto.data)) return null;
      const antes = noTexto.data;
      noTexto.data = noTexto.data.replace(REGEX_NUMERACAO, '');
      return { noTexto, antes };
    }

    // Diz se um <p> é um "título em negrito": todo o conteúdo dentro de um único <strong>/<b>
    function ehParagrafoTituloNegrito(p) {
      if (p.children.length !== 1) return false;
      const forte = p.children[0];
      if (!['STRONG', 'B'].includes(forte.tagName)) return false;
      const textoFora = p.textContent.replace(forte.textContent, '').trim();
      return textoFora === '';
    }

    const alteracoes = [];

    iDoc.querySelectorAll('h5.e-subtitle').forEach(h5 => {
      const r = removerNumeracao(h5);
      if (r) alteracoes.push(r);
    });

    [...iDoc.querySelectorAll('p')].forEach(p => {
      if (!ehParagrafoTituloNegrito(p)) return;
      const r = removerNumeracao(p.children[0]);
      if (r) alteracoes.push(r);
    });

    if (alteracoes.length === 0) {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhum título com numeração encontrado.';
      return;
    }

    backups.push({ tipo: 'remover-numeracao', alteracoes });
    status.innerHTML = `<i class="fa-solid fa-circle-check"></i> Numeração removida de ${alteracoes.length} título(s).`;
  }
  document.getElementById('btn-remover-numeracao').addEventListener('click', executarRemoverNumeracao);

  // ── Remove "text-align: justify" (ou "align=justify") de um elemento,
  //    preservando outras declarações de estilo. Retorna true se alterou algo.
  function removerJustificadoDoElemento(el) {
    let mudou = false;

    if (el.getAttribute && el.getAttribute('align') && el.getAttribute('align').trim().toLowerCase() === 'justify') {
      el.removeAttribute('align');
      mudou = true;
    }

    if (el.hasAttribute && el.hasAttribute('style')) {
      const styleStr = el.getAttribute('style');
      const declaracoes = styleStr.split(';').map(s => s.trim()).filter(Boolean);
      const mantidas = declaracoes.filter(decl => {
        const idx = decl.indexOf(':');
        if (idx === -1) return true;
        const prop  = decl.slice(0, idx).trim().toLowerCase();
        const valor = decl.slice(idx + 1).trim().toLowerCase();
        return !(prop === 'text-align' && valor === 'justify');
      });
      if (mantidas.length !== declaracoes.length) {
        mudou = true;
        if (mantidas.length === 0) el.removeAttribute('style');
        else el.setAttribute('style', mantidas.join('; ') + ';');
      }
    }

    return mudou;
  }

  // ── Remover justificado (texto visível + HTML embutido em JSON dos blocos) ─
  function executarRemoverJustificado() {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    // 1) Elementos visíveis na página (fora dos blocos interativos)
    const alteracoesFora = [];
    [...iDoc.querySelectorAll('[style], [align]')].forEach(el => {
      const styleAntes = el.getAttribute('style');
      const alignAntes = el.getAttribute('align');
      if (removerJustificadoDoElemento(el)) {
        alteracoesFora.push({ el, styleAntes, alignAntes });
      }
    });

    // 2) HTML codificado dentro do JSON dos blocos interativos (Atenção, Saiba
    //    Mais, Sanfona, Destaque etc.) — precisa decodificar, limpar e recodificar.
    const alteracoesBlocos = [];
    [...iDoc.querySelectorAll('[data-interaction="true"]')].forEach(bloco => {
      const jsonDiv = bloco.querySelector('div');
      if (!jsonDiv) return;

      let dados;
      try { dados = JSON.parse(jsonDiv.textContent.trim()); }
      catch (e) { return; }

      let mudouAlgumCampo = false;

      Object.keys(dados).forEach(chave => {
        const valor = dados[chave];
        if (typeof valor !== 'string' || !valor) return;

        let decodificado;
        try { decodificado = decodeURIComponent(valor); }
        catch (e) { return; }

        if (!decodificado.includes('<')) return; // não é HTML (ex: "pdf":"")

        const temp = iDoc.createElement('div');
        temp.innerHTML = decodificado;

        let mudouCampo = false;
        [...temp.querySelectorAll('[style], [align]')].forEach(el => {
          if (removerJustificadoDoElemento(el)) mudouCampo = true;
        });

        if (mudouCampo) {
          dados[chave] = encodeURI(temp.innerHTML);
          mudouAlgumCampo = true;
        }
      });

      if (mudouAlgumCampo) {
        const jsonAntes = jsonDiv.textContent;
        jsonDiv.textContent = JSON.stringify(dados);
        alteracoesBlocos.push({ jsonDiv, jsonAntes });
      }
    });

    if (alteracoesFora.length === 0 && alteracoesBlocos.length === 0) {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhuma formatação justificada encontrada.';
      return;
    }

    backups.push({ tipo: 'remover-justificado', alteracoesFora, alteracoesBlocos });
    status.innerHTML = `<i class="fa-solid fa-circle-check"></i> Justificado removido: ${alteracoesFora.length} elemento(s) na página, ${alteracoesBlocos.length} bloco(s) interativo(s).`;
  }
  document.getElementById('btn-remover-justificado').addEventListener('click', executarRemoverJustificado);

  // ══════════════════════════════════════════════════════════════════════════
  // ── IMAGEM → TABELA (IA com visão) ────────────────────────────────════
  // ══════════════════════════════════════════════════════════════════════════

  async function imagemParaBase64(imgEl) {
    function desenharNoCanvas(img) {
      const canvas = document.createElement('canvas');
      canvas.width  = img.naturalWidth  || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL('image/png');
    }

    try {
      const resultado = desenharNoCanvas(imgEl);
      if (resultado && resultado.length > 100) return resultado;
    } catch (_) { /* tainted canvas */ }

    const url = imgEl.getAttribute('src') || imgEl.src;
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          resolve(desenharNoCanvas(img));
        } catch (e) {
          reject(new Error('Imagem bloqueada por CORS. Tente salvar a imagem localmente e reinseri-la.'));
        }
      };
      img.onerror = () => reject(new Error('Não foi possível carregar a imagem. Verifique se a URL é válida.'));
      const sep = url.includes('?') ? '&' : '?';
      img.src = url + sep + '_t=' + Date.now();
    });
  }

  // ── Requisição HTTP via GM_xmlhttpRequest ──────────────────────────────────
  // Usa GM_xmlhttpRequest em vez de fetch() porque fetch() roda dentro do
  // contexto/CSP da própria página do Realize e é bloqueado para domínios
  // externos como api.anthropic.com e api.openai.com. GM_xmlhttpRequest roda
  // fora dessa sandbox (via Tampermonkey) e não sofre esse bloqueio de
  // CORS/CSP. A API da OpenAI, em especial, nunca aceita fetch() direto do
  // navegador — só funciona por essa via.
  function gmRequest({ url, method = 'POST', headers = {}, body, timeout = 120000 }) {
    return new Promise((resolve, reject) => {
      const gmXhr = (typeof GM_xmlhttpRequest !== 'undefined') ? GM_xmlhttpRequest
                  : (typeof GM !== 'undefined' && GM.xmlHttpRequest) ? GM.xmlHttpRequest
                  : null;

      if (!gmXhr) {
        reject(new Error('GM_xmlhttpRequest indisponível. No Tampermonkey, abra o script e confirme que a permissão @grant GM_xmlhttpRequest foi concedida (pode ser necessário reinstalar o script após atualizar).'));
        return;
      }

      gmXhr({
        method,
        url,
        headers,
        data: body,
        timeout,
        onload: (resp) => {
          const status = resp.status;
          let json = null;
          try { json = JSON.parse(resp.responseText); } catch (e) { /* corpo não é JSON */ }
          resolve({
            ok: status >= 200 && status < 300,
            status,
            json: async () => json ?? {},
            getHeader: (nome) => {
              const raw = resp.responseHeaders || '';
              const re  = new RegExp('^' + nome.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + '\\s*:\\s*(.*)$', 'im');
              const m   = raw.match(re);
              return m ? m[1].trim() : null;
            },
          });
        },
        onerror: () => reject(new Error(`Erro de rede ao chamar ${new URL(url).hostname}. Verifique sua conexão ou se o domínio está no @connect do script.`)),
        ontimeout: () => reject(new Error('<i class="fa-solid fa-stopwatch"></i> Timeout — tente novamente.')),
      });
    });
  }

  async function chamarAPIComImagem(apiKey, apiProvider, prompt, imagemBase64, timeoutMs = 120000) {
    const [prefixo, dados] = imagemBase64.split(',');
    const mimeType = prefixo.match(/:(.*?);/)?.[1] || 'image/png';

    if (apiProvider === 'gemini') {
      const resp = await gmRequest({
        url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { inlineData: { mimeType, data: dados } },
            ],
          }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 65536, thinkingConfig: { thinkingBudget: 0 } },
        }),
        timeout: timeoutMs,
      });
      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}));
        const errMsg = errBody?.error?.message || errBody?.error?.status || `HTTP ${resp.status}` || 'Erro desconhecido';
        if (resp.status === 429) {
          const retryStr = errBody?.error?.details?.find?.(d => d.retryDelay)?.retryDelay || '';
          let espera = 30;
          if (retryStr.endsWith('m'))      espera = parseInt(retryStr) * 60;
          else if (retryStr.endsWith('s')) espera = Math.max(10, parseInt(retryStr));
          throw { tipo: 'rate_limit', espera };
        }
        throw new Error(`[HTTP ${resp.status}] ${errMsg}`);
      }
      const data = await resp.json();
      return data?.candidates?.[0]?.content?.parts?.map(p => p.text).join('').trim() || '';

    } else if (apiProvider === 'claude') {
      const resp = await gmRequest({
        url: 'https://api.anthropic.com/v1/messages',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-calls': 'true',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-5',
          max_tokens: 16000,
          messages: [{
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mimeType, data: dados } },
              { type: 'text', text: prompt },
            ],
          }],
        }),
        timeout: timeoutMs,
      });
      if (resp.status === 429) { const r = parseInt(resp.getHeader('Retry-After') || '30', 10); throw { tipo: 'rate_limit', espera: r + 2 }; }
      if (!resp.ok) { const err = await resp.json().catch(() => ({})); throw new Error(err?.error?.message || `Erro HTTP ${resp.status}`); }
      const data = await resp.json();
      return data?.content?.[0]?.text?.trim() || '';

    } else {
      const resp = await gmRequest({
        url: 'https://api.openai.com/v1/chat/completions',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imagemBase64 } },
            ],
          }],
          temperature: 0.1,
          max_tokens: 16000,
        }),
        timeout: timeoutMs,
      });
      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}));
        const errMsg = errBody?.error?.message || errBody?.error?.code || `HTTP ${resp.status}` || 'Erro desconhecido';
        if (resp.status === 429) {
          const tipoErro = errBody?.error?.type || errBody?.error?.code || '';
          // A OpenAI usa o mesmo HTTP 429 tanto para rate limit real (temporário)
          // quanto para cota esgotada / falta de método de pagamento (permanente).
          // Só trata como rate limit retentável quando o tipo indica isso de fato.
          if (tipoErro !== 'rate_limit_exceeded' && tipoErro !== 'requests' && tipoErro !== 'tokens') {
            throw new Error(`<i class="fa-solid fa-circle-xmark"></i> A OpenAI recusou a chamada (${tipoErro || 'erro 429'}): ${errMsg}\nIsso geralmente é cota esgotada ou falta de método de pagamento em platform.openai.com/account/billing — não é um rate limit temporário, então tentar de novo não resolve.`);
          }
          const r = Math.max(15, parseInt(resp.getHeader('Retry-After') || '30', 10));
          throw { tipo: 'rate_limit', espera: r };
        }
        throw new Error(`[HTTP ${resp.status}] ${errMsg}`);
      }
      const data = await resp.json();
      return data?.choices?.[0]?.message?.content?.trim() || '';
    }
  }

  // ── Localiza o <p> com imagem a partir da seleção/cursor atual ────────────
  function localizarParagrafoComImagem(iDoc) {
    const iWin      = iDoc.defaultView || iDoc.parentWindow;
    const selection = iWin.getSelection();
    let pImagem = null;
    let imgEl   = null;

    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const container = range.startContainer.nodeType === 1
        ? range.startContainer
        : range.startContainer.parentElement;

      const pCandidate = container.closest ? container.closest('p') : null;
      if (pCandidate) {
        const img = pCandidate.querySelector('img[src]');
        if (img) { pImagem = pCandidate; imgEl = img; }
      }

      if (!pImagem) {
        const todosParagrafos = [...iDoc.querySelectorAll('p')];
        for (const p of todosParagrafos) {
          if (range.intersectsNode(p)) {
            const img = p.querySelector('img[src]');
            if (img) { pImagem = p; imgEl = img; break; }
          }
        }
      }
    }

    return { pImagem, imgEl };
  }

  // ── Substitui o <p> com imagem pela tabela HTML fornecida, com backup ─────
  function inserirTabelaNoLugarDaImagem(iDoc, pImagem, htmlBruto) {
    let htmlTabela = (htmlBruto || '')
      .replace(/^```html?\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();

    if (!/<table[\s>]/i.test(htmlTabela)) {
      return { ok: false, motivo: '<i class="fa-solid fa-circle-xmark"></i> O HTML fornecido não contém uma tabela válida.' };
    }

    const matchTabela = htmlTabela.match(/<table[\s\S]*<\/table>/i);
    if (!matchTabela) {
      return { ok: false, motivo: '<i class="fa-solid fa-circle-xmark"></i> Não foi possível extrair a tabela do HTML fornecido.' };
    }
    htmlTabela = matchTabela[0];

    const wrapper = iDoc.createElement('div');
    wrapper.innerHTML = htmlTabela;
    const tabelaEl = wrapper.querySelector('table');

    if (!tabelaEl) {
      return { ok: false, motivo: '<i class="fa-solid fa-circle-xmark"></i> Erro ao criar elemento de tabela no editor.' };
    }

    // Centraliza a tabela na página (margin auto cobre a maioria dos editores;
    // align="center" é um fallback para editores mais antigos/rígidos)
    tabelaEl.setAttribute('align', 'center');
    tabelaEl.style.marginLeft  = 'auto';
    tabelaEl.style.marginRight = 'auto';

    const pai     = pImagem.parentNode;
    const proximo = pImagem.nextSibling;
    backupsTabelas.push({
      pOriginal: pImagem,
      pai,
      proximo,
      novosEls: [tabelaEl],
    });

    pai.insertBefore(tabelaEl, pImagem);
    pai.removeChild(pImagem);

    return { ok: true, linhas: tabelaEl.querySelectorAll('tr').length };
  }

  // ── Botão: Imagem → Tabela ────────────────────────────────────────────────
  document.getElementById('btn-img-tabela').addEventListener('click', async () => {
    const apiKey      = obterApiKey();
    const apiProvider = apiSelect.value;

    if (!apiKey) {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhuma chave de API configurada para o provedor selecionado. Edite a constante API_KEYS no início do script.';
      return;
    }

    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe do editor não encontrado.'; return; }

    const { pImagem, imgEl } = localizarParagrafoComImagem(iDoc);

    if (!pImagem || !imgEl) {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Selecione ou clique em um parágrafo que contenha uma imagem de tabela.';
      return;
    }

    const imgSrc = imgEl.getAttribute('src') || imgEl.src;
    if (!imgSrc) {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> A imagem selecionada não possui URL (src).';
      return;
    }

    status.innerHTML = '<i class="fa-solid fa-hourglass-half"></i> Processando imagem para base64 (via canvas)...';

    let imagemBase64;
    try {
      imagemBase64 = await imagemParaBase64(imgEl);
    } catch (e) {
      status.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> Erro ao baixar a imagem:\n${escHtml(e.message)}`;
      return;
    }

    const tamanhoKB = Math.round((imagemBase64.length * 3 / 4) / 1024);
    const tamanhoMB = (tamanhoKB / 1024).toFixed(2);
    status.innerHTML = `<i class="fa-solid fa-magnifying-glass"></i> Imagem: ${imgEl.naturalWidth || imgEl.width}×${imgEl.naturalHeight || imgEl.height}px — ${tamanhoKB > 1024 ? tamanhoMB + ' MB' : tamanhoKB + ' KB'}`;

    const MAX_LADO   = 1600;
    const MAX_BYTES  = 4 * 1024 * 1024;
    const bytesReais = Math.round(imagemBase64.length * 3 / 4);

    if (imgEl.naturalWidth > MAX_LADO || imgEl.naturalHeight > MAX_LADO || bytesReais > MAX_BYTES) {
      try {
        const canvas  = document.createElement('canvas');
        const escala  = Math.min(MAX_LADO / (imgEl.naturalWidth || imgEl.width), MAX_LADO / (imgEl.naturalHeight || imgEl.height), 1);
        canvas.width  = Math.round((imgEl.naturalWidth  || imgEl.width)  * escala);
        canvas.height = Math.round((imgEl.naturalHeight || imgEl.height) * escala);
        canvas.getContext('2d').drawImage(imgEl, 0, 0, canvas.width, canvas.height);
        const comprimida = canvas.toDataURL('image/jpeg', 0.85);
        const novoKB = Math.round((comprimida.length * 3 / 4) / 1024);
        imagemBase64 = comprimida;
        status.innerHTML += `\n<i class="fa-solid fa-compress"></i> Comprimida → ${canvas.width}×${canvas.height}px — ${novoKB > 1024 ? (novoKB/1024).toFixed(2) + ' MB' : novoKB + ' KB'}`;
      } catch (eComp) {
        status.innerHTML += '\n<i class="fa-solid fa-triangle-exclamation"></i> Não foi possível comprimir — enviando original.';
      }
    }

    await sleep(400);

    status.innerHTML += '\n<i class="fa-solid fa-hourglass-half"></i> Enviando para a IA...';

    const prompt = `Analise esta imagem que contém uma tabela e converta-a em HTML.

REGRAS OBRIGATÓRIAS:

1. Retorne APENAS o código HTML da tabela, começando com <table> e terminando com </table>.
2. Use <thead> para o cabeçalho e <tbody> para o corpo.
3. No cabeçalho, use <th> com <strong> dentro para cada coluna.
4. No corpo, use <td> para cada célula.
5. Para a primeira coluna de cada linha do corpo (geralmente nomes/autores/categorias), coloque o texto dentro de <strong>.
6. Preserve EXATAMENTE o texto original da tabela, sem resumir, alterar ou traduzir.
7. Caracteres especiais devem ser escapados como entidades HTML (& → &amp; etc.).
8. NÃO adicione estilos CSS inline, classes ou atributos extras.
9. NÃO envolva em markdown, code blocks ou qualquer outra formatação.
10. Retorne SOMENTE a tag <table>...</table>, nada mais.`;

    let htmlTabela;
    let tentativa = 0;
    while (true) {
      tentativa++;
      try {
        htmlTabela = await chamarAPIComImagem(apiKey, apiProvider, prompt, imagemBase64);
        break;
      } catch (e) {
        if (e && e.tipo === 'rate_limit') {
          const espera = Math.max(10, e.espera || 30);
          status.innerHTML = `<i class="fa-solid fa-hourglass-half"></i> Rate limit (tentativa ${tentativa}) — aguardando ${espera}s...`;
          await sleep(espera * 1000);
        } else {
          const msg = e instanceof Error ? e.message : (e.message || JSON.stringify(e));
          status.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> Erro na API: ${escHtml(msg || 'Erro desconhecido')}`;
          return;
        }
      }
    }

    if (!/<table[\s>]/i.test(htmlTabela.replace(/^```html?\s*/i, '').replace(/```\s*$/i, ''))) {
      status.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> A IA não retornou uma tabela válida.\nResposta: ' + escHtml(htmlTabela.substring(0, 200));
      return;
    }

    const resultado = inserirTabelaNoLugarDaImagem(iDoc, pImagem, htmlTabela);
    status.innerHTML = resultado.ok
      ? `<i class="fa-solid fa-circle-check"></i> Tabela gerada com sucesso! (${resultado.linhas} linhas)`
      : resultado.motivo;
  });

  // ══════════════════════════════════════════════════════════════════════════
  // ── COLAR TABELA PRONTA (HTML gerado manualmente, ex: rate limit) ─────────
  // ══════════════════════════════════════════════════════════════════════════

  const btnColarTabela      = document.getElementById('btn-colar-tabela-html');
  const wrapColarTabela     = document.getElementById('rz-colar-tabela-wrap');
  const textareaColarTabela = document.getElementById('rz-colar-tabela-texto');
  const btnColarTabelaOk    = document.getElementById('btn-colar-tabela-ok');
  const btnColarTabelaCanc  = document.getElementById('btn-colar-tabela-cancelar');

  btnColarTabela.addEventListener('click', () => {
    const aberto = wrapColarTabela.style.display === 'block';
    wrapColarTabela.style.display = aberto ? 'none' : 'block';
    if (!aberto) textareaColarTabela.focus();
  });
  btnColarTabelaCanc.addEventListener('click', () => {
    wrapColarTabela.style.display = 'none';
  });

  btnColarTabelaOk.addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe do editor não encontrado.'; return; }

    const htmlBruto = textareaColarTabela.value.trim();
    if (!htmlBruto) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Cole o HTML da tabela antes de inserir.'; return; }

    const { pImagem, imgEl } = localizarParagrafoComImagem(iDoc);
    if (!pImagem || !imgEl) {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Selecione ou clique no parágrafo que contém a imagem da tabela antes de inserir.';
      return;
    }

    const resultado = inserirTabelaNoLugarDaImagem(iDoc, pImagem, htmlBruto);

    if (resultado.ok) {
      wrapColarTabela.style.display = 'none';
      textareaColarTabela.value = '';
      status.innerHTML = `<i class="fa-solid fa-circle-check"></i> Tabela inserida com sucesso! (${resultado.linhas} linhas)`;
    } else {
      status.innerHTML = resultado.motivo;
    }
  });

  // ── Chama a API conforme o provider ───────────────────────────────────────
  async function chamarAPI(apiKey, apiProvider, prompt, timeoutMs = 120000) {
    if (apiProvider === 'gemini') {
      const resp = await gmRequest({
        url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 65536, thinkingConfig: { thinkingBudget: 0 } },
        }),
        timeout: timeoutMs,
      });
      if (resp.status === 429) throw { tipo: 'rate_limit', espera: 20 };
      if (!resp.ok) { const err = await resp.json().catch(() => ({})); throw new Error(err?.error?.message || `Erro HTTP ${resp.status}`); }
      const data = await resp.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';

    } else if (apiProvider === 'claude') {
      const resp = await gmRequest({
        url: 'https://api.anthropic.com/v1/messages',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-calls': 'true' },
        body: JSON.stringify({ model: 'claude-sonnet-4-5', max_tokens: 16000, messages: [{ role: 'user', content: prompt }] }),
        timeout: timeoutMs,
      });
      if (resp.status === 429) { const r = parseInt(resp.getHeader('Retry-After') || '30', 10); throw { tipo: 'rate_limit', espera: r + 2 }; }
      if (!resp.ok) { const err = await resp.json().catch(() => ({})); throw new Error(err?.error?.message || `Erro HTTP ${resp.status}`); }
      const data = await resp.json();
      return data?.content?.[0]?.text?.trim() || '';

    } else {
      const resp = await gmRequest({
        url: 'https://api.openai.com/v1/chat/completions',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify({ model: 'gpt-4o-mini', messages: [{ role: 'user', content: prompt }], temperature: 0.1, max_tokens: 16000 }),
        timeout: timeoutMs,
      });
      if (resp.status === 429) {
        const errBody = await resp.json().catch(() => ({}));
        const tipoErro = errBody?.error?.type || errBody?.error?.code || '';
        // A OpenAI usa o mesmo HTTP 429 tanto para rate limit real (temporário)
        // quanto para cota esgotada / falta de método de pagamento (permanente).
        if (tipoErro !== 'rate_limit_exceeded' && tipoErro !== 'requests' && tipoErro !== 'tokens') {
          throw new Error(`<i class="fa-solid fa-circle-xmark"></i> A OpenAI recusou a chamada (${tipoErro || 'erro 429'}): ${errBody?.error?.message || 'sem detalhes'}\nIsso geralmente é cota esgotada ou falta de método de pagamento em platform.openai.com/account/billing — não é um rate limit temporário, então tentar de novo não resolve.`);
        }
        const r = parseInt(resp.getHeader('Retry-After') || '15', 10);
        throw { tipo: 'rate_limit', espera: r + 2 };
      }
      if (!resp.ok) { const err = await resp.json().catch(() => ({})); throw new Error(err?.error?.message || `Erro HTTP ${resp.status}`); }
      const data = await resp.json();
      return data?.choices?.[0]?.message?.content?.trim() || '';
    }
  }

  async function processarLote(apiKey, apiProvider, prompt) {
    while (true) {
      try { return await chamarAPI(apiKey, apiProvider, prompt); }
      catch (e) {
        if (e && e.tipo === 'rate_limit') { await sleep((e.espera || 20) * 1000); continue; }
        throw e;
      }
    }
  }

  function montarPrompt(textoLote) {
    return `Você é um formatador de referências bibliográficas ABNT.
Formate CADA UMA das referências abaixo como um parágrafo HTML (<p>...</p>).

REGRAS OBRIGATÓRIAS — siga todas sem exceção:

1. ESTRUTURA: cada referência = um <p>...</p>. Coloque <p><br></p> entre cada referência.

2. NEGRITO — aplique <strong>...</strong> conforme o tipo:
   - Livros/artigos: negrito no TÍTULO DA OBRA (após os autores, antes de local/editora/ano)
     Exemplo: SILVA, J. <strong>Direito civil</strong>. São Paulo: Atlas, 2020.
   - Leis/decretos: negrito na EMENTA (texto que descreve o que a lei faz)
     Exemplo: BRASIL. Lei nº 8.078 de 1990. <strong>Código de Defesa do Consumidor.</strong> Brasília...
   - Jurisprudência (STJ, TJ, STF etc.): negrito no IDENTIFICADOR DO PROCESSO
     Exemplo: BRASIL. Superior Tribunal de Justiça. <strong>Recurso Especial 1787318/RJ.</strong> Relator...
   - Sites/portais sem autor pessoal: negrito no TÍTULO DA PÁGINA OU SEÇÃO
     Exemplo: IBGC. <strong>Governança corporativa.</strong> Disponível em...

3. LINKS: URLs devem virar <a href="URL_COMPLETA" target="_blank" rel="noopener">DOMÍNIO</a>

4. NÃO omita, resuma nem altere nenhuma referência — copie o texto COMPLETO.

5. Retorne APENAS o HTML, sem markdown, sem blocos de código, sem texto extra.

Referências:
${textoLote}`;
  }

  // ── Insere HTML (nós) no lugar da seleção atual, com backup p/ desfazer ───
  function inserirHtmlNaSelecao(iDoc, htmlFinal) {
    const iWin      = iDoc.defaultView || iDoc.parentWindow;
    const selection = iWin.getSelection();

    if (!selection || selection.rangeCount === 0 || selection.toString().trim() === '') {
      return { ok: false, motivo: '<i class="fa-solid fa-triangle-exclamation"></i> Selecione o texto/parágrafo a substituir no editor antes de clicar em Inserir.' };
    }

    const range = selection.getRangeAt(0);

    try {
      const wrapper = iDoc.createElement('div');
      wrapper.innerHTML = htmlFinal;

      const fragmentoOriginal = range.cloneContents();
      backups.push({ tipo: 'refs', range, fragmentoOriginal, novosNos: [...wrapper.childNodes].map(n => n.cloneNode(true)) });

      range.deleteContents();
      while (wrapper.firstChild) range.insertNode(wrapper.lastChild);

      selection.removeAllRanges();
      return { ok: true };
    } catch (e) {
      console.error('[Realize Refs]', e);
      return { ok: false, motivo: `<i class="fa-solid fa-circle-xmark"></i> Erro inesperado:\n${e.message}` };
    }
  }

  // ── Formatar referências ──────────────────────────────────────────────────
  document.getElementById('btn-formatar-refs').addEventListener('click', async () => {
    const apiKey      = obterApiKey();
    const apiProvider = apiSelect.value;

    if (!apiKey) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhuma chave de API configurada para o provedor selecionado. Edite a constante API_KEYS no início do script.'; return; }

    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    const iWin      = iDoc.defaultView || iDoc.parentWindow;
    const selection = iWin.getSelection();

    if (!selection || selection.rangeCount === 0 || selection.toString().trim() === '') {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Selecione o texto das referências no editor antes de clicar.';
      return;
    }

    const textoSelecionado = selection.toString().trim();

    const todasRefs = textoSelecionado.split(/\n{2,}/).map(r => r.trim()).filter(r => r.length > 0);
    if (todasRefs.length === 0) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhuma referência encontrada no texto selecionado.'; return; }

    const LOTE         = (apiProvider === 'gemini' || apiProvider === 'claude') ? 999 : 10;
    const MAX_PARALELO = apiProvider === 'chatgpt' ? 3 : 1;
    const lotes = [];
    for (let i = 0; i < todasRefs.length; i += LOTE) lotes.push(todasRefs.slice(i, i + LOTE));

    status.innerHTML = `<i class="fa-solid fa-hourglass-half"></i> Processando ${todasRefs.length} referências${lotes.length > 1 ? ` em ${lotes.length} lote(s)` : ''}...`;

    const resultados = new Array(lotes.length).fill(null);
    let concluidos = 0;

    for (let i = 0; i < lotes.length; i += MAX_PARALELO) {
      const grupo = lotes.slice(i, i + MAX_PARALELO);
      const promessas = grupo.map((lote, idxLocal) => {
        const idxGlobal = i + idxLocal;
        return processarLote(apiKey, apiProvider, montarPrompt(lote.join('\n\n')))
          .then(html => {
            resultados[idxGlobal] = html;
            concluidos++;
            if (lotes.length > 1) status.innerHTML = `<i class="fa-solid fa-hourglass-half"></i> ${concluidos}/${lotes.length} lotes concluídos...`;
          });
      });

      try { await Promise.all(promessas); }
      catch (e) { console.error('[Realize Refs]', e); status.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> Erro: ${escHtml(e.message || 'Verifique sua chave de API.')}`; return; }

      if (i + MAX_PARALELO < lotes.length) await sleep(1000);
    }

    if (resultados.some(r => !r)) { status.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> Alguns lotes retornaram resposta vazia.'; return; }

    const htmlFinal = resultados.map(h => h.replace(/^```html?\s*/i, '').replace(/```\s*$/i, '').trim()).join('\n');

    const resultado = inserirHtmlNaSelecao(iDoc, htmlFinal);
    status.innerHTML = resultado.ok
      ? `<i class="fa-solid fa-circle-check"></i> ${todasRefs.length} referência(s) formatada(s)!`
      : resultado.motivo;
  });

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ══════════════════════════════════════════════════════════════════════════
  // ── COLAR HTML PRONTO (referências geradas manualmente, ex: rate limit) ───
  // ══════════════════════════════════════════════════════════════════════════

  const btnColarRefs     = document.getElementById('btn-colar-refs-html');
  const wrapColarRefs    = document.getElementById('rz-colar-refs-wrap');
  const textareaColarRefs = document.getElementById('rz-colar-refs-texto');
  const btnColarRefsOk   = document.getElementById('btn-colar-refs-ok');
  const btnColarRefsCanc = document.getElementById('btn-colar-refs-cancelar');

  btnColarRefs.addEventListener('click', () => {
    const aberto = wrapColarRefs.style.display === 'block';
    wrapColarRefs.style.display = aberto ? 'none' : 'block';
    if (!aberto) textareaColarRefs.focus();
  });
  btnColarRefsCanc.addEventListener('click', () => {
    wrapColarRefs.style.display = 'none';
  });

  btnColarRefsOk.addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe não encontrado.'; return; }

    const htmlBruto = textareaColarRefs.value.trim();
    if (!htmlBruto) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Cole o HTML das referências antes de inserir.'; return; }

    // Remove blocos de código markdown, caso o usuário tenha colado com ```html ... ```
    const htmlFinal = htmlBruto.replace(/^```html?\s*/i, '').replace(/```\s*$/i, '').trim();

    const resultado = inserirHtmlNaSelecao(iDoc, htmlFinal);

    if (resultado.ok) {
      wrapColarRefs.style.display = 'none';
      textareaColarRefs.value = '';
      status.innerHTML = '<i class="fa-solid fa-circle-check"></i> HTML inserido com sucesso!';
    } else {
      status.innerHTML = resultado.motivo;
    }
  });

  // ══════════════════════════════════════════════════════════════════════════
  // ── GERAR QUESTÕES (a partir de texto colado) ─────────────────────────────
  // ══════════════════════════════════════════════════════════════════════════

  const btnGerarQ    = document.getElementById('btn-gerar-questoes');
  const wrapQ        = document.getElementById('rz-questoes-wrap');
  const textareaQ    = document.getElementById('rz-questoes-texto');
  const btnGerarOk   = document.getElementById('btn-gerar-questoes-ok');
  const btnGerarCanc = document.getElementById('btn-gerar-questoes-cancelar');

  // Abre/fecha o painel de textarea
  btnGerarQ.addEventListener('click', () => {
    const aberto = wrapQ.style.display === 'block';
    wrapQ.style.display = aberto ? 'none' : 'block';
    if (!aberto) textareaQ.focus();
  });
  btnGerarCanc.addEventListener('click', () => {
    wrapQ.style.display = 'none';
  });

  // ── Ctrl+B no textarea: envolve seleção em **negrito** ───────────────────
  textareaQ.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      const start = textareaQ.selectionStart;
      const end   = textareaQ.selectionEnd;
      const val   = textareaQ.value;
      const sel   = val.slice(start, end);
      if (!sel) return;
      // Toggle: se já está em **, remove; senão, adiciona
      if (sel.startsWith('**') && sel.endsWith('**') && sel.length > 4) {
        const inner = sel.slice(2, -2);
        textareaQ.value = val.slice(0, start) + inner + val.slice(end);
        textareaQ.setSelectionRange(start, start + inner.length);
      } else {
        const novo = `**${sel}**`;
        textareaQ.value = val.slice(0, start) + novo + val.slice(end);
        textareaQ.setSelectionRange(start + 2, start + 2 + sel.length);
      }
    }
  });

  // ── Botão Gerar blocos (via IA) ──────────────────────────────────────────────
  btnGerarOk.addEventListener('click', async () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe do editor não encontrado.'; return; }

    const textoRaw = textareaQ.value.trim();
    if (!textoRaw) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Cole o texto das questões antes de gerar.'; return; }
    // Decodifica entidades URL (%2C → , / %3F → ? etc.) em múltiplas passagens
    // até estabilizar (cobre %252C → %2C → , e casos similares)
    function decodeRobust(str) {
      let prev = null;
      let curr = str;
      while (curr !== prev) {
        prev = curr;
        curr = curr.replace(/%[0-9A-Fa-f]{2}/g, token => {
          try { return decodeURIComponent(token); } catch (e) { return token; }
        });
      }
      return curr;
    }
    const texto = decodeRobust(textoRaw);

    const apiKey      = obterApiKey();
    const apiProvider = apiSelect.value;
    if (!apiKey) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhuma chave de API configurada para o provedor selecionado. Edite a constante API_KEYS no início do script.'; return; }

    status.innerHTML = '<i class="fa-solid fa-hourglass-half"></i> Analisando questões via IA...';

    const prompt = `Você é um parser de questões de múltipla escolha. Analise o texto abaixo e retorne um JSON array.

REGRAS:
1. Cada questão vira um objeto no array.
2. "enunciado": apenas o texto principal da questão. Remova o número inicial (ex: "1 "). NÃO inclua afirmativas I/II/III, parênteses V/F, FONTE, nem as alternativas.
3. "conteudo": HTML do que fica entre o enunciado e as alternativas. Inclua:
   - Linhas de FONTE (ex: "FONTE: COBRA, M. ...") → cada uma como <p>FONTE: ...</p>
   - Afirmativas I-, II-, III- → cada uma como <p>I- texto</p>
   - Linhas com "(   )" ou "( x )" → cada uma como <p>...</p>
   - "Assinale a alternativa..." → como <p>Assinale a alternativa...</p>
   Se não houver nada, retorne "".
4. "alternativas": todas as alternativas. Podem vir em vários formatos — identifique as 4 opções de resposta independentemente do formato:
   - Com letra: "a) Texto", "a. Texto"
   - Com número: "1. Texto", "1) Texto" → converta: 1→a, 2→b, 3→c, 4→d
   - Sem prefixo: linhas sequenciais que claramente são as opções de resposta (após o enunciado/conteúdo) → atribua a, b, c, d em ordem
   Cada alternativa tem:
   - "letra": "a", "b", "c" ou "d"
   - "texto": texto da alternativa SEM letra/número/prefixo, SEM marcações **, SEM parênteses do tipo "(   )", "( x )", "(X)" — remova todos esses parênteses e retorne apenas o texto limpo da alternativa.
   - "correta": true se a alternativa estiver marcada com ** ao redor OU contiver (x), ( x ), (X) ou ( X ), false caso contrário
5. Retorne APENAS o JSON puro, sem markdown, sem explicações.

Exemplo de saída:
[{"enunciado":"Texto do enunciado.","conteudo":"<p>FONTE: AUTOR, A. Livro. Local: Ed, 2020.</p>\n<p>I- Afirmativa um.</p>\n<p>Assinale a alternativa CORRETA:</p>","alternativas":[{"letra":"a","texto":"(   ) Opção A","correta":false},{"letra":"b","texto":"(   ) Opção B","correta":true},{"letra":"c","texto":"(   ) Opção C","correta":false},{"letra":"d","texto":"(   ) Opção D","correta":false}]}]

Texto das questões:
${texto}`;

    let questoes;
    try {
      const resposta = await chamarAPI(apiKey, apiProvider, prompt, 60000);
      const limpo = resposta.replace(/^```json?\s*/i, '').replace(/```\s*$/i, '').trim();
      questoes = JSON.parse(limpo);
      if (!Array.isArray(questoes) || questoes.length === 0) throw new Error('Array vazio ou inválido');
    } catch (e) {
      status.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> Erro ao processar via IA:\n${escHtml(e.message)}\nTente novamente.`;
      return;
    }

    status.innerHTML = `<i class="fa-solid fa-hourglass-half"></i> Gerando ${questoes.length} bloco(s)...`;

    // Monta os blocos Q-QUESTION
    const blocos = questoes.map((q, i) => {
      // Usa encodeURI (não encodeURIComponent) para preservar vírgulas e outros chars comuns
      // igual ao formato nativo do Realize — só encoda espaços e caracteres especiais reais
      function rzEncode(str) {
        return encodeURI(str || '').replace(/#/g, '%23');
      }

      const enunciadoEnc = rzEncode(`${i + 1} ${q.enunciado || ''}`);

      // Adiciona parágrafo de espaçamento entre cada </p><p> do conteúdo
      const conteudoEspacado = (q.conteudo || '')
        .replace(/<\/p>\s*\n?\s*<p>/gi, '</p>\n<p>\u00A0</p>\n<p>');
      const conteudoEnc = rzEncode(conteudoEspacado);

      const altsJson = (q.alternativas || []).map(a => {
        // Sanitização: remove parênteses ( x ), (   ), (  ) do texto da alternativa
        // O Realize já tem parênteses visuais no layout — não precisamos incluí-los
        const textoSanitizado = (a.texto || '')
          .replace(/\(\s*[xX]\s*\)/g, '')   // remove ( x ) ( X )
          .replace(/\(\s*\)/g, '')             // remove (   ) e variações
          .trim();
        const altTexto  = rzEncode(`${a.letra})   ${textoSanitizado}`);
        const feedback  = rzEncode(a.correta ? 'Muito bem! Está bem atento aos estudos!' : 'Continue tentando!');
        return `{"correct":"${a.correta ? '1' : '0'}","alternativa":"${altTexto}","feedback":"${feedback}"}`;
      }).join(',');

      const json = `{"enunciado":"${enunciadoEnc}","conteudo":"${conteudoEnc}","alternativas":[${altsJson}]}`;
      const div  = iDoc.createElement('div');
      div.className = 'Q-QUESTION';
      div.setAttribute('data-interaction', 'true');
      div.innerHTML = `<div>${json}</div>\nQuestão`;
      return div;
    });

    // Insere no editor
    const iWin = iDoc.defaultView || iDoc.parentWindow;
    const sel  = iWin.getSelection();
    let range;
    if (sel && sel.rangeCount > 0) {
      range = sel.getRangeAt(0);
      range.collapse(false);
    } else {
      range = iDoc.createRange();
      range.selectNodeContents(iDoc.body);
      range.collapse(false);
    }

    backups.push({ tipo: 'questoes-coladas', blocos });

    for (let i = blocos.length - 1; i >= 0; i--) {
      range.insertNode(blocos[i]);
    }

    if (sel) sel.removeAllRanges();
    wrapQ.style.display = 'none';
    textareaQ.value = '';

    const semCorreta = questoes.filter(q => !(q.alternativas || []).some(a => a.correta));
    const avisoCorreta = semCorreta.length > 0 ? `\n<i class="fa-solid fa-triangle-exclamation"></i> ${semCorreta.length} questão(ões) sem resposta marcada.` : '';
    status.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${questoes.length} questão(ões) gerada(s)!${avisoCorreta}`;
  });


  // ══════════════════════════════════════════════════════════════════════════
  // ── IMPORTAR WORD (.docx) ─────────────────────────────────────────────────
  // ══════════════════════════════════════════════════════════════════════════

  const BLOCOS_REALIZE = {
    'destaque':       { classe: 'D-DESTAQUE',       campo: 'destaque',  temTitulo: false, label: 'Destaque'       },
    'caixa':          { classe: 'D-CAIXA',           campo: 'caixa',     temTitulo: false, label: 'Caixa'         },
    'cor unica':      { classe: 'D-COR',             campo: 'texto',     temTitulo: false, label: 'Cor Única'     },
    'cor única':      { classe: 'D-COR',             campo: 'texto',     temTitulo: false, label: 'Cor Única'     },
    'tecnico':        { classe: 'D-PROGRAMACAO',     campo: 'texto',     temTitulo: false, label: 'Técnico'       },
    'técnico':        { classe: 'D-PROGRAMACAO',     campo: 'texto',     temTitulo: false, label: 'Técnico'       },
    'recuo':          { classe: 'D-CDIRETA',         campo: 'texto',     temTitulo: false, label: 'Recuo'         },
    'saiba mais':     { classe: 'U-SAIBAMAIS',       campo: 'conteudo',  temTitulo: false, label: 'Saiba Mais',   extras: { pdf: '' } },
    'atencao':        { classe: 'U-ATENCAO',         campo: 'conteudo',  temTitulo: false, label: 'Atencao',      extras: { pdf: '' } },
    'atenção':        { classe: 'U-ATENCAO',         campo: 'conteudo',  temTitulo: false, label: 'Atenção',      extras: { pdf: '' } },
    'interlocucao':   { classe: 'U-INTERLOCUCAO',    campo: 'conteudo',  temTitulo: true,  label: 'Interlocução'  },
    'interlocução':   { classe: 'U-INTERLOCUCAO',    campo: 'conteudo',  temTitulo: true,  label: 'Interlocução'  },
    'sanfona':        { classe: 'I-ZSANFONA',        campo: 'conteudo',  temTitulo: true,  label: 'Sanfona'       },
    'aba':            { classe: 'I-ABA',              campo: 'conteudo',  temTitulo: true,  label: 'Aba'           },
    'lista vertical': { classe: 'I-LISTA-VERTICAL',  campo: 'conteudo',  temTitulo: true,  label: 'Lista Vertical'},
    'topico':         { classe: 'E-TOPICO',           campo: null,        temTitulo: false, label: null, tipoEspecial: 'topico'     },
    'tópico':         { classe: 'E-TOPICO',           campo: null,        temTitulo: false, label: null, tipoEspecial: 'topico'     },
    'subtitulo':      { classe: 'e-subtitle',          campo: null,        temTitulo: false, label: null, tipoEspecial: 'subtitulo'  },
    'subtítulo':      { classe: 'e-subtitle',          campo: null,        temTitulo: false, label: null, tipoEspecial: 'subtitulo'  },
  };

  // Detecta se um elemento é um marcador de bloco ("Destaque", "Sanfona" etc.)
  // Retorna a chave do mapa ou null
  function detectarMarcador(el) {
    if (!el || el.nodeType !== 1) return null;
    // Normaliza aspas tipográficas e remove espaços
    const txt = (el.textContent || '')
      .replace(/[\u201C\u201D\u201E\u201F\u2033\u2036]/g, '"')
      .trim();
    // Aceita com ou sem aspas
    const m = txt.match(/^"([^"]+)"$/) || (Object.keys(BLOCOS_REALIZE).includes(txt.toLowerCase()) ? [null, txt] : null);
    if (!m) return null;
    const chave = m[1].trim().toLowerCase();
    return BLOCOS_REALIZE[chave] ? chave : null;
  }

  // Converte HTML do mammoth em array de nós DOM para o editor
  function processarHtmlWord(htmlStr, iDoc) {
    const parser  = new DOMParser();
    const wordDoc = parser.parseFromString(htmlStr, 'text/html');
    const nos     = [...wordDoc.body.childNodes];
    const saida   = [];

    let i = 0;
    while (i < nos.length) {
      const no = nos[i];
      const marcador = detectarMarcador(no);

      if (marcador) {
        const cfg = BLOCOS_REALIZE[marcador];
        // Coleta nós internos até o marcador de fechamento
        const internos = [];
        i++;
        while (i < nos.length) {
          if (detectarMarcador(nos[i]) === marcador) { i++; break; }
          internos.push(nos[i]);
          i++;
        }

        // Monta HTML interno
        const tmpDiv = document.createElement('div');
        internos.forEach(n => tmpDiv.appendChild(n.cloneNode(true)));

        // Remove parágrafos puramente vazios do início e fim
        while (tmpDiv.firstElementChild && !tmpDiv.firstElementChild.textContent.trim())
          tmpDiv.firstElementChild.remove();
        while (tmpDiv.lastElementChild && !tmpDiv.lastElementChild.textContent.trim())
          tmpDiv.lastElementChild.remove();

        let tituloEnc = '';
        let tituloTexto = '';
        let conteudoHtml = '';

        if (cfg.temTitulo && tmpDiv.children.length > 0) {
          const primEl = tmpDiv.children[0];
          tituloTexto = (primEl.textContent || '').trim();
          tituloEnc   = encodeURI(tituloTexto);
          primEl.remove();
        }
        conteudoHtml = tmpDiv.innerHTML.trim();

        // Blocos especiais: E-TOPICO e e-subtitle (sem JSON, sem data-interaction)
        if (cfg.tipoEspecial === 'topico') {
          // Texto do tópico = todo o conteúdo interno (ignora estrutura de título)
          const textoTopico = tmpDiv.textContent.trim() || tituloTexto;
          const divTopico = iDoc.createElement('div');
          divTopico.className = 'E-TOPICO';
          divTopico.textContent = textoTopico;
          saida.push(divTopico);

        } else if (cfg.tipoEspecial === 'subtitulo') {
          const textoSub = tmpDiv.textContent.trim() || tituloTexto;
          const h5 = iDoc.createElement('h5');
          h5.className = 'e-subtitle';
          h5.textContent = ' ' + textoSub;
          saida.push(h5);

        } else {
          // Monta JSON do bloco padrão
          const partes = [];
          if (cfg.temTitulo) partes.push('"titulo":"' + tituloEnc + '"');
          partes.push('"' + cfg.campo + '":"' + encodeURI(conteudoHtml) + '"');
          if (cfg.extras) {
            Object.entries(cfg.extras).forEach(([k, v]) => partes.push('"' + k + '":"' + v + '"'));
          }
          const jsonStr = '{' + partes.join(',') + '}';

          const divBloco = iDoc.createElement('div');
          divBloco.className = cfg.classe;
          divBloco.setAttribute('data-interaction', 'true');
          divBloco.innerHTML = '<div>' + jsonStr + '</div>\n' + cfg.label;
          saida.push(divBloco);
        }

      } else {
        // Nó comum
        if (no.nodeType === 1 || (no.nodeType === 3 && no.textContent.trim())) {
          saida.push(iDoc.importNode(no, true));
        }
        i++;
      }
    }
    return saida;
  }

  // ── Botão e input file ────────────────────────────────────────────────────
  const btnImportarWord = document.getElementById('btn-importar-word');
  const wordFileInput   = document.getElementById('rz-word-input');

  btnImportarWord.addEventListener('click', () => wordFileInput.click());

  wordFileInput.addEventListener('change', async () => {
    const file = wordFileInput.files[0];
    if (!file) return;
    wordFileInput.value = '';

    const iDoc = getIframeDoc();
    if (!iDoc) { status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Iframe do editor não encontrado.'; return; }

    status.innerHTML = '<i class="fa-solid fa-hourglass-half"></i> Carregando mammoth.js...';

    if (typeof mammoth === 'undefined') {
      try {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js';
          s.onload  = resolve;
          s.onerror = () => reject(new Error('Falha ao carregar mammoth.js. Verifique sua conexão.'));
          document.head.appendChild(s);
        });
      } catch (e) {
        status.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> ' + escHtml(e.message);
        return;
      }
    }

    status.innerHTML = '<i class="fa-solid fa-hourglass-half"></i> Convertendo .docx...';

    let htmlStr;
    try {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer });
      htmlStr = result.value;
    } catch (e) {
      status.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> Erro ao converter .docx:\n' + escHtml(e.message);
      return;
    }

    status.innerHTML = '<i class="fa-solid fa-hourglass-half"></i> Processando conteúdo...';

    const nos = processarHtmlWord(htmlStr, iDoc);
    if (!nos.length) {
      status.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Nenhum conteúdo encontrado no arquivo.';
      return;
    }

    // Insere no editor
    const iWin = iDoc.defaultView || iDoc.parentWindow;
    const sel  = iWin.getSelection();
    let range;
    if (sel && sel.rangeCount > 0) {
      range = sel.getRangeAt(0);
      range.collapse(false);
    } else {
      range = iDoc.createRange();
      range.selectNodeContents(iDoc.body);
      range.collapse(false);
    }

    backups.push({ tipo: 'importar-word', nos });

    for (let j = nos.length - 1; j >= 0; j--) {
      range.insertNode(nos[j]);
    }
    if (sel) sel.removeAllRanges();

    const qtdBlocos = nos.filter(n => n.getAttribute && n.getAttribute('data-interaction')).length;
    status.innerHTML = '<i class="fa-solid fa-circle-check"></i> Importado! ' + nos.length + ' elemento(s) inserido(s)' +
      (qtdBlocos ? ' (' + qtdBlocos + ' bloco(s) interativo(s))' : '') + '.';
  });

  // ── Desfazer ──────────────────────────────────────────────────────────────
  document.getElementById('btn-desfazer').addEventListener('click', () => {
    let revertidos = 0;

    if (backupsCentralizar.length > 0) {
      const iDocUndo = getIframeDoc();
      while (backupsCentralizar.length > 0) {
        const snap = backupsCentralizar.pop();
        try {
          const doc = iDocUndo || snap.pai.ownerDocument;
          if (snap.pImg && snap.pImgHtmlAnterior) {
            const tmp = doc.createElement('div');
            tmp.innerHTML = snap.pImgHtmlAnterior;
            snap.pImg.replaceWith(tmp.firstChild);
          }
          if (snap.pTitulo && snap.pTituloHtmlAnterior) {
            const tmp = doc.createElement('div');
            tmp.innerHTML = snap.pTituloHtmlAnterior;
            snap.pTitulo.replaceWith(tmp.firstChild);
          }
          if (snap.pFonte && snap.pFonteHtmlAnterior) {
            const tmp = doc.createElement('div');
            tmp.innerHTML = snap.pFonteHtmlAnterior;
            snap.pFonte.replaceWith(tmp.firstChild);
          }
        } catch (e) { console.warn('Desfazer centralizar:', e); }
        revertidos++;
      }
    }

    while (backupsTabelas.length > 0) {
      const { pOriginal, pai, proximo, novosEls } = backupsTabelas.pop();
      try {
        novosEls.forEach(el => { if (el.parentNode) el.parentNode.removeChild(el); });
        pai.insertBefore(pOriginal, proximo);
      } catch (e) { console.warn('Desfazer tabela:', e); }
      revertidos++;
    }

    while (backups.length > 0) {
      const item = backups.pop();
      if (item.tipo === 'refs') {
        try {
          const { range, fragmentoOriginal, novosNos } = item;
          novosNos.forEach(n => { if (n.parentNode) n.parentNode.removeChild(n); });
          range.insertNode(fragmentoOriginal);
        } catch (e) { console.warn('Desfazer refs:', e); }
      } else if (item.tipo === 'sanfona') {
        try {
          const { pai, proximo, paragrafosClones, blocos } = item;
          blocos.forEach(b => { if (b.parentNode) b.parentNode.removeChild(b); });
          paragrafosClones.forEach(clone => pai.insertBefore(clone, proximo));
        } catch (e) { console.warn('Desfazer sanfona:', e); }
      } else if (item.tipo === 'remover-numeracao') {
        try {
          item.alteracoes.forEach(({ noTexto, antes }) => { noTexto.data = antes; });
        } catch (e) { console.warn('Desfazer remoção de numeração:', e); }
      } else if (item.tipo === 'remover-justificado') {
        try {
          item.alteracoesFora.forEach(({ el, styleAntes, alignAntes }) => {
            if (styleAntes === null) el.removeAttribute('style'); else el.setAttribute('style', styleAntes);
            if (alignAntes === null) el.removeAttribute('align'); else el.setAttribute('align', alignAntes);
          });
          item.alteracoesBlocos.forEach(({ jsonDiv, jsonAntes }) => {
            jsonDiv.textContent = jsonAntes;
          });
        } catch (e) { console.warn('Desfazer remoção de justificado:', e); }
      } else if (item.tipo === 'remover-li') {
        try {
          item.alteracoes.forEach(({ pai, proximo, novosNos, ulOriginal }) => {
            novosNos.forEach(no => { if (no.parentNode) no.parentNode.removeChild(no); });
            pai.insertBefore(ulOriginal, proximo);
          });
        } catch (e) { console.warn('Desfazer remover <li>:', e); }
      } else if (item.tipo === 'corrigir-nbsp') {
        try {
          item.alteracoesPagina.forEach(({ noTexto, antes }) => { noTexto.data = antes; });
          item.alteracoesBlocos.forEach(({ jsonDiv, jsonAntes }) => { jsonDiv.textContent = jsonAntes; });
        } catch (e) { console.warn('Desfazer correção de &nbsp;:', e); }
      } else if (item.tipo === 'formatar-links-blocos') {
        try {
          item.alteracoesBlocos.forEach(({ jsonDiv, jsonAntes }) => {
            jsonDiv.textContent = jsonAntes;
          });
        } catch (e) { console.warn('Desfazer formatação de links em blocos:', e); }
      } else if (item.tipo === 'formatar-links-wrap') {
        try {
          item.p.innerHTML = item.htmlAntes;
        } catch (e) { console.warn('Desfazer envolver link em parágrafo:', e); }
      } else {
        const { bloco, pai, proximo, novosFilhos } = item;
        novosFilhos.forEach(el => { if (el.parentNode) el.parentNode.removeChild(el); });
        pai.insertBefore(bloco, proximo);
      }
      revertidos++;
    }
    while (backupsParagraf.length > 0) {
      const { pBranco } = backupsParagraf.pop();
      if (pBranco.parentNode) pBranco.parentNode.removeChild(pBranco);
      revertidos++;
    }
    while (backupsLinks.length > 0) {
      const { el, textoAntes, hrefAntes, targetAntes, relAntes } = backupsLinks.pop();
      el.textContent = textoAntes;
      if (hrefAntes)   el.setAttribute('href', hrefAntes);     else el.removeAttribute('href');
      if (targetAntes) el.setAttribute('target', targetAntes); else el.removeAttribute('target');
      if (relAntes)    el.setAttribute('rel', relAntes);       else el.removeAttribute('rel');
      revertidos++;
    }
    status.innerHTML = revertidos > 0 ? `<i class="fa-solid fa-rotate-left"></i> ${revertidos} alteração(ões) revertida(s).` : '<i class="fa-solid fa-triangle-exclamation"></i> Nada para desfazer.';
  });

  } // fim de montarInterface()

  montarInterface();

  // ── Helpers ───────────────────────────────────────────────────────────────
  function parsearBloco(bloco) {
    try { const div = bloco.querySelector('div'); if (!div) return null; return JSON.parse(div.textContent.trim()); }
    catch (e) { return null; }
  }

  function processarFonte(fonte) {
    let texto = fonte.replace(/^FONTE:\s*/i, '').trim();
    texto = texto.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, (_, label, url) => {
      url = url.trim(); let dom; try { dom = new URL(url).hostname.replace(/^www\./, ''); } catch { dom = label; }
      return `<a href="${url}" target="_blank" rel="noopener">${dom}</a>`;
    });
    texto = texto.replace(/<\s*(https?:\/\/[^>]+)>/g, (_, url) => {
      url = url.trim(); let dom; try { dom = new URL(url).hostname.replace(/^www\./, ''); } catch { dom = url; }
      return `<a href="${url}" target="_blank" rel="noopener">${dom}</a>`;
    });
    texto = texto.replace(/(https?:\/\/[^\s"'<>]+?)([.,;:!?)\]]*(?:\s|$))/g, (_, url, trail) => {
      url = url.trim(); let dom; try { dom = new URL(url).hostname.replace(/^www\./, ''); } catch { dom = url; }
      return `<a href="${url}" target="_blank" rel="noopener">${dom}</a>${trail}`;
    });
    return texto;
  }

})();
