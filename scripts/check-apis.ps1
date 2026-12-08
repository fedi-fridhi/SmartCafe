# Vérifie uniquement les routes publiques de l'API, sans afficher de secrets.
$ErrorActionPreference = 'Stop'
$base = 'http://localhost:3000/api'
foreach ($endpoint in @('/products', '/tables')) {
  try {
    $result = Invoke-RestMethod -Uri ($base + $endpoint) -Method Get -TimeoutSec 10
    $count = @($result).Count
    Write-Host ('OK {0} : {1} élément(s)' -f $endpoint, $count)
  } catch {
    Write-Host ('ECHEC {0} : {1}' -f $endpoint, $_.Exception.Message)
    exit 1
  }
}
Write-Host 'Ces appels ne prouvent PAS que les paiements/reservations fonctionnent : utilisez les tests manuels documentes.'
