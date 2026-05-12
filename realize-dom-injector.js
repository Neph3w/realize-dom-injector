// ==UserScript==
// @name         Realize – Automações
// @namespace    http://tampermonkey.net/
// @version      18.0
// @description  Formata figuras, parágrafos, links, referências e blocos na plataforma Realize
// @match        *://vitru.realize.pro.br/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const backups         = [];
  const backupsParagraf = [];
  const backupsLinks    = [];
  const backupsTabelas  = []; // histórico para desfazer imagem→tabela

  const SELETOR_BLOCOS = [
    'D-DESTAQUE','D-CAIXA','D-PROGRAMACAO','D-CDIRETA',
    'U-SAIBAMAIS','U-ATENCAO','U-INTERLOCUCAO',
    'I-ZSANFONA','I-ABA','I-LISTA-VERTICAL','T-VIDEO','T-FIGURA'
  ].map(c => `.${c}`).join(',');

  // ── Estilos ───────────────────────────────────────────────────────────────
  const style = document.createElement('style');
  style.textContent = `
    #rz-panel {
      position: fixed; bottom: 160px; right: 24px; z-index: 99999;
      background: #fff; border: 1px solid #ddd; border-radius: 12px;
      box-shadow: 0 4px 24px rgba(0,0,0,0.18); padding: 16px;
      font-family: Arial, sans-serif; font-size: 13px;
      min-width: 260px; max-width: 300px;
    }
    #rz-panel h3 { margin: 0 0 4px; font-size: 14px; color: #333; border-bottom: 1px solid #eee; padding-bottom: 8px; }
    #rz-panel .rz-secao { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #aaa; margin: 10px 0 6px; }
    #rz-panel button { display: block; width: 100%; margin-bottom: 6px; padding: 9px 12px; border: none; border-radius: 6px; cursor: pointer; font-size: 13px; font-weight: 600; transition: opacity 0.2s; text-align: left; }
    #rz-panel button:hover { opacity: 0.82; }
    #btn-contar              { background: #f0f0f0; color: #333; }
    #btn-formatar            { background: #e05469; color: #fff; }
    #btn-espacar-par         { background: #4a7fc1; color: #fff; }
    #btn-espacar-selecao     { background: #3a6fa8; color: #fff; }
    #btn-texto-sanfona       { background: #0891b2; color: #fff; }
    #rz-bloco-tipo { width:100%; box-sizing:border-box; padding:7px 10px; border:1px solid #ddd; border-radius:6px; font-size:12px; color:#333; outline:none; margin-bottom:6px; }
    #rz-bloco-tipo:focus { border-color: #0891b2; }
    #btn-formatar-links      { background: #5a9e6f; color: #fff; }
    #btn-formatar-refs       { background: #8b5cf6; color: #fff; }
    #btn-img-tabela          { background: #f59e0b; color: #fff; }
    #btn-desfazer            { background: #777;    color: #fff; }
    #btn-fechar              { background: none; color: #aaa; font-weight: normal; font-size: 11px; margin-bottom: 0; }
    #rz-api-wrap { margin-bottom: 6px; }
    #rz-api-wrap select, #rz-api-wrap input {
      width: 100%; box-sizing: border-box; padding: 7px 10px;
      border: 1px solid #ddd; border-radius: 6px; font-size: 12px; color: #333; outline: none;
      margin-bottom: 6px;
    }
    #rz-api-wrap input:focus, #rz-api-wrap select:focus { border-color: #8b5cf6; }
    #rz-status { margin-top: 8px; padding: 8px 10px; border-radius: 6px; background: #f7f7f7; color: #555; font-size: 11px; line-height: 1.5; min-height: 36px; white-space: pre-wrap; max-height: 220px; overflow-y: auto; }
  `;
  document.head.appendChild(style);

  // ── Painel ────────────────────────────────────────────────────────────────
  const painel = document.createElement('div');
  painel.id = 'rz-panel';
  painel.innerHTML = `
    <h3>🖼️ Realize – Automações</h3>

    <div class="rz-secao">🤖 Integração IA</div>
    <div id="rz-api-wrap">
      <select id="rz-api-provider">
        <option value="gemini">Gemini (aistudio.google.com) ⚡</option>
        <option value="claude">Claude (console.anthropic.com)</option>
        <option value="chatgpt">ChatGPT (platform.openai.com)</option>
      </select>
      <input id="rz-api-key" type="password" placeholder="Cole sua chave de API aqui" />
    </div>

    <div class="rz-secao">Figuras</div>
    <button id="btn-contar">🔍 Quantos blocos há na página?</button>
    <button id="btn-formatar">✅ Formatar todos os blocos</button>

    <div class="rz-secao">Parágrafos</div>
    <button id="btn-espacar-par">↕️ Espaçar entre parágrafos</button>
    <button id="btn-espacar-selecao">✂️ Espaçar seleção</button>

    <div class="rz-secao">Blocos interativos</div>
    <select id="rz-bloco-tipo">
      <option value="I-ZSANFONA">Sanfona</option>
      <option value="I-LISTA-VERTICAL">Lista Vertical</option>
      <option value="I-ABA">Aba</option>
    </select>
    <button id="btn-texto-sanfona">📋 Texto → Bloco selecionado</button>

    <div class="rz-secao">Links</div>
    <button id="btn-formatar-links">🔗 Formatar links</button>

    <div class="rz-secao">Tabelas (IA)</div>
    <button id="btn-img-tabela">📊 Imagem → Tabela</button>

    <div class="rz-secao">Referências (IA)</div>
    <button id="btn-formatar-refs">📚 Formatar referências selecionadas</button>

    <div class="rz-secao">Geral</div>
    <button id="btn-desfazer">↩️ Desfazer tudo</button>
    <button id="btn-fechar">✕ Fechar painel</button>
    <div id="rz-status">Pronto. Aguarde o editor carregar e use os botões acima.</div>
  `;
  document.body.appendChild(painel);

  const status    = document.getElementById('rz-status');
  const apiInput  = document.getElementById('rz-api-key');
  const apiSelect = document.getElementById('rz-api-provider');

  apiInput.value  = localStorage.getItem('rz_api_key')      || '';
  apiSelect.value = localStorage.getItem('rz_api_provider') || 'gemini';
  apiInput.addEventListener('change',  () => localStorage.setItem('rz_api_key',      apiInput.value.trim()));
  apiSelect.addEventListener('change', () => localStorage.setItem('rz_api_provider', apiSelect.value));

  // ── Botão reabrir ─────────────────────────────────────────────────────────
  const btnReabrir = document.createElement('button');
  btnReabrir.id = 'rz-reabrir';
  btnReabrir.textContent = '⚙️';
  btnReabrir.title = 'Abrir Realize – Automações';
  btnReabrir.style.cssText = `
    position: fixed; bottom: 160px; right: 24px; z-index: 99999;
    width: 44px; height: 44px; border-radius: 50%; border: none;
    background: #8b5cf6; color: #fff; font-size: 20px;
    cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,0.25);
    display: none; align-items: center; justify-content: center;
    transition: opacity 0.2s;
  `;
  btnReabrir.addEventListener('mouseenter', () => btnReabrir.style.opacity = '0.85');
  btnReabrir.addEventListener('mouseleave', () => btnReabrir.style.opacity = '1');
  btnReabrir.addEventListener('click', () => {
    painel.style.display = 'block';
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

  // ── Contar blocos figura ──────────────────────────────────────────────────
  document.getElementById('btn-contar').addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.textContent = '⚠️ Iframe não encontrado.'; return; }
    const blocos = iDoc.querySelectorAll('.T-FIGURA');
    let txt = `✅ ${blocos.length} bloco(s):\n\n`;
    blocos.forEach((b, i) => {
      const dados = parsearBloco(b);
      txt += dados ? `📦 ${i+1}. "${decodeURIComponent(dados.titulo).slice(0,40)}"\n` : `📦 ${i+1}. ⚠️ JSON inválido\n`;
    });
    status.textContent = txt;
  });

  // ── Formatar figuras ──────────────────────────────────────────────────────
  document.getElementById('btn-formatar').addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.textContent = '⚠️ Iframe não encontrado.'; return; }

    const blocos = [...iDoc.querySelectorAll('.T-FIGURA')];
    if (blocos.length === 0) { status.textContent = '⚠️ Nenhum bloco T-FIGURA encontrado.'; return; }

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

    status.textContent = ok > 0
      ? `✅ ${ok} figura(s) formatada(s)!${erros ? `\n⚠️ ${erros} com erro.` : ''}`
      : `⚠️ Nenhuma figura processada.`;
  });

  // ── Espaçar parágrafos (página toda) ─────────────────────────────────────
  document.getElementById('btn-espacar-par').addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.textContent = '⚠️ Iframe não encontrado.'; return; }

    const todosParagrafos = [...iDoc.querySelectorAll('p')];
    let ignoradosBrancos = 0, ignoradosSeguidos = 0, ignoradosTabela = 0, ignoradosBlocos = 0;
    const paragrafos = [];

    todosParagrafos.forEach(p => {
      if (p.closest('table')) { ignoradosTabela++; return; }
      if (p.closest('[data-interaction="true"]')) { ignoradosBlocos++; return; }
      if (p.classList.contains('quote')) { ignoradosBlocos++; return; }
      if (ehParagrafoBranco(p)) { ignoradosBrancos++; return; }

      const proximo  = p.nextElementSibling;
      const anterior = p.previousElementSibling;
      if (proximo) {
        if (ehParagrafoBranco(proximo)) { ignoradosSeguidos++; return; }
        if (ehBlocoInterativo(proximo)) { ignoradosBlocos++;   return; }
      }
      if (anterior && ehBlocoInterativo(anterior)) { ignoradosBlocos++; return; }

      paragrafos.push(p);
    });

    let txt = `📊 Total <p>: ${todosParagrafos.length}\n`;
    txt += `  ✅ Elegíveis: ${paragrafos.length}\n`;
    txt += `  ⬜ Em branco: ${ignoradosBrancos}\n`;
    txt += `  ↕️ Já espaçados: ${ignoradosSeguidos}\n`;
    txt += `  📋 Em tabela: ${ignoradosTabela}\n`;
    txt += `  🧩 Em bloco: ${ignoradosBlocos}\n\n`;

    if (paragrafos.length === 0) { status.textContent = txt + '⚠️ Nenhum parágrafo para espaçar.'; return; }

    const inseridos = [];
    paragrafos.forEach(p => {
      const pBranco = criarEl(iDoc, 'p', '<br>');
      p.parentNode.insertBefore(pBranco, p.nextSibling);
      inseridos.push({ pBranco });
    });

    backupsParagraf.push(...inseridos);
    status.textContent = txt + `✅ Espaçamento adicionado após ${inseridos.length} parágrafo(s).`;
  });

  // ── Espaçar parágrafos (apenas seleção) ───────────────────────────────────
  document.getElementById('btn-espacar-selecao').addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.textContent = '⚠️ Iframe não encontrado.'; return; }

    const iWin      = iDoc.defaultView || iDoc.parentWindow;
    const selection = iWin.getSelection();

    if (!selection || selection.rangeCount === 0 || selection.toString().trim() === '') {
      status.textContent = '⚠️ Selecione o texto no editor antes de clicar.';
      return;
    }

    const range = selection.getRangeAt(0);
    const todosParagrafos = [...iDoc.querySelectorAll('p')];
    const paragrafosNaSel = todosParagrafos.filter(p => range.intersectsNode(p));

    if (paragrafosNaSel.length === 0) {
      status.textContent = '⚠️ Nenhum parágrafo encontrado na seleção.';
      return;
    }

    let ignorados = 0;
    const inseridos = [];

    paragrafosNaSel.forEach(p => {
      if (p.closest('table')) { ignorados++; return; }
      if (p.closest('[data-interaction="true"]')) { ignorados++; return; }
      if (p.classList.contains('quote')) { ignorados++; return; }
      if (ehParagrafoBranco(p)) { ignorados++; return; }

      const proximo  = p.nextElementSibling;
      const anterior = p.previousElementSibling;
      if (proximo) {
        if (ehParagrafoBranco(proximo)) { ignorados++; return; }
        if (ehBlocoInterativo(proximo)) { ignorados++; return; }
      }
      if (anterior && ehBlocoInterativo(anterior)) { ignorados++; return; }

      const pBranco = criarEl(iDoc, 'p', '<br>');
      p.parentNode.insertBefore(pBranco, p.nextSibling);
      inseridos.push({ pBranco });
    });

    backupsParagraf.push(...inseridos);

    if (inseridos.length === 0) {
      status.textContent = `⚠️ Nenhum parágrafo elegível na seleção (${ignorados} ignorado(s)).`;
    } else {
      status.textContent = `✅ Espaçamento adicionado após ${inseridos.length} parágrafo(s) da seleção.${ignorados ? `\n  ↩️ ${ignorados} ignorado(s).` : ''}`;
    }
  });

  // ── Texto → Sanfona ───────────────────────────────────────────────────────
  document.getElementById('btn-texto-sanfona').addEventListener('click', async () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.textContent = '⚠️ Iframe não encontrado.'; return; }

    const iWin      = iDoc.defaultView || iDoc.parentWindow;
    const selection = iWin.getSelection();

    if (!selection || selection.rangeCount === 0 || selection.toString().trim() === '') {
      status.textContent = '⚠️ Selecione os parágrafos no editor antes de clicar.';
      return;
    }

    const range = selection.getRangeAt(0);

    // Coleta os <p> dentro da seleção que não são brancos
    const paragrafos = [...iDoc.querySelectorAll('p')]
      .filter(p => range.intersectsNode(p) && !ehParagrafoBranco(p));

    if (paragrafos.length === 0) {
      status.textContent = '⚠️ Nenhum parágrafo encontrado na seleção.';
      return;
    }

    // Extrai título e conteúdo de cada parágrafo
    // Regra: texto antes do primeiro ":" é o título, o resto é o conteúdo
    // Se não houver ":", usa IA como fallback (se chave estiver configurada)
    const itens = [];
    const semDoisPontos = [];

    paragrafos.forEach((p, idx) => {
      const texto = p.textContent.trim();
      const pos   = texto.indexOf(':');

      if (pos > 0 && pos < 80) {
        // Tem ":" em posição razoável de título
        const titulo   = texto.slice(0, pos).trim();
        const conteudo = texto.slice(pos + 1).trim();
        // Capitaliza primeira letra do conteúdo
        const conteudoCap = conteudo.charAt(0).toUpperCase() + conteudo.slice(1);
        itens.push({ idx, titulo, conteudo: conteudoCap, p });
      } else {
        // Sem ":" claro — marca para fallback com IA
        semDoisPontos.push({ idx, texto, p });
        itens.push({ idx, titulo: null, conteudo: texto, p });
      }
    });

    // Se há parágrafos sem ":" e há chave de API, usa IA para identificar títulos
    if (semDoisPontos.length > 0) {
      const apiKey      = apiInput.value.trim();
      const apiProvider = apiSelect.value;

      if (apiKey) {
        status.textContent = `⏳ Identificando títulos via IA para ${semDoisPontos.length} parágrafo(s) sem ":"...`;

        const textoParaIA = semDoisPontos.map((item, i) =>
          `[${i+1}] ${item.texto}`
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
              globalItem.titulo = titulo;
              // Remove o título do início do conteúdo se estiver lá
              if (globalItem.conteudo.toLowerCase().startsWith(titulo.toLowerCase())) {
                globalItem.conteudo = globalItem.conteudo.slice(titulo.length).replace(/^[\s:]+/, '').trim();
                globalItem.conteudo = globalItem.conteudo.charAt(0).toUpperCase() + globalItem.conteudo.slice(1);
              }
            }
          });
        } catch (e) {
          // IA falhou — usa o texto completo como conteúdo e "Item N" como título
          semDoisPontos.forEach((item, i) => {
            const globalItem = itens.find(it => it.idx === item.idx);
            if (globalItem && !globalItem.titulo) {
              globalItem.titulo = `Item ${i + 1}`;
            }
          });
          status.textContent += `\n⚠️ IA não respondeu — títulos genéricos usados.`;
        }
      } else {
        // Sem chave de API — usa "Item N" como título
        semDoisPontos.forEach((item, i) => {
          const globalItem = itens.find(it => it.idx === item.idx);
          if (globalItem && !globalItem.titulo) globalItem.titulo = `Item ${i + 1}`;
        });
      }
    }

    // Gera os blocos do tipo selecionado
    const tipoBloco = document.getElementById('rz-bloco-tipo')?.value || 'I-ZSANFONA';
    const labelBloco = { 'I-ZSANFONA': 'Sanfona', 'I-LISTA-VERTICAL': 'Lista Vertical', 'I-ABA': 'Aba' }[tipoBloco] || 'Sanfona';

    status.textContent = `⏳ Gerando ${itens.length} bloco(s) ${labelBloco}...`;

    const blocosSanfona = itens.map(({ titulo, conteudo }) => {
      const tituloEnc   = encodeURIComponent(titulo);
      const conteudoEnc = encodeURI(`<p>${conteudo}</p>`);
      const json        = `{"titulo":"${tituloEnc}","conteudo":"${conteudoEnc}"}`;

      const div        = iDoc.createElement('div');
      div.className    = tipoBloco;
      div.setAttribute('data-interaction', 'true');
      div.innerHTML    = `<div>${json}</div>\n${labelBloco}`;
      return div;
    });

    // Guarda para desfazer
    const fragmentoOriginal = range.cloneContents();
    backups.push({
      tipo:    'sanfona',
      range,
      fragmentoOriginal,
      blocos:  blocosSanfona,
    });

    // Substitui a seleção pelos blocos
    range.deleteContents();
    // Insere em ordem reversa usando insertNode (insere sempre no início do range)
    for (let i = blocosSanfona.length - 1; i >= 0; i--) {
      range.insertNode(blocosSanfona[i]);
    }

    selection.removeAllRanges();
    status.textContent = `✅ ${itens.length} bloco(s) ${labelBloco} gerado(s)!${semDoisPontos.length > 0 ? `\n  (${semDoisPontos.length} título(s) identificado(s) via IA ou gerados automaticamente)` : ''}`;
  });

  // ── Formatar links ────────────────────────────────────────────────────────
  document.getElementById('btn-formatar-links').addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.textContent = '⚠️ Iframe não encontrado.'; return; }

    const links = [...iDoc.querySelectorAll('a[href]')].filter(a => {
      const texto = a.textContent.trim();
      const href  = a.getAttribute('href').trim();
      return texto === href || (texto.startsWith('http') && href.startsWith('http'));
    });

    if (links.length === 0) { status.textContent = '⚠️ Nenhum link para formatar.'; return; }

    let ok = 0;
    links.forEach(a => {
      const href = a.getAttribute('href').trim();
      let dominio;
      try { dominio = new URL(href).hostname.replace(/^www\./, ''); }
      catch (e) { dominio = href; }

      backupsLinks.push({
        el: a, textoAntes: a.textContent,
        targetAntes: a.getAttribute('target') || null,
        relAntes:    a.getAttribute('rel')    || null,
      });

      a.textContent = dominio;
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
      ok++;
    });

    status.textContent = `✅ ${ok} link(s) formatado(s).`;
  });

  // ══════════════════════════════════════════════════════════════════════════
  // ── IMAGEM → TABELA (IA com visão) ────────────────────────────────────════
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * Converte uma imagem em base64 data URI usando canvas.
   * Aceita o elemento <img> do DOM diretamente (evita CORS do fetch).
   * Se o elemento já estiver carregado, desenha direto no canvas.
   * Se falhar (tainted canvas), recarrega a imagem com crossOrigin.
   */
  async function imagemParaBase64(imgEl) {
    // Tenta desenhar diretamente o <img> já carregado no DOM
    function desenharNoCanvas(img) {
      const canvas = document.createElement('canvas');
      canvas.width  = img.naturalWidth  || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL('image/png');
    }

    // Estratégia 1: desenhar direto (funciona se same-origin ou CORS permitido)
    try {
      const resultado = desenharNoCanvas(imgEl);
      if (resultado && resultado.length > 100) return resultado;
    } catch (_) { /* tainted canvas — tenta fallback */ }

    // Estratégia 2: recarregar a imagem com crossOrigin="anonymous"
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
      // Adiciona timestamp para evitar cache sem CORS header
      const sep = url.includes('?') ? '&' : '?';
      img.src = url + sep + '_t=' + Date.now();
    });
  }

  /**
   * Chama a API com suporte a imagem (visão/multimodal).
   * Envia a imagem como base64 junto com o prompt de texto.
   */
  async function chamarAPIComImagem(apiKey, apiProvider, prompt, imagemBase64, timeoutMs = 120000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    // Separa o mime type e os dados base64
    const [prefixo, dados] = imagemBase64.split(',');
    const mimeType = prefixo.match(/:(.*?);/)?.[1] || 'image/png';

    try {
      if (apiProvider === 'gemini') {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            signal: controller.signal,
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
          }
        );
        clearTimeout(timer);
        if (resp.status === 429) throw { tipo: 'rate_limit', espera: 20 };
        if (!resp.ok) { const err = await resp.json().catch(() => ({})); throw new Error(err?.error?.message || `Erro HTTP ${resp.status}`); }
        const data = await resp.json();
        return data?.candidates?.[0]?.content?.parts?.map(p => p.text).join('').trim() || '';

      } else if (apiProvider === 'claude') {
        const resp = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          signal: controller.signal,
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
                {
                  type: 'image',
                  source: { type: 'base64', media_type: mimeType, data: dados },
                },
                { type: 'text', text: prompt },
              ],
            }],
          }),
        });
        clearTimeout(timer);
        if (resp.status === 429) { const r = parseInt(resp.headers.get('Retry-After') || '30', 10); throw { tipo: 'rate_limit', espera: r + 2 }; }
        if (!resp.ok) { const err = await resp.json().catch(() => ({})); throw new Error(err?.error?.message || `Erro HTTP ${resp.status}`); }
        const data = await resp.json();
        return data?.content?.[0]?.text?.trim() || '';

      } else {
        // ChatGPT (OpenAI) — usa URL da imagem diretamente (não base64)
        const resp = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          signal: controller.signal,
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
        });
        clearTimeout(timer);
        if (resp.status === 429) { const r = parseInt(resp.headers.get('Retry-After') || '15', 10); throw { tipo: 'rate_limit', espera: r + 2 }; }
        if (!resp.ok) { const err = await resp.json().catch(() => ({})); throw new Error(err?.error?.message || `Erro HTTP ${resp.status}`); }
        const data = await resp.json();
        return data?.choices?.[0]?.message?.content?.trim() || '';
      }
    } catch (e) {
      clearTimeout(timer);
      if (e.name === 'AbortError') throw new Error('⏱️ Timeout — tente novamente.');
      throw e;
    }
  }

  // ── Botão: Imagem → Tabela ────────────────────────────────────────────────
  document.getElementById('btn-img-tabela').addEventListener('click', async () => {
    const apiKey      = apiInput.value.trim();
    const apiProvider = apiSelect.value;

    if (!apiKey) {
      status.textContent = '⚠️ Cole sua chave de API no campo acima antes de continuar.';
      return;
    }

    const iDoc = getIframeDoc();
    if (!iDoc) { status.textContent = '⚠️ Iframe do editor não encontrado.'; return; }

    // Encontra a imagem selecionada — tenta 3 estratégias:
    // 1. Imagem dentro da seleção atual
    // 2. Imagem clicada (cursor dentro de <p> com <img>)
    const iWin      = iDoc.defaultView || iDoc.parentWindow;
    const selection = iWin.getSelection();
    let pImagem = null;
    let imgEl   = null;

    // Estratégia 1: seleção contém <p> com <img>
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const container = range.startContainer.nodeType === 1
        ? range.startContainer
        : range.startContainer.parentElement;

      // Verifica se o container é ou está dentro de um <p> com <img>
      const pCandidate = container.closest ? container.closest('p') : null;
      if (pCandidate) {
        const img = pCandidate.querySelector('img[src]');
        if (img) { pImagem = pCandidate; imgEl = img; }
      }

      // Se não achou, procura <p> com <img> que intersecta a seleção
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

    if (!pImagem || !imgEl) {
      status.textContent = '⚠️ Selecione ou clique em um parágrafo que contenha uma imagem de tabela.';
      return;
    }

    const imgSrc = imgEl.getAttribute('src') || imgEl.src;
    if (!imgSrc) {
      status.textContent = '⚠️ A imagem selecionada não possui URL (src).';
      return;
    }

    status.textContent = '⏳ Processando imagem para base64 (via canvas)...';

    let imagemBase64;
    try {
      imagemBase64 = await imagemParaBase64(imgEl);
    } catch (e) {
      status.textContent = `❌ Erro ao baixar a imagem:\n${e.message}`;
      return;
    }

    status.textContent = '⏳ Enviando imagem para a IA analisar a tabela...';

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
    try {
      htmlTabela = await chamarAPIComImagem(apiKey, apiProvider, prompt, imagemBase64);
    } catch (e) {
      if (e && e.tipo === 'rate_limit') {
        status.textContent = `⏳ Rate limit — aguardando ${e.espera}s...`;
        await sleep(e.espera * 1000);
        try {
          htmlTabela = await chamarAPIComImagem(apiKey, apiProvider, prompt, imagemBase64);
        } catch (e2) {
          status.textContent = `❌ Erro na API: ${e2.message || 'Verifique sua chave.'}`;
          return;
        }
      } else {
        status.textContent = `❌ Erro na API: ${e.message || 'Verifique sua chave.'}`;
        return;
      }
    }

    // Limpa possíveis wrappers de markdown
    htmlTabela = htmlTabela
      .replace(/^```html?\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();

    // Valida que contém <table>
    if (!/<table[\s>]/i.test(htmlTabela)) {
      status.textContent = '❌ A IA não retornou uma tabela válida.\nResposta: ' + htmlTabela.substring(0, 200);
      return;
    }

    // Extrai apenas a tabela (remove qualquer texto antes/depois)
    const matchTabela = htmlTabela.match(/<table[\s\S]*<\/table>/i);
    if (!matchTabela) {
      status.textContent = '❌ Não foi possível extrair a tabela da resposta da IA.';
      return;
    }
    htmlTabela = matchTabela[0];

    // Cria os elementos no iDoc
    const pAntes  = iDoc.createElement('p');
    pAntes.innerHTML = '&nbsp;';

    const wrapper = iDoc.createElement('div');
    wrapper.innerHTML = htmlTabela;
    const tabelaEl = wrapper.querySelector('table');

    const pDepois = iDoc.createElement('p');
    pDepois.innerHTML = '&nbsp;';

    if (!tabelaEl) {
      status.textContent = '❌ Erro ao criar elemento de tabela no editor.';
      return;
    }

    // Salva para desfazer
    const pai     = pImagem.parentNode;
    const proximo = pImagem.nextSibling;
    backupsTabelas.push({
      pOriginal: pImagem,
      pai,
      proximo,
      novosEls: [pAntes, tabelaEl, pDepois],
    });

    // Substitui a imagem pela tabela
    pai.insertBefore(pAntes, pImagem);
    pai.insertBefore(tabelaEl, pImagem);
    pai.insertBefore(pDepois, pImagem);
    pai.removeChild(pImagem);

    status.textContent = `✅ Tabela gerada com sucesso! (${tabelaEl.querySelectorAll('tr').length} linhas)`;
  });

  // ── Chama a API conforme o provider ───────────────────────────────────────
  async function chamarAPI(apiKey, apiProvider, prompt, timeoutMs = 120000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      if (apiProvider === 'gemini') {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            signal: controller.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.1, maxOutputTokens: 65536, thinkingConfig: { thinkingBudget: 0 } },
            }),
          }
        );
        clearTimeout(timer);
        if (resp.status === 429) throw { tipo: 'rate_limit', espera: 20 };
        if (!resp.ok) { const err = await resp.json().catch(() => ({})); throw new Error(err?.error?.message || `Erro HTTP ${resp.status}`); }
        const data = await resp.json();
        return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';

      } else if (apiProvider === 'claude') {
        const resp = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST', signal: controller.signal,
          headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-calls': 'true' },
          body: JSON.stringify({ model: 'claude-sonnet-4-5', max_tokens: 16000, messages: [{ role: 'user', content: prompt }] }),
        });
        clearTimeout(timer);
        if (resp.status === 429) { const r = parseInt(resp.headers.get('Retry-After') || '30', 10); throw { tipo: 'rate_limit', espera: r + 2 }; }
        if (!resp.ok) { const err = await resp.json().catch(() => ({})); throw new Error(err?.error?.message || `Erro HTTP ${resp.status}`); }
        const data = await resp.json();
        return data?.content?.[0]?.text?.trim() || '';

      } else {
        const resp = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST', signal: controller.signal,
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
          body: JSON.stringify({ model: 'gpt-4o-mini', messages: [{ role: 'user', content: prompt }], temperature: 0.1, max_tokens: 16000 }),
        });
        clearTimeout(timer);
        if (resp.status === 429) { const r = parseInt(resp.headers.get('Retry-After') || '15', 10); throw { tipo: 'rate_limit', espera: r + 2 }; }
        if (!resp.ok) { const err = await resp.json().catch(() => ({})); throw new Error(err?.error?.message || `Erro HTTP ${resp.status}`); }
        const data = await resp.json();
        return data?.choices?.[0]?.message?.content?.trim() || '';
      }
    } catch (e) {
      clearTimeout(timer);
      if (e.name === 'AbortError') throw new Error('⏱️ Timeout — tente novamente.');
      throw e;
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

  // ── Formatar referências ──────────────────────────────────────────────────
  document.getElementById('btn-formatar-refs').addEventListener('click', async () => {
    const apiKey      = apiInput.value.trim();
    const apiProvider = apiSelect.value;

    if (!apiKey) { status.textContent = '⚠️ Cole sua chave de API no campo acima antes de continuar.'; return; }

    const iDoc = getIframeDoc();
    if (!iDoc) { status.textContent = '⚠️ Iframe não encontrado.'; return; }

    const iWin      = iDoc.defaultView || iDoc.parentWindow;
    const selection = iWin.getSelection();

    if (!selection || selection.rangeCount === 0 || selection.toString().trim() === '') {
      status.textContent = '⚠️ Selecione o texto das referências no editor antes de clicar.';
      return;
    }

    const textoSelecionado = selection.toString().trim();
    const range            = selection.getRangeAt(0);

    const todasRefs = textoSelecionado.split(/\n{2,}/).map(r => r.trim()).filter(r => r.length > 0);
    if (todasRefs.length === 0) { status.textContent = '⚠️ Nenhuma referência encontrada no texto selecionado.'; return; }

    const LOTE         = (apiProvider === 'gemini' || apiProvider === 'claude') ? 999 : 10;
    const MAX_PARALELO = apiProvider === 'chatgpt' ? 3 : 1;
    const lotes = [];
    for (let i = 0; i < todasRefs.length; i += LOTE) lotes.push(todasRefs.slice(i, i + LOTE));

    status.textContent = `⏳ Processando ${todasRefs.length} referências${lotes.length > 1 ? ` em ${lotes.length} lote(s)` : ''}...`;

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
            if (lotes.length > 1) status.textContent = `⏳ ${concluidos}/${lotes.length} lotes concluídos...`;
          });
      });

      try { await Promise.all(promessas); }
      catch (e) { console.error('[Realize Refs]', e); status.textContent = `❌ Erro: ${e.message || 'Verifique sua chave de API.'}`; return; }

      if (i + MAX_PARALELO < lotes.length) await sleep(1000);
    }

    if (resultados.some(r => !r)) { status.textContent = '❌ Alguns lotes retornaram resposta vazia.'; return; }

    const htmlFinal = resultados.map(h => h.replace(/^```html?\s*/i, '').replace(/```\s*$/i, '').trim()).join('\n');

    try {
      const wrapper = iDoc.createElement('div');
      wrapper.innerHTML = htmlFinal;

      const fragmentoOriginal = range.cloneContents();
      backups.push({ tipo: 'refs', range, fragmentoOriginal, novosNos: [...wrapper.childNodes].map(n => n.cloneNode(true)) });

      range.deleteContents();
      while (wrapper.firstChild) range.insertNode(wrapper.lastChild);

      selection.removeAllRanges();
      status.textContent = `✅ ${todasRefs.length} referência(s) formatada(s)!`;
    } catch (e) { console.error('[Realize Refs]', e); status.textContent = `❌ Erro inesperado:\n${e.message}`; }
  });

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ── Desfazer ──────────────────────────────────────────────────────────────
  document.getElementById('btn-desfazer').addEventListener('click', () => {
    let revertidos = 0;

    // Desfaz imagem→tabela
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
          const { range, fragmentoOriginal, blocos } = item;
          blocos.forEach(b => { if (b.parentNode) b.parentNode.removeChild(b); });
          range.insertNode(fragmentoOriginal);
        } catch (e) { console.warn('Desfazer sanfona:', e); }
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
      const { el, textoAntes, targetAntes, relAntes } = backupsLinks.pop();
      el.textContent = textoAntes;
      if (targetAntes) el.setAttribute('target', targetAntes); else el.removeAttribute('target');
      if (relAntes)    el.setAttribute('rel', relAntes);       else el.removeAttribute('rel');
      revertidos++;
    }
    status.textContent = revertidos > 0 ? `↩️ ${revertidos} alteração(ões) revertida(s).` : '⚠️ Nada para desfazer.';
  });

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