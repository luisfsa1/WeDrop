document.addEventListener('DOMContentLoaded', () => {
  const btnExtract = document.getElementById('btn-extract');
  const listElement = document.getElementById('link-list');
  const statusElement = document.getElementById('status');
  
  // Elementos de Automação
  //const defaultContainer = document.getElementById('default-container');
  const automationContainer = document.getElementById('automation-container');
  const autoStatus = document.getElementById('auto-status');
  const autoControls = document.getElementById('auto-controls');
  const btnStartAuto = document.getElementById('btn-start-auto');
  const btnStopAuto = document.getElementById('btn-stop-auto');
  const autoLog = document.getElementById('auto-log');
  const btnBackMenu = document.getElementById('btn-back-menu');

  if (btnBackMenu) {
    btnBackMenu.addEventListener('click', () => {
      window.location.href = 'menu_popup.html';
    });
  }

  // --- Tab Controller ---
  const tabButtons = document.querySelectorAll('.tab-button');
  const tabContents = document.querySelectorAll('.tab-content');

  tabButtons.forEach(button => {
    button.addEventListener('click', () => {
      const tabId = button.dataset.tab;

      tabButtons.forEach(btn => btn.classList.remove('active'));
      tabContents.forEach(content => content.classList.remove('active'));

      button.classList.add('active');
      document.getElementById(tabId).classList.add('active');
    });
  });

  // --- Failed URLs Tab Logic ---
  const loadFailedUrls = async () => {
    const failedUrlsList = document.getElementById('failed-urls-list');
    const noFailedUrlsMsg = document.getElementById('no-failed-urls');
    const { automationFailedUrls } = await chrome.storage.local.get(['automationFailedUrls']);

    failedUrlsList.innerHTML = ''; // Limpa a lista para recarregar

    if (automationFailedUrls && automationFailedUrls.length > 0) {
      noFailedUrlsMsg.style.display = 'none';
      automationFailedUrls.forEach(url => {
        const li = document.createElement('li');
        li.style.display = 'flex';
        li.style.justifyContent = 'space-between';
        li.style.alignItems = 'center';
        const a = document.createElement('a');
        a.href = url; // O href é útil para 'copiar link'
        a.textContent = url;
        a.target = '_blank'; // Fallback se o listener falhar
        a.title = `Abrir ${url} em uma nova aba`;
        
        // Usa a API de tabs para mais controle
        a.addEventListener('click', (e) => {
          e.preventDefault();
          chrome.tabs.create({ url: url });
        });

        const btnRemove = document.createElement('button');
        btnRemove.textContent = '✖';
        btnRemove.title = 'Remover da lista';
        btnRemove.style.marginLeft = '10px';
        btnRemove.style.width = '24px';
        btnRemove.style.height = '24px';
        btnRemove.style.padding = '0';
        btnRemove.style.minWidth = 'unset';
        btnRemove.style.background = 'transparent';
        btnRemove.style.color = '#d93025';
        btnRemove.style.border = 'none';
        btnRemove.style.cursor = 'pointer';
        btnRemove.addEventListener('click', async () => {
          const { automationFailedUrls: currentUrls } = await chrome.storage.local.get(['automationFailedUrls']);
          const newUrls = currentUrls.filter(u => u !== url);
          await chrome.storage.local.set({ automationFailedUrls: newUrls });
          loadFailedUrls();
        });

        li.appendChild(a);
        li.appendChild(btnRemove);
        failedUrlsList.appendChild(li);
      });
    } else {
      noFailedUrlsMsg.style.display = 'block';
    }
  };

  // Carrega as URLs com erro quando o popup é aberto
  loadFailedUrls();

  // Adiciona um listener para recarregar a lista de erros quando a aba for clicada
  const errorsTabButton = document.querySelector('[data-tab="errors-tab"]');
  if (errorsTabButton) {
    errorsTabButton.addEventListener('click', loadFailedUrls);
  }

  btnExtract.addEventListener('click', async () => {
    // Limpa a lista anterior
    listElement.innerHTML = '';
    statusElement.textContent = 'Lendo página...';

    // Obtém a aba ativa na janela atual
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) {
      statusElement.textContent = 'Erro: Nenhuma aba ativa encontrada.';
      return;
    }

    try {
      // Lê a configuração do arquivo wdConfig.json
      const response = await fetch(chrome.runtime.getURL('wdConfig.json'));
      const config = await response.json();
      const titleClass = config.wdStructure?.TitleClassname;
      const containerSelector = config.wdStructure?.ContainerSelector;

      // Executa o script na página da aba ativa
      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: scrapeProductLinks,
        args: [titleClass, containerSelector],
      }, (results) => {
        if (chrome.runtime.lastError) {
          statusElement.textContent = 'Erro ao executar script.';
          console.error(chrome.runtime.lastError);
          return;
        }

        // O resultado vem em um array de frames, pegamos o primeiro (main frame)
        const { products } = results[0].result;
        displayLinks(products);
      });
    } catch (error) {
      statusElement.textContent = 'Erro ao carregar configuração.';
      console.error(error);
    }
  });

  // --- Lógica de Automação ---
  const checkAutomationCondition = async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) return;

    automationContainer.style.display = 'block';
    // Condição: conter "wedrop.com.br/catalog" E conter "?"
    if (tab.url.includes('wedrop.com.br/catalog') && tab.url.includes('?')) {
      // Ativa modo automação
      //defaultContainer.style.display = 'none';
      
      // Inicia observador de título
      monitorPageTitle(tab.id);
    }
  };

  const monitorPageTitle = (tabId) => {
    // Injeta script para monitorar título e links
    chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: () => {
        return document.title;
      }
    }, (results) => {
      if (chrome.runtime.lastError || !results || !results[0]) return;
      
      const currentTitle = results[0].result;
      handleTitleChange(currentTitle, tabId);
    });

    // Polling para detectar mudança de título (simples e eficaz para este caso)
    const poller = setInterval(() => {
      chrome.tabs.get(tabId, (tab) => {
        if (chrome.runtime.lastError) {
          clearInterval(poller);
          return;
        }
        handleTitleChange(tab.title, tabId);
      });
    }, 1000);
  };

  let isReadyForAuto = false;
  const handleTitleChange = (title, tabId) => {
    if (title && title !== 'WeDrop' && !isReadyForAuto && !title.includes('Resumo Geral')) {
      isReadyForAuto = true;
      autoStatus.textContent = `Lista carregada: "${title}"`;
      autoControls.style.display = 'block';
    } else if (!isReadyForAuto) {
      autoStatus.textContent = `Aguardando carregamento... (Título atual: ${title})`;
    }
  };

  const log = (msg) => {
    const div = document.createElement('div');
    div.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
    autoLog.appendChild(div);
    autoLog.scrollTop = autoLog.scrollHeight;
  };

  let isAutomationRunning = false;

  btnStopAuto.addEventListener('click', () => {
    isAutomationRunning = false;
    btnStopAuto.disabled = true;
    log('Solicitação de parada recebida. Aguardando conclusão do item atual...');
  });

  btnStartAuto.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    isAutomationRunning = true;
    btnStartAuto.style.display = 'none';
    btnStopAuto.style.display = 'block';
    btnStopAuto.disabled = false;

    log(`Iniciando automação de catálogo completo...`);
    const automationOptions = {
      adjustPhotos: document.getElementById('chk-adjust-photos').checked,
      newFreeShipping: document.getElementById('chk-new-free-shipping').checked,
      newBuyerShipping: document.getElementById('chk-new-buyer-shipping').checked,
      updatePrice: document.getElementById('chk-update-price').checked,
      updatePhotos: document.getElementById('chk-update-photos').checked,
      updateDesc: document.getElementById('chk-update-desc').checked,
      updateFiscal: document.getElementById('chk-update-fiscal').checked
    };

    // Carrega a configuração necessária para a extração
    const response = await fetch(chrome.runtime.getURL('wdConfig.json'));
    const config = await response.json();
    const containerSelector = config.wdStructure?.ContainerSelector;

    let hasNextPage = true;
    let pageIndex = 1;

    while (hasNextPage) {
      if (!isAutomationRunning) {
        log('Automação interrompida pelo usuário.');
        break;
      }

      log(`Processando página ${pageIndex}...`);

      // 1. Coleta os links da página atual
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: scrapeProductLinks,
        args: [null, containerSelector] // Sem classe de título específica necessária aqui
      });

      const { products: links } = results[0].result;

      if (links && links.length > 0) {
        log(`${links.length} produtos encontrados na página ${pageIndex}.`);

        // Loop sequencial para todos os produtos da página
        for (let i = 0; i < links.length; i++) {
          if (!isAutomationRunning) {
            log('Automação interrompida pelo usuário.');
            break;
          }

          const product = links[i];
          log(`(Pág ${pageIndex} - ${i+1}/${links.length}) Processando: ${product.url}`);

          try {
            await processProduct(product.url, config, automationOptions);
            log(`(Pág ${pageIndex} - ${i+1}/${links.length}) Sucesso.`);
          } catch (err) {
            log(`(Pág ${pageIndex} - ${i+1}/${links.length}) Erro: ${err.message}`);

            // Armazena URL com erro no storage local, evitando duplicidade
            const storageRes = await chrome.storage.local.get(['automationFailedUrls']);
            const failedUrls = storageRes.automationFailedUrls || [];
            if (!failedUrls.includes(product.url)) {
              failedUrls.push(product.url);
              await chrome.storage.local.set({ automationFailedUrls: failedUrls });
            }
          }
        }
      } else {
        log(`Nenhum produto encontrado na página ${pageIndex}.`);
      }

      if (!isAutomationRunning) {
        break;
      }

      // 2. Navegação para próxima página
      const navResults = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: navigateToNextPage
      });

      const navigated = navResults[0].result;
      if (navigated) {
        log(`Navegando para a próxima página...`);
        // Aguarda carregamento (5 segundos fixos para garantir)
        await new Promise(r => setTimeout(r, 5000));
        pageIndex++;
      } else {
        log('Fim da paginação. Automação finalizada.');
        hasNextPage = false;
      }
    }

    btnStartAuto.style.display = 'block';
    btnStartAuto.disabled = false;
    btnStopAuto.style.display = 'none';
  });

  const processProduct = (url, config, options) => {
    return new Promise((resolve, reject) => {
      // 1. Abre nova aba em background para permitir o carregamento do JS
      chrome.tabs.create({ url: url, active: false }, (newTab) => {
        if (chrome.runtime.lastError) {
          return reject(new Error(chrome.runtime.lastError.message));
        }

        // Timeout de segurança (30 segundos)
        const maxWait = 30000;
        const startTime = Date.now();

        // 2. Aguarda carregamento (Título != WeDrop)
        const checkTabLoad = setInterval(() => {
          if (Date.now() - startTime > maxWait) {
            clearInterval(checkTabLoad);
            chrome.tabs.remove(newTab.id);
            reject(new Error('Timeout: Título da página não alterou a tempo.'));
            return;
          }

          chrome.tabs.get(newTab.id, (tabInfo) => {
            if (chrome.runtime.lastError) {
              clearInterval(checkTabLoad);
              reject(new Error('Aba fechada inesperadamente.'));
              return;
            }

            // Verifica se a página carregou e o título mudou (lógica SPA)
            if (tabInfo.status === 'complete' && tabInfo.title && tabInfo.title !== 'WeDrop' && !tabInfo.title.includes('Resumo Geral') && !tabInfo.title.includes('Produto')) {
              clearInterval(checkTabLoad);
              
              // 3. Abre o product_popup passando o tabId para extração
              let popupUrl = `product_popup.html?tabId=${newTab.id}&auto=true`;
              if (options.adjustPhotos) popupUrl += '&adjustPhotos=true';
              if (options.newFreeShipping) popupUrl += '&newFreeShipping=true';
              if (options.newBuyerShipping) popupUrl += '&newBuyerShipping=true';
              if (options.updatePrice) popupUrl += '&updatePrice=true';
              if (options.updatePhotos) popupUrl += '&updatePhotos=true';
              if (options.updateDesc) popupUrl += '&updateDesc=true';
              if (options.updateFiscal) popupUrl += '&updateFiscal=true';
              
              chrome.windows.create({
                url: popupUrl,
                type: 'popup',
                width: 700,
                height: 700
              }, (windowInfo) => {
                const windowId = windowInfo.id;
                let isResolved = false;

                const cleanup = () => {
                  chrome.runtime.onMessage.removeListener(msgListener);
                  chrome.windows.onRemoved.removeListener(windowRemovedListener);
                };

                // Listener para detectar fechamento manual da janela
                const windowRemovedListener = (removedWindowId) => {
                  if (removedWindowId === windowId && !isResolved) {
                    isResolved = true;
                    cleanup();
                    // Fecha a aba de background criada
                    chrome.tabs.remove(newTab.id, () => { if (chrome.runtime.lastError) {} });
                    reject(new Error('Janela fechada manualmente.'));
                  }
                };
                chrome.windows.onRemoved.addListener(windowRemovedListener);

                // 4. Aguarda mensagem de conclusão vinda do popup
                const msgListener = (message) => {
                  if (message.action === 'automation_item_complete') {
                    isResolved = true;
                    cleanup();
                    
                    // Fecha a aba do produto
                    chrome.tabs.remove(newTab.id, () => { if (chrome.runtime.lastError) {} });
                    
                    if (message.status === 'success') resolve();
                    else reject(new Error(message.message || 'Falha desconhecida'));
                  }
                };
                chrome.runtime.onMessage.addListener(msgListener);
              });
            }
          });
        }, 1000); // Verifica a cada 1 segundo
      });
    });
  };

  // Verifica condição ao carregar
  checkAutomationCondition();

  // Função auxiliar para exibir os links no HTML do popup
  function displayLinks(products) {
    if (!products || products.length === 0) {
      statusElement.textContent = 'Nenhum produto encontrado.';
      return;
    }

    statusElement.textContent = `${products.length} produtos encontrados.`;

    products.forEach(product => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = product.url;
      a.textContent = product.title; // Exibe o título extraído
      a.target = '_blank'; // Abre em nova aba ao clicar
      
      li.appendChild(a);
      listElement.appendChild(li);
    });
  }
});

/**
 * Esta função será executada dentro do contexto da página web (DOM).
 * Ela não tem acesso direto às variáveis do popup.js, apenas ao DOM da página.
 */
function scrapeProductLinks(titleClass, containerSelector) {
  // Seleciona todos os elementos <a> que possuem o atributo href
  const anchors = document.querySelectorAll('a[href]');
  const results = [];
  const seenUrls = new Set();
  let methode = 'POST';
  
  // Regex: Começa com /catalog/ seguido de um ou mais dígitos (\d+)
  // O ^ indica início da string.
  const regex = /^\/catalog\/\d+/;

  anchors.forEach(a => {
    const rawHref = a.getAttribute('href');
    if (rawHref && regex.test(rawHref)) {
      let exclude = false;

      // Função auxiliar para verificar a condição de exclusão
      const checkParagraphs = (element) => {
        const paragraphs = element.querySelectorAll('p');
        for (const p of paragraphs) {
          // Normaliza o texto: remove acentos e converte múltiplos espaços/quebras de linha em um único espaço
          const txt = p.textContent.toLowerCase()
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/\s+/g, ' ');

          if (txt.includes('loja')) {
            methode = 'PUT'; //Altera o Anuncio.
            //return true;
          } else methode = 'POST'; //Novo Anuncio.
        }
        return false;
      };

      // Verifica descendo na árvore DOM (dentro do próprio <a>)
      if (checkParagraphs(a)) {
        exclude = true;
      }
        // Novo: Ignora produtos "INDISPONÍVEL"
      if (a.innerText.toUpperCase().includes('INDISPONÍVEL')) {
          exclude = true;
        }


      if (!exclude) {
        if (!seenUrls.has(a.href)) {
          seenUrls.add(a.href);
          const firstP = a.querySelector('p');
          const title = firstP ? firstP.textContent.trim() : a.href;
          results.push({ url: a.href, title, methode });
        }
      }
    }
  });
  
  // Localiza a aba "Meus Anúncios" e clica
  const xpath = "//*[contains(text(), 'Meus Anúncios')]";
  const tab = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
  if (tab) tab.click();

  // Extrai códigos MLB
  const mlbCodes = document.body.innerText.match(/MLB\d+/g) || [];

  return { products: results, mlbCodes: [...new Set(mlbCodes)] };
};

function navigateToNextPage() {
  const buttons = Array.from(document.querySelectorAll('button'));
  // Procura botão com texto ">" ou aria-label contendo "next"/"próxim"
  const nextBtn = buttons.find(b => {
    const txt = (b.textContent || '').trim();
    const aria = (b.getAttribute('aria-label') || '').toLowerCase();
    return txt === '>' || aria.includes('next') || aria.includes('próxim');
  });

  if (nextBtn && !nextBtn.disabled) {
    nextBtn.click();
    return true;
  }
  return false;
}
