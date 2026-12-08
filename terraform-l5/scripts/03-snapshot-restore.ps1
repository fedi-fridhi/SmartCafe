param([Parameter(Mandatory=$true)][string]$SnapshotId)
$ErrorActionPreference = 'Stop'
$region = 'us-east-1'
$restored = 'smartcafe-l5-restored-demo'
$dbSubnet = 'smartcafe-l5-db'
# IMPORTANT: restored instance has no public endpoint. Preserve same SG private by supplying its ID.
$source = aws rds describe-db-instances --db-instance-identifier smartcafe-l5-mysql --region $region --query 'DBInstances[0].VpcSecurityGroups[0].VpcSecurityGroupId' --output text
if ($LASTEXITCODE -ne 0) { throw 'RDS source introuvable' }
aws rds restore-db-instance-from-db-snapshot --db-instance-identifier $restored --db-snapshot-identifier $SnapshotId --db-instance-class db.t3.micro --db-subnet-group-name $dbSubnet --vpc-security-group-ids $source --no-publicly-accessible --region $region
if ($LASTEXITCODE -ne 0) { throw 'Echec de restauration' }
aws rds wait db-instance-available --db-instance-identifier $restored --region $region
aws rds describe-db-instances --db-instance-identifier $restored --region $region --query 'DBInstances[0].{Endpoint:Endpoint.Address,Public:PubliclyAccessible,State:DBInstanceStatus}' --output table
Write-Host 'DEMO REQUISE: interroger la base restauree depuis EC2 privee et montrer produits/commandes.'
Write-Host "NETTOYAGE: aws rds delete-db-instance --db-instance-identifier $restored --skip-final-snapshot --region $region"
