/**
 * Registra um novo usuário de forma segura através de um backend Serverless.
 *
 * IMPORTANTE: Por razões de segurança, as credenciais da AWS (Access Key, Secret Key)
 * NUNCA devem ser armazenadas ou utilizadas diretamente no código do cliente (frontend).
 * A abordagem correta é criar um endpoint de API (usando AWS API Gateway) que aciona
 * uma função AWS Lambda. A função Lambda, por sua vez, terá a permissão (via IAM Role)
 * para escrever no banco de dados DynamoDB.
 *
 * @param {string} email O e-mail do usuário.
 * @param {string} passwordHash O hash da senha do usuário.
 * @returns {Promise<void>}
 */
async function registerUser(email, passwordHash) {
  // 1. Carrega a URL do endpoint da API a partir do arquivo de configuração.
  const response = await fetch(chrome.runtime.getURL('wdConfig.json'));
  const config = await response.json();
  const apiEndpoint = config.ApiGatewayEndpoint;

  if (!apiEndpoint) {
    throw new Error("URL da API (ApiGatewayEndpoint) não encontrada no wdConfig.json.");
  }

  // 2. Envia os dados para o backend (API Gateway -> Lambda).
  const apiResponse = await fetch(apiEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: email,
      passwordHash: passwordHash,
    }),
  });

  if (!apiResponse.ok) {
    const errorData = await apiResponse.json();
    // Lança um erro com a mensagem vinda do backend.
    throw new Error(errorData.message || 'Falha ao registrar usuário.');
  }

  return await apiResponse.json();
}

/**
 * Realiza o login do usuário verificando as credenciais no backend.
 * @param {string} email 
 * @param {string} passwordHash 
 */
async function loginUser(email, passwordHash) {
  const response = await fetch(chrome.runtime.getURL('wdConfig.json'));
  const config = await response.json();
  
  // Ajusta a URL para o endpoint de login (substitui /register por /login se necessário)
  // Assume que o endpoint base é o mesmo
  let apiEndpoint = config.ApiGatewayEndpoint;
  if (apiEndpoint && apiEndpoint.endsWith('/register')) {
    apiEndpoint = apiEndpoint.replace('/register', '/login');
  }

  const apiResponse = await fetch(apiEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: email,
      passwordHash: passwordHash,
    }),
  });

  if (!apiResponse.ok) {
    const errorData = await apiResponse.json();
    throw new Error(errorData.message || 'Falha no login.');
  }

  return await apiResponse.json();
}


async function registerItem(itemData) {
  // 1. Carrega a URL do endpoint da API a partir do arquivo de configuração.
  const response = await fetch(chrome.runtime.getURL('wdConfig.json'));
  const config = await response.json();
  const apiEndpoint = config.ApiGatewayEndpoint;

  if (!apiEndpoint) {
    throw new Error("URL da API (ApiGatewayEndpoint) não encontrada no wdConfig.json.");
  }

  // 2. Envia os dados para o backend (API Gateway -> Lambda).
  const apiResponse = await fetch(apiEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: email,
      passwordHash: passwordHash,
    }),
  });

  if (!apiResponse.ok) {
    const errorData = await apiResponse.json();
    // Lança um erro com a mensagem vinda do backend.
    throw new Error(errorData.message || 'Falha ao registrar usuário.');
  }

  return await apiResponse.json();
}

/**
 * Envia os dados do item gravado com sucesso para registro no DynamoDB.
 * Adiciona o campo seller_custom_field com timestamp antes do envio.
 * 
 * @param {Object} itemData O objeto completo do item retornado pela API do ML.
 */
async function logSentItem(itemData) {
  try {
    const response = await fetch(chrome.runtime.getURL('wdConfig.json'));
    const config = await response.json();
    
    let apiEndpoint = config.ItemRegisterMLEndpoint;
    if (!apiEndpoint) return;


    // Gera timestamp no formato yyyymmddhhmmss
    const now = new Date();
    const pad = (n) => n.toString().padStart(2, '0');
    const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

    // Cria o payload adicionando o campo customizado
    const payload = { ...itemData, createdAt: timestamp };

    // Envia para a Lambda (fire-and-forget ou await conforme necessidade, aqui usamos await para garantir envio)
    await fetch(apiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    console.error("Erro ao registrar log do item (logSentItem):", e);
  }
}

/*
  --- Exemplo de Código para a Função Lambda (Node.js) ---
  // Este código deve ser implantado na AWS Lambda.

  const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
  const { PutCommand, DynamoDBDocumentClient } = require("@aws-sdk/lib-dynamodb");

  const client = new DynamoDBClient({});
  const docClient = DynamoDBDocumentClient.from(client);

  exports.handler = async (event) => {
    const { email, passwordHash } = JSON.parse(event.body);
    const command = new PutCommand({
      TableName: "UD-Customer",
      Item: { Email: email, PasswordHash: passwordHash, CreatedAt: new Date().toISOString() },
      ConditionExpression: "attribute_not_exists(Email)" // Evita sobrescrever um usuário existente
    });
    // ... (adicionar try/catch para tratar erros de e-mail duplicado e retornar respostas HTTP adequadas)
  };
*/