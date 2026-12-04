# Teste de carga do servidor EcoLearn (repeticao do teste de 28/11/2026)
# Tudo fica em C:\Users\Adm\Downloads\ecolearn-carga
$ErrorActionPreference = 'Continue'
$base = Join-Path $env:USERPROFILE 'Downloads\ecolearn-carga'
$repo = Join-Path $base 'ecolearnbr'
$res  = Join-Path $base 'resultados'
if (Test-Path $res) { Rename-Item $res ('resultados_anterior_' + (Get-Date -Format 'HHmmss')) }
New-Item -ItemType Directory -Force -Path $res | Out-Null
Start-Transcript -Path (Join-Path $res 'log.txt') -Force | Out-Null
function Etapa($t) { Write-Host ''; Write-Host "==== $(Get-Date -Format 'HH:mm:ss') $t ====" -ForegroundColor Green }
"inicio" | Set-Content (Join-Path $res 'STATUS.txt')

try {
  Etapa 'Ligando o Docker Desktop'
  $ddDir = @((Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop'), (Join-Path $env:ProgramFiles 'Docker\Docker')) | Where-Object { Test-Path (Join-Path $_ 'Docker Desktop.exe') } | Select-Object -First 1
  if ($ddDir) { $env:Path = (Join-Path $ddDir 'resources\bin') + ';' + $env:Path }
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Comando docker nao encontrado.' }
  docker info *> $null
  if ($LASTEXITCODE -ne 0) { if ($ddDir) { Start-Process (Join-Path $ddDir 'Docker Desktop.exe') } }
  $ok = $false
  for ($i = 0; $i -lt 60; $i++) { docker info *> $null; if ($LASTEXITCODE -eq 0) { $ok = $true; break }; Start-Sleep 5 }
  if (-not $ok) { throw 'O Docker nao iniciou em 5 minutos.' }

  Etapa 'Baixando o repositorio'
  foreach ($g in @((Join-Path $env:ProgramFiles 'Git\cmd'), (Join-Path $env:LOCALAPPDATA 'Programs\Git\cmd'))) { if (Test-Path $g) { $env:Path = $g + ';' + $env:Path } }
  if (Test-Path (Join-Path $repo '.git')) { git -C $repo pull --ff-only } else { git clone https://github.com/Lucaswolffteam/ecolearnbr.git $repo }
  if ($LASTEXITCODE -ne 0) { throw 'Falha no git.' }
  $commit = git -C $repo rev-parse --short HEAD

  Etapa 'Desligando o limitador de requisicoes (NODE_ENV=test, so neste teste)'
  @"
services:
  api:
    environment:
      NODE_ENV: test
"@ | Set-Content -Encoding ascii (Join-Path $repo 'backend\docker-compose.override.yml')

  Etapa 'Subindo API, MongoDB 7 e Redis 7'
  Push-Location (Join-Path $repo 'backend')
  docker compose up -d --build
  if ($LASTEXITCODE -ne 0) { throw 'Falha no docker compose up.' }
  $ok = $false
  for ($i = 0; $i -lt 60; $i++) {
    try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 http://localhost:3000/health; if ($r.StatusCode -eq 200) { $ok = $true; break } } catch {}
    Start-Sleep 5
  }
  if (-not $ok) { docker compose logs --tail 80 api; throw 'A API nao respondeu em /health.' }

  Etapa 'Carregando modulos e quizzes (seed)'
  docker compose exec -T api npm run seed
  if ($LASTEXITCODE -ne 0) { throw 'Falha no seed.' }
  Pop-Location

  Etapa 'Preparando o Locust 2.47.0 (em conteiner)'
  $img = 'locustio/locust:2.47.0'
  docker pull $img
  if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel baixar a imagem locustio/locust:2.47.0.' }
  $loc = Join-Path $repo 'testes\carga-servidor'
  $hostApi = 'http://host.docker.internal:3000'

  Etapa 'Criando 500 contas (no maximo 4 ao mesmo tempo, fora da medicao)'
  $t0 = Get-Date
  docker run --rm --entrypoint python -v "${loc}:/mnt/locust" $img /mnt/locust/locustfile.py criar-contas --host $hostApi
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar as contas.' }
  "criacao das contas: $([math]::Round(((Get-Date) - $t0).TotalSeconds,1)) s" | Add-Content (Join-Path $res 'ambiente.txt')

  Etapa 'Registrando o ambiente'
  $cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1)
  $ram = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1)
  $os  = (Get-CimInstance Win32_OperatingSystem)
  @(
    "data: $(Get-Date -Format 'dd/MM/yyyy HH:mm')",
    "commit do repositorio: $commit",
    "processador: $($cpu.Name) ($($cpu.NumberOfCores) nucleos, $($cpu.NumberOfLogicalProcessors) threads)",
    "memoria: $ram GB",
    "sistema: $($os.Caption) $($os.Version)",
    "docker: $(docker version --format '{{.Server.Version}}')",
    "docker (CPUs e memoria disponiveis): $(docker info --format '{{.NCPU}} CPUs, {{.MemTotal}} bytes')",
    "imagem do locust: $img",
    "comando: locust -f locustfile.py --headless -u 500 -r 8.33 -t 10m --host $hostApi",
    "limitador de requisicoes: desligado com NODE_ENV=test (docker-compose.override.yml)"
  ) | Add-Content (Join-Path $res 'ambiente.txt')

  Etapa 'Teste de carga: 500 usuarios, subida de 60 s, 10 minutos (aguarde)'
  "rodando o teste de carga" | Set-Content (Join-Path $res 'STATUS.txt')
  $statsFile = Join-Path $res 'docker_stats.csv'
  'hora,conteiner,cpu,memoria' | Set-Content $statsFile
  $job = Start-Job -ArgumentList $statsFile -ScriptBlock {
    param($f)
    $fim = (Get-Date).AddMinutes(11)
    while ((Get-Date) -lt $fim) {
      $h = Get-Date -Format 'HH:mm:ss'
      docker stats --no-stream --format '{{.Name}},{{.CPUPerc}},{{.MemUsage}}' | ForEach-Object { "$h,$_" } | Add-Content $f
      Start-Sleep 5
    }
  }
  docker run --rm -v "${loc}:/mnt/locust" -v "${res}:/out" $img -f /mnt/locust/locustfile.py --headless -u 500 -r 8.33 -t 10m --host $hostApi --csv /out/locust --csv-full-history --html /out/locust_relatorio.html --only-summary
  $rc = $LASTEXITCODE
  Stop-Job $job -ErrorAction SilentlyContinue; Remove-Job $job -Force -ErrorAction SilentlyContinue
  "codigo de saida do locust: $rc (1 = houve alguma falha de requisicao)" | Add-Content (Join-Path $res 'ambiente.txt')

  Etapa 'Desligando o servidor'
  Push-Location (Join-Path $repo 'backend'); docker compose down; Pop-Location
  "concluido" | Set-Content (Join-Path $res 'STATUS.txt')
  Etapa 'PRONTO. Os resultados estao em Downloads\ecolearn-carga\resultados'
}
catch {
  "erro: $($_.Exception.Message)" | Set-Content (Join-Path $res 'STATUS.txt')
  Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
}
finally {
  Stop-Transcript | Out-Null
  Read-Host 'Pressione Enter para fechar esta janela'
}
