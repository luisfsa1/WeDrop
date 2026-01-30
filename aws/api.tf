# --- Empacotamento do Código Lambda ---
data "archive_file" "lambda_zip" {
  type        = "zip"
  source_dir  = "${path.module}/lambda/register"
  output_path = "${path.module}/lambda/register_payload.zip"
}

data "archive_file" "lambda_login_zip" {
  type        = "zip"
  source_dir  = "${path.module}/lambda/login"
  output_path = "${path.module}/lambda/login_payload.zip"
}

data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

# --- Função Lambda ---
resource "aws_lambda_function" "register_user" {
  filename         = data.archive_file.lambda_zip.output_path
  function_name    = "UpDrop-RegisterUser"
  role             = aws_iam_role.lambda_exec.arn
  handler          = "index.handler"
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  runtime          = "nodejs18.x"
  timeout          = 10

}

resource "aws_lambda_function" "login_user" {
  filename         = data.archive_file.lambda_login_zip.output_path
  function_name    = "UpDrop-LoginUser"
  role             = aws_iam_role.lambda_exec.arn
  handler          = "index.handler"
  source_code_hash = data.archive_file.lambda_login_zip.output_base64sha256
  runtime          = "nodejs18.x"
  timeout          = 10
}

# --- Permissões (IAM Role) ---
resource "aws_iam_role" "lambda_exec" {
  name = "updrop_lambda_exec_role"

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

resource "aws_iam_role_policy" "lambda_policy" {
  name = "updrop_lambda_policy"
  role = aws_iam_role.lambda_exec.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "dynamodb:PutItem",
          "dynamodb:GetItem"
        ]
        Resource = "arn:aws:dynamodb:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:table/UD-Customer"
      },
      {
        Effect = "Allow"
        Action = [
          "logs:CreateLogGroup",
          "logs:CreateLogStream",
          "logs:PutLogEvents"
        ]
        Resource = "arn:aws:logs:*:*:*"
      }
    ]
  })
}

# --- API Gateway (HTTP API) ---
resource "aws_apigatewayv2_api" "updrop_api" {
  name          = "UpDrop-API"
  protocol_type = "HTTP"
  
  cors_configuration {
    allow_origins = ["*"]
    allow_methods = ["POST", "OPTIONS"]
    allow_headers = ["content-type"]
    max_age       = 300
  }
}

resource "aws_apigatewayv2_stage" "prod" {
  api_id      = aws_apigatewayv2_api.updrop_api.id
  name        = "prod"
  auto_deploy = true
}

resource "aws_apigatewayv2_integration" "lambda_integration" {
  api_id           = aws_apigatewayv2_api.updrop_api.id
  integration_type = "AWS_PROXY"
  integration_uri  = aws_lambda_function.register_user.invoke_arn
}

resource "aws_apigatewayv2_route" "post_register" {
  api_id    = aws_apigatewayv2_api.updrop_api.id
  route_key = "POST /register"
  target    = "integrations/${aws_apigatewayv2_integration.lambda_integration.id}"
}

resource "aws_apigatewayv2_integration" "lambda_login_integration" {
  api_id           = aws_apigatewayv2_api.updrop_api.id
  integration_type = "AWS_PROXY"
  integration_uri  = aws_lambda_function.login_user.invoke_arn
}

resource "aws_apigatewayv2_route" "post_login" {
  api_id    = aws_apigatewayv2_api.updrop_api.id
  route_key = "POST /login"
  target    = "integrations/${aws_apigatewayv2_integration.lambda_login_integration.id}"
}

resource "aws_lambda_permission" "api_gw" {
  statement_id  = "AllowExecutionFromAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.register_user.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.updrop_api.execution_arn}/*/*"
}

resource "aws_lambda_permission" "api_gw_login" {
  statement_id  = "AllowExecutionFromAPIGatewayLogin"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.login_user.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.updrop_api.execution_arn}/*/*"
}

output "api_endpoint_url" {
  value = "${aws_apigatewayv2_stage.prod.invoke_url}/register"
}