document.addEventListener('DOMContentLoaded', async () => {
  const btnStart = document.getElementById('btn-start-monitor');
  const selectContainer = document.getElementById('select-container');
  const pageSelect = document.getElementById('page-select');
  const btnSync = document.getElementById('btn-sync');
  const btnStop = document.getElementById('btn-stop');
  const statusEl = document.getElementById('status');
  const syncIntervalInput = document.getElementById('sync-interval');
  const excludeAdsInput = document.getElementById('chk-exclude-ads');
  const btnClose = document.getElementById('btn-close-window');
  const btnBackMenu = document.getElementById('btn-back-menu');

  let tabId = null;
  let isSyncing = false;
  let syncTimer = null;

  // Helper para salvar estado
  const saveState = (nextRun = 0) => {
    chrome.storage.local.set({ automationState: {
      isSyncing,
      logs: statusEl.value,
      nextRun
    }});
  };

  // Carrega intervalo salvo
  chrome.storage.local.get(['syncInterval'], (result) => {
    if (result.syncInterval) {
      syncIntervalInput.value = Math.max(30, parseInt(result.syncInterval));
    }
  });

  // Salva intervalo ao alterar
  syncIntervalInput.addEventListener('change', () => {
    let val = parseInt(syncIntervalInput.value);
    //if (val < 30) val = 30;
    syncIntervalInput.value = val;
    chrome.storage.local.set({ syncInterval: val });
  });

  // Fecha a janela ao clicar no X
  if (btnClose) {
    btnClose.addEventListener('click', () => window.close());
  }

  if (btnBackMenu) {
    btnBackMenu.addEventListener('click', () => {
      window.location.href = 'menu_popup.html';
    });
  }

  // Obtém a aba alvo via URL (passado pelo background.js) ou fallback para aba ativa
  const urlParams = new URLSearchParams(window.location.search);
  const paramTabId = urlParams.get('tabId');

  if (paramTabId) {
    tabId = parseInt(paramTabId);
  } else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      tabId = tab.id;
    } else {
      statusEl.value = "Erro: ID da aba não fornecido.";
      btnStart.disabled = true;
      return;
    }
  }

  // 1. Iniciar Monitoramento
  btnStart.addEventListener('click', () => {
    btnStart.disabled = true;
    statusEl.value = "Aguardando carregamento dos anúncios...";
    monitorTitleLoop();
  });

  // Loop para monitorar o título da página
  function monitorTitleLoop() {
    chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: () => document.title
    }, (results) => {
      if (chrome.runtime.lastError || !results || !results[0]) {
        setTimeout(monitorTitleLoop, 1000);
        return;
      }

      const title = results[0].result;
      // Condição: Título exatamente diferente de "WeDrop"
      if (title && title.trim() !== "WeDrop") {
        statusEl.value = `Página carregada: "${title}".`;
        
        selectContainer.classList.remove('hidden');
        pageSelect.style.display = 'none';
        const lbl = document.querySelector("label[for='page-select']");
        if (lbl) lbl.style.display = 'none';

        monitorPageContentStability();
      } else {
        // Continua monitorando
        setTimeout(monitorTitleLoop, 1000);
      }
    });
  }

  // 2. Localizar e copiar o <select>
  function findAndCopySelect() {
    chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: () => {
        // Tenta encontrar o primeiro select visível na página
        const select = document.querySelector('select');
        if (!select) return null;
        
        // Retorna os dados necessários para recriar o select
        return Array.from(select.options).map(opt => ({
          value: opt.value,
          text: opt.text,
          selected: opt.selected
        }));
      }
    }, (results) => {
      if (chrome.runtime.lastError || !results || !results[0] || !results[0].result) {
        statusEl.value = "Nenhum campo <select> encontrado. Tentando novamente...";
        setTimeout(findAndCopySelect, 2000);
        return;
      }

      const options = results[0].result;
      renderSelectInPopup(options);
    });
  }

  // Renderiza o select no popup
  function renderSelectInPopup(options) {
    pageSelect.innerHTML = '';
    options.forEach(opt => {
      const option = document.createElement('option');
      option.value = opt.value;
      option.textContent = opt.text;
      if (opt.selected) option.selected = true;
      pageSelect.appendChild(option);
    });

    selectContainer.classList.remove('hidden');
    statusEl.value = "Selecione um canal de venda para atualizar.";
    
    // Adiciona listener para o passo 3
    pageSelect.addEventListener('change', handlePopupSelectChange);
  }

  // 3. Simular seleção na página
  function handlePopupSelectChange() {
    const selectedValue = pageSelect.value;
    statusEl.value = "Aplicando filtro na página...";
    btnSync.disabled = true;
    btnStop.disabled = true;

    chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: (val) => {
        const select = document.querySelector('select');
        if (select) {
          select.value = val;
          // Dispara eventos para notificar a página da mudança
          select.dispatchEvent(new Event('change', { bubbles: true }));
          select.dispatchEvent(new Event('input', { bubbles: true }));
        }
      },
      args: [selectedValue]
    }, () => {
      // 4. Monitorar alterações de conteúdo
      monitorPageContentStability();
    });
  }

  // 4. Monitorar estabilidade do DOM (MutationObserver)
  function monitorPageContentStability() {
    statusEl.value = "Aguardando atualização do conteúdo...";

    chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: () => {
        return new Promise((resolve) => {
          let timer;
          const observer = new MutationObserver(() => {
            clearTimeout(timer);
            // Aguarda 1.5 segundos sem mudanças para considerar estável
            timer = setTimeout(() => {
              observer.disconnect();
              resolve(true);
            }, 1500);
          });
          
          observer.observe(document.body, { childList: true, subtree: true });
          
          // Fallback de segurança caso não haja mutações iniciais
          timer = setTimeout(() => {
            observer.disconnect();
            resolve(true);
          }, 3000);
        });
      }
    }, () => {
      // 5. Disponibilizar botões
      statusEl.value = "Página atualizada e pronta.";
      if (!isSyncing) {
        btnSync.disabled = false;
      }
      btnStop.disabled = true; // Inicialmente desabilitado conforme pedido
    });
  }

  // Listener para mensagens do script injetado
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // Processa o envio do item no contexto do popup para evitar CORS
    if (message.action === 'update_item') {
      (async () => {
        try {
          // Carrega config e obtém token válido
          const cfgResponse = await fetch(chrome.runtime.getURL('wdConfig.json'));
          const config = await cfgResponse.json();
          const token = await getValidToken(config);


          // Utiliza PUT para atualização conforme padrão da API do Mercado Livre
          // Usa função do helper
          const resData = await updateItemQuantity(token, message.adsId, message.stock);

          console.log('Resposta da atualização do item:', resData);

          // Verifica se houve erro (ML retorna error ou message em caso de falha)
          if (resData && (resData.error || (resData.message && resData.message.includes('status:closed')))) {
            const errorMsg = resData.message || resData.error || 'Erro desconhecido';
            statusEl.value = `[ERRO] Item ${message.adsId}: ${errorMsg}\n` + statusEl.value;
            sendResponse({ success: false, error: errorMsg });
          } else {
            // Sucesso (Objeto do item retornado sem erros)
            statusEl.value = `[OK] Item ${message.adsId}: Atualizado (Estoque: ${message.stock}).\n` + statusEl.value;
            if (isSyncing) saveState();
            sendResponse({ success: true, data: resData });
          }


        } catch (error) {
          console.error('Erro de rede no envio do item:', error);
          statusEl.value = `[ERRO] Item ${message.adsId}: ${error.message}\n` + statusEl.value;

          if (isSyncing) saveState();
          sendResponse({ success: false, error: error.toString() });
        }
      })();
      
      // Retorna true para indicar resposta assíncrona
      return true;
    }
  });

  // Listeners para os botões de ação
  const runSyncCycle = async () => {
    if (!isSyncing) return;

    statusEl.value = "Processo de Sincronização Iniciado...\n" + statusEl.value;
    saveState();

    try {
      // Carrega configurações necessárias para renovação de token
      const cfgResponse = await fetch(chrome.runtime.getURL('wdConfig.json'));
      const config = await cfgResponse.json();

      // Obtém token válido (autentica se necessário)
      const token = await getValidToken(config);

      const excludeAds = excludeAdsInput ? excludeAdsInput.checked : false;

      chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: async (token, excludeAds) => {
          const sleep = (ms) => new Promise(r => setTimeout(r, ms));
          const result = {};
          let pageIndex = 1;
          let hasNext = true;

          console.log("Token recebido no script injetado.");  

          const updateItem = async (item) => {
            // Envia para o popup processar (bypass CORS)
            return new Promise(resolve => {
              chrome.runtime.sendMessage({
                action: 'update_item',
                adsId: item.adsId,
                stock: item.stock
              }, (response) => resolve(response));
            });
          };

          console.log("Iniciando navegação e coleta de dados...");

          // Clica no botão da página "1" antes de atualizar
          const navButtons = Array.from(document.querySelectorAll('button'));
          const pageOneBtn = navButtons.find(b => b.textContent.trim() === '1');
          if (pageOneBtn && !pageOneBtn.disabled) {
            pageOneBtn.click();
            await sleep(3000); // Aguarda carregamento da página
          }

          // Clica no botão "Atualizar" antes de iniciar o processamento
          const refreshBtn = document.querySelector('[aria-label="Atualizar"]');
          if (refreshBtn) {
            refreshBtn.click();
            await sleep(3000); // Aguarda atualização da página
          }

          console.log("Carregando página 1...");

          // Aguardando montagem dos botões de navegação
          //while (!document.querySelector('button').find(b => b.textContent.trim() === '1')) {
          //  await sleep(2000);
          //}

          console.log("Iniciando processamento das páginas...");

          while (hasNext) {
            console.log(`Processando página ${pageIndex}...`);

            // 1. e 2. Iterar sobre os anúncios, clicar em "Mapeado" e coletar dados
            const ads = Array.from(document.querySelectorAll('.css-129fnag, .css-1gw9z22'));

            console.log(`${ads.length} anúncios na página ${pageIndex}.`);

            let isAdvExcluded = false;
            
            for (const ad of ads) {

              ad.scrollIntoView({ behavior: "smooth", block: "center" });

              // Extrair Código MLB
              const mlbMatch = ad.textContent.match(/MLB[^\s-]+/);
              if (!mlbMatch) continue;
              const mlbCode = mlbMatch[0];

              // Clicar no botão "Mapeado" específico deste anúncio
              const spans = Array.from(ad.querySelectorAll('span'));
              
              if (spans.some(s => s.textContent.trim().toUpperCase() === 'NÃO MAPEADO')){
                if (excludeAds) {
                  // Exclusão de anúncios NAO MAPEADOS
                  // Busca o botão para abrir o menu do produto em processamento.
                  // Clica para abrir
                  const menuBtn = ad.querySelector('[id^="menu-button-"]');
                  if (menuBtn) {
                    menuBtn.click();
                    await sleep(3000);
                    // Procura pela opção "Excluir anúncio"
                    // Clica para efetivar a exclusão
                    const btnAdvDelete = Array.from(ad.querySelectorAll('button')).find(btn => btn.textContent.trim() === "Excluir anúncio");
                    if (btnAdvDelete) {
                      console.log('Anúncio Wedrop Excluido : ', mlbCode, ' - Não existe no Mercado Livre.');
                      isAdvExcluded = true;
                      btnAdvDelete.click();
                      break;
                    }
                  }
                }
                continue;
              } 

              const expandBtn = spans.find(s => s.textContent.trim().toUpperCase() === 'MAPEADO');
              if (expandBtn) {
                expandBtn.click();
                await sleep(2000); // Aguarda a renderização dos detalhes
              }

              // Localizar "Atualmente mapeado:"
              const walker = document.createTreeWalker(ad, NodeFilter.SHOW_TEXT, null, false);
              let node;
              let targetElement = null;

              while (node = walker.nextNode()) {
                if (node.nodeValue.includes("Atualmente mapeado:")) {
                  targetElement = node.parentElement;
                  break;
                }
              }

              if (targetElement) {
                let currentEl = targetElement;
                let finalContent = "";

                for (let i = 0; i < 4; i++) {
                  if (!currentEl || currentEl === ad) break;
                  const clone = currentEl.cloneNode(true);
                  clone.querySelectorAll('button, img').forEach(el => el.remove());
                  const text = clone.textContent.replace(/\s+/g, ' ').trim();
                  const valueContent = text.replace(/Atualmente mapeado:?/i, '').trim();
                  finalContent = text;
                  if (valueContent.length > 0) break;
                  currentEl = currentEl.parentElement;
                }

                if (finalContent) {

                  let stockVal = 0;
                  if (finalContent.includes("Sem estoque")) {
                    stockVal = 0;
                  } else {
                    const stockMatch = finalContent.match(/(\d+)\s+unidade\(s\)\s+disponíveis/);
                    if (stockMatch) {
                      stockVal = parseInt(stockMatch[1], 10);
                    }
																																				  
                  }
                  if (!result[mlbCode]) {
                    const itemData = { adsId: mlbCode, stock: stockVal };
                    result[mlbCode] = itemData;

                    //const currentStockPositionML = await getItemDetails(token, mlbCode); // Função para obter detalhes do item, incluindo estoque atual
                    //if(currentStockPositionML){
                    //  console.log(`Item ${mlbCode} - Estoque Atual no ML: ${currentStockPositionML.available_quantity}, Estoque Extraído: ${stockVal}`);
                    //}                    
                    const response = await updateItem(itemData);

                    if (excludeAds && response && response.error && (response.error.includes('status:closed') || response.error.includes('status:inactive'))) {
                      const menuBtn = ad.querySelector('[id^="menu-button-"]');
                      if (menuBtn) {
                        menuBtn.click();
                        await sleep(1000);
                        const btnAdvDelete = Array.from(ad.querySelectorAll('button')).find(btn => btn.textContent.trim() === "Excluir anúncio");
                        if (btnAdvDelete) {
                          console.log('Anúncio Wedrop Excluido : ', mlbCode, ' - Encerrado no Mercado Livre.');
                          isAdvExcluded = true;
                          btnAdvDelete.click();
                          await sleep(2000);
                          if (refreshBtn) refreshBtn.click();
                          await sleep(2000);
                        }
                      }
                    }

                    await sleep(1000); // Delay para evitar erro "too many requests"
                  }
						
																																													
                }
              }
            }

            // 3. Navegar para próxima página
            const buttons = Array.from(document.querySelectorAll('button'));
            // Procura botão com texto ">" ou aria-label contendo "next"/"próxim"
            const nextBtn = buttons.find(b => {
              const txt = (b.textContent || '').trim();
              const aria = (b.getAttribute('aria-label') || '').toLowerCase();
              return txt === '>' || aria.includes('next') || aria.includes('próxim');
            });

            // Muda de Pagina somente se não houve exclusão, visando continuar a processar a mesma página.
            if (!isAdvExcluded){
              if (nextBtn && !nextBtn.disabled) {
                nextBtn.click();
                await sleep(3000); // Aguarda carregamento
                hasNext = true;
                pageIndex++;
              } else {
          
                hasNext = false;
              }
            }
          }

          return result;

        },
        args: [token, excludeAds]
      }, (results, isAdvExcluded) => {
        if (chrome.runtime.lastError) {
          console.error(chrome.runtime.lastError);
          statusEl.value = "Erro ao sincronizar.\n" + statusEl.value;
        } else if (results && results[0] && results[0].result) {
          const data = results[0].result;
          statusEl.value = `Sincronização concluída. ${Object.keys(data).length} itens processados.\n` + statusEl.value;
          saveState();
        } else {
          statusEl.value = "Nenhum dado encontrado.\n" + statusEl.value;
        }
        
        // Lógica de Reexecução
        if (isSyncing) {
          //if(isAdvExcluded){
          // const intervalMin = 0.001; // 1 segundo para casos de exclusão
          //}else{
          const intervalMin = 60; //2 minutos
          //const intervalMin = parseInt(syncIntervalInput.value) || 30;
          //}
          //alert(intervalMin);
          const ms = intervalMin * 60 * 1000;
          const nextRun = new Date(Date.now() + ms);
          const nextRunTs = Date.now() + ms;
          
          statusEl.value = `Aguardando ${intervalMin} min. Próxima execução: ${nextRun.toLocaleTimeString()}\n` + statusEl.value;
          
          syncTimer = setTimeout(runSyncCycle, ms);
          saveState(nextRunTs);
        } else {
          btnSync.disabled = false;
          btnStop.disabled = true;
        }
      });
    } catch (e) {
      console.error(e);
      statusEl.value = "Erro ao iniciar ciclo: " + e.message + "\n" + statusEl.value;
      isSyncing = false;
      btnSync.disabled = false;
      btnStop.disabled = true;
    }
  };

  btnSync.addEventListener('click', () => {
    isSyncing = true;
    btnSync.disabled = true;
    btnStop.disabled = false;
    saveState();
    runSyncCycle();
  });

  btnStop.addEventListener('click', () => {
    isSyncing = false;
    if (syncTimer) clearTimeout(syncTimer);
    
    statusEl.value = "Processo Interrompido pelo usuário.\n" + statusEl.value;
    
    btnSync.disabled = false;
    btnStop.disabled = true;
    chrome.storage.local.remove('automationState');
  });

  // Restaura estado ao abrir
  chrome.storage.local.get(['automationState'], (result) => {
    if (result.automationState && result.automationState.isSyncing) {
      isSyncing = true;
      btnSync.disabled = true;
      btnStop.disabled = false;
      
      let savedLogs = result.automationState.logs || "";
      // Remove tags HTML de logs antigos (legado) para exibir corretamente no textarea
      if (savedLogs.includes('<')) {
        savedLogs = savedLogs.replace(/<br\s*\/?>/gi, '\n').replace(/<\/div>/gi, '\n').replace(/<[^>]+>/g, '');
      }
      statusEl.value = savedLogs;
      
      const nextRun = result.automationState.nextRun || 0;
      const now = Date.now();
      
      if (nextRun > now) {
        const wait = nextRun - now;
        statusEl.value = `Retomando: Próxima execução em ${(wait/60000).toFixed(1)} min.\n` + statusEl.value;
        syncTimer = setTimeout(runSyncCycle, wait);
      } else {
        runSyncCycle();
      }
    }
  });
});