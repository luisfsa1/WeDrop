document.addEventListener('DOMContentLoaded', async () => {
  const btnStart = document.getElementById('btn-start');
  const btnStop = document.getElementById('btn-stop');
  const statusEl = document.getElementById('status');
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

  // --- Simulador: Carregar Configurações Iniciais ---
  const simTaxInput = document.getElementById('sim-tax');
  const simCostInput = document.getElementById('sim-cost');
  const simCategoryInput = document.getElementById('sim-category');
  const simPriceInput = document.getElementById('sim-price');
  const simProfitPercentInput = document.getElementById('sim-profit-percent');
  const simListingTypeInput = document.getElementById('sim-listing-type');
  const simTitleInput = document.getElementById('sim-title');
  const btnSimulate = document.getElementById('btn-simulate');
  const simResultsDiv = document.getElementById('sim-results');
  let wdConfig = {}; // Armazena a config para uso posterior
  
  fetch(chrome.runtime.getURL('wdConfig.json'))
    .then(response => response.json())
    .then(config => {
      if (simTaxInput && config.FiscalTotalTax) {
        simTaxInput.value = config.FiscalTotalTax;
      }
      wdConfig = config;
      if (simCostInput.value) updateProfitPercent();
    })
    .catch(e => console.error('Erro ao carregar config para simulador:', e));

  const updateProfitPercent = () => {
    const costPrice = parseFloat(simCostInput.value);
    if (isNaN(costPrice) || !wdConfig.MarkupRules) return;

    const rule = findMarkupRule(costPrice, wdConfig.MarkupRules);
    if (rule && rule.profitPercent !== undefined) {
      simProfitPercentInput.value = rule.profitPercent;
    }
  };

  if (simCostInput) simCostInput.addEventListener('input', updateProfitPercent);

  // --- Simulador: Predição Automática ao sair do campo Título ---
  if (simTitleInput) {
    simTitleInput.addEventListener('blur', async () => {
      const title = simTitleInput.value.trim();
      if (!title) return;
      
      simCategoryInput.placeholder = 'Buscando...';
      simCategoryInput.value = '';

      try {
        const result = await predictCategory(title);
        if (result && result.length > 0 && result[0].category_id) {
          simCategoryInput.value = result[0].category_id;
        }
      } catch (error) {
        console.error(error);
      }
    });
  }

  // --- Simulador: Lógica do Botão ---
  btnSimulate.addEventListener('click', async () => {
    const taxPercent = parseFloat(simTaxInput.value) || 0;
    const categoryId = simCategoryInput.value.trim();
    const salePrice = parseFloat(simPriceInput.value) || 0;
    const listingTypeId = simListingTypeInput.value;
    const costPrice = parseFloat(simCostInput.value) || 0;
    const targetProfitPercent = parseFloat(simProfitPercentInput.value) || 0;

    simResultsDiv.style.display = 'none';
    simResultsDiv.style.color = 'red';

    if (!categoryId || !salePrice) {
      simResultsDiv.textContent = 'Erro: Preencha a Categoria e o Valor de Venda.';
      simResultsDiv.style.display = 'block';
      return;
    }

    simResultsDiv.style.color = '#666';
    simResultsDiv.textContent = 'Simulando...';
    simResultsDiv.style.display = 'block';

    try {
      const token = await getValidToken(wdConfig);
      const feeData = await getListingFees(token, salePrice, listingTypeId, categoryId);
      
      const saleFeeAmount = feeData.sale_fee_amount || 0;
      const taxAmount = salePrice * (taxPercent / 100);
      const netValue = salePrice - saleFeeAmount - taxAmount;
      const netProfit = netValue - costPrice;
      const formatCurrency = (value) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });


      if (targetProfitPercent > 0) {
        simResultsDiv.innerHTML += `<br><br>Calculando sugestão (aguarde)...`;
        const suggestion = await makeTargetPrice(token, salePrice, taxPercent, costPrice, targetProfitPercent, listingTypeId, categoryId, wdConfig, undefined);

        simResultsDiv.style.color = '#333';
        simResultsDiv.innerHTML = simResultsDiv.innerHTML.replace('<br><br>Calculando sugestão (aguarde)...', '').replace('Simulando...', '');
        simResultsDiv.innerHTML += `
          <strong>Resultado da Simulação:</strong><br>
          - Taxa do Anúncio: ${formatCurrency(suggestion.newSaleFeeAmount)}<br>
          - Impostos (${taxPercent}%): ${formatCurrency(suggestion.newTaxAmount)}<br>
          - Custo do Produto: ${formatCurrency(costPrice)}<br>
          <strong>= Lucro Líquido: ${formatCurrency(suggestion.newNetProfit)}</strong>
        `;

        simResultsDiv.innerHTML += `
          <br><br><strong>Sugestão para atingir ${targetProfitPercent}%:</strong><br>
          Novo Preço de Venda: ${formatCurrency(suggestion.newPrice)}<br>
          Lucro Projetado: ${suggestion.netProfitPercent.toFixed(2)}%
        `;
      }
    } catch (error) {
      simResultsDiv.style.color = 'red';
      simResultsDiv.textContent = `Erro: ${error.message}`;
    }
  });


  let tabId = null;
  let isRunning = false;
  
  // Variável solicitada para definir o padrão da página (mesmo valor lógico do stockPattern)
  const pricePattern = "WeDrop"; 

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

  // 1. Iniciar Monitoramento da Página
  btnStart.addEventListener('click', () => {
    btnStart.disabled = true;
    statusEl.value = "Verificando página alvo...";
    monitorTitleLoop();
  });

  btnStop.addEventListener('click', () => {
    isRunning = false;
    statusEl.value = "Solicitação de parada enviada...\n" + statusEl.value;
    btnStart.disabled = false;
    btnStop.disabled = true;
  });

  // Loop para monitorar o título da página antes de iniciar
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
      // Condição: Título diferente de "WeDrop" (pricePattern) indica que a lista carregou
      if (title && title.trim() !== pricePattern) {
        statusEl.value = `Página detectada: "${title}". Iniciando ciclo de precificação...\n` + statusEl.value;
        runPricingCycle();
      } else {
        // Continua monitorando
        statusEl.value = "Aguardando carregamento da lista (Título: WeDrop)...\n";
        setTimeout(monitorTitleLoop, 1000);
      }
    });
  }

  // Função principal do loop de precificação
  const runPricingCycle = async () => {
    isRunning = true;
    btnStop.disabled = false;

    try {
      statusEl.value = "Obtendo Token do Mercado Livre...\n" + statusEl.value;

      // 1. Carrega configurações e obtém Token Válido ANTES de iniciar o loop
      const cfgResponse = await fetch(chrome.runtime.getURL('wdConfig.json'));
      const config = await cfgResponse.json();
      
      // Valida/Renova o token
      const token = await getValidToken(config);

      if (!token) {
        throw new Error("Não foi possível obter um token válido.");
      }

      statusEl.value = "Token validado. Injetando script de processamento...\n" + statusEl.value;

      // 2. Injeta o script de processamento na página
      chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: async (accessToken) => {
          const sleep = (ms) => new Promise(r => setTimeout(r, ms));
          let pageIndex = 1;
          let hasNext = true;
          
          console.log("Iniciando loop de precificação...");

          // Garante que estamos na página 1 ou reseta se necessário (opcional, mantendo lógica do stock)
          const navButtons = Array.from(document.querySelectorAll('button'));
          const pageOneBtn = navButtons.find(b => b.textContent.trim() === '1');
          if (pageOneBtn && !pageOneBtn.disabled) {
             // Se não estiver na página 1, poderia clicar, mas vamos assumir fluxo contínuo
          }

          while (hasNext) {
            // Verifica sinal de parada (embora a variável isRunning esteja no popup, 
            // o script injetado roda isolado. O controle de parada abrupta aqui é mais complexo,
            // então o loop segue até acabar a página ou o popup ser fechado/recarregado,
            // mas implementaremos a lógica de paginação).
            
            console.log(`Processando página ${pageIndex}...`);

            // ============================================================
            // LÓGICA DE PROCESSAMENTO (EM BRANCO CONFORME SOLICITADO)
            // ============================================================
            
            // Aqui será implementada a leitura dos produtos e a lógica de precificação
            // utilizando o accessToken passado como argumento.
            
            await sleep(1000); // Placeholder de tempo de processamento

            // ============================================================
            // FIM DA LÓGICA DE PROCESSAMENTO
            // ============================================================

            // Navegação para próxima página
            const buttons = Array.from(document.querySelectorAll('button'));
            const nextBtn = buttons.find(b => {
              const txt = (b.textContent || '').trim();
              const aria = (b.getAttribute('aria-label') || '').toLowerCase();
              return txt === '>' || aria.includes('next') || aria.includes('próxim');
            });

            if (nextBtn && !nextBtn.disabled) {
              console.log("Navegando para próxima página...");
              nextBtn.click();
              await sleep(3000); // Aguarda carregamento da nova página
              pageIndex++;
            } else {
              console.log("Fim da paginação.");
              hasNext = false;
            }
          }

          return { pagesProcessed: pageIndex };
        },
        args: [token]
      }, (results) => {
        if (chrome.runtime.lastError) {
          console.error(chrome.runtime.lastError);
          statusEl.value = "Erro no script injetado: " + chrome.runtime.lastError.message + "\n" + statusEl.value;
        } else {
          statusEl.value = "Ciclo de precificação concluído.\n" + statusEl.value;
        }
        
        isRunning = false;
        btnStart.disabled = false;
        btnStop.disabled = true;
      });

    } catch (e) {
      console.error(e);
      statusEl.value = "Erro ao iniciar ciclo: " + e.message + "\n" + statusEl.value;
      btnStart.disabled = false;
    }
  };
});