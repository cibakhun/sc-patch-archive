# Spielermarkt-Preise — taeglicher Lauf auf einem Rechner mit gewoehnlicher IP
# (Krisz 04.12.2026: „das soll automatisch laufen und es soll nur die
# aktuelsten angebote nehmen, nichts was länger als ein monat ist“).
#
# VORLAGE: gehoert in einen eigenen Ordner neben einen schlanken Klon (`repo`),
# Einrichtung in README.md daneben. Arbeitet relativ zu $PSScriptRoot.
#
# WAS ER TUT: staging holen -> scripts/fetch-uex-markt.mjs (UEX-Angebote, nur
# offene der letzten 30 Tage, gut eine Viertelstunde) -> bei neuem Stand GENAU
# EINEN Commit (staging + src/data/uex-markt.json) nach data/uex-markt
# schieben. Bauen, pruefen und auf staging bringen macht GitHub
# (.github/workflows/markt-ausliefern.yml) — der Rechner baut nichts.
#
# Faellt UEX aus oder ist der Rechner offline, passiert nichts: kein Commit,
# ein Eintrag im Protokoll, der naechste Lauf versucht es wieder.

# 'Continue', nicht 'Stop': In Windows PowerShell 5.1 wird jede stderr-Zeile
# eines Programms unter 2>&1 zum Fehlerobjekt, und 'Stop' braeche den Lauf
# dort ab (git und node schreiben Hinweise nach stderr). Ab PowerShell 7.4
# wuerfe 'Stop' zudem bei Rueckgabewert != 0; `git diff --quiet` meldet 1, WENN
# es Aenderungen gibt. Jeder Rueckgabewert wird unten selbst ausgewertet.
$ErrorActionPreference = 'Continue'
$PSNativeCommandUseErrorActionPreference = $false
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$OutputEncoding = [Text.Encoding]::UTF8

$base = $PSScriptRoot
$repo = Join-Path $base 'repo'
$logs = Join-Path $base 'logs'
# Protokoll ist Pflicht: scheitert es, endet der Lauf, bevor etwas geschoben
# wird (-ErrorAction Stop trotz 'Continue' oben, cubic #542).
New-Item -ItemType Directory -Force $logs -ErrorAction Stop | Out-Null
$log = Join-Path $logs ('{0}.log' -f (Get-Date -Format 'yyyy-MM'))

function Schreib($text) {
    Add-Content -Path $log -Value ('[{0}] {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $text) -Encoding UTF8 -ErrorAction Stop
}

Schreib '--- Lauf gestartet ---'
try {
    # 1) Neuester staging-Stand: der Abruf rechnet mit dem Skript von heute.
    $aus = git -C $repo fetch --quiet --depth 1 --filter=blob:none origin staging 2>&1
    if ($LASTEXITCODE -ne 0) { foreach ($z in $aus) { Schreib "  $z" }; Schreib 'FEHLER: staging nicht erreichbar (offline?) - naechster Lauf versucht es wieder.'; exit 1 }
    git -C $repo reset --quiet --hard FETCH_HEAD 2>&1 | ForEach-Object { Schreib "  $_" }
    if ($LASTEXITCODE -ne 0) { Schreib 'FEHLER: reset auf staging fehlgeschlagen.'; exit 1 }
    $basis = git -C $repo rev-parse --short HEAD
    Schreib "  staging $basis"

    # 2) Abrufen und rechnen. Endet er nicht mit 0, bleibt die Datei unveraendert.
    $ausgabe = & node (Join-Path $repo 'scripts\fetch-uex-markt.mjs') 2>&1
    $code = $LASTEXITCODE
    foreach ($z in $ausgabe) { Schreib "  $z" }
    if ($code -ne 0) { Schreib "FEHLER: Abruf endete mit Code $code - nichts geschoben."; exit $code }

    # 3) Nur bei neuem Stand: ein Commit auf staging, nach data/uex-markt.
    git -C $repo diff --quiet -- src/data/uex-markt.json
    if ($LASTEXITCODE -eq 0) { Schreib 'Keine Aenderung - nichts zu schieben.'; exit 0 }
    $tag = Get-Date -Format 'yyyy-MM-dd'
    git -C $repo commit --quiet -m "Spielermarkt: Preise vom $tag (offene Angebote der letzten 30 Tage)" -- src/data/uex-markt.json 2>&1 | ForEach-Object { Schreib "  $_" }
    if ($LASTEXITCODE -ne 0) { Schreib 'FEHLER: commit fehlgeschlagen.'; exit 1 }
    git -C $repo push --quiet --force origin HEAD:refs/heads/data/uex-markt 2>&1 | ForEach-Object { Schreib "  $_" }
    if ($LASTEXITCODE -ne 0) { Schreib 'FEHLER: push nach data/uex-markt fehlgeschlagen.'; exit 1 }
    Schreib "Geschoben: $(git -C $repo rev-parse --short HEAD) auf staging $basis -> data/uex-markt. GitHub baut, prueft und liefert aus (Workflow 'Spielermarkt ausliefern')."
}
catch {
    Schreib "AUSNAHME: $($_.Exception.Message)"
    exit 1
}
