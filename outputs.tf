output "log_item_lambda_arn" {
  description = "ARN da função Lambda log_item"
  value       = aws_lambda_function.log_item.arn
}

output "register_lambda_arn" {
  description = "ARN da função Lambda register"
  value       = aws_lambda_function.register.arn
}
