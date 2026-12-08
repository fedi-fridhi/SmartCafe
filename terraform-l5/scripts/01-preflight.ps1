$ErrorActionPreference = 'Stop'
Write-Host '=== Verification AWS Academy SmartCafe L5 ==='
terraform version
aws --version
aws sts get-caller-identity
aws ec2 describe-key-pairs --region us-east-1 --query 'KeyPairs[*].KeyName' --output table
aws iam get-instance-profile --instance-profile-name LabInstanceProfile --query 'InstanceProfile.InstanceProfileName' --output text
Write-Host 'Si AccessDenied sur IAM, verifier dans EC2 > IAM Instance Profile; ou demander les permissions au professeur.'
