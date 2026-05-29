// ==UserScript==
// @name         Realize – Automações
// @namespace    http://tampermonkey.net/
// @version      21.3
// @description  Formata figuras, parágrafos, links, referências e blocos na plataforma Realize
// @match        *://vitru.realize.pro.br/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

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
    #btn-centralizar-imgs    { background: #e07c34; color: #fff; }
    #btn-espacar-par         { background: #4a7fc1; color: #fff; }
    #btn-espacar-selecao     { background: #3a6fa8; color: #fff; }
    #btn-texto-sanfona       { background: #0891b2; color: #fff; }
    #rz-bloco-tipo { width:100%; box-sizing:border-box; padding:7px 10px; border:1px solid #ddd; border-radius:6px; font-size:12px; color:#333; outline:none; margin-bottom:6px; }
    #rz-bloco-tipo:focus { border-color: #0891b2; }
    #btn-formatar-lista      { background: #0f766e; color: #fff; }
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


    #rz-questoes-wrap { display: none; margin-bottom: 6px; }
    #rz-questoes-wrap textarea {
      width: 100%; box-sizing: border-box; height: 180px; padding: 7px 10px;
      border: 1px solid #ddd; border-radius: 6px; font-size: 11px; color: #333;
      outline: none; resize: vertical; font-family: Arial, sans-serif; line-height: 1.4;
      margin-bottom: 6px;
    }
    #rz-questoes-wrap textarea:focus { border-color: #7c3aed; }
    #rz-questoes-wrap .rz-q-hint {
      font-size: 10px; color: #888; margin-bottom: 6px; line-height: 1.4;
    }
    #btn-gerar-questoes     { background: #7c3aed; color: #fff; }
    #btn-gerar-questoes-ok  { background: #16a34a; color: #fff; }
    #btn-gerar-questoes-cancelar { background: #aaa; color: #fff; }

    #btn-importar-word       { background: #1d4ed8; color: #fff; }
    #rz-word-input           { display: none; }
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
    <button id="btn-centralizar-imgs">🖼️ Centralizar imagens</button>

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
    <button id="btn-formatar-lista">🔀 Formatar listas</button>


        <div class="rz-secao">Links</div>
    <button id="btn-formatar-links">🔗 Formatar links</button>

    <div class="rz-secao">Tabelas (IA)</div>
    <button id="btn-img-tabela">📊 Imagem → Tabela</button>

    <div class="rz-secao">Referências (IA)</div>
    <button id="btn-formatar-refs">📚 Formatar referências selecionadas</button>

    <div class="rz-secao">Importar Word</div>
    <button id="btn-importar-word">📄 Importar .docx</button>
    <input id="rz-word-input" type="file" accept=".docx" />

    <div class="rz-secao">Questões</div>
    <button id="btn-gerar-questoes">❓ Gerar questões</button>
    <div id="rz-questoes-wrap">
      <div class="rz-q-hint">Cole as questões abaixo.<br>Marque a correta com <strong>( x )</strong> ou <strong>Ctrl+B</strong> na alternativa.</div>
      <textarea id="rz-questoes-texto" placeholder="1 Enunciado da questão...&#10;a) (   ) Alternativa A&#10;b) ( x ) Alternativa correta&#10;c) (   ) Alternativa C&#10;d) (   ) Alternativa D"></textarea>
      <button id="btn-gerar-questoes-ok">✅ Gerar blocos</button>
      <button id="btn-gerar-questoes-cancelar">✕ Cancelar</button>
    </div>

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

  // ── Helper: capitaliza a primeira letra de uma string ─────────────────────
  function capitalizar(str) {
    if (!str) return str;
    return str.charAt(0).toUpperCase() + str.slice(1);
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

  // ══════════════════════════════════════════════════════════════════════════
  // ── CENTRALIZAR IMAGENS (baseado em seleção) ──────────────────────────════
  // ══════════════════════════════════════════════════════════════════════════
  document.getElementById('btn-centralizar-imgs').addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.textContent = '⚠️ Iframe não encontrado.'; return; }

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
        status.textContent = '⚠️ Nenhum parágrafo encontrado na seleção.';
        return;
      }

      const comImg = naSelecao.filter(el => el.querySelector('img[src]'));
      const semImg = naSelecao.filter(el => !el.querySelector('img[src]'));

      if (comImg.length === 0) {
        status.textContent = '⚠️ Nenhuma imagem na seleção.\nSelecione o bloco completo: título + imagem + fonte.';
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
      status.textContent = `✅ ${ok} imagem(ns) centralizada(s)!`;
      return;
    }

    const todasImagens = [...iDoc.querySelectorAll('img[src]')].filter(img =>
      !img.closest('.T-FIGURA') && !img.closest('[data-interaction="true"]')
    );

    if (todasImagens.length === 0) {
      status.textContent = '⚠️ Nenhuma imagem encontrada.\nDica: selecione o bloco (título + imagem + fonte) antes de clicar.';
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

    status.textContent = ok > 0
      ? `✅ ${ok} imagem(ns) centralizada(s)!`
      : '⚠️ Nenhuma imagem processada.\nDica: selecione o bloco (título + imagem + fonte) antes de clicar.';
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

  // ── Texto → Sanfona / Bloco interativo ────────────────────────────────────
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

    const paragrafos = [...iDoc.querySelectorAll('p')]
      .filter(p => range.intersectsNode(p) && !ehParagrafoBranco(p));

    if (paragrafos.length === 0) {
      status.textContent = '⚠️ Nenhum parágrafo encontrado na seleção.';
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
      const apiKey      = apiInput.value.trim();
      const apiProvider = apiSelect.value;

      if (apiKey) {
        status.textContent = `⏳ Identificando títulos via IA para ${semDoisPontos.length} parágrafo(s) sem separador...`;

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
          status.textContent += `\n⚠️ IA não respondeu — títulos genéricos usados.`;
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

    status.textContent = `⏳ Gerando ${itens.length} bloco(s) ${labelBloco}...`;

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

    const fragmentoOriginal = range.cloneContents();
    backups.push({
      tipo:    'sanfona',
      range,
      fragmentoOriginal,
      blocos:  blocosSanfona,
    });

    range.deleteContents();
    for (let i = blocosSanfona.length - 1; i >= 0; i--) {
      range.insertNode(blocosSanfona[i]);
    }

    selection.removeAllRanges();
    status.textContent = `✅ ${itens.length} bloco(s) ${labelBloco} gerado(s)!${semDoisPontos.length > 0 ? `\n  (${semDoisPontos.length} título(s) identificado(s) via IA ou gerados automaticamente)` : ''}`;
  });


  // ── Formatar listas (une título + parágrafo em "Título: conteúdo") ─────────
  document.getElementById('btn-formatar-lista').addEventListener('click', () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.textContent = '⚠️ Iframe não encontrado.'; return; }

    const iWin      = iDoc.defaultView || iDoc.parentWindow;
    const selection = iWin.getSelection();

    if (!selection || selection.rangeCount === 0 || selection.toString().trim() === '') {
      status.textContent = '⚠️ Selecione o conteúdo no editor antes de clicar.';
      return;
    }

    const range = selection.getRangeAt(0);

    // Texto limpo de um elemento (sem &nbsp;)
    function txt(el) {
      return (el.textContent || '').replace(/\u00A0/g, ' ').trim();
    }

    // Extrai o texto de um <ul> com um único <li> (título em lista)
    function txtUlSimples(el) {
      if (el.tagName !== 'UL') return null;
      const lis = el.querySelectorAll('li');
      if (lis.length !== 1) return null;
      const t = txt(lis[0]);
      return t || null;
    }

    // Diz se um elemento é candidato a título:
    //   - <ul> com exatamente 1 <li> (texto curto, sem ser claramente um parágrafo longo)
    //   - <p> cujo texto é curto (≤ 80 chars) OU que contém <strong>/<b> cobrindo todo o texto
    function ehTitulo(el) {
      if (el.tagName === 'UL') {
        const t = txtUlSimples(el);
        return t !== null && t.length <= 120;
      }
      if (el.tagName === 'P') {
        const t = txt(el);
        if (!t) return false;
        // Parágrafo curto (≤ 80 chars) sem "." no meio → provavelmente título
        if (t.length <= 80 && !t.slice(0, -1).includes('.')) return true;
        // Ou o texto inteiro está dentro de um <strong>/<b>
        const strong = el.querySelector('strong, b');
        if (strong) {
          const ts = (strong.textContent || '').replace(/\u00A0/g, ' ').trim();
          const resto = t.replace(ts, '').replace(/[\s:]/g, '');
          if (resto === '') return true;
        }
      }
      return false;
    }

    // Diz se um elemento é conteúdo (parágrafo com texto real)
    function ehConteudo(el) {
      return el.tagName === 'P' && txt(el).length > 0;
    }

    // Coleta todos os p e ul na seleção (em ordem de documento)
    const todosEls = [...iDoc.querySelectorAll('p, ul')]
      .filter(el => {
        if (!range.intersectsNode(el)) return false;
        if (el.closest('[data-interaction="true"]')) return false;
        if (el.closest('table')) return false;
        // Exclui <p> filho de <li> quando o <ul> pai também está na seleção
        if (el.tagName === 'P' && el.closest('ul') && range.intersectsNode(el.closest('ul'))) return false;
        return txt(el).length > 0;
      });

    if (todosEls.length === 0) {
      status.textContent = '⚠️ Nenhum elemento encontrado na seleção.';
      return;
    }

    // Percorre a lista procurando pares título → conteúdo
    const pares   = []; // { tituloEl, conteudoEl, tituloTxt, conteudoTxt }
    const isolados = []; // elementos que não formaram par

    let i = 0;
    while (i < todosEls.length) {
      const el    = todosEls[i];
      const prox  = todosEls[i + 1] || null;

      if (ehTitulo(el) && prox && ehConteudo(prox)) {
        const tituloTxt  = (el.tagName === 'UL' ? txtUlSimples(el) : txt(el)).replace(/:$/, '').trim();
        const conteudoTxt = txt(prox);
        pares.push({ tituloEl: el, conteudoEl: prox, tituloTxt, conteudoTxt });
        i += 2;
      } else {
        isolados.push(el);
        i++;
      }
    }

    if (pares.length === 0) {
      status.textContent = `⚠️ Nenhum par título+conteúdo encontrado na seleção.\n(${todosEls.length} elemento(s) analisado(s))`;
      return;
    }

    // Para cada par: cria um <p> unificado e remove os dois originais
    const alteracoes = [];
    pares.forEach(({ tituloEl, conteudoEl, tituloTxt, conteudoTxt }) => {
      const pNovo = iDoc.createElement('p');
      pNovo.innerHTML = `<strong>${tituloTxt}:</strong> ${conteudoTxt}`;

      const pai = tituloEl.parentNode;
      pai.insertBefore(pNovo, tituloEl);
      pai.removeChild(tituloEl);
      if (conteudoEl.parentNode) conteudoEl.parentNode.removeChild(conteudoEl);

      alteracoes.push({ pNovo, tituloEl, conteudoEl, pai });
    });

    // Registra para desfazer
    backups.push({ tipo: 'formatar-lista', alteracoes });

    selection.removeAllRanges();
    const aviso = isolados.length > 0 ? `\n  (${isolados.length} elemento(s) sem par ignorado(s))` : '';
    status.textContent = `✅ ${pares.length} par(es) formatado(s)!${aviso}`;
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

  async function chamarAPIComImagem(apiKey, apiProvider, prompt, imagemBase64, timeoutMs = 120000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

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
        if (!resp.ok) {
          const errBody = await resp.json().catch(() => ({}));
          const errMsg = errBody?.error?.message || errBody?.error?.status || resp.statusText || 'Erro desconhecido';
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
        if (!resp.ok) {
          const errBody = await resp.json().catch(() => ({}));
          const errMsg = errBody?.error?.message || errBody?.error?.code || resp.statusText || 'Erro desconhecido';
          if (resp.status === 429) {
            const r = Math.max(15, parseInt(resp.headers.get('Retry-After') || '30', 10));
            throw { tipo: 'rate_limit', espera: r };
          }
          throw new Error(`[HTTP ${resp.status}] ${errMsg}`);
        }
        const data = await resp.json();
        return data?.choices?.[0]?.message?.content?.trim() || '';
      }
    } catch (e) {
      clearTimeout(timer);
      if (e.name === 'AbortError') throw new Error('⏱️ Timeout — a imagem pode ser grande demais. Tente comprimir antes.');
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

    const tamanhoKB = Math.round((imagemBase64.length * 3 / 4) / 1024);
    const tamanhoMB = (tamanhoKB / 1024).toFixed(2);
    status.textContent = `🔍 Imagem: ${imgEl.naturalWidth || imgEl.width}×${imgEl.naturalHeight || imgEl.height}px — ${tamanhoKB > 1024 ? tamanhoMB + ' MB' : tamanhoKB + ' KB'}`;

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
        status.textContent += `\n🗜️ Comprimida → ${canvas.width}×${canvas.height}px — ${novoKB > 1024 ? (novoKB/1024).toFixed(2) + ' MB' : novoKB + ' KB'}`;
      } catch (eComp) {
        status.textContent += '\n⚠️ Não foi possível comprimir — enviando original.';
      }
    }

    await sleep(400);

    status.textContent += '\n⏳ Enviando para a IA...';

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
          status.textContent = `⏳ Rate limit (tentativa ${tentativa}) — aguardando ${espera}s...`;
          await sleep(espera * 1000);
        } else {
          const msg = e instanceof Error ? e.message : (e.message || JSON.stringify(e));
          status.textContent = `❌ Erro na API: ${msg || 'Erro desconhecido'}`;
          return;
        }
      }
    }

    htmlTabela = htmlTabela
      .replace(/^```html?\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();

    if (!/<table[\s>]/i.test(htmlTabela)) {
      status.textContent = '❌ A IA não retornou uma tabela válida.\nResposta: ' + htmlTabela.substring(0, 200);
      return;
    }

    const matchTabela = htmlTabela.match(/<table[\s\S]*<\/table>/i);
    if (!matchTabela) {
      status.textContent = '❌ Não foi possível extrair a tabela da resposta da IA.';
      return;
    }
    htmlTabela = matchTabela[0];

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

    const pai     = pImagem.parentNode;
    const proximo = pImagem.nextSibling;
    backupsTabelas.push({
      pOriginal: pImagem,
      pai,
      proximo,
      novosEls: [pAntes, tabelaEl, pDepois],
    });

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

  // ── Parser de questões ───────────────────────────────────────────────────
  /**
   * Recebe o texto bruto colado e retorna array de questões:
   * [{ enunciado, conteudo, alternativas: [{letra, texto, correta}] }]
   *
   * Regras:
   *  - Questão começa com linha que inicia com dígito + espaço (ex: "1 ", "2 ")
   *  - Alternativas: linha que começa com "a)" / "b)" / "c)" / "d)" (com ou sem espaço)
   *  - Conteúdo (I-, II-, III-, "(   )"): entre o enunciado e as alternativas
   *  - Correta: alternativa com "( x )" / "( X )" OU envolta em **...**
   */
  function parsearQuestoes(textoRaw) {
    // Normaliza quebras de linha
    const linhas = textoRaw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');

    // Divide em blocos de questão (começa com dígito + espaço ou dígito + ponto)
    const blocos = [];
    let atual = [];
    for (const linha of linhas) {
      if (/^\d+[\s\.\)]/.test(linha.trim()) && atual.length > 0) {
        blocos.push(atual);
        atual = [linha];
      } else {
        atual.push(linha);
      }
    }
    if (atual.length > 0) blocos.push(atual);

    return blocos.map(bloco => parsearBloco(bloco)).filter(Boolean);
  }

  function parsearBloco(linhas) {
    // Remove linhas vazias do início e fim
    while (linhas.length && !linhas[0].trim()) linhas.shift();
    while (linhas.length && !linhas[linhas.length - 1].trim()) linhas.pop();
    if (!linhas.length) return null;

    // Regex de alternativa: começa com a) b) c) d) (com variações de espaço/parêntese)
    // Remove ** do início antes de testar (negrito pode vir antes da letra)
    const reAlt = /^([a-d])\s*[\)\.\-]\s*/i;
    function linhaEhAlt(l) { return reAlt.test(l.trim().replace(/^\*\*/, '')); }

    // Separa linhas em: enunciado-bloco, conteudo-bloco, alternativas-bloco
    const altIdx = linhas.findIndex(l => linhaEhAlt(l));
    const linhasAntesAlt = altIdx >= 0 ? linhas.slice(0, altIdx) : linhas;
    const linhasAlt      = altIdx >= 0 ? linhas.slice(altIdx)    : [];

    // Dentro das linhas antes das alternativas:
    // - enunciado = tudo até a primeira linha de conteúdo (I-, II-, "(  )")
    const reConteudo = /^(I{1,3}V?|IV|VI{0,3})[–\-\s]|^\(\s/;
    const contIdx = linhasAntesAlt.findIndex(l => reConteudo.test(l.trim()));

    let enunciadoLinhas, conteudoLinhas;
    if (contIdx >= 0) {
      enunciadoLinhas = linhasAntesAlt.slice(0, contIdx);
      conteudoLinhas  = linhasAntesAlt.slice(contIdx);
    } else {
      enunciadoLinhas = linhasAntesAlt;
      conteudoLinhas  = [];
    }

    // Monta enunciado: remove número inicial, junta linhas
    let enunciado = enunciadoLinhas.map(l => l.trim()).filter(l => l).join(' ');
    // Remove "1 ", "2 " do início
    enunciado = enunciado.replace(/^\d+[\s\.\)]+/, '').trim();
    // Remove marcações **bold** do enunciado (não se aplica aqui)
    enunciado = enunciado.replace(/\*\*([^*]+)\*\*/g, '$1');

    // Monta conteúdo: junta linhas como HTML
    const conteudoHtml = conteudoLinhas
      .map(l => l.trim())
      .filter(l => l)
      .map(l => {
        // Remove marcações ** do conteúdo também
        l = l.replace(/\*\*([^*]+)\*\*/g, '$1');
        return `<p>${l}</p>`;
      })
      .join('\n');

    // Monta alternativas
    // Agrupa linhas de alternativa (uma alt pode ter continuação na linha seguinte)
    const alternativas = [];
    let altAtual = null;
    for (const linha of linhasAlt) {
      // Remove ** do início antes de parsear (negrito pode preceder a letra)
      const linhaNorm = linha.trim().replace(/^\*\*/, '');
      const m = linhaNorm.match(/^([a-d])\s*[\)\.\-]\s*(.*)/i);
      if (m) {
        if (altAtual) alternativas.push(altAtual);
        // Preserva linha original para detectar ** no início/fim
        altAtual = { letra: m[1].toLowerCase(), texto: m[2].trim(), linhaOriginal: linha.trim() };
      } else if (altAtual && linha.trim()) {
        altAtual.texto += ' ' + linha.trim();
      }
    }
    if (altAtual) alternativas.push(altAtual);

    // Detecta a correta em cada alternativa
    const altsProcessadas = alternativas.map(alt => {
      let texto  = alt.texto;
      let correta = false;
      const linhaOrig = alt.linhaOriginal || '';

      // Padrão 1: ( x ) ou ( X ) em qualquer lugar
      if (/\(\s*[xX]\s*\)/.test(texto)) {
        correta = true;
        texto = texto.replace(/\(\s*[xX]\s*\)/g, '(   )').trim();
      }

      // Padrão 2a: ** envolvendo o texto da alternativa inteira (ex: **a) ... **)
      // Detectado na linha original: começa ou termina com **
      if (/^\*\*/.test(linhaOrig) || /\*\*\s*$/.test(linhaOrig)) {
        correta = true;
      }

      // Padrão 2b: ** dentro do texto da alternativa (ex: **(   ) Texto**)
      if (/\*\*.*\*\*/.test(texto)) {
        correta = true;
        texto = texto.replace(/\*\*([^*]+)\*\*/g, '$1').trim();
      }

      // Remove ** residuais do texto
      texto = texto.replace(/\*\*/g, '').trim();

      // Formata: "a)   Texto..." → remove espaços extras após parênteses
      texto = texto.replace(/\(\s+\)/g, '(   )').trim();

      return { letra: alt.letra, texto, correta };
    });

    return { enunciado, conteudoHtml, alternativas: altsProcessadas };
  }

  /**
   * Converte uma questão parseada em bloco Q-QUESTION para o Realize.
   */
  function gerarBlocoQuestao(questao, numero) {
    const { enunciado, conteudoHtml, alternativas } = questao;

    const enunciadoEnc = encodeURIComponent(`${numero} ${enunciado}`);
    const conteudoEnc  = encodeURIComponent(conteudoHtml || '');

    const altsJson = alternativas.map(a => {
      const letra    = a.letra;
      const altTexto = encodeURIComponent(`${letra})   ${a.texto}`);
      const feedback = encodeURIComponent(a.correta ? 'Muito bem! Está bem atento aos estudos!' : 'Continue tentando!');
      return `{"correct":"${a.correta ? '1' : '0'}","alternativa":"${altTexto}","feedback":"${feedback}"}`;
    }).join(',');

    return `{"enunciado":"${enunciadoEnc}","conteudo":"${conteudoEnc}","alternativas":[${altsJson}]}`;
  }

  // ── Botão Gerar blocos (via IA) ──────────────────────────────────────────────
  btnGerarOk.addEventListener('click', async () => {
    const iDoc = getIframeDoc();
    if (!iDoc) { status.textContent = '⚠️ Iframe do editor não encontrado.'; return; }

    const textoRaw = textareaQ.value.trim();
    if (!textoRaw) { status.textContent = '⚠️ Cole o texto das questões antes de gerar.'; return; }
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

    const apiKey      = apiInput.value.trim();
    const apiProvider = apiSelect.value;
    if (!apiKey) { status.textContent = '⚠️ Cole sua chave de API no campo acima antes de continuar.'; return; }

    status.textContent = '⏳ Analisando questões via IA...';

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
      status.textContent = `❌ Erro ao processar via IA:\n${e.message}\nTente novamente.`;
      return;
    }

    status.textContent = `⏳ Gerando ${questoes.length} bloco(s)...`;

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
    const avisoCorreta = semCorreta.length > 0 ? `\n⚠️ ${semCorreta.length} questão(ões) sem resposta marcada.` : '';
    status.textContent = `✅ ${questoes.length} questão(ões) gerada(s)!${avisoCorreta}`;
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
    if (!iDoc) { status.textContent = '⚠️ Iframe do editor não encontrado.'; return; }

    status.textContent = '⏳ Carregando mammoth.js...';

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
        status.textContent = '❌ ' + e.message;
        return;
      }
    }

    status.textContent = '⏳ Convertendo .docx...';

    let htmlStr;
    try {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer });
      htmlStr = result.value;
    } catch (e) {
      status.textContent = '❌ Erro ao converter .docx:\n' + e.message;
      return;
    }

    status.textContent = '⏳ Processando conteúdo...';

    const nos = processarHtmlWord(htmlStr, iDoc);
    if (!nos.length) {
      status.textContent = '⚠️ Nenhum conteúdo encontrado no arquivo.';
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
    status.textContent = '✅ Importado! ' + nos.length + ' elemento(s) inserido(s)' +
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
