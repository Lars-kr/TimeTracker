param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('CheckCertificate', 'InspectFiles')]
    [string]$Mode,
    [string]$Thumbprint,
    [string]$Path
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

try {
    if ($Mode -eq 'CheckCertificate') {
        $certificate = Get-Item -LiteralPath "Cert:/CurrentUser/My/$Thumbprint" -ErrorAction SilentlyContinue
        if (-not $certificate) { throw 'Signing certificate not found. Connect the PCK token and check SafeNet Authentication Client.' }
        if ($certificate.GetNameInfo([System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false) -ne 'PCK AS') {
            throw 'The selected signing certificate must identify PCK AS.'
        }
        $now = Get-Date
        if ($certificate.NotBefore -gt $now -or $certificate.NotAfter -le $now) {
            throw 'The selected signing certificate is not currently valid. Update its thumbprint after renewal.'
        }
        if (-not $certificate.HasPrivateKey) { throw 'The signing certificate has no private-key association. Check SafeNet and the token.' }
        $codeSigning = @($certificate.EnhancedKeyUsageList | Where-Object { $_.ObjectId.ToString() -eq '1.3.6.1.5.5.7.3.3' })
        if ($codeSigning.Count -eq 0) { throw 'The selected certificate is not a code-signing certificate.' }
        [pscustomobject]@{
            Subject = $certificate.Subject
            Thumbprint = $certificate.Thumbprint
            Expires = $certificate.NotAfter.ToString('yyyy-MM-dd')
        } | ConvertTo-Json -Compress
    } else {
        $files = @(Get-ChildItem -LiteralPath $Path -Recurse -File | Where-Object { $_.Extension -in '.exe', '.dll', '.node' })
        if ($files.Count -eq 0) { throw "No Windows binaries found in $Path" }
        $results = @($files | ForEach-Object {
            $signature = Get-AuthenticodeSignature -LiteralPath $_.FullName
            [pscustomobject]@{
                Path = $_.FullName
                Status = $signature.Status.ToString()
                Thumbprint = $signature.SignerCertificate.Thumbprint
                Timestamped = $null -ne $signature.TimeStamperCertificate
            }
        })
        ConvertTo-Json -InputObject $results -Compress
    }
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
