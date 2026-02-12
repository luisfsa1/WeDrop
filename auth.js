/**
 * Centralized Authentication Utilities for Mercado Livre
 */

/**
 * Garante que as credenciais (AppID e Secret) estejam presentes no objeto config,
 * suportando a nova estrutura de array 'MercadoLivreApps'.
 */
function ensureAuthCredentials(config) {
  if (!config.MercadoLivreAppID && config.MercadoLivreApps && Array.isArray(config.MercadoLivreApps) && config.MercadoLivreApps.length > 0) {
    const app = config.MercadoLivreApps[0];
    config.MercadoLivreAppID = app.AppID;
    
    // Lógica de descriptografia (Base64)
    if (app.Secret && app.Secret.startsWith('ENC:')) {
      try {
        config.MercadoLivreSecret = atob(app.Secret.substring(4));
      } catch (e) {
        console.error('Erro ao descriptografar Secret (auth.js):', e);
        config.MercadoLivreSecret = app.Secret;
      }
    } else {
      config.MercadoLivreSecret = app.Secret;
    }
  }
}

/**
 * Obtém um token válido.
 * 1. Verifica se existe no storage.
 * 2. Valida se o token do storage ainda funciona.
 * 3. Se não existir ou for inválido, inicia o fluxo de autenticação/renovação.
 * @param {Object} config Objeto de configuração carregado do wdConfig.json
 * @returns {Promise<string>} Access Token válido
 */
async function getValidToken(config) {
  ensureAuthCredentials(config);

  const storage = await chrome.storage.local.get(['mlAccessToken']);
  let token = storage.mlAccessToken;

  if (token) {
    const isValid = await validateToken(token);
    if (isValid) {

            // Obtém user_product_seller se não estiver definido
            if (!config.user_product_seller) {
              try {

            // Recupera UserID do storage (salvo pelo getValidToken/authenticate)
            const userId = (await chrome.storage.local.get(['MercadoLivreUserID'])).MercadoLivreUserID || config.MercadoLivreUserID;

            // Grava User_ID no storage (simulando gravação no wdConfig.json)
            chrome.storage.local.set({ MercadoLivreUserID: userId });
            config.MercadoLivreUserID = userId;

                const userData = await getUserDetails(config.MercadoLivreUserID, token);
                // Verifica se a tag 'user_product_seller' existe no array de tags do usuário
                const hasTag = userData.tags && userData.tags.includes('user_product_seller');
                
                //if (hasTag) {
                  config.user_product_seller = true; // Marca como ativo
                  chrome.storage.local.set({ user_product_seller: hasTag });
                //}

                chrome.storage.local.set({ userDataML: userData });

              } catch (err) {
                console.error('Erro ao obter dados do usuário:', err);
              }
            }

      return token;
    }
    console.warn("Token inválido ou expirado. Iniciando renovação...");
  }

  // Se não tem token ou é inválido, autentica
  const authData = await authenticateMercadoLivre(config);
  return authData.access_token;
}

async function validateToken(token) {
  try {
    const response = await fetch('https://api.mercadolibre.com/users/me', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    return response.ok;
  } catch (e) {
    console.error('Erro ao validar token:', e);
    return false;
  }
}

function authenticateMercadoLivre(config) {

  console.log("Iniciando autenticação do Mercado Livre...");
  ensureAuthCredentials(config);

  return new Promise((resolve, reject) => {
    const redirectUri = chrome.identity.getRedirectURL();
    const authUrl = `https://auth.mercadolivre.com.br/authorization?response_type=code&client_id=${config.MercadoLivreAppID}&redirect_uri=${encodeURIComponent(redirectUri)}`;

    console.log("Abrindo tela de autenticação...");
    chrome.identity.launchWebAuthFlow(
      {
        url: authUrl,
        interactive: true,
      },
      async (responseUrl) => {
        if (chrome.runtime.lastError || !responseUrl) {
          reject(chrome.runtime.lastError ? chrome.runtime.lastError.message : 'Login cancelado pelo usuário.');
          return;
        }

        const url = new URL(responseUrl);
        const code = url.searchParams.get('code');

        if (!code) {
          reject('Não foi possível obter o código de autorização.');
          return;
        }

        try {
          const tokenResponse = await fetch('https://api.mercadolibre.com/oauth/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
            body: new URLSearchParams({
              grant_type: 'authorization_code',
              client_id: config.MercadoLivreAppID,
              client_secret: decryptSecret(config.MercadoLivreSecret),
              code: code,
              redirect_uri: redirectUri
            })
          });

          const tokenData = await tokenResponse.json();
          if (tokenData.access_token) {
            chrome.storage.local.set({ mlAccessToken: tokenData.access_token });
            if (tokenData.user_id) {
              chrome.storage.local.set({ MercadoLivreUserID: tokenData.user_id });
            }
            resolve({ 
              access_token: tokenData.access_token, 
              user_id: tokenData.user_id 
            });
          } else {
            reject('Erro ao obter token: ' + (tokenData.message || tokenData.error));
          }
        } catch (err) {
          reject('Erro de rede ao trocar token: ' + err.message);
        }
      }
    );
  });
}

    // --- Lógica de Segurança e Multi-App ---
    // Função para descriptografar a Secret (Exemplo usando Base64)
    const decryptSecret = (encrypted) => {
      if (encrypted && encrypted.startsWith('ENC:')) {
        try {
          return atob(encrypted.substring(4));
        } catch (e) {
          console.error('Falha na descriptografia da Secret:', e);
          return encrypted;
        }
      }
      return encrypted;
    };