const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, GetCommand } = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };

  if (event.routeKey === "OPTIONS /login") {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    if (!event.body) {
      return { statusCode: 400, headers, body: JSON.stringify({ message: "Body vazio." }) };
    }

    let body;
    try {
      body = JSON.parse(event.body);
    } catch (e) {
      return { statusCode: 400, headers, body: JSON.stringify({ message: "JSON inválido." }) };
    }

    const email = body.email || body.Email;
    const { passwordHash } = body;

    if (!email || !passwordHash) {
      return { statusCode: 400, headers, body: JSON.stringify({ message: "Email e senha são obrigatórios." }) };
    }

    const command = new GetCommand({
      TableName: "UD-Customer",
      Key: {
        email: email
      }
    });

    const response = await docClient.send(command);

    if (!response.Item) {
      return { statusCode: 401, headers, body: JSON.stringify({ message: "Usuário não encontrado." }) };
    }

    console.log("Comparando senhas:", response.Item.PasswordHash, passwordHash);

    if (response.Item.PasswordHash !== passwordHash) {
      return { statusCode: 401, headers, body: JSON.stringify({ message: "Senha incorreta." }) };
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ message: "Login realizado com sucesso!", email: response.Item.email })
    };

  } catch (error) {
    console.error("Erro no login:", error);
    return { statusCode: 500, headers, body: JSON.stringify({ message: "Erro interno.", error: error.message }) };
  }
};