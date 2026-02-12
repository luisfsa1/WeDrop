/**
 * Fetches listing fees from Mercado Livre API for a given price and category.
 * @param {string} accessToken - The Mercado Livre access token.
 * @param {number} price - The sale price to check.
 * @param {string} listingTypeId - The ID of the listing type (e.g., 'gold_special').
 * @param {string} categoryId - The ID of the category.
 * @returns {Promise<Object>} The API response with fee details.
 */
async function getListingFees(accessToken, price, listingTypeId, categoryId) {
  if (!accessToken || !price || !listingTypeId || !categoryId) {
    throw new Error("Todos os parâmetros (accessToken, price, listingTypeId, categoryId) são obrigatórios para getListingFees.");
  }

  const url = `https://api.mercadolibre.com/sites/MLB/listing_prices?price=${price}&listing_type_id=${listingTypeId}&category_id=${categoryId}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  });

  const data = await response.json();

  if (!response.ok) {
    const errorMessage = data.message || data.error || 'Erro desconhecido ao consultar taxas.';
    throw new Error(errorMessage);
  }

  // console.log('Simulação taxa de venda:', JSON.stringify(data, null, 2));

  return data;
}

async function getListingTypes(accessToken, appId) {
  const headers = {};
  return [
  {
    "site_id": "MLB",
    "id": "gold_pro",
    "name": "Premium"
  },
  {
    "site_id": "MLB",
    "id": "gold_special",
    "name": "Clássico"
  }
];

  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;
  if (appId) headers['x-client-id'] = appId;

  let response = await fetch('https://api.mercadolibre.com/sites/MLB/listing_types', { headers });

  // Fallback: se falhar com erro de autenticação (401/403) e tínhamos um token, tenta sem token (público)
  if ((response.status === 401 || response.status === 403) && accessToken) {
    const publicHeaders = {};
    if (appId) publicHeaders['x-client-id'] = appId;
    response = await fetch('https://api.mercadolibre.com/sites/MLB/listing_types', { headers: publicHeaders });
  }

  if (!response.ok) throw new Error(`Erro API: ${response.status}`);
  return await response.json();
}

async function getCategoryAttributes(categoryId) {
  const response = await fetch(`https://api.mercadolibre.com/categories/${categoryId}/attributes`);
  if (!response.ok) throw new Error('Erro ao carregar atributos.');
  return await response.json();
}

async function predictCategory(title) {
  const response = await fetch(`https://api.mercadolibre.com/sites/MLB/domain_discovery/search?limit=1&q=${encodeURIComponent(title)}`);
  if (!response.ok) throw new Error('Erro ao consultar API do MercadoLivre.');
  return await response.json();
}

async function setItemDescription(itemId, accessToken, appId, text, method = 'POST') {
  const response = await fetch(`https://api.mercadolibre.com/items/${itemId}/description`, {
    method: method,
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'client-id': appId
    },
    body: JSON.stringify({ plain_text: text })
  });

  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.message || data.error || 'Erro na descrição');
  }
  return await response.json();
}

async function sendFiscalInformation(accessToken, fiscalPayload) {
  const response = await fetch('https://api.mercadolibre.com/items/fiscal_information', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(fiscalPayload)
  });

  if (!response.ok) {
    const res = await response.json();
    throw new Error(res.message || res.error || 'Erro desconhecido na API Fiscal');
  }
  return await response.json();
}

async function getUserDetails(userId, accessToken) {
  const response = await fetch(`https://api.mercadolibre.com/users/${userId}`, {
    headers: { 'Authorization': `Bearer ${accessToken}` }
  });
  if (!response.ok) throw new Error('Erro ao obter dados do usuário');
  return await response.json();
}

/**
 * Consulta os detalhes de um item na API do Mercado Livre.
 * @param {string} accessToken - O token de acesso do Mercado Livre.
 * @param {string} itemId - O ID do item (ex: "MLB123456789").
 * @returns {Promise<Object>} A resposta da API com os detalhes do item.
 */
async function getItemDetails(accessToken, itemId) {
  alert('getItemDetails');
  if (!accessToken || !itemId) {
    throw new Error("Parâmetros obrigatórios ausentes para getItemDetails (accessToken, itemId).");
  }

  const url = `https://api.mercadolibre.com/items/${itemId}`;
  console.log(`Consultando detalhes do item ${itemId} na API do Mercado Livre...`);
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  });

  const data = await response.json();

  if (!response.ok) {
    const errorMessage = data.message || data.error || 'Erro desconhecido ao consultar o item.';
    throw new Error(errorMessage);
  }

  return data;
}

async function postItem(accessToken, appId, payload, advByerShip=true,advFreeShip=false, isAutoMode=false,description) {

  delete payload.shipping;

  // Envia anuncio com frete GRATIS para COMPRADOR
  if (advFreeShip) {

    // Criando o objeto shipping do zero em tempo de execução
    payload.shipping = {
        mode: "me2",
        free_shipping: true,
        services: ["self_service"],
        free_methods: [
            {
                id: 100009,
                rule: {
                    default: true,
                    free_mode: "country",
                    free_shipping_flag: true
                }
            }
        ]
    };
  }

  // Se for inclusão automática, marca para revisão pós cadastramento
  if (!isAutoMode){
    payload.seller_custom_field = "#REVISAR#"; // Adiciona timestamp para rastreamento
  }

  const response = await fetch('https://api.mercadolibre.com/items', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    'client-id': appId
  },
  body: JSON.stringify(payload)
  });

  console.log('PAYLOAD Produto : ', payload); //lbetz

  const result = await response.json();
  if (!response.ok) {
    let errorMsg = result.message || result.error || 'Falha na API';
    if (result.cause && Array.isArray(result.cause)) {
      const causes = result.cause.filter(c => c.type === 'error').map(c => c.message);
      if (causes.length > 0) errorMsg += ' | Detalhes: ' + causes.join('; ');
    }
    throw new Error(errorMsg);
  }else {
    await setItemDescription(result.id, accessToken, appId, description, 'POST');
  }
    
  if (advByerShip) {
    //Verifica a existencia de atributos de frete gratis para o comprador de forma obrigatória pelo Mercadolivre.
    if (result.shipping && result.shipping.free_shipping === true) {
      //Apaga o anuncio imediatamente, pois o custo calculado não cobrirá o frete. Prejuzo.
      await new Promise(r => setTimeout(r, 5000));
      putItem(accessToken, appId, { status: "closed" }, result.id);
      await new Promise(r => setTimeout(r, 5000));
      putItem(accessToken, appId, { deleted: "true" }, result.id);

    }
  }
  console.log('Resposta Produto Cadastrado : ', JSON.stringify(result, null, 2)); //lbetz
  return result;
}

async function afterPostItem(result, accessToken, descriptionInput, data, config, isAutoMode, btnPostMl, mlStatus, btnRetryDesc, btnRetryFiscal, btnOpenMl) {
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

        //Envia vídeo (se houver)
        if (data.videoUrl) {
          mlStatus.textContent = 'Enviando vídeo...';
          try {
            await postVideoToItem(accessToken, itemId, finalTitle, data.videoUrl);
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

        mlStatus.textContent = mlStatus.textContent + ' ID: ' + itemId;
        mlStatus.style.color = 'green';
        btnOpenMl.style.display = 'block';

      }
}

async function putItem(accessToken, appId, payload, mlbCode) {
  
  const allowedFields = [
    'attributes',
    'category_id',
    'video',
    'pictures',
    'price',
    'title',
    'location',
    'status',
    'deleted'
  ];

  const filteredPayload = {};
  allowedFields.forEach(field => {
    if (payload[field] !== undefined) {
      filteredPayload[field] = payload[field];
    }
  });

  console.log("Payload alteração "+mlbCode+" :", filteredPayload);
  const response = await fetch(`https://api.mercadolibre.com/items/${mlbCode}`, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'client-id': appId
    },
    body: JSON.stringify(filteredPayload)
  });

  const result = await response.json();
  if (!response.ok) {
    let errorMsg = result.message || result.error || 'Falha na API';
    if (result.cause && Array.isArray(result.cause)) {
      const causes = result.cause.filter(c => c.type === 'error').map(c => c.message);
      if (causes.length > 0) errorMsg += ' | Detalhes: ' + causes.join('; ');
    }
    throw new Error(errorMsg);
  }
  return result;
}

async function validateImageDiagnostic(accessToken, imageUrl, categoryId) {
  const response = await fetch('https://api.mercadolibre.com/moderations/pictures/diagnostic', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      picture_url: imageUrl,
      context: {
        category_id: categoryId,
        picture_type: 'thumbnail'
      }
    })
  });

  if (!response.ok) return null;
  return await response.json();
}

async function updateItemQuantity(accessToken, itemId, quantity) {
  const response = await fetch(`https://api.mercadolibre.com/items/${itemId}`, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ available_quantity: quantity })
  });
  const data = await response.json();
  //if (!response.ok) throw new Error(JSON.stringify(data));
  return data;
}

/**
 * Consulta os custos de envio de um item no Mercado Livre.
 * @param {string} accessToken - O token de acesso do Mercado Livre.
 * @param {string} userId - O ID do usuário do Mercado Livre.
 * @param {object} dimensions - Objeto com as dimensões do pacote. Ex: { height: 10, width: 40, length: 60, weight: 300 }.
 * @param {number} itemPrice - O preço de venda do item.
 * @param {string} listingTypeId - O ID do tipo de anúncio (ex: 'gold_special').
 * @param {boolean} [verbose=true] - Se deve retornar uma resposta detalhada.
 * @returns {Promise<Object>} A resposta completa da API com os custos de envio.
 */
async function getShippingCosts(accessToken, userId, dimensions, itemPrice, listingTypeId, verbose = true) {
  if (!accessToken || !userId || !dimensions || itemPrice === undefined || !listingTypeId) {
    throw new Error("Parâmetros obrigatórios ausentes para getShippingCosts (accessToken, userId, dimensions, itemPrice, listingTypeId).");
  }

  const { height, width, length, weight } = dimensions;
  if (height === undefined || width === undefined || length === undefined || weight === undefined) {
      throw new Error("O objeto de dimensões deve conter altura, largura, comprimento e peso.");
  }
  // As dimensões devem ser números inteiros. Arredondando para cima.
  const dimensionsString = `${Math.ceil(height)}x${Math.ceil(width)}x${Math.ceil(length)}\,${Math.ceil(weight)}`;
  // console.log('Dimensões formatadas:', dimensionsString);
  const params = new URLSearchParams({
    dimensions: dimensionsString,
    verbose: verbose,
    item_price: itemPrice,
    listing_type_id: listingTypeId,
    mode: 'me2',
    condition: 'new',
    logistic_type: 'cross_docking'
  });

  const url = `https://api.mercadolibre.com/users/${userId}/shipping_options/free?${params.toString()}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  });

  const data = await response.json();

  // console.log('Simulação custos de envio:', JSON.stringify(data, null, 2));

  if (!response.ok) {
    const errorMessage = data.message || data.error || 'Erro desconhecido ao consultar custos de envio.';
    throw new Error(errorMessage);
  }

  return data;
}

async function makeTargetPrice(userId, lastNetProfit=0,passCount=0, lastAccessToken, currentPrice, taxPercent, costPrice, targetProfitPercent, listingTypeId, categoryId, wdConfig, dimensions, freeShipping=false, percentAjuste, lastSaleFeeAmount=0, lastSaleShipListCost=0, lastNetProfitPercent=0, lastLastNetProfit=0) {
  let netProfitPercent = 0;
  let newSaleFeeAmount = 0;
  let newNetProfit = 0;
  let newShipListCost = 0;
  let newTaxAmount = 0;
  let iterations = 0;
  let mandatoryFreeShipping = false;

  const maxIterations = 500; // Proteção contra loops infinitos
  let priceUp = targetProfitPercent > lastNetProfitPercent ? true : false;
  let newPrice = Math.abs(currentPrice);

    const taxAmount = currentPrice * (taxPercent / 100);
    newTaxAmount = taxAmount;
    newNetProfit = currentPrice - (taxAmount + costPrice);

    let saleFeeAmount = 0;
    try {
      const feeData = await getListingFees(lastAccessToken, currentPrice, listingTypeId, categoryId);
      saleFeeAmount = feeData.sale_fee_amount || 0;
      newSaleFeeAmount = saleFeeAmount;
    } catch (e) {
      console.error("Erro ao atualizar taxas no loop:", e);
    }

    newNetProfit = currentPrice - (taxAmount + costPrice + newSaleFeeAmount);

    newShipListCost = 0;
    // Se for frete gratis para compradoR, calcula o valor do frete para ser embutido no valor da venda
    if (freeShipping){
      try {
         const shippingData = await getShippingCosts(lastAccessToken, wdConfig.MercadoLivreUserID, dimensions, currentPrice, listingTypeId);
         if (shippingData && shippingData.coverage && shippingData.coverage.all_country) {
           if (freeShipping){
             newShipListCost = shippingData.coverage.all_country.list_cost || 0;
         } else newShipListCost = 0;
           mandatoryFreeShipping = shippingData.coverage.all_country.mandatory_free_shipping || false;
         }
      } catch (e) {
        console.error("Erro ao calcular custo de envio:", e);
      }
    }

    const newSaleCostAmount = newSaleFeeAmount + newShipListCost;

    const netProfit = currentPrice - (newSaleCostAmount + taxAmount + costPrice);
    newNetProfit = netProfit.toFixed(2);

    netProfitPercent = (netProfit * 100) / currentPrice;

    priceUp = targetProfitPercent > netProfitPercent ? true : false;

    if (priceUp)
        newPrice = (freeShipping && currentPrice < 79? 79: currentPrice + (passCount === 1 ? newSaleCostAmount : 0));
    else
        newPrice = (freeShipping && currentPrice < 79? 79: currentPrice + (passCount === 1 ? newSaleCostAmount : 0));

    if (((Math.trunc(netProfitPercent) !== Math.trunc(targetProfitPercent)) &&
        (Math.round(netProfitPercent) !== Math.round(targetProfitPercent)) &&
        (Math.floor(netProfitPercent) !== Math.floor(targetProfitPercent)) &&
        (Math.ceil(netProfitPercent) !== Math.ceil(targetProfitPercent))) &&
        (!freeShipping || newPrice !== 79 || netProfitPercent <=0 ) &&
        (passCount === 1 || ( (priceUp && ( newNetProfit < lastNetProfit || netProfitPercent < targetProfitPercent) ) ) ||
                             (!priceUp && ( newNetProfit > lastNetProfit || netProfitPercent > targetProfitPercent) ) )) {

      console.log('Passo:', passCount,'\tCusto:', costPrice.toFixed(2), '\tPreço:', newPrice.toFixed(2), '\tLucro %:', netProfitPercent.toFixed(3), 'Lucro R$:', newNetProfit, '\tAlvo:', targetProfitPercent, '\tFrete:', newShipListCost.toFixed(2), '\tTaxa ML:', newSaleFeeAmount.toFixed(2), '\tImposto:', newTaxAmount.toFixed(2), '\t% Ajuste:', percentAjuste);

      // Neste ponto serão identificadas situações onde o ajuste de preço não está mais trazendo o resultado esperado (lucro líquido e percentual de lucro se afastando do alvo). 
      // Para evitar loops infinitos, será aplicado um ajuste mínimo no preço (percentAjuste) e, se mesmo assim o resultado não melhorar, as iterações serão interrompidas.
      if (newNetProfit === lastLastNetProfit) {
        console.warn('Ajuste mínimo atingido. Parando iterações para evitar loop infinito.');
        return;
      }

      if(lastNetProfitPercent > 0 && passCount > 1 && priceUp && newNetProfit < lastNetProfit && netProfitPercent < targetProfitPercent ){
        return;
      }

      if(lastNetProfitPercent > 0 && passCount > 1 && !priceUp && newNetProfit > lastNetProfit && netProfitPercent < targetProfitPercent ){ 
        return;
      }

      const suggestion = await makeTargetPrice(userId, newNetProfit, passCount + 1, lastAccessToken, priceUp ? newPrice + percentAjuste: newPrice - percentAjuste, taxPercent, costPrice, targetProfitPercent, listingTypeId, categoryId, wdConfig, dimensions, freeShipping, percentAjuste, newSaleFeeAmount, newShipListCost, netProfitPercent, lastNetProfit);
      if (suggestion && suggestion.newPrice) {

        newPrice = suggestion.newPrice;
        netProfitPercent = suggestion.netProfitPercent;
        newSaleFeeAmount = suggestion.newSaleFeeAmount;
        newTaxAmount = suggestion.newTaxAmount;
        newNetProfit = suggestion.newNetProfit;
        newShipListCost = suggestion.newShipListCost;

      } else {
        console.log('1 *** Passo:', passCount,'\tCusto:', costPrice.toFixed(2), '\tPreço:', newPrice.toFixed(2), '\tLucro %:', netProfitPercent.toFixed(3), 'Lucro R$:', newNetProfit, '\tAlvo:', targetProfitPercent, '\tFrete:', newShipListCost.toFixed(2), '\tTaxa ML:', newSaleFeeAmount.toFixed(2), '\tImposto:', newTaxAmount.toFixed(2), '\t% Ajuste:', percentAjuste);
      }
      
    }
    else{
        console.log('2 ***Passo:', passCount,'\tCusto:', costPrice.toFixed(2), '\tPreço:', newPrice.toFixed(2), '\tLucro %:', netProfitPercent.toFixed(3), 'Lucro R$:', newNetProfit, '\tAlvo:', targetProfitPercent, '\tFrete:', newShipListCost.toFixed(2), '\tTaxa ML:', newSaleFeeAmount.toFixed(2), '\tImposto:', newTaxAmount.toFixed(2), '\t% Ajuste:', percentAjuste);
    }
    iterations++;

// netProfitPercent newNetProfit
  return { newPrice, netProfitPercent, newSaleFeeAmount, newTaxAmount, newNetProfit, newShipListCost, mandatoryFreeShipping };
}

/**
 * Localiza a regra de markup correspondente para um determinado valor (custo).
 * @param {number} costPrice - O valor numérico para busca.
 * @param {Array} markupRules - O array de regras (MarkupRules).
 * @returns {Object|undefined} A regra encontrada ou undefined.
 */
function findMarkupRule(costPrice, markupRules) {
  if (!markupRules || !Array.isArray(markupRules)) return undefined;
  return markupRules.find(r => costPrice > r.min && costPrice <= r.max);
}

/**
 * Publica um vídeo (short) associado a um anúncio do Mercado Livre.
 * @param {string} accessToken - O token de acesso do Mercado Livre.
 * @param {string} itemId - O ID do anúncio (ex: "MLB123456789").
 * @param {string} videoTitle - O título do vídeo.
 * @param {string} videoUrl - A URL pública do arquivo de vídeo.
 * @returns {Promise<Object>} A resposta da API.
 */
async function postVideoToItem(accessToken, itemId, videoTitle, videoUrl) {
  const url = 'https://api.mercadolibre.com/shorts/v1/videos';

  const payload = {
    item_id: itemId,
    title: videoTitle,
    file_url: videoUrl
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  const result = await response.json();
  if (!response.ok) {
    let errorMsg = result.message || result.error || 'Falha ao postar vídeo';
    if (result.cause && Array.isArray(result.cause)) {
      const causes = result.cause.filter(c => c.type === 'error').map(c => c.message);
      if (causes.length > 0) errorMsg += ' | Detalhes: ' + causes.join('; ');
    }
    throw new Error(errorMsg);
  }

  return result;
}

async function byerCanPayShip(userId, catId, preco, accessToken, listingTypeId, mandatoryAttributs, dimensions, title) {
    const url = `https://api.mercadolibre.com/users/${userId}/shipping_modes`;

//    item_id: "MLB1234",
//        title: "Título de teste",
//    sale_terms: [],

    const payload = 	{
    site_id: "MLB",
    title: title,
    sale_terms: [],
    seller_id: userId,
    item_price: preco.toFixed(2),
    item_currency: "BRL",
    category_id: catId,
    listing_type_id: listingTypeId,
    buying_mode: "buy_it_now",
    condition: "new",
    dimensions: "21x41x28,290", 
    local_pick_up: false,
    channels: [
        {
            id: "marketplace"
        }
    ],
    new_format: true,
    verbose: false
    };

    if (false && mandatoryAttributs) {
      payload.attributes = Object.entries(mandatoryAttributs).map(([key, value]) => ({
        id: key,
        value_name: value
      }));
    }

    const payload2 = {
    site_id: "MLB",
    category_id: "MLB186811",
    price: 35.37,
    dimensions: "21x41x28,290",
    listing_type_id: "gold_special",
    condition: "new",
    channels: ["marketplace"]
};

    try {
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${accessToken}`,
                      'Content-Type': 'application/json'
                    },
            body: JSON.stringify(payload2),
            method: 'POST'
        });

        console.log('bayerCanPayShip Payload : ',payload2);
        console.log('bayerCanPayShip response : ',response);

        if (!response.ok) {

          // Procuramos a configuração do Mercado Envios (me2)
          const configME2 = response.data.find(m => m.mode === "me2");

          if (configME2) {
              const obrigatorio = configME2.free_shipping.mandatory;
              console.log(obrigatorio ? "NÃO: Frete grátis é obrigatório." : "SIM: O comprador pode pagar o frete.");
              return !obrigatorio;
          }

        }
        
        return false;
    } catch (e) {
        console.error("Erro na consulta", e);
    }
}