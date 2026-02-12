document.addEventListener('DOMContentLoaded', async () => {
  const statusEl = document.getElementById('status');
  const cardEl = document.getElementById('product-card');
  const imgEl = document.getElementById('prod-img');
  const titleEl = document.getElementById('prod-title');
  const priceEl = document.getElementById('prod-price');
  const skuEl = document.getElementById('prod-sku');
  const eanEl = document.getElementById('prod-ean');
  const markupInput = document.getElementById('markup-input');
  const salePriceInput = document.getElementById('sale-price-input');
  const salePriceFreeShippingInput = document.getElementById('sale-price-free-shipping-input');
  const salePricePremiumInput = document.getElementById('sale-price-premium-input');
  const listingTypeInput = document.getElementById('listing_type_id');
  const descriptionInput = document.getElementById('description-input');
  const popupTitle = document.getElementById('popup-title');
  const titleContainer = document.getElementById('title-container');
  const titleInput = document.getElementById('title-input');
  const familyNameInput = document.getElementById('family-name-input');
  const familyNameContainer = document.getElementById('family-name-container');
  const categoryInput = document.getElementById('category-input');
  const btnPredictCat = document.getElementById('btn-predict-cat');
  const btnPostMl = document.getElementById('btn-post-ml');
  const mlStatus = document.getElementById('ml-status');
  const btnRetryDesc = document.getElementById('btn-retry-desc');
  const btnRetryFiscal = document.getElementById('btn-retry-fiscal');
  const btnOpenMl = document.getElementById('btn-open-ml');
  const specsContainer = document.getElementById('specs-container');
  const specsTableBody = document.querySelector('#specs-table tbody');
  const attributesContainer = document.getElementById('attributes-container');
  const dynamicAttributesDiv = document.getElementById('dynamic-attributes');
  const optionalAttributesContainer = document.getElementById('optional-attributes-container');
  const dynamicOptionalAttributesDiv = document.getElementById('dynamic-optional-attributes');
  
  // Elementos do Modal de Tooltip
  const tooltipModal = document.getElementById('tooltip-modal');
  const tooltipTitle = document.getElementById('tooltip-title');
  const tooltipText = document.getElementById('tooltip-text');
  const tooltipFonte = document.getElementById('tooltip-fonte');
  const tooltipClose = document.getElementById('tooltip-close');

  // Botão Voltar ao Menu
  const btnBackMenu = document.getElementById('btn-back-menu');
  if (btnBackMenu) {
    btnBackMenu.addEventListener('click', () => {
      window.location.href = 'menu_popup.html';
    });
  }

  // Helper para adicionar contador de caracteres
  const setupCharCounter = (inputEl, limit) => {
    if (!inputEl) return;
    
    const counterId = `counter-${inputEl.id}`;
    let counterEl = document.getElementById(counterId);
    
    if (!counterEl) {
      counterEl = document.createElement('div');
      counterEl.id = counterId;
      counterEl.style.fontSize = '11px';
      counterEl.style.textAlign = 'right';
      counterEl.style.marginTop = '2px';
      counterEl.style.color = '#666';
      inputEl.parentNode.insertBefore(counterEl, inputEl.nextSibling);
    }

    const updateCounter = () => {
      const len = inputEl.value.length;
      counterEl.textContent = `${len}/${limit}`;
      counterEl.style.color = len > limit ? '#d93025' : '#666';
    };

    inputEl.addEventListener('input', updateCounter);
    inputEl.updateCounter = updateCounter; // Expose for manual update
    updateCounter();
  };

  // Inicializa contadores (Limite 60 conforme validação de envio)
  if (titleInput) setupCharCounter(titleInput, 60);
  if (familyNameInput) setupCharCounter(familyNameInput, 60);

  // Reordena os campos de Categoria e Tipo de Anúncio para antes do Markup
  if (categoryInput && listingTypeInput && markupInput) {
    const categoryContainer = categoryInput.parentElement;
    const listingTypeContainer = listingTypeInput.parentElement;
    const markupContainer = markupInput.parentElement;
    const parent = markupContainer ? markupContainer.parentElement : null;

    if (parent && categoryContainer && listingTypeContainer && markupContainer) {
        parent.insertBefore(categoryContainer, markupContainer);
        parent.insertBefore(listingTypeContainer, markupContainer);
    }
  }

  if (tooltipClose) {
    tooltipClose.addEventListener('click', () => {
      tooltipModal.style.display = 'none';
    });
  }

  const showTooltip = (title, text) => {
    if (tooltipModal) {
      tooltipTitle.textContent = title;
      tooltipText.textContent = text;
      tooltipFonte.textContent = 'Fonte: Mercado Livre';
      tooltipModal.style.display = 'flex';
    } else {
      alert(`${title}\n\n${text}`);
    }
  };

  // Lógica do Acordeão
  const accordionHeaders = document.querySelectorAll('.accordion-header');
  accordionHeaders.forEach(header => {
    header.addEventListener('click', () => {
      const content = header.nextElementSibling;
      header.classList.toggle('active');
      content.classList.toggle('open');
    });
  });

  try {
    // 1. Obtém a aba alvo (suporta tabId passado via URL para automação)
    const urlParams = new URLSearchParams(window.location.search);
    const paramTabId = urlParams.get('tabId');
    const isAutoMode = urlParams.get('auto') === 'true';
    const adjustPhotos = urlParams.get('adjustPhotos') === 'true';
    const useStorage = urlParams.get('source') === 'storage';
    const newBuyerShipping = urlParams.get('newBuyerShipping') === 'true';
    const newFreeShipping = urlParams.get('newFreeShipping') === 'true';
    
    let tab;
    if (paramTabId && !useStorage) {
      tab = await chrome.tabs.get(parseInt(paramTabId));
    } else if (!useStorage) {
      [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    }

    if (!tab && !useStorage) {
      statusEl.textContent = 'Nenhuma aba ativa.';
      return;
    }

    // 2. Carrega configurações
    const response = await fetch(chrome.runtime.getURL('wdConfig.json'));
    const config = await response.json();

    if (config.MercadoLivreApps && Array.isArray(config.MercadoLivreApps) && config.MercadoLivreApps.length > 0) {
      const app = config.MercadoLivreApps[0]; // Seleciona a primeira aplicação
      config.MercadoLivreAppID = app.AppID;
      config.MercadoLivreSecret = app.Secret;
    }
    // ---------------------------------------

    let createdItemId = null;
    let lastAccessToken = null;
    let createdItemPermalink = null;
    let currentImages = []; // Estado local para as imagens
    let advByerShip = false;
    let advFreeShip = false;
    let advPremium = false;

    // Define o valor default do campo Majorar
    const defaultMarkup = config.Majorar !== undefined ? config.Majorar : 85;
    markupInput.value = defaultMarkup;

    // Configura campos fiscais baseados no regime
    const fiscalRegime = config.FiscalRegime || "Simples Nacional";
    if (fiscalRegime === "Simples Nacional") {
      document.getElementById('fiscal-simples').style.display = 'block';
    } else {
      document.getElementById('fiscal-normal').style.display = 'block';
    }
    document.getElementById('fiscal-origin-detail').value = 0; // Default

    // Carrega preferências fiscais salvas (Tipo e Detalhe de Origem)
    const result = await chrome.storage.local.get(['savedFiscalData', 'MercadoLivreUserID', 'user_product_seller', 'mlAccessToken']);
    
    if (result.savedFiscalData) {
      if (result.savedFiscalData.originType) {
        document.getElementById('fiscal-origin-type').value = result.savedFiscalData.originType;
      }
      if (result.savedFiscalData.originDetail !== undefined) {
        document.getElementById('fiscal-origin-detail').value = result.savedFiscalData.originDetail;
      }
      if (result.savedFiscalData.csosn) {
        document.getElementById('fiscal-csosn').value = result.savedFiscalData.csosn;
      }
    }
    // Carrega configurações persistidas que simulam a gravação no wdConfig.json
    if (result.MercadoLivreUserID) {
      config.MercadoLivreUserID = result.MercadoLivreUserID;
    }
    
    if (result.user_product_seller) {
      config.user_product_seller = result.user_product_seller;
    }

    // Atualiza visibilidade do campo Família do Produto
    if (!config.user_product_seller) {
      titleContainer.style.display = !config.user_product_seller ? 'block' : 'none';
    }

    if (config.user_product_seller) {
      familyNameContainer.style.display = config.user_product_seller ? 'block' : 'none';
    }

    // Recupera token salvo para carregar tipos de anúncio
    if (result.mlAccessToken) {
      lastAccessToken = result.mlAccessToken;
    }


    // 3. Obtém os dados (via Scripting ou Storage)
    let data = null;

    if (useStorage) {
      // Modo Automação sem aba: Lê do storage
      const storageResult = await chrome.storage.local.get('automation_current_data');
      data = storageResult.automation_current_data;
    } else {
      // Modo Manual: Executa script na aba
      await getValidToken(config);
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: scrapeProductData,
        args: [config.wdStructure, config.DescriptionExtractionTerms, config.user_product_seller]
      }); 
      
      if (chrome.runtime.lastError || !results || !results[0]) {
        statusEl.textContent = 'Erro ao ler página: ' + (chrome.runtime.lastError ? chrome.runtime.lastError.message : 'Sem resultado');
        return;
      }
      data = results[0].result;
    }


    // Bloco de processamento dos dados (comum para ambos os modos)
    (async () => {
      if (data) {
        // 4. Exibe os dados na interface
        currentImages = data.images ? [...data.images] : [];

        // Oculta a imagem de placeholder original
        imgEl.style.display = 'none';

        // --- Lógica de Imagens (Carrossel e Destaque) ---
        let imagesContainer = document.getElementById('images-container');
        if (!imagesContainer) {
          imagesContainer = document.createElement('div');
          imagesContainer.id = 'images-container';
          cardEl.insertBefore(imagesContainer, titleEl);
        }

        const renderImages = () => {
          imagesContainer.innerHTML = '';

          if (currentImages.length === 0) return;

          // 1. Foto Principal (Destaque)
          const mainWrapper = document.createElement('div');
          mainWrapper.className = 'main-image-wrapper';
          mainWrapper.innerHTML = `
            <span class="main-label">Foto principal</span>
            <img src="${currentImages[0]}" alt="Foto Principal">
          `;
          imagesContainer.appendChild(mainWrapper);

          // 2. Lista Reorganizável (Carrossel)
          const list = document.createElement('div');
          list.className = 'sortable-list';

          currentImages.forEach((url, index) => {
            const item = document.createElement('div');
            item.className = 'sortable-item';
            item.draggable = true;
            item.dataset.index = index;
            
            const img = document.createElement('img');
            img.src = url;
            item.appendChild(img);

            // Eventos de Drag and Drop
            item.addEventListener('dragstart', handleDragStart);
            item.addEventListener('dragover', handleDragOver);
            item.addEventListener('drop', handleDrop);
            item.addEventListener('dragend', handleDragEnd);

            list.appendChild(item);
          });

          imagesContainer.appendChild(list);
        };

        // Handlers de Drag and Drop
        let dragSrcIndex = null;

        function handleDragStart(e) {
          this.classList.add('dragging');
          dragSrcIndex = +this.dataset.index;
          e.dataTransfer.effectAllowed = 'move';
        }

        function handleDragOver(e) {
          if (e.preventDefault) e.preventDefault();
          return false;
        }

        function handleDrop(e) {
          if (e.stopPropagation) e.stopPropagation();
          const dragDestIndex = +this.dataset.index;

          if (dragSrcIndex !== dragDestIndex) {
            // Reordena o array
            const item = currentImages.splice(dragSrcIndex, 1)[0];
            currentImages.splice(dragDestIndex, 0, item);
            renderImages(); // Re-renderiza para atualizar a ordem visual e o destaque
          }
          return false;
        }

        function handleDragEnd(e) {
          this.classList.remove('dragging');
        }

        // Renderiza inicialmente
        renderImages();

        // Função para validar e reordenar imagens baseada no diagnóstico do ML
        const validateAndReorderImages = async (token) => {
          if (!currentImages || currentImages.length === 0) return;

          mlStatus.textContent = 'Validando qualidade das imagens...';
          mlStatus.textContent = 'Verificando dimensões e duplicatas...';
          mlStatus.style.color = '#666';

          // 1. Remove duplicatas e verifica dimensões (< 500px)
          const uniqueImages = [...new Set(currentImages)];
          
          const checkSize = (url) => new Promise(resolve => {
            const img = new Image();
            img.onload = () => resolve((img.width >= 500 && img.height >= 500) ? url : null);
            img.onerror = () => resolve(null); // Remove se der erro ao carregar
            img.src = url;
          });

          const validImages = (await Promise.all(uniqueImages.map(checkSize))).filter(url => url !== null);

          if (validImages.length !== currentImages.length) {
            currentImages = validImages;
            renderImages();
            mlStatus.textContent = 'Imagens filtradas (< 500px removidas).';
            await new Promise(r => setTimeout(r, 1000));
          }

          if (currentImages.length === 0) {
            mlStatus.textContent = 'Nenhuma imagem válida (>500px) encontrada.';
            mlStatus.style.color = '#e67e22';
            return;
          }

          mlStatus.textContent = 'Validando qualidade das imagens (API)...';

          const checkImageQuality = async (url) => {
            try {
              const result = await validateImageDiagnostic(token, url, categoryInput.value.trim());
              if (!result) return false;

              if (result.diagnostics) {
                // Considera válida se igual a 'empty'
                return result.diagnostics[0].action === 'empty';
              }
              return false;
            } catch (error) {
              console.error('Erro na validação de imagem:', error);
              return false;
            }
          };

          // Verifica as imagens sequencialmente até encontrar uma válida
          for (let i = 0; i < currentImages.length; i++) {
            const isValid = await checkImageQuality(currentImages[i]);
            if (isValid) {
              if (i > 0) {
                // Move a imagem válida para a primeira posição
                const validImage = currentImages.splice(i, 1)[0];
                currentImages.unshift(validImage);
                renderImages();
                mlStatus.textContent = 'Imagens reordenadas: Imagem principal selecionada.';
              } else {
                mlStatus.textContent = 'Imagem principal válida.';
              }
              setTimeout(() => { mlStatus.textContent = ''; }, 2000);
              return; // Encontrou e ajustou (ou já era a primeira), encerra
            }
          }

          mlStatus.textContent = 'Aviso: Nenhuma imagem atende aos critérios de qualidade.';
          mlStatus.style.color = '#e67e22';
        };

        // --- Funções de Persistência (Draft) ---
        const saveFormData = () => {
          if (!data.sku) return;
          const draft = {
            title: config.user_product_seller ? familyNameInput.value : titleInput.value,
            description: descriptionInput.value,
            markup: markupInput.value,
            salePrice: salePriceInput.value,
            salePriceFreeShipping: salePriceFreeShippingInput.value,
            listingTypeId: listingTypeInput.value,
            categoryId: categoryInput.value,
            fiscalNcm: document.getElementById('fiscal-ncm').value,
            attributes: {}
          };
          // Atributos dinâmicos
          document.querySelectorAll('#dynamic-attributes input, #dynamic-attributes select, #dynamic-optional-attributes input, #dynamic-optional-attributes select').forEach(input => {
            if (input.dataset.id) {
              draft.attributes[input.dataset.id] = input.type === 'checkbox' ? input.checked : input.value;
            }
          });
          const store = {};
          store[`draft_${data.sku}`] = draft;
          chrome.storage.local.set(store);
        };

        const attachSaveListeners = () => {
          const inputs = document.querySelectorAll('input, textarea, select');
          inputs.forEach(input => {
            input.removeEventListener('change', saveFormData);
            input.addEventListener('change', saveFormData);
          });
        };
        // ---------------------------------------

        statusEl.textContent = 'Dados capturados com sucesso.';
        cardEl.style.display = 'block';

            if (data.mlbCodes && data.mlbCodes.length > 0) {
              const warning = document.createElement('div');
              warning.style.cssText = 'background-color: #fff3cd; color: #856404; padding: 10px; margin-bottom: 10px; border: 1px solid #ffeeba; border-radius: 4px; font-size: 12px;';
              warning.innerHTML = `<strong>Atenção:</strong> SKU ${data.sku} já possui anúncios. (IDs: ${data.mlbCodes && data.mlbCodes.length > 0 ? data.mlbCodes.join(', ') : '' })`;
              cardEl.insertBefore(warning, cardEl.firstChild);

              // Habilita botões de envio avulso para produto existente
              createdItemId = data.mlbCodes[0].value;
              btnRetryDesc.style.display = 'block';
              btnRetryDesc.textContent = 'Atualizar descrição';
              btnRetryFiscal.style.display = 'block';
              btnRetryFiscal.textContent = 'Enviar Dados Fiscais';
            }

        // Preenche os dados básicos       
        //titleEl.textContent = data.title;
        skuEl.textContent = data.sku ? `SKU: ${data.sku}` : '';
        eanEl.textContent = data.ean ? `EAN: ${data.ean}` : '';
        priceEl.textContent = `Valor de Custo: ${data.costValue}`;
        
        // Determina a majoração dinâmica baseada no custo
        const costText = data.costValue || '';
        const cleanCost = costText.replace(/[^\d,]/g, '').replace(',', '.');
        const cost = parseFloat(cleanCost);

        if (!isNaN(cost) && config.MarkupRules && Array.isArray(config.MarkupRules)) {
          const rule = findMarkupRule(cost, config.MarkupRules);
          if (rule) {
            markupInput.value = rule.profitPercent;
          }
        }

        let calculationCount = 0;
        // Lógica de Cálculo do Valor de Venda
        const calculateSalePrice = async () => {
          let userId = config.MercadoLivreUserID;
          calculateSellerPackage();
          calculationCount++;
          window.priceLogsBuffer = []; // Limpa logs anteriores
          if (!btnPostMl.dataset.originalText) {
            btnPostMl.dataset.originalText = btnPostMl.textContent;
          }
          btnPostMl.disabled = true;
          btnPostMl.textContent = 'Aguarde...';
          try {
            // Validação: impede valores negativos
            if (markupInput.value < 0) {
              markupInput.value = 0;
            }


            const costText = data.costValue || '';
            const cleanCost = costText.replace(/[^\d,]/g, '').replace(',', '.');
            const cost = parseFloat(cleanCost);

          const rule = findMarkupRule(cost, config.MarkupRules);
            let varStepForAjust = rule.stepForAjust;
          if (rule) {
            let varStepForAjust = rule.stepForAjust;
          }

            if (!isNaN(cost)) {
              const markup = parseFloat(markupInput.value) || 0;
              const categoryId = categoryInput.value.trim();
              //const listingTypeId = listingTypeInput.value;

              if (lastAccessToken && categoryId) {

                const dimensions = {
                  height: 0,
                  width: 0,
                  length: 0,
                  weight: 0
                };

                const parseDim = (val) => {
                  if (!val) return '';
                  let num = parseFloat(val.replace(/[^\d.,]/g, '').replace(/,0+/g, ',').replace(',', '.'));
                  if (isNaN(num)) return '';
                  if (val.toLowerCase().includes('mm')) num /= 10;
                  else if (val.toLowerCase().includes('m') && !val.toLowerCase().includes('cm') && !val.toLowerCase().includes('mm')) num *= 100;
                  return num;
                };

                const parseWeightG = (val) => {
                  if (!val) return '';
                  let num = parseFloat(val.replace(/[^\d.,]/g, '').replace(',', '.'));
                  if (isNaN(num)) return '';

                  if (val.toLowerCase().includes('kg')) num /= 1000;

                  // Se estiver em grama e com valor inferior a 10, indicio de que deveria ser kilo
                  if (num < 10 && val.toLowerCase().includes('g') && !val.toLowerCase().includes('kg')) num *= 1000;

                  return num;
                };


                const findKey = (name) => Object.keys(data.specs).find(k => k.toUpperCase() === name);

                const getDimValue = (attrId, specName) => {
                  const input = document.querySelector(`input[data-id="${attrId}"]`);
                  //console.log(specName, input ? input : 'Input não encontrado');
                  if (input && input.value) return input.value;
                  const key = findKey(specName);
                  return key ? data.specs[key] : '';
                };

                //Obtem as dimensões e peso do pacote a ser enviado para o ML, dando prioridade para os campos preenchidos pelo usuário (caso existam), e em seguida, buscando nas especificações do produto
                dimensions.height = parseDim(getDimValue('SELLER_PACKAGE_HEIGHT', 'ALTURA'));
                dimensions.width = parseDim(getDimValue('SELLER_PACKAGE_WIDTH', 'LARGURA'));
                dimensions.length = parseDim(getDimValue('SELLER_PACKAGE_LENGTH', 'COMPRIMENTO'));
                dimensions.weight = parseWeightG(getDimValue('SELLER_PACKAGE_WEIGHT', 'PESO'));

                const hasDimensions = dimensions.height > 0 && dimensions.width > 0 && dimensions.length > 0 && dimensions.weight > 0;

                const isNewProduct = !(data.mlbCodes && data.mlbCodes.length > 0);

                // Default 50% markup para cálculo inicial
                let priceForCalculation = cost * 1.5; 

                // CLASSICO - FRETE COMPRADOR
                try {
                  let currentListingType = 'gold_special'
                  // CLASSICO - Calcula preço com frete pago pelo COMPRADOR
                  if (rule.gold_special){
                    const suggestion = await makeTargetPrice(userId, 0, 1, lastAccessToken, priceForCalculation, config.FiscalTotalTax, cost, markup, currentListingType, categoryId, config, hasDimensions ? dimensions : undefined, false, varStepForAjust);
                    salePriceInput.value = suggestion.newPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                    // Fecha se preço resultar em projuizo
                    advByerShip = true;
                    if (suggestion && suggestion.netProfitPercent < 0) {
                      salePriceInput.value += ' -> PREJUIZO! Não será publicado.';
                      advByerShip = false;
                    }else{
                      //Verifica se o frete para comprador é viável para o produto, caso contrário, desabilita essa opção
                      //let mandatoryAttributs = hasdimensions ? dimensions : undefined;
                      //let mandatoryAttributs = getMandatoryAttributes();
                      //mandatoryAttributs = Object.assign(mandatoryAttributs || {}, getMandatoryAttributes());
                      //advByerShip = byerCanPayShip(userId, categoryId, suggestion.newPrice, lastAccessToken, currentListingType, mandatoryAttributs, dimensions, familyNameInput.value.trim());
                    }
                  }else{
                    salePriceInput.value = 'Não será publicado. (Regra de markup não permite)';
                    advByerShip = false;
                  }

                  if(rule.gold_special && (!isAutoMode && !advByerShip && suggestion && suggestion.netProfitPercent < 0)){
                      console.log('ERRO', 'O calculo da precificação resultará em PREJUIZO! SKU '+data.sku+' não publicado.');
                  }


                } catch (e) {
                  //const salePrice = cost * (1 + markup / 100);
                  salePriceInput.value = 'ERRO'; // salePrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                  console.error('Erro ao calcular preço - CLASSICO - FRETE COMPRADOR:', e);
                }

                // CLASSICO - FRETE GRATIS PARA COMPRADOR
                try {
                  let currentListingType = 'gold_special'

                  // CLASSICO - Calcula preço GRÁTIS para COMPRADOR
                  if (rule.gold_special_freeship){
                    const suggestionFreeShip = await makeTargetPrice(userId, 0, 1, lastAccessToken, priceForCalculation, config.FiscalTotalTax, cost, markup, currentListingType, categoryId, config, hasDimensions ? dimensions : undefined, true, varStepForAjust);
                    salePriceFreeShippingInput.value = suggestionFreeShip.newPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                    advFreeShip = true;
                    if (suggestionFreeShip && suggestionFreeShip.netProfitPercent < 0) {
                      salePriceFreeShippingInput.value += ' -> PREJUIZO! Não será publicado.';
                      advFreeShip = false;
                    }
                  }else{
                    salePriceFreeShippingInput.value = 'Não será publicado. (Regra de markup não permite)';
                    advFreeShip = false;
                  }


                  if(rule.gold_special_freeship && (!isAutoMode && !advFreeShip && suggestionFreeShip && suggestionFreeShip.netProfitPercent < 0)){
                    alert('*** O calculo da precificação CLASSICO FRETE GRÁTIS resultou em PREJUIZO! SKU '+data.sku+' não publicado.');
                    btnPostMl.disabled = !advByerShip && !advFreeShip;
                  }

                } catch (e) {
                  //const salePrice = cost * (1 + markup / 100);
                  salePriceInput.value = 'ERRO'; // salePrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                  console.error('Erro ao calcular preço - CLASSICO - FRETE GRATIS COMPRADOR:', e);
                }

                // PREMIUM
                try {
                  let currentListingType = 'gold_pro'

                  // PREMIUM
                  if (rule.gold_pro){
                    const suggestionPremium = await makeTargetPrice(userId, 0, 1, lastAccessToken, priceForCalculation, config.FiscalTotalTax, cost, markup, currentListingType, categoryId, config, hasDimensions ? dimensions : undefined, true, varStepForAjust);
                    salePricePremiumInput.value = suggestionPremium.newPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                    advPremium = true;
                    if (suggestionPremium && suggestionPremium.netProfitPercent < 0) {
                      salePricePremiumInput.value += ' -> PREJUIZO! Não será publicado.';
                      advPremium = false;
                    }
                  }else{
                    salePricePremiumInput.value = 'Não será publicado. (Regra de markup não permite)';
                    advPremium = false;
                  }

                  if(rule.gold_pro && (!isAutoMode && !advPremium && suggestionPremium && suggestionPremium.netProfitPercent < 0)){
                    alert('*** O calculo da precificação PREMIUM resultou em PREJUIZO! SKU '+data.sku+' não publicado.');
                    btnPostMl.disabled = !advByerShip && !advFreeShip && !advPremium;
                  }


                } catch (e) {
                  //const salePrice = cost * (1 + markup / 100);
                  salePricePremiumInput.value = 'ERRO'; 
                  console.error('Erro ao calcular preço - PREMIUM:', e);
                }
                
              } else {
                //const salePrice = cost * (1 + markup / 100);
                  salePriceInput.value = 'ERRO'; // salePrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                  salePriceFreeShippingInput.value = 'ERRO'; //salePrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                  salePricePremiumInput.value = 'ERRO'; 
                  console.log('ERRO', 'Faltam dados para calcular preços de venda.');
              }
            }
          } finally {
            calculationCount--;
            if (calculationCount <= 0) {
              btnPostMl.disabled = false;
              if (btnPostMl.dataset.originalText) {
                btnPostMl.textContent = btnPostMl.dataset.originalText;
              }
            }
          }
        };

        const calculateSellerPackage = async () => {
          const packageWeight = document.querySelector('input[data-id="SELLER_PACKAGE_WEIGHT"]');
          const productWeight = document.querySelector('input[data-id="WEIGHT"]');
          if (packageWeight && productWeight && productWeight.value) {
            const valStr = String(productWeight.value);
            const valNum = parseFloat(valStr.replace(/[^\d.,]/g, '').replace(',', '.'));
            if (!isNaN(valNum)) {
               packageWeight.value = (valNum).toFixed(0) + ' g';
            }
          }
        };

        // Preenche o Título editável
        titleInput.value = data.title || '';
        if (titleInput.updateCounter) titleInput.updateCounter();
        popupTitle.textContent = data.originalTitle.trim() || '';

        // Preenche Família do Produto com o Título
        familyNameInput.value = data.title || '';
        if (familyNameInput.updateCounter) familyNameInput.updateCounter();

        // Preenche a descrição
        descriptionInput.value = data.description || '';

        
        // Calcula inicialmente e adiciona listener para recálculo ao alterar a porcentagem
        calculateSalePrice();
        markupInput.addEventListener('input', calculateSalePrice);
        categoryInput.addEventListener('change', calculateSalePrice);
        listingTypeInput.addEventListener('change', calculateSalePrice);


        // Preenche NCM se encontrado nas especificações
        if (data.specs) {
          const ncmKey = Object.keys(data.specs).find(key => key.toUpperCase() === 'NCM');
          if (ncmKey) {
            document.getElementById('fiscal-ncm').value = data.specs[ncmKey];
          }

          // Preenche Peso Líquido e Bruto se encontrado nas especificações
          const pesoKey = Object.keys(data.specs).find(key => key.toUpperCase() === 'PESO');
          if (pesoKey) {
            const pesoValue = data.specs[pesoKey]; // ex: "500 g", "1.2 kg"
            
            // Extrai o valor numérico
            const numericMatch = pesoValue.match(/[\d.,]+/);
            if (numericMatch) {
              let weight = parseFloat(numericMatch[0].replace(',', '.'));
              
              // Converte para kg se a unidade for gramas (e não kg)
              if (weight > 9 && pesoValue.toLowerCase().includes('g') && !pesoValue.toLowerCase().includes('kg')) {
                weight = weight / 1000;
              }
              
              if (!isNaN(weight)) {
                document.getElementById('fiscal-net-weight').value = weight;
                document.getElementById('fiscal-gross-weight').value = weight;
              }
            }
          }
        }

        // Função para carregar atributos da categoria
        const   loadCategoryAttributes = async (categoryId) => {
          try {
            dynamicAttributesDiv.innerHTML = 'Carregando atributos...';
            attributesContainer.style.display = 'block';
            if (optionalAttributesContainer) {
              optionalAttributesContainer.style.display = 'none';
              dynamicOptionalAttributesDiv.innerHTML = '';
            }
            // Usa função do helper
            const attributes = await getCategoryAttributes(categoryId);

            //console.log('Atributos da categoria:', attributes);

            // Filtra atributos obrigatórios (required) e que não são somente leitura
            const requiredAttrsFiltred = attributes.filter(a => a.tags && (a.tags.required || a.tags.catalog_required) && !a.tags.read_only);
            const requiredAttrs = requiredAttrsFiltred.sort((a, b) => a.attribute_group_id.localeCompare(b.attribute_group_id));
            
            // Filtra atributos opcionais (não required e não read_only)
            const optionalAttrsFiltred = attributes.filter(a => (!a.tags || (!a.tags.required && !a.tags.catalog_required)) && (!a.tags || !a.tags.read_only));
            const optionalAttrs = optionalAttrsFiltred.sort((a, b) => a.attribute_group_id.localeCompare(b.attribute_group_id));
            
            dynamicAttributesDiv.innerHTML = '';

            // Função auxiliar para renderizar inputs
            const renderAttrs = (attrs, container) => {
              attrs.forEach(attr => {
              const div = document.createElement('div');
              div.style.marginBottom = '8px';
              
              // Container do Label + Tooltip
              const labelContainer = document.createElement('div');
              labelContainer.style.display = 'flex';
              labelContainer.style.alignItems = 'center';
              labelContainer.style.marginBottom = '2px';

              const label = document.createElement('label');
              label.textContent = attr.name;
              label.style.fontSize = '12px';
              label.style.marginRight = '5px';
              
              labelContainer.appendChild(label);

              // Tooltip
              if (attr.tooltip) {
                const tooltipBtn = document.createElement('span');
                tooltipBtn.textContent = '?';
                tooltipBtn.style.cursor = 'pointer';
                tooltipBtn.style.backgroundColor = '#eee';
                tooltipBtn.style.borderRadius = '50%';
                tooltipBtn.style.width = '16px';
                tooltipBtn.style.height = '16px';
                tooltipBtn.style.display = 'inline-flex';
                tooltipBtn.style.justifyContent = 'center';
                tooltipBtn.style.alignItems = 'center';
                tooltipBtn.style.fontSize = '11px';
                tooltipBtn.style.color = '#555';
                tooltipBtn.style.fontWeight = 'bold';
                tooltipBtn.title = 'Clique para ver mais informações';
                
                tooltipBtn.addEventListener('click', () => {
                  showTooltip(attr.name, attr.tooltip);
                });
                labelContainer.appendChild(tooltipBtn);
              }

              let input;
              // Verifica value_type para definir o tipo de input
              if (attr.value_type === 'boolean') {
                input = document.createElement('input');
                input.type = 'checkbox';
              } else {
                input = document.createElement('input');
                if (attr.value_type === 'number' || attr.value_type === 'integer') {
                  input.type = 'number';
                } else {
                  input.type = 'text';
                }

                

              }

              input.dataset.id = attr.id; // Salva o ID do atributo

              if (attr.id === 'WEIGHT') {
                input.addEventListener('change', calculateSalePrice);
              }

              input.style.width = '100%';
              input.style.width = input.type === 'checkbox' ? 'auto' : '100%';
              input.style.padding = '5px';
              input.style.border = '1px solid #ccc';
              input.style.borderRadius = '4px';
              input.style.boxSizing = 'border-box';

              // Validações de tamanho
              if (attr.value_max_length > 0) {
                input.maxLength = attr.value_max_length;
              }
              if (attr.value_min_length > 0) {
                input.setAttribute('minlength', attr.value_min_length);
                input.addEventListener('blur', function() {
                  if (this.value && this.value.length < attr.value_min_length) {
                    alert(`O campo "${attr.name}" requer no mínimo ${attr.value_min_length} caracteres.`);
                  }
                });
              }

              // Implementa sugestões (autocomplete) se houver valores definidos na API
              if (attr.values && attr.values.length > 0 && input.tagName === 'INPUT') {
                const datalistId = `list-${attr.id}`;
                const datalist = document.createElement('datalist');
                datalist.id = datalistId;

                attr.values.forEach(val => {
                  const option = document.createElement('option');
                  option.value = val.name;
                  datalist.appendChild(option);
                });
                div.appendChild(datalist);
                input.setAttribute('list', datalistId);

                // Validação: se não permitir valores customizados, força a escolha da lista
                if (attr.tags && attr.tags.allow_custom_value === false) {
                  input.addEventListener('change', (e) => {
                    const val = e.target.value;
                    const exists = attr.values.some(v => v.name.toLowerCase() === val.toLowerCase());
                    if (val && !exists) {
                      alert(`O valor "${val}" não é permitido para o atributo "${attr.name}".\nSelecione uma das opções sugeridas.`);
                      e.target.value = '';
                    }
                  });
                }
              }

              //alert(JSON.stringify(data.specs));

              // Tenta preencher automaticamente com base nas specs capturadas
              let valueToFill = '';
              if (data.specs) {
                // Procura por mapeamento (agora um array) ou nome igual
                const specEntry = Object.entries(data.specs).find(([key, value]) => {
                  const mappedIds = config.MercadoLivreAttributesMap && config.MercadoLivreAttributesMap[key];
                  return (mappedIds && mappedIds.find(id => id === attr.id)) || key.toUpperCase() === attr.id.toUpperCase();
                });
                if (specEntry) {
                  if (attr.id === 'SELLER_PACKAGE_WEIGHT' ) {
                    valueToFill = (specEntry[1].replace('g','').replace('k','')+'g').replace('.',','); //Pacote do vendedor aprox. 10% peso total informado.
                  }else
                  valueToFill = specEntry[1];
                }
              }

              // Define valor padrão "Unidade" para SALE_FORMAT se ainda estiver vazio
              if (attr.id === 'SALE_FORMAT' && !valueToFill) {
                valueToFill = 'Unidade';
              }

              // Preenche o campo SOMENTE se ele estiver vazio/não selecionado
              if (valueToFill) {
                if (input.type === 'checkbox') {
                  if (!input.checked) {
                    input.checked = ['sim', 'true', 's', 'yes'].includes(String(valueToFill).toLowerCase());
                  }
                } else if (!input.value) {
                  input.value = valueToFill;
                }
              }
              
              if (attr.value_type === 'boolean') {
                div.style.display = 'flex';
                div.style.alignItems = 'center';
                labelContainer.style.marginBottom = '0';
                input.style.marginRight = '5px';
                div.appendChild(input);
                div.appendChild(labelContainer);
              } else {
                div.appendChild(labelContainer);
                div.appendChild(input);
              }
              container.appendChild(div);
            });
            };

            if (requiredAttrs.length === 0) {
              dynamicAttributesDiv.innerHTML = '<span style="font-size:11px; color:#666;">Nenhum atributo obrigatório extra.</span>';
            } else {
              renderAttrs(requiredAttrs, dynamicAttributesDiv);
            }

            // Renderiza atributos opcionais se houver
            if (optionalAttrs.length > 0 && optionalAttributesContainer && dynamicOptionalAttributesDiv) {
              optionalAttributesContainer.style.display = 'block';
              renderAttrs(optionalAttrs, dynamicOptionalAttributesDiv);
            } else if (optionalAttributesContainer) {
              optionalAttributesContainer.style.display = 'none';
            }

            // Anexa listeners aos novos inputs dinâmicos para salvar alterações
            attachSaveListeners();
          } catch (e) {
            console.error(e);
            dynamicAttributesDiv.innerHTML = 'Erro ao carregar atributos.';
          }
        };

        // Listener para o botão de Predição de Categoria

        attachSaveListeners(); // Anexa listeners iniciais
        // ----------------------------

        const predictCategoryOld = async (isAuto = false) => {
          const originalText = btnPredictCat.textContent;
          btnPredictCat.textContent = 'Buscando...';
          btnPredictCat.disabled = true;

          try {
            
            const queryTitle = config.user_product_seller ? familyNameInput.value : titleInput.value;
            // Usa função do helper
            const result = await predictCategory(queryTitle);

            // Obtém ou cria o elemento para exibir o nome da categoria
            let categoryNameDisplay = document.getElementById('category-name-display');
            if (!categoryNameDisplay) {
              categoryNameDisplay = document.createElement('div');
              categoryNameDisplay.id = 'category-name-display';
              categoryNameDisplay.style.cssText = 'font-size: 13px; color: #666; margin-top: -6px;';
              categoryInput.parentElement.insertBefore(categoryNameDisplay, categoryInput.nextSibling);
            }

            if (result && result.length > 0 && result[0].category_id) {
              categoryInput.value = result[0].category_id;
              categoryNameDisplay.textContent = 'Nome Categoria: ' + result[0].category_name + '\n\n\n'|| '';
              await loadCategoryAttributes(result[0].category_id);
            } else {
              categoryNameDisplay.textContent = ''; // Limpa se não encontrar
              if (!isAuto) alert('Categoria não encontrada para este título.');
            }
          } catch (error) {
            console.error('Erro ao predizer categoria:', error);
            if (!isAuto) alert('Erro ao consultar API do MercadoLivre.');
          } finally {
            btnPredictCat.textContent = originalText;
            btnPredictCat.disabled = false;
          }
        };

        btnPredictCat.addEventListener('click', () => predictCategoryOld(false));

        // Predição automática inicial
        if (data.title && !categoryInput.value) {
          await predictCategoryOld(true);
        }

        // Valida imagens após ter os dados necessários
        if (lastAccessToken && typeof validateAndReorderImages === 'function') {
          validateAndReorderImages(lastAccessToken);
        }

        // Carrega tipos de anúncio e calcula o preço inicial
        await calculateSalePrice();

        
        // --- Lógica de Automação (Auto-Post) ---
        if (isAutoMode) {
          if (adjustPhotos) {
            console.log('Modo Automação: Pausado para ajuste de fotos.');
            mlStatus.textContent = 'Automação: Pausado para ajuste manual. Clique em "Cadastrar" para continuar.';
          } else {
            console.log('Modo Automação Ativo. Iniciando processo de postagem...');
            mlStatus.textContent = 'Automação: Aguardando predição e validação...';
            
            // Loop de verificação para garantir que o botão esteja habilitado (cálculo de preço finalizado)
            const checkInterval = setInterval(() => {
              
              if (!btnPostMl.disabled && categoryInput.value && (config.user_product_seller ? familyNameInput.value : titleInput.value)) {
                clearInterval(checkInterval);
                console.log('Automação: Clicando em Cadastrar...');
                btnPostMl.click();
              }
            }, 1000);

            // Timeout de segurança (15 segundos)
            setTimeout(() => {
              
              if (btnPostMl.style.display !== 'none' && (!categoryInput.value || (config.user_product_seller ? !familyNameInput.value : !titleInput.value) || btnPostMl.disabled)) {
                clearInterval(checkInterval);
                console.error('Automação: Campos obrigatórios não preenchidos a tempo ou cálculo travado.');
                chrome.runtime.sendMessage({ 
                  action: 'automation_item_complete', 
                  status: 'error', 
                  message: 'Campos obrigatórios incompletos ou cálculo de preço pendente' 
                });
              }
            }, 15000);
          }
        }

        // Listener para o botão de retry da descrição
        btnRetryDesc.addEventListener('click', async () => {
          if (!createdItemId) return;
          
          const isUpdate = btnRetryDesc.textContent === 'Atualizar descrição';
          btnRetryDesc.style.display = 'none';
          mlStatus.textContent = `Retentando descrição para ${createdItemId}...`;
          mlStatus.style.color = '#666';

          try {
            const accessToken = await getValidToken(config);
            // Usa função do helper
            await setItemDescription(createdItemId, accessToken, config.MercadoLivreAppID, descriptionInput.value, isUpdate ? 'PUT' : 'POST');

            if (true) { // Se não lançou erro
              mlStatus.textContent = 'Descrição atualizada com sucesso!';
              mlStatus.style.color = 'green';
            }
          } catch (e) {
            mlStatus.textContent = 'Erro de rede ao retentar.';
            mlStatus.style.color = 'red';
            btnRetryDesc.style.display = 'block';
            // Se o erro veio do helper com mensagem
            if (e.message) {
               mlStatus.textContent = `Falha novamente: ${e.message}`;
               mlStatus.style.color = '#e67e22';
            }
          }
        });

        // Função para enviar dados fiscais
        const sendFiscalData = async (itemId, accessToken) => {
          try {
            mlStatus.textContent = `Enviando dados fiscais para ${itemId}...`;
            
            // Coleta dados dos inputs
            const ncm = document.getElementById('fiscal-ncm').value.trim();

            if (!/^\d{8}$/.test(ncm)) {
              throw new Error('NCM inválido. Deve conter exatamente 8 dígitos numéricos.');
            }

            const originType = document.getElementById('fiscal-origin-type').value;
            const originDetail = document.getElementById('fiscal-origin-detail').value;
            const csosn = document.getElementById('fiscal-csosn').value.trim();
            const taxRuleId = document.getElementById('fiscal-tax-rule').value.trim();
            const cest = document.getElementById('fiscal-cest').value.trim();
            const fci = document.getElementById('fiscal-fci').value.trim();
            const netWeight = document.getElementById('fiscal-net-weight').value;
            const grossWeight = document.getElementById('fiscal-gross-weight').value;
            let anvisa = document.getElementById('fiscal-anvisa').value.trim();
            const exemptionReason = document.getElementById('fiscal-exemption').value.trim();

            // Validações Fiscais
            if (fci && !['3', '5', '8'].includes(originDetail)) {
              console.warn('FCI ignorado: origin_detail não é 3, 5 ou 8.');
            }

            // Lógica Anvisa
            let finalAnvisa = anvisa;
            let finalExemption = exemptionReason;

            if (anvisa.toUpperCase() === 'ISENTO') {
              finalAnvisa = 'ISENTO';
              if (!finalExemption) {
                throw new Error('Motivo de isenção Anvisa é obrigatório quando código é ISENTO.');
              }
            } else if (anvisa && /^\d+$/.test(anvisa)) {
              // Preenche com zeros à esquerda até 13 dígitos
              finalAnvisa = anvisa.padStart(13, '0');
              finalExemption = ''; // Não deve ser preenchido se for numérico
            }

            // Monta objeto tax_information
            const taxInfo = {
              ncm: ncm,
              origin_type: originType,
              origin_detail: originDetail,
              cest: cest || undefined,
              fci: (fci && ['3', '5', '8'].includes(originDetail)) ? fci : undefined,
              ean: data.ean ? data.ean.replace(/\D/g, '') : undefined,
              med_anvisa_code: finalAnvisa || undefined,
              med_exemption_reason: finalExemption || undefined,
              net_weight: netWeight || undefined,
              gross_weight: grossWeight || undefined
            };

            // Adiciona campos específicos de regime
            if (fiscalRegime === "Simples Nacional") {
              if (csosn) taxInfo.csosn = csosn;
            } else {
              if (taxRuleId) taxInfo.tax_rule_id = taxRuleId;
            }

            const fiscalPayload = {
              item_id: itemId,
              sku: data.sku,
              title: data.title,
              cost: parseFloat(data.costValue ? data.costValue.replace(/[^\d,]/g, '').replace(',', '.') : 0),
              measurement_unit: "UN", // Default conforme solicitado
              type: "single", // Default conforme solicitado
              tax_information: taxInfo
            };

            //alert(JSON.stringify(fiscalPayload));

            // Salva dados fiscais comuns para preenchimento automático futuro
            chrome.storage.local.set({
              savedFiscalData: {
                originType: originType,
                originDetail: originDetail,
                csosn: csosn
              }
            });

            // Usa função do helper
            await sendFiscalInformation(accessToken, fiscalPayload);



            return true;
          } catch (e) {
            console.error('Erro Fiscal:', e);
            // Se os dados fiscais do SKU já existirem, considera sucesso silencioso
            if (isAutoMode && e.message.includes('There is already a sku')) {
              return true;
            }
            // Em modo de automação, não exibe alerta para não travar o fluxo
            if (!isAutoMode) {
              // alert('Erro ao enviar dados fiscais: ' + e.message);
            }
            return false;
          }
        };

        // Listener para o botão de retry fiscal
        btnRetryFiscal.addEventListener('click', async () => {
          if (!createdItemId) return;
          btnRetryFiscal.style.display = 'none';
          
          const accessToken = await getValidToken(config);
          const success = await sendFiscalData(createdItemId, accessToken);
          if (success) {
            mlStatus.textContent = 'Dados fiscais enviados com sucesso!';
            mlStatus.style.color = 'green';
          } else {
            mlStatus.textContent = 'Falha ao reenviar dados fiscais.';
            mlStatus.style.color = '#e67e22';
            btnRetryFiscal.style.display = 'block';
          }
        });

        // Listener para o botão de abrir no ML
        btnOpenMl.addEventListener('click', () => {
          if (createdItemPermalink) {
            chrome.tabs.create({ url: createdItemPermalink });
          }
        });

        // Listener para o botão do MercadoLivre
        btnPostMl.addEventListener('click', async () => {
          mlStatus.textContent = 'Autenticando...';
          mlStatus.style.color = '#666';
          btnOpenMl.style.display = 'none';
          btnRetryFiscal.style.display = 'none';

          const categoryId = categoryInput.value.trim();
          if (!categoryId) {
            mlStatus.textContent = 'Erro: ID da Categoria é obrigatório.';
            mlStatus.style.color = 'red';
            return;
          }

          try {
            // 1. Realiza a autenticação OAuth para obter o Token
            const accessToken = await getValidToken(config);
            lastAccessToken = accessToken;
            
            // Recupera UserID do storage (salvo pelo getValidToken/authenticate)
            const userId = (await chrome.storage.local.get(['MercadoLivreUserID'])).MercadoLivreUserID || config.MercadoLivreUserID;

            // Grava User_ID no storage (simulando gravação no wdConfig.json)
            chrome.storage.local.set({ MercadoLivreUserID: userId });
            config.MercadoLivreUserID = userId;

            // Obtém user_product_seller se não estiver definido
            if (!config.user_product_seller) {
              try {
                const userData = await getUserDetails(userId, accessToken);
                // Verifica se a tag 'user_product_seller' existe no array de tags do usuário
                const hasTag = userData.tags && userData.tags.includes('user_product_seller');
                
                if (hasTag) {
                  config.user_product_seller = true; // Marca como ativo
                  chrome.storage.local.set({ user_product_seller: true });
                }
              } catch (err) {
                console.error('Erro ao obter dados do usuário:', err);
              }
              alert(JSON.stringify(userData));
            }


            mlStatus.textContent = 'Enviando produto...';

            // Prepara o preço (remove R$, pontos e troca vírgula por ponto)
            const priceStr = salePriceInput.value.replace(/[^\d,]/g, '').replace(',', '.');
            const price = parseFloat(priceStr) || 0;
            const priceFreeShipStr = salePriceFreeShippingInput.value.replace(/[^\d,]/g, '').replace(',', '.');
            const priceFreeShip = parseFloat(priceFreeShipStr) || 0;
            const pricePremiumStr = salePricePremiumInput.value.replace(/[^\d,]/g, '').replace(',', '.');
            const pricePremium = parseFloat(pricePremiumStr) || 0;

            const finalTitle = config.user_product_seller ? familyNameInput.value.trim() : titleInput.value.trim();
            if (!finalTitle) {
              alert('O título é obrigatório.');
              mlStatus.textContent = 'Erro: Título obrigatório.';
              mlStatus.style.color = 'red';
              return;
            }

            let maxLength = config.user_product_seller ? 60 : 60;
            if (finalTitle.length > maxLength) {
              alert(`O ${config.user_product_seller ? '"Nome da Família"' : '"Título"'} possui ${finalTitle.length} caracteres. O máximo permitido é ${maxLength}.`);
              mlStatus.textContent = 'Erro: Título muito longo.';
              mlStatus.style.color = 'red';
              return;
            }

            // Prepara imagens
            // Usa currentImages para respeitar a ordem definida pelo usuário
            const pictures = currentImages.slice(0, 12).map(url => ({ source: url }));

            // Prepara atributos: Mescla specs existentes com os campos dinâmicos
            const attributesMap = new Map();

            // Adiciona SKU e EAN
            if (data.sku) {
              const key = 'SKU';
              const attributeIds = (config.MercadoLivreAttributesMap && config.MercadoLivreAttributesMap[key]) ? config.MercadoLivreAttributesMap[key] : [key];
              attributeIds.forEach(attributeId => {
                attributesMap.set(attributeId, { id: attributeId, value_name: data.sku });
              });
            }

            // 1. Adiciona specs capturadas (base)
            Object.entries(data.specs || {}).forEach(([key, value]) => {
              const attributeIds = (config.MercadoLivreAttributesMap && config.MercadoLivreAttributesMap[key]) ? config.MercadoLivreAttributesMap[key] : [key];
              attributeIds.forEach(attributeId => {
                attributesMap.set(attributeId, { id: attributeId, value_name: value });
              });
            });


            if (data.ean) {

              const cleanEan = data.ean.replace(/\D/g, '');
              if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(cleanEan)) {
              //  mlStatus.textContent = 'Erro: GTIN/EAN inválido.';
              //  mlStatus.style.color = 'red';
                if (!confirm(`O GTIN/EAN "${data.ean}" é inválido.\nDeve conter 8, 12, 13 ou 14 dígitos numéricos. Deseja continuar?`)) {
                  return;
                }
              }

              const key = 'EAN';
              const attributeIds = (config.MercadoLivreAttributesMap && config.MercadoLivreAttributesMap[key]) ? config.MercadoLivreAttributesMap[key] : [key];
              attributeIds.forEach(attributeId => {
                attributesMap.set(attributeId, { id: attributeId, value_name: cleanEan });
              });
            }

            // 2. Adiciona/Sobrescreve com atributos dinâmicos do formulário
            //const dynamicInputs = dynamicAttributesDiv.querySelectorAll('input');
            const dynamicInputs = dynamicAttributesDiv.querySelectorAll('input, select');
            dynamicInputs.forEach(input => {
              if (input.type === 'checkbox') {
                attributesMap.set(input.dataset.id, { id: input.dataset.id, value_name: input.checked ? 'Sim' : 'Não' });
              } else if (input.value.trim()) {
                attributesMap.set(input.dataset.id, { id: input.dataset.id, value_name: input.value.trim() });
              }
            });

            // Adiciona atributos opcionais preenchidos
            if (dynamicOptionalAttributesDiv) {
              //const optionalInputs = dynamicOptionalAttributesDiv.querySelectorAll('input');
              const optionalInputs = dynamicOptionalAttributesDiv.querySelectorAll('input, select');
              optionalInputs.forEach(input => {
                if (input.type === 'checkbox') {
                  attributesMap.set(input.dataset.id, { id: input.dataset.id, value_name: input.checked ? 'Sim' : 'Não' });
                } else if (input.value.trim()) {
                  if (input.dataset.id === 'WEIGHT') {
                    attributesMap.set(input.dataset.id, { id: input.dataset.id, value_name: Math.ceil(parseFloat(input.value.trim()))+' g'});
                  }
                  else if (input.dataset.id === 'SELLER_PACKAGE_WEIGHT') {
                    attributesMap.set(input.dataset.id, { id: input.dataset.id, value_name: Math.ceil(parseFloat(input.value.trim()))+' g'});
                  } else if (input.dataset.id === 'LENGTH' ||
                      input.dataset.id === 'WIDTH' ||
                      input.dataset.id === 'HEIGHT' ||
                      input.dataset.id === 'SELLER_PACKAGE_LENGTH' ||
                      input.dataset.id === 'SELLER_PACKAGE_HEIGHT' ||
                      input.dataset.id === 'SELLER_PACKAGE_WIDTH') {
                      attributesMap.set(input.dataset.id, { id: input.dataset.id, value_name: Math.ceil(parseFloat(input.value.trim())) + ' cm' });

                  }
                  else {
                  attributesMap.set(input.dataset.id, { id: input.dataset.id, value_name: input.value.trim() });  
                  }
                }
              });
            }

            // Regra: Se SALE_FORMAT for "Unidade", define UNITS_PER_PACK como 1
            const saleFormat = attributesMap.get('SALE_FORMAT');
            if (saleFormat && saleFormat.value_name === 'Unidade') {
              attributesMap.set('UNITS_PER_PACK', { id: 'UNITS_PER_PACK', value_name: 1 });
            }

            const finalAttributes = Array.from(attributesMap.values());

            // Monta o payload
            const payload = {
              category_id: categoryId,
              price: price,
              currency_id: "BRL",
              available_quantity: 500,
              buying_mode: "buy_it_now",
              listing_type_id: listingTypeInput.value,
              condition: "new",
              pictures: pictures,
              attributes: finalAttributes
            };

            if (config.user_product_seller) {
              payload.family_name = finalTitle;
            } else {
              payload.title = finalTitle;
            }

            // Usa função do helper
            let result;
            let resultFreeShip;
            let resultPremium;
            let itemsId = [];
            if (data.mlbCodes && data.mlbCodes.length > 0) {
              const mlbCode = data.mlbCodes[0];
              mlStatus.textContent = `Atualizando anúncio ${mlbCode}...`;
              result = await putItem(accessToken, config.MercadoLivreAppID, payload, mlbCode);
            } else {
              // Envia POST do anuncio CLASSICO com frete PAGO pelo COMPRADOR
              if (advByerShip) {
                payload.price = price;
                payload.listing_type_id = "gold_special";
                result = await postItem(accessToken, config.MercadoLivreAppID, payload, true, false, isAutoMode, descriptionInput.value);
                if (result && result.id) {
                  itemsId.push(result.id);
                  afterPostItem(result, accessToken, descriptionInput.value, data, config, isAutoMode, btnPostMl, mlStatus, btnRetryDesc, btnRetryFiscal, btnOpenMl);
                  sendFiscalData(result.id, accessToken);
                  createdItemPermalink = result.permalink;
                }
              }
              // Envia POST do anuncio CLASSICO com frete GRATIS para COMPRADOR
              if (advFreeShip) {
                payload.price = priceFreeShip;
                payload.listing_type_id = "gold_special";
                resultFreeShip = await postItem(accessToken, config.MercadoLivreAppID, payload, false, true, isAutoMode, descriptionInput.value);
                if (resultFreeShip && resultFreeShip.id) {
                  itemsId.push(resultFreeShip.id);
                  afterPostItem(resultFreeShip, accessToken, descriptionInput.value, data, config, isAutoMode, btnPostMl, mlStatus, btnRetryDesc, btnRetryFiscal, btnOpenMl);
                  sendFiscalData(resultFreeShip.id, accessToken);
                  createdItemPermalink = resultFreeShip.permalink;
                }
              }
              // Envia POST do anuncio PREMIUM
              if (advPremium) {
                payload.price = pricePremium;
                payload.listing_type_id = "gold_pro";
                resultPremium = await postItem(accessToken, config.MercadoLivreAppID, payload, false, true, isAutoMode, descriptionInput.value);
                if (resultPremium && resultPremium.id) {
                  itemsId.push(resultPremium.id);
                  afterPostItem(resultPremium, accessToken, descriptionInput.value, data, config, isAutoMode, btnPostMl, mlStatus, btnRetryDesc, btnRetryFiscal, btnOpenMl);
                  sendFiscalData(resultPremium.id, accessToken);
                  createdItemPermalink = resultPremium.permalink;
                }              }
            } 

            if(itemsId.length > 1){
              mlStatus.textContent = 'Produtos criados (' + itemsId.join(', ') + '). Enviando descrição...';
            }

            // Se em modo de automação e todos os passos foram bem-sucedidos,
            // notifica o processo principal e fecha esta janela.
            if (isAutoMode) {
              chrome.runtime.sendMessage({ action: 'automation_item_complete', status: 'success', itemId: itemsId.join(', ') });
              window.close();
            }

/*
            if (result && result.id) {
              const itemId = result.id;
              createdItemPermalink = result.permalink;
              createdItemId = itemId;

              // Oculta o botão de cadastro
              btnPostMl.style.display = 'none';


              mlStatus.textContent = 'Produto criado (' + itemId + '). Enviando descrição...';
              btnRetryDesc.style.display = 'none';
              btnRetryFiscal.style.display = 'none';
              btnOpenMl.style.display = 'none';

              // Envia dados fiscais
              const fiscalSuccess = await sendFiscalData(itemId, accessToken);
              if (!fiscalSuccess) {
                const errorMsg = 'Produto criado, mas falha nos dados fiscais.';
                mlStatus.textContent = errorMsg;
                mlStatus.style.color = '#e67e22';
                btnRetryFiscal.style.display = 'block';
                btnOpenMl.style.display = 'block';
                if (isAutoMode) {
                  chrome.runtime.sendMessage({ action: 'automation_item_complete', status: 'error', message: errorMsg });
                }
                return; // Finaliza aqui em caso de falha fiscal
              }

              // Envia a descrição separadamente para o endpoint específico
              if (descriptionInput.value) {
                try {
                  const method = (data.mlbCodes && data.mlbCodes.length > 0) ? 'PUT' : 'POST';
                  await setItemDescription(itemId, accessToken, config.MercadoLivreAppID, descriptionInput.value, method);
                } catch (descError) {
                  const errorMsg = `Produto criado (${itemId}), mas falha na descrição: ${descError.message}`;
                  mlStatus.textContent = errorMsg;
                  mlStatus.style.color = '#e67e22'; // Laranja para indicar alerta
                  btnRetryDesc.style.display = 'block';
                  btnOpenMl.style.display = 'block';
                  if (isAutoMode) {
                    chrome.runtime.sendMessage({ action: 'automation_item_complete', status: 'error', message: errorMsg });
                  } else {
                    alert(`Atenção: O produto foi criado com ID ${itemId}, mas a descrição não pôde ser salva.\n\nErro: ${descError.message}`);
                  }
                  return;
                }

                //Envia vídeo (se houver)
                if (data.videoUrl) {
                  mlStatus.textContent = 'Enviando vídeo...';
                  try {
                    // await postVideoToItem(accessToken, itemId, finalTitle, data.videoUrl);
                    console.log('Vídeo enviado com sucesso. (Não implementado)');
                    if (!isAutoMode) {
                      mlStatus.textContent = 'Vídeo enviado com sucesso! (Não implementado)';
                    }
                  } catch (vidErr) {
                    console.error('Erro ao enviar vídeo:', vidErr);
                    if (!isAutoMode) {
                      mlStatus.textContent = 'Aviso: Falha ao enviar vídeo.';
                      alert('Erro ao enviar vídeo: ' + vidErr.message);
                    }
                  }
                }

              }

              mlStatus.textContent = 'Produto cadastrado! ID: ' + itemId;
              mlStatus.style.color = 'green';
              btnOpenMl.style.display = 'block';

              // Se em modo de automação e todos os passos foram bem-sucedidos,
              // notifica o processo principal e fecha esta janela.
              if (isAutoMode) {
                chrome.runtime.sendMessage({ action: 'automation_item_complete', status: 'success', itemId: itemId });
                window.close();
              }
            }
*/

          } catch (err) {
            mlStatus.textContent = 'Erro: ' + err;
            mlStatus.style.color = 'red';
            console.error(err);
            
            if (isAutoMode) {
              chrome.runtime.sendMessage({ action: 'automation_item_complete', status: 'error', message: err.toString() });
            }
          }
        });

        // Exibe Especificações Técnicas
        // specsContainer.style.display = 'block';
        if (data.specs && Object.keys(data.specs).length > 0) {
          specsTableBody.innerHTML = '';
          for (const [key, value] of Object.entries(data.specs)) {
            const row = document.createElement('tr');
            const cellKey = document.createElement('td');
            const cellValue = document.createElement('td');
            cellKey.textContent = key;
            cellValue.textContent = value;
            row.appendChild(cellKey);
            row.appendChild(cellValue);
            specsTableBody.appendChild(row);
          }
        }

        // 5. Armazena em memória (storage local) para uso futuro (API)
        chrome.storage.local.set({ 'lastScrapedProduct': data }, () => {
        // console.log('Produto salvo em memória:', data);
        });
      } else {
        statusEl.textContent = 'Não foi possível identificar os dados do produto.';
        if (isAutoMode) {
          chrome.runtime.sendMessage({ action: 'automation_item_complete', status: 'error', message: 'Não foi possível identificar os dados do produto.' });
          if (!adjustPhotos) window.close();
        }
      }
    })();

  } catch (error) {
    statusEl.textContent = 'Erro interno.';
    console.error(error);

    // Garante que a automação seja notificada em caso de erro não tratado, evitando que o processo trave.
    const urlParams = new URLSearchParams(window.location.search);
    const isAutoMode = urlParams.get('auto') === 'true';
    if (isAutoMode) {
      chrome.runtime.sendMessage({ action: 'automation_item_complete', status: 'error', message: `Erro interno no popup: ${error.message}` });
    }
  }
});

/**
 * Função executada no contexto da página (DOM)
 */
async function scrapeProductData(structure, descriptionExtractionTerms, user_product_seller) {

  // Define o escopo de busca (Container ou Documento inteiro)
  const root = structure.ContainerSelector ? document.querySelector(structure.ContainerSelector) : document;

  // Se um container específico foi exigido mas não encontrado, retorna null
  if (structure.ContainerSelector && !root) return null;

  // Tenta localizar o título
  // Usa h2 com a classe configurada, ou fallback para h1, ou title da página
  let title = document.title;
  let originalTitle = document.title;
  const titleNode = root.querySelector(`h2.${structure.TitleClassname}`) || root.querySelector('h1');
  if (titleNode) title = titleNode.innerText.trim();

  // Localiza o Valor de Custo (parágrafo com R$)
  let costValue = "Valor não encontrado";
  const allParagraphs = root.querySelectorAll('p');
  for (const p of allParagraphs) {
    if (p.innerText.includes('R$')) {
      costValue = p.innerText.trim();
      break;
    }
  }

  // Localiza SKU e EAN em parágrafos <p>
  let sku = null;
  let ean = null;
  const paragraphs = root.querySelectorAll('p');
  
  paragraphs.forEach(p => {
    const text = p.innerText;
    const skuMatch = text.match(/SKU[:\s]*([^\s]+)/i);
    if (skuMatch) sku = skuMatch[1];
    
    const eanMatch = text.match(/EAN:[:\s]*([^\s]+)/i);
    if (eanMatch) ean = eanMatch[1];
  });

  // Localiza Descrição (div com role="tabpanel" e tabindex="0")
  let description = "";
  // Busca em todo o documento para garantir que encontre mesmo se estiver fora do container principal
  const tabpanel = document.querySelector('div[role="tabpanel"][tabindex="0"]');
  if (tabpanel) {
    const p = tabpanel.querySelector('p');
    if (p) {
      description = p.innerText.trim();

      const splitIndex = description.indexOf('\n');
      if (splitIndex !== -1) {
        const part1 = description.substring(0, splitIndex).trim();
        const part2 = description.substring(splitIndex + 1).trim();

        if (part1 && part2) {
          description = `${part2}\n\nPRODUTO DE ÓTIMA QUALIDADE!!!\n\n\n${part1}`;
        }
      }
    }
  }

  // Localiza Especificações Técnicas
  const specs = {};
  const headings = root.querySelectorAll('h2');
  specs['SELLER_SKU'] = sku;
  specs['GTIN'] = ean;
    
  for (const h2 of headings) {
    if (h2.innerText.trim() === "Especificações Técnicas") {
      const parentDiv = h2.closest('div');
      if (parentDiv) {
        const allDivs = parentDiv.querySelectorAll('div');
        allDivs.forEach(div => {
          const ps = div.querySelectorAll('p');
          if (ps.length === 2) {
            const key = ps[0].innerText.trim();
            let value = ps[1].innerText.trim();

            if (key.toUpperCase() === 'PESO') {
              let weight = parseFloat(value.replace(/[^\d,]/g, '').replace(',', '.'));
              if (value.startsWith('0,') && value.toLowerCase().includes('g') && !value.toLowerCase().includes('kg')){
                //Começar com "0," e em gramas (g) é indicio de que o pesso foi informado em fração de Kilo
                value = (weight * 1000)
              }else if (value.toLowerCase().includes('kg')){
                //Se valor numerico for maior que 100 (k), indicio de que deveria ser grama
                if (weight > 100) {
                  value = (weight / 1000)
                }else{
                //Se Kilo, converte para grama
                value = (weight * 1000);
                }

              }
              console.log('Peso convertido para gramas: ', value);
            }

            specs[key] = value;
          }
        });
      }
      break;
    }
  }

  // Rotina para extrair termos da descrição e adicionar em 'specs'
  if (descriptionExtractionTerms && Array.isArray(descriptionExtractionTerms) && description) {
    descriptionExtractionTerms.forEach(term => {
      // Escapa caracteres especiais do termo para evitar erros no Regex
      const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // Busca o termo seguido de : ou espaço e captura o restante da linha
      const regex = new RegExp(`${escapedTerm}[:]+([^\\n]+)`, 'i');
      const match = description.match(regex);
      if (match && match[1]) {
        specs[term] = match[1].trim();
      }
    });
  }

  // Rotina para extrair Dimensões da descrição
  if (description) {
    const lines = description.split('\n');
    for (const line of lines) {
      if (/Dimensões\s*:/i.test(line)) {
        const extractDim = (text, keyword) => {
          // Tenta padrão "Altura: 10" ou "Altura 10"
          let regex = new RegExp(`${keyword}\\s*[:]?\\s*([\\d.,]+)`, 'i');
          let match = text.match(regex);
          if (match) return match[1]+'cm';

          // Tenta padrão "10 cm Altura" ou "10 cm (Altura)"
          regex = new RegExp(`([\\d.,]+)\\s*(?:cm|mm|m)?\\s*\\(?${keyword}\\)?`, 'i');
          match = text.match(regex);
          return match ? match[1]+'cm' : null;
        };

        const alt = extractDim(line, 'Altura');
        const larg = extractDim(line, 'Largura');
        const comp = extractDim(line, 'Comprimento');

        if (alt) specs['PRODUTO_ALTURA'] = alt;
        if (larg) specs['PRODUTO_LARGURA'] = larg;
        if (comp) specs['PRODUTO_COMPRIMENTO'] = comp;

        console.log('Dimensões extraídas:', { alt, larg, comp });
        console.log('Dimensões Specs:', specs);
      }
    }
  }

  // Verifica se o conteudo do atributo "COR" está contido no Titulo e remove
  if (specs['COR']) {
    const colorVal = specs['COR'];
    const regexColor = new RegExp(colorVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    if (regexColor.test(title)) {
      title = title.replace(regexColor, '').replace(/\s+/g, ' ').trim();
    }
  }

  // Verifica se o titulo possui mais de 60 caracteres e remove do final
  let sizeLimit = 60;
  while (title.length > sizeLimit || title.endsWith(' ') || title.endsWith('-')) {
    title = title.slice(0, -1);
  }

  // Remove a palavra "KIT ", para que o ML não altera as dimensões e peso da SELLER_PACKAGE_*
  title = title.replace('KIT ', '').replace('Kit ', '').replace('kit ', '');

  // Localiza todas as imagens que terminam com -sm.jpg e converte para -xl.jpg
  const images = [];
  const imgNodes = root.querySelectorAll('img');
  let imgUrl;
  imgNodes.forEach(img => {
    if(img.src && img.src.endsWith('-sm.jpg')||img.src.endsWith('-xl.jpg')){
      imgUrl = img.src.replace('-sm.jpg', '-xl.jpg');
      if (!images.find(img => img === imgUrl)) {
         images.push(imgUrl);
    }

    }
  });

  // Localiza a aba "Meus Anúncios" e clica (similar a scrapeProductLinks)
  const xpath = "//*[contains(text(), 'Meus Anúncios')]";
  const tab = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
  if (tab) {
    tab.click();
    await new Promise(r => setTimeout(r, 500));
  }

  // Extrai códigos MLB
  const mlbCodes = document.body.innerText.match(/MLB\d+/g) || [];

  // Localiza a aba "Vídeos" e clica
  const xpathVideos = "//*[contains(text(), 'Vídeos')]";
  const tabVideos = document.evaluate(xpathVideos, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
  let videoUrl = null;
  if (tabVideos) {
    tabVideos.click();
    await new Promise(r => setTimeout(r, 1000));

    const videoTag = document.querySelector('video');
    if (videoTag && videoTag.src) {
      videoUrl = videoTag.src;
    }
  }

  return {
    originalTitle,
    title,
    costValue,
    sku,
    ean,
    description,
    specs,
    images,
    videoUrl,
    mlbCodes: [...new Set(mlbCodes)],
    url: window.location.href,
    scrapedAt: new Date().toISOString()
  };
}

/**
 * Lê os campos dos atributos obrigatórios do popup e retorna um JSON com nome (ID) e valor.
 * @returns {Object} Objeto com os atributos obrigatórios preenchidos.
 */
function getMandatoryAttributes() {
  const container = document.getElementById('dynamic-attributes');
  const data = {};

  if (container) {
    const inputs = container.querySelectorAll('input, select');
    inputs.forEach(input => {
      if (input.dataset.id) {
        data[input.dataset.id] = input.type === 'checkbox' ? (input.checked ? 'Sim' : 'Não') : input.value;
      }
    });
  }

  return data;
}