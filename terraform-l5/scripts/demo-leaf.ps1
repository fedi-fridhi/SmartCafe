param([Parameter(Mandatory=$true)][string]$DnsName,[Parameter(Mandatory=$true)][string]$CaDir)
$ErrorActionPreference='Stop'
if ($DnsName -notmatch '^[a-zA-Z0-9-]+\.us-east-1\.elb\.amazonaws\.com$') {throw 'Unexpected ALB DNS'}
$openssl = 'C:\Program Files\Git\usr\bin\openssl.exe'
if (!(Test-Path $openssl)) {throw 'OpenSSL Git introuvable'}
function Run-SSL { & $openssl @args; if ($LASTEXITCODE -ne 0) {throw 'OpenSSL failed'} }
$ext=Join-Path $CaDir 'leaf.ext'
@("basicConstraints=critical,CA:FALSE","keyUsage=critical,digitalSignature,keyEncipherment","extendedKeyUsage=serverAuth","subjectAltName=DNS:$DnsName") | Set-Content -Encoding Ascii $ext
Run-SSL genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$CaDir/leaf-key.pem"
Run-SSL req -new -key "$CaDir/leaf-key.pem" -subj "/CN=$DnsName" -out "$CaDir/leaf.csr"
Run-SSL x509 -req -in "$CaDir/leaf.csr" -CA "$CaDir/ca-cert.pem" -CAkey "$CaDir/ca-key.pem" -CAcreateserial -out "$CaDir/leaf-cert.pem" -days 7 -sha256 -extfile $ext
Run-SSL verify -CAfile "$CaDir/ca-cert.pem" -verify_hostname $DnsName "$CaDir/leaf-cert.pem"
