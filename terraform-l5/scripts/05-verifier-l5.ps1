# Lecture seule : ressources L5 et preuves à capturer.
param([string]$Region = 'us-east-1', [string]$DbId = 'smartcafe-l5-mysql')
$ErrorActionPreference = 'Stop'
aws sts get-caller-identity --output table
if ($LASTEXITCODE -ne 0) { throw 'AWS Academy session indisponible.' }
aws rds describe-db-instances --db-instance-identifier $DbId --region $Region --query 'DBInstances[0].{Id:DBInstanceIdentifier,State:DBInstanceStatus,Public:PubliclyAccessible,BackupsDays:BackupRetentionPeriod,Encrypted:StorageEncrypted,SubnetGroup:DBSubnetGroup.DBSubnetGroupName,MultiAZ:MultiAZ}' --output table
if ($LASTEXITCODE -ne 0) { throw 'RDS non disponible (Terraform apply absent ou échec).' }
aws s3api list-buckets --query 'Buckets[?contains(Name, `smartcafe-l5`)].Name' --output table
aws ec2 describe-instances --region $Region --filters Name=tag:Project,Values=SmartCafe Name=instance-state-name,Values=running --query 'Reservations[].Instances[].{Id:InstanceId,Subnet:SubnetId,PrivateIP:PrivateIpAddress,PublicIP:PublicIpAddress}' --output table
Write-Host 'Compléter ensuite les PREUVES manuelles: restauration RDS, objet photos S3, connexion API, reconstruction.'
