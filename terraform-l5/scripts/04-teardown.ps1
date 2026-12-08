Write-Host 'CAUTION: Supprimer la restauration test avant terraform destroy.'
Write-Host 'CAUTION: RDS fait un snapshot final. Ne supprimez pas vos donnees sans sauvegarde.'
terraform destroy
