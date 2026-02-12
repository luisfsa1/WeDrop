provider "aws" {
  region = "us-east-1"
}

data "aws_caller_identity" "current" {}

# --- IAM Role (Permissão de Execução para as Lambdas) ---
resource "aws_iam_role" "lambda_exec_role" {
  name = "wedrop_lambda_exec_role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "lambda.amazonaws.com"
      }
    }]
  })
}

# --- IAM Policy (Acesso ao DynamoDB e Logs) ---
resource "aws_iam_policy" "lambda_dynamo_policy" {
  name        = "wedrop_lambda_dynamo_policy"
  description = "Permite escrita nas tabelas UD-ML_Item e UD-Customer e logs no CloudWatch"

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "logs:CreateLogGroup",
          "logs:CreateLogStream",
          "logs:PutLogEvents"
        ]
        Resource = "arn:aws:logs:*:*:*"
      },
      {
        Effect = "Allow"
        Action = [
          "dynamodb:PutItem",
          "dynamodb:UpdateItem"
        ]
        Resource = [
          "arn:aws:dynamodb:us-east-1:${data.aws_caller_identity.current.account_id}:table/UD-ML_Item",
          "arn:aws:dynamodb:us-east-1:${data.aws_caller_identity.current.account_id}:table/UD-Customer"
        ]
      }
    ]
  })
}

resource "aws_iam_role_policy_attachment" "lambda_logs_attach" {
  role       = aws_iam_role.lambda_exec_role.name
  policy_arn = aws_iam_policy.lambda_dynamo_policy.arn
}

# --- Lambda: log_item ---

# Compacta o arquivo index.js
data "archive_file" "log_item_zip" {
  type        = "zip"
  source_file = "${path.module}/aws/lambda/log_item/index.js"
  output_path = "${path.module}/log_item.zip"
}

resource "aws_lambda_function" "log_item" {
  filename      = data.archive_file.log_item_zip.output_path
  function_name = "log_item"
  role          = aws_iam_role.lambda_exec_role.arn
  handler       = "index.handler"

  # Node.js 18+ já inclui o AWS SDK v3 utilizado no código
  runtime       = "nodejs18.x"

  source_code_hash = data.archive_file.log_item_zip.output_base64sha256

  timeout = 10
}

# --- Lambda: register ---

# Compacta o arquivo index.js
data "archive_file" "register_zip" {
  type        = "zip"
  source_file = "${path.module}/aws/lambda/register/index.js"
  output_path = "${path.module}/register.zip"
}

resource "aws_lambda_function" "register" {
  filename      = data.archive_file.register_zip.output_path
  function_name = "register_user"
  role          = aws_iam_role.lambda_exec_role.arn
  handler       = "index.handler"

  runtime       = "nodejs18.x"

  source_code_hash = data.archive_file.register_zip.output_base64sha256

  timeout = 10
}