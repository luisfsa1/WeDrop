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

async function postItem(accessToken, appId, payload) {
  const response = await fetch('https://api.mercadolibre.com/items', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'client-id': appId
    },
    body: JSON.stringify(payload)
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

async function putItem(accessToken, appId, payload, mlbCode) {
  console.log("Atualizando item MLB Code:", mlbCode);
  console.log("Access Token:", accessToken);
  
  const allowedFields = [
    'attributes',
    'category_id',
    'video',
    'pictures',
    'price',
    'title',
    'location'
  ];

  const filteredPayload = {};
  allowedFields.forEach(field => {
    if (payload[field] !== undefined) {
      filteredPayload[field] = payload[field];
    }
  });

  console.log("Payload:", filteredPayload);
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
  if (!response.ok) throw new Error(JSON.stringify(data));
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

  if (!response.ok) {
    const errorMessage = data.message || data.error || 'Erro desconhecido ao consultar custos de envio.';
    throw new Error(errorMessage);
  }

  return data;
}

async function makeTargetPrice(lastAccessToken, currentPrice, taxPercent, costPrice, targetProfitPercent, listingTypeId, categoryId, wdConfig, dimensions, freeShipping=false, percentAjuste, lastSaleFeeAmount=0, lastSaleShipListCost=0, lastNetProfitPercent=0) {
  let netProfitPercent = 0;
  let newSaleFeeAmount = 0;
  let newNetProfit = 0;
  let newShipListCost = 0;
  let newTaxAmount = 0;
  let iterations = 0;

  const maxIterations = 500; // Proteção contra loops infinitos
  //costPrice += lastSaleFeeAmount + lastSaleShipListCost;
  let priceUp = percentAjuste >= 0 ? true : false;

  let newPrice = Math.abs(currentPrice * ((Math.abs(percentAjuste) / 100) + (priceUp ? 1 : -1)));

    const taxAmount = newPrice * (taxPercent / 100);
    newTaxAmount = taxAmount;
    newNetProfit = newPrice - taxAmount - costPrice;

    let saleFeeAmount = 0;
    try {
      const feeData = await getListingFees(lastAccessToken, newPrice, listingTypeId, categoryId);
      saleFeeAmount = feeData.sale_fee_amount || 0;
      newSaleFeeAmount = saleFeeAmount;
    } catch (e) {
      console.error("Erro ao atualizar taxas no loop:", e);
    }

    newNetProfit = newPrice - (taxAmount + costPrice + newSaleFeeAmount);

    newShipListCost = 0;
    // Se for frete gratis para compradoR, calcula o valor do frete para ser embutido no valor da venda
    if (freeShipping){
      try {
         const shippingData = await getShippingCosts(lastAccessToken, wdConfig.MercadoLivreUserID, dimensions, newPrice, listingTypeId);
         if (shippingData && shippingData.coverage && shippingData.coverage.all_country) {
           newShipListCost = shippingData.coverage.all_country.list_cost || 0;
         }
      } catch (e) {
        console.error("Erro ao calcular custo de envio:", e);
      }
    }

    const newSaleCostAmount = newSaleFeeAmount + newShipListCost;

    const netProfit = newPrice - (newSaleCostAmount + taxAmount + costPrice);
    newNetProfit = netProfit.toFixed(2);

    netProfitPercent = (netProfit * 100) / newPrice;

    if (Math.round(netProfitPercent) !== Math.round(targetProfitPercent)){ 

      let newPercentAjuste = (targetProfitPercent - netProfitPercent);
      console.log('Preço:', newPrice.toFixed(2), '\tLucro %:', netProfitPercent.toFixed(3), 'Lucro R$:', newNetProfit, '\tAlvo:', targetProfitPercent, '\tFrete:', newShipListCost.toFixed(2), '\tTaxa ML:', newSaleFeeAmount.toFixed(2), '\tImposto:', newTaxAmount.toFixed(2), '\t% Ajuste:', percentAjuste);
      
      let entra = !priceUp && lastNetProfitPercent > 0 && netProfitPercent < 0;

//        if (!freeShipping || (freeShipping && (newPrice > 79 || percentAjuste === 100 || netProfitPercent < 0 || Math.round(newNetProfit) !== targetProfitPercent))){ 
        if ((netProfitPercent > 0 || percentAjuste === 100) && (!freeShipping || (freeShipping && (
                              newPrice >= 79 || 
                              percentAjuste === 100 || 
                              netProfitPercent < 0 || 
                              Math.round(newNetProfit) !== targetProfitPercent)))){ 

            const suggestion = await makeTargetPrice(lastAccessToken, newPrice, taxPercent, costPrice, targetProfitPercent, listingTypeId, categoryId, wdConfig, dimensions, freeShipping, newPercentAjuste, newSaleFeeAmount, newShipListCost, netProfitPercent);
            if (suggestion && suggestion.newPrice) {
              newPrice = suggestion.newPrice;
              netProfitPercent = suggestion.netProfitPercent;
              newSaleFeeAmount = suggestion.newSaleFeeAmount;
              newTaxAmount = suggestion.newTaxAmount;
              newNetProfit = suggestion.newNetProfit;
              newShipListCost = suggestion.newShipListCost;
            } else {
              console.log('*** Preço:', newPrice.toFixed(2), '\tLucro %:', netProfitPercent.toFixed(3), 'Lucro R$:', newNetProfit, '\tAlvo:', targetProfitPercent, '\tFrete:', newShipListCost.toFixed(2), '\tTaxa ML:', newSaleFeeAmount.toFixed(2), '\tImposto:', newTaxAmount.toFixed(2), '\t% Ajuste:', percentAjuste);
            }
      } else {
            return;
            newPrice = currentPrice;
            netProfitPercent = lastNetProfitPercent;
            newSaleFeeAmount = lastSaleFeeAmount;
            newTaxAmount = 0;
            newNetProfit = 0;
            newShipListCost = lastSaleShipListCost

          }
    }
    else{
        console.log('*** Preço:', newPrice.toFixed(2), '\tLucro %:', netProfitPercent.toFixed(3), 'Lucro R$:', newNetProfit, '\tAlvo:', targetProfitPercent, '\tFrete:', newShipListCost.toFixed(2), '\tTaxa ML:', newSaleFeeAmount.toFixed(2), '\tImposto:', newTaxAmount.toFixed(2), '\t% Ajuste:', percentAjuste);
    }
    iterations++;
  
// netProfitPercent newNetProfit
  return { newPrice, netProfitPercent, newSaleFeeAmount, newTaxAmount, newNetProfit, newShipListCost };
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