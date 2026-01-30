// c:\Users\luisf\Projetos\Learning\Extensions\WeDrop\aws\lambda\register\index.js
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand } = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

exports.handler = async (event) => {
  console.log("Evento recebido:", JSON.stringify(event, null, 2));

  // Headers CORS para resposta
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };

  try {
    // 1. Tratamento de Body (API Gateway Proxy Integration)
    let body;
    if (event.body) {
      try {
        body = JSON.parse(event.body);
      } catch (e) {
        console.error("Erro ao fazer parse do body:", e);
        return { statusCode: 400, headers, body: JSON.stringify({ message: "JSON inválido no corpo da requisição." }) };
      }
    } else {
      return { statusCode: 400, headers, body: JSON.stringify({ message: "Corpo da requisição vazio." }) };
    }

    // Log para depuração: verifica se o body é um objeto como esperado.
    console.log("Tipo do body após o parse:", typeof body);

    const email = body.email || body.Email; // Para robustez, aceita 'email' ou 'Email'
    const { passwordHash } = body;
    // 2. Validação Básica
    if (!email || !passwordHash) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ message: "Email e senha são obrigatórios." }),
      };
    }

    // 3. Gravação no DynamoDB
    const tableName = "UD-Customer"; // Hardcoding for security and clarity
    
    // Gera data com horário de Brasília (UTC-3)
    const now = new Date();
    const brazilTime = new Date(now.getTime() - 3 * 60 * 60 * 1000);
    const createdAt = brazilTime.toISOString().replace('Z', '-03:00');

    const command = new PutCommand({
      TableName: tableName,
      Item: {
        email: email,
        PasswordHash: passwordHash,
        CreatedAt: createdAt,
      },
      ConditionExpression: "attribute_not_exists(email)",
    });

    await docClient.send(command);

    return {
      statusCode: 201,
      headers,
      body: JSON.stringify({ message: "Usuário cadastrado com sucesso!" }),
    };

  } catch (error) {
    console.error("Erro na execução da Lambda:", error);

    if (error.name === "ConditionalCheckFailedException") {
      return {
        statusCode: 409,
        headers,
        body: JSON.stringify({ message: "Este e-mail já está cadastrado." }),
      };
    }

    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ message: "Erro interno no servidor.", error: error.message }),
    };
  }
};
