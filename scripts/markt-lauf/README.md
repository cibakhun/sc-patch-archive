# Spielermarkt-Preise — täglicher Lauf

Die Spielermarkt-Preise auf den Datenblättern und in der Items-Werkbank
(Items ohne Shop im Spiel) erneuern sich einmal am Tag von selbst
(Krisz 04.12.2026). Im Schnitt stehen nur **offene Verkaufsangebote der
letzten 30 Tage**; ältere stammen meist aus früheren Patches.

## Wie es läuft

1. **Rechner mit gewöhnlicher IP** (Aufgabenplanung, täglich): `lauf.ps1`
   holt staging in einen schlanken Klon, ruft `scripts/fetch-uex-markt.mjs`
   auf (gut eine Viertelstunde, rund 1.550 Abrufe mit 0,6 s Abstand) und
   schiebt bei neuem Stand genau einen Commit nach `data/uex-markt`.
   Die API ist öffentlich und ohne Schlüssel frei nutzbar (UEX-Doku), sperrt
   aber Rechenzentren (Cloud, GitHub Actions) per Cloudflare — deshalb läuft
   der Abruf hier, mit gewöhnlichen Anfragen ohne Proxy oder falsche Kennung,
   und unter dem Kontingent (120 je Minute).
2. **GitHub** (`.github/workflows/markt-ausliefern.yml`): prüft, dass der
   Commit nur `src/data/uex-markt.json` ändert und auf staging sitzt, baut
   das Vorschau-Image samt Tor (`npm run gate` im Dockerfile), spult staging
   darauf vor und stößt den Vorschau-Deploy an. Rot = nichts ausgeliefert.
3. **Live** bekommt die Preise mit dem nächsten Release.

## Einrichten (einmal)

```powershell
$basis = "$HOME\vb-markt-lauf"   # eigener Ordner, nicht im Repo-Klon
New-Item -ItemType Directory -Force "$basis\logs" | Out-Null
git -c core.autocrlf=false clone --quiet --filter=blob:none --depth 1 --single-branch --branch staging --no-checkout https://github.com/cibakhun/sc-patch-archive.git "$basis\repo"
git -C "$basis\repo" config core.autocrlf false
git -C "$basis\repo" sparse-checkout set --cone scripts src/data
git -C "$basis\repo" checkout --quiet staging
Copy-Item "$basis\repo\scripts\markt-lauf\lauf.ps1" "$basis\lauf.ps1"
```

Läuft mit Windows PowerShell 5.1 (in Windows enthalten) wie mit PowerShell 7.
Der Klon trägt nur `scripts/` und `src/data/` (sonst 3 GB). Gepusht wird mit
den Git-Anmeldedaten des angemeldeten Benutzers — deshalb läuft die Aufgabe
nur, wenn er angemeldet ist.

Einmal von Hand laufen lassen und ins Protokoll sehen:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$basis\lauf.ps1"; Get-Content "$basis\logs\$(Get-Date -Format 'yyyy-MM').log" -Tail 20
```

Tägliche Aufgabe eintragen (05:30 Uhr; war der Rechner aus, läuft sie, sobald
er wieder an ist):

```powershell
$aktion = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$basis\lauf.ps1`"" -WorkingDirectory $basis
$wann   = New-ScheduledTaskTrigger -Daily -At '05:30'
$regeln = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'VerseBase-Spielerpreise' -Action $aktion -Trigger $wann -Settings $regeln -Description 'Taeglich: UEX-Spielermarkt (offene Angebote der letzten 30 Tage) nach data/uex-markt; GitHub baut, prueft und liefert auf staging aus'
```

`lauf.ps1` im Ordner ist eine Kopie. Ändert sich die Vorlage hier, die Kopie
neu ziehen (letzte Zeile oben); das Abrufskript selbst kommt bei jedem Lauf
frisch von staging.

## Nachsehen, ob er läuft

```powershell
Get-ScheduledTask -TaskName 'VerseBase-Spielerpreise' | Get-ScheduledTaskInfo
Get-Content "$basis\logs\$(Get-Date -Format 'yyyy-MM').log" -Tail 20
```

Von außen: der letzte Lauf von „Spielermarkt ausliefern“ unter GitHub Actions,
und `stand` in `src/data/uex-markt.json` auf staging. Ist der Stand älter als
drei Tage, meldet `verify:uex-markt` eine WARNUNG.

## Abschalten

```powershell
Unregister-ScheduledTask -TaskName 'VerseBase-Spielerpreise' -Confirm:$false
```

Die Seite zeigt dann den letzten Stand weiter, mit Datum.
