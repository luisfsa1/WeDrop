const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand } = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };

  // Trata preflight CORS
  if (event.routeKey && event.routeKey.startsWith("OPTIONS")) {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    let body;
    if (event.body) {
      try {
        body = JSON.parse(event.body);
      } catch (e) {
        return { statusCode: 400, headers, body: JSON.stringify({ message: "JSON inválido." }) };
      }
    } else {
      return { statusCode: 400, headers, body: JSON.stringify({ message: "Body vazio." }) };
    }

    const idItem = body.id;
    if (!idItem) {
      return { statusCode: 400, headers, body: JSON.stringify({ message: "ID do item não encontrado." }) };
    }

    const command = new PutCommand({
      TableName: "UD-ML_Item",
      Item: {
        IdItem: idItem,
        sentItem: body, // Grava todo o objeto recebido (incluindo seller_custom_field)
        CreatedAt: new Date().toISOString()
      }
    });

    await docClient.send(command);

    return { statusCode: 200, headers, body: JSON.stringify({ message: "Item registrado com sucesso." }) };

  } catch (error) {
    console.error("Erro ao gravar item:", error);
    return { statusCode: 500, headers, body: JSON.stringify({ message: "Erro interno.", error: error.message }) };
  }
};