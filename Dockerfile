# Build the static Astro site in CI (plenty of RAM), then serve it with nginx.
# Coolify pulls this prebuilt image — no build on the memory-constrained server.
#
# Beide Basis-Images per Digest angeheftet: ein Tag wie `nginx:alpine` zeigt
# morgen auf ein anderes Image, und was dann gebaut wird, hat niemand
# geprueft. Dependabot (.github/dependabot.yml) hebt den Digest woechentlich
# als PR an, verify:supply-chain reisst bei einem FROM ohne Digest.
FROM node:22-alpine@sha256:fe4f6d74e20370acb04ad889077d14d0f64a9c8ea6a42bc60cddf1e844699914 AS deps
WORKDIR /app
# Erst binden, dann holen: pruefe-lockfile.mjs (mit dem node dieses
# Images, ohne node_modules) verlangt fuer jeden Eintrag genau das
# Registry-Tarball seines Pfads und seiner Version, bevor npm ci etwas
# laedt; git-, file:- und Ordnerquellen reissen (deren `prepare` startete
# npm ci trotz --ignore-scripts). Dann ohne Install-Skripte, und zwar
# ohne jede Ausnahme: npm ci laeuft hier als root, und die Tor-Stufe baut
# auf dieser Stufe auf. Bis Runde 19 lief noch `npm rebuild esbuild sharp`;
# rebuild waehlt nach dem Ordnernamen in jeder Tiefe und traf so auch einen
# gebuendelten `esbuild` eines neuen Pakets (Opus-Review #477, Runde 20).
# esbuild und sharp brauchen ihr Skript nicht (OHNE_SKRIPT in
# scripts/lib/lockfile-pruefung.mjs); verify:supply-chain verlangt genau
# diese Zeile.
COPY package.json package-lock.json ./
COPY scripts/pruefe-lockfile.mjs ./scripts/
COPY scripts/lib/lockfile-pruefung.mjs scripts/lib/lockfile-adresse.mjs ./scripts/lib/
RUN node scripts/pruefe-lockfile.mjs && npm ci --ignore-scripts

FROM deps AS build
COPY . .
# Vorschau-Build (deploy-staging.yml setzt STAGING=1): macht die ganze Seite
# unindexierbar und blendet die "VORSCHAU"-Marke ein. Siehe src/lib/seo.ts.
# Leer beim normalen Live-Build — dort aendert sich dadurch nichts.
ARG STAGING=""
ENV STAGING=$STAGING
# Die Commit-Kennung kommt als ARG herein und landet ueber
# scripts/_write-build-stamp.mjs in dist/build.json. NICHT aus git: hier gibt
# es weder das Programm noch ein Repository (der Quelltext ist eine COPY) —
# genau daran ist cf58c76 gestorben. Ohne Argument steht "dev" im Stempel.
# Damit beantwortet `npm run check:staging` spaeter die Frage, ob die
# ausgelieferte Seite wirklich diesen Stand zeigt.
ARG GIT_SHA=""
ENV GIT_SHA=$GIT_SHA
RUN npm run build
# Was der Bau ausser dist/ erzeugt und das Tor liest (Spiegel public/assets,
# Downloads, geschnittene Hallen-Modelle, kleine KTX-Fassungen): fuer die
# Tor-Stufe gesammelt, dieselbe Liste wie die Bauausgaben
# in .gitignore. Fehlt dort etwas, reisst das Tor sichtbar.
# Die Liste ohne Wortteilung (set --): ein Dateiname mit Leerzeichen oder *
# holte sonst scripts/ und package.json des Baus mit herueber, und die
# ersetzten im Tor den frischen Quelltext. Danach muss alles gesammelte in
# der Positivliste liegen und darf kein Symlink sein (Opus-Review #477,
# Runde 17).
RUN set -e; mkdir /bau-ausgaben; set --; \
    for p in public/assets public/downloads public/hangar/ktx-klein public/hangar/hall/*.furniture.glb public/hangar/hall/*.patch.glb; do \
      if [ -e "$p" ] || [ -L "$p" ]; then set -- "$@" "$p"; fi; \
    done; \
    if [ "$#" -gt 0 ]; then tar -cf /tmp/bau-ausgaben.tar "$@"; tar -xf /tmp/bau-ausgaben.tar -C /bau-ausgaben; rm /tmp/bau-ausgaben.tar; fi; \
    if [ -n "$(find /bau-ausgaben -type l)" ]; then echo "Bauausgaben: Symlink gefunden" >&2; exit 1; fi; \
    find /bau-ausgaben -mindepth 1 | while IFS= read -r f; do \
      case "${f#/bau-ausgaben/}" in \
        public|public/hangar|public/hangar/hall) ;; \
        public/assets|public/assets/*|public/downloads|public/downloads/*|public/hangar/ktx-klein|public/hangar/ktx-klein/*) ;; \
        public/hangar/hall/*/*) echo "Bauausgaben: unerwartet $f" >&2; exit 1 ;; \
        public/hangar/hall/*.furniture.glb|public/hangar/hall/*.patch.glb) ;; \
        *) echo "Bauausgaben: unerwartet $f" >&2; exit 1 ;; \
      esac; \
    done; \
    for d in dist /bau-ausgaben; do \
      if [ -d "$d" ]; then find "$d" -type d -exec chmod 0755 {} +; find "$d" -type f -exec chmod 0644 {} +; fi; \
    done
# Rechte vereinheitlicht (letzte zwei Zeilen): der Bau laeuft als root, eine
# Datei mit setuid-Bit in dist/ oder public/assets/ machte einen spaeteren
# Schritt des Tors wieder zu root (Opus-Review #477, Runde 18). Ohne x-Bit
# startet das Konto `node` auch keine Datei mit Faehigkeiten (xattr).

# Qualitaetstor VOR dem Auslieferungs-Image. Hier statt als eigener CI-Schritt,
# weil dist/ an dieser Stelle schon existiert — ein Schritt in deploy-image.yml
# muesste die Seite ein ZWEITES Mal bauen (~3 Min) und wuerde trotzdem nicht
# genau das pruefen, was gleich ins Image wandert.
#
# WELCHE Pruefer hier laufen, steht seit dem 09.08.2026 NICHT mehr in dieser
# Zeile, sondern in scripts/lib/gate-registry.mjs — Schiene A. Grund: die
# Torliste existierte vorher genau einmal, naemlich hier; package.json wusste
# nichts von ihr, lokal gab es keinen Begriff von "dem Tor", und ein neues
# Pruefskript konnte lose liegen bleiben. Genau so entstanden neun Pruefer
# ohne Tor, von denen zwei ROT waren, ohne dass es jemand wusste. `npm run
# gate` faehrt jetzt dieselbe Kette hier wie auf dem Entwicklungsrechner, und
# verify:wiring (erste Strecke) reisst, sobald Verzeichnis, Dateibestand und
# package.json auseinanderlaufen. Konzept: docs/maschinelle-validierung.md.
#
# Jede Strecke traegt ihre Begruendung im Verzeichnis. Das gemeinsame Muster
# dahinter: sie alle fangen Fehler, die NICHTS sichtbar brechen — die Seite
# baut, laedt und funktioniert, sie ist nur wieder schlechter (falsche
# Bauteilgroesse, gerissene Skala, Kontrast-Rueckfall, halbe Sprachfassung).
# Ein Mensch entdeckt so etwas Wochen spaeter oder nie.
#
# Umgebung hier: kein git, kein Netz, keine Data.p4k. Wer eine Strecke
# anhaengt, die eines davon braucht, gehoert auf Schiene B (gate:data) —
# verify-wiring Zusicherung 4 erzwingt die Deklaration.
#
# Schlaegt eine Strecke fehl, entsteht kein Image und Coolify zieht weiter
# den letzten guten Stand.
#
# Eigene Stufe auf frischem Quelltext, nicht auf der Baustufe: der Bau
# laeuft mit vollen Rechten und koennte Pruefer, npm-Konfiguration
# (.npmrc mit script-shell) oder ein `node` weiter vorn in PATH hinterlassen
# haben. Von dort kommt nur dist/ herueber (Opus-Review #477, Runden 15 und
# 16). Das Tor startet ohne npm, jeden Schritt ohne Shell mit demselben node
# (run-gate), und als Konto `node` ohne Schreibrecht ausserhalb von /tmp
# und den vier Zwischenspeichern (auch nicht im eigenen Heim, unten), ohne
# setuid-Datei (Pruefung unten) und ohne einen Prozess, der den Schritt
# ueberlebt (TOR_STUFE): ein Test kann weder einen Pruefer noch das System
# noch die ausgelieferte Seite fuer die spaeteren Schritte aendern. Jeder
# Schritt bekommt ein frisches HOME unter /tmp (run-gate, Runde 19). Den
# Fingerabdruck von scripts/ und package.json vergleicht run-gate trotzdem
# nach jedem Schritt.
FROM deps AS gate
COPY . .
# --chown: COPY --from uebernaehme sonst den Besitzer aus dem Bau, und der
# Bau (root) koennte dist/ dem Konto `node` geben. Dann aenderte ein
# spaeterer Schritt die ausgelieferte Seite nach allen Pruefern
# (Opus-Review #477, Runde 19).
COPY --from=build --chown=0:0 /app/dist ./dist
COPY --from=build --chown=0:0 /bau-ausgaben/ ./
# Gegenprobe in dieser Stufe, noch als root, nicht im Vertrauen auf die
# Baustufe: keine Datei mit setuid oder setgid im App-Ordner (Runde 18),
# nichts darunter, das nicht root gehoert oder fuer andere beschreibbar ist
# (Runde 19), keine ausfuehrbare Datei unter dist/ und public/ (Runde 18;
# public/ umfasst alle Bauausgaben). set -e: scheitert ein find, ist der
# Schritt rot, statt mit leerer Ausgabe durchzugehen.
RUN set -e; \
    f=$(find /app -xdev -perm /6000); if [ -n "$f" ]; then echo "$f" >&2; echo "Tor-Stufe: setuid/setgid gefunden" >&2; exit 1; fi; \
    f=$(find /app -xdev \( ! -user 0 -o \( ! -type l -perm /022 \) \)); if [ -n "$f" ]; then echo "$f" | head -n 20 >&2; echo "Tor-Stufe: nicht root-eigen oder fuer andere beschreibbar" >&2; exit 1; fi; \
    f=$(find dist public -type f -perm /111); if [ -n "$f" ]; then echo "$f" >&2; echo "Tor-Stufe: ausfuehrbare Bauausgabe" >&2; exit 1; fi
# Beschreibbar bleiben nur Zwischenspeicher: .cache/ (Tests), dazu .astro/,
# node_modules/.astro/ und node_modules/.vite/ (astro check in verify:typen
# schreibt dort Typen und Daten neu); gelesen wird daraus nur dort.
# Frisch angelegt, nie uebernommen: ein eingecheckter Symlink `.cache` auf
# node_modules/ oder /usr/local/bin/ gaebe dem Konto `node` sonst per chown
# genau das (Opus-Review #477, Runde 17). chown -h folgt keinem Link.
RUN rm -rf .cache .astro node_modules/.astro node_modules/.vite && \
    mkdir .cache .astro node_modules/.astro node_modules/.vite && \
    for p in .cache .astro node_modules/.astro node_modules/.vite; do test -d "$p" && test ! -L "$p" || exit 1; done && \
    chown -h node:node .cache .astro node_modules/.astro node_modules/.vite
ARG STAGING=""
ENV STAGING=$STAGING
ARG GIT_SHA=""
ENV GIT_SHA=$GIT_SHA
# TOR_STUFE=1: run-gate beendet nach jedem Schritt jeden Prozess dieses
# Kontos, der nach ihm gestartet ist, auch ausserhalb der Gruppe (setsid),
# und wertet ihn als Fehler (Opus-Review #477, Runde 18).
ENV TOR_STUFE=1
# Das Heim des Kontos root-eigen und schreibgeschuetzt: Node laedt Pakete
# aus $HOME/.node_modules, und ein Schritt koennte sie dort fuer die
# spaeteren ablegen (Opus-Review #477, Runde 19). run-gate gibt jedem
# Schritt ohnehin ein eigenes HOME und prueft das echte vor dem Start.
RUN chown root:root /home/node && chmod 0555 /home/node && \
    test ! -e /home/node/.node_modules && test ! -e /home/node/.node_libraries
USER node
RUN node scripts/run-gate.mjs

FROM nginx:alpine@sha256:785835ea65db4bba6f021acc0f3be91b0fef76a53fe41f8588c6698d2aed0606
# Testpilot-Tuersteher (Phase 14 Plan 01, D-23): dasselbe Blech wie live, nur
# der Schalter unten entscheidet, ob er greift. OHNE Bedingung installiert —
# D-23 verlangt ausdruecklich dasselbe Image fuer live und Vorschau; ein
# geladenes, aber ungenutztes Modul ist folgenlos. Kein npm/PyPI/cargo-Paket,
# kein Slopsquatting-Vektor: Erstanbieter-Paket aus dem nginx.org-Alpine-Repo
# (T-14-SC). Machbarkeit GEMESSEN, nicht angenommen — gegen dieses Image kann
# auf dem Entwicklungsrechner nicht gebaut werden (kein Docker, siehe
# 14-01-SUMMARY.md), deshalb per Sonde in CI (.github/workflows/probe-njs.yml,
# Lauf 32043676193): nginx:alpine = nginx 1.31.3 (Digest sha256:4a73073b…,
# gebaut 2026-07-15), Paket nginx-module-njs-1.31.3.1.0.0-r1 — die
# Paketversion traegt die Kernversion woertlich, ein Mismatch ist bei diesem
# Namensschema strukturell ausgeschlossen. Entscheidend war der Ladetest
# (load_module + `nginx -t`), nicht nur der Bau: GRUEN. Imagezuwachs 113 KB.
#
# ca-certificates dazu: njs' ngx.fetch() in gate.mint() spricht HTTPS mit
# Supabase, und das nackte nginx:alpine-Image bringt kein CA-Bundle mit —
# ohne eines bricht jede ausgehende TLS-Verbindung mit einem unspezifischen
# Verbindungsfehler (in gate.js als 502 "supabase-nicht-erreichbar"
# beantwortet, T-14-SC-fremd). Gefunden durch die E2E-Sonde (Lauf
# 32046388199): der Mock-Supabase-Weg (HTTP, Bahn B) war unbetroffen, der
# ECHTE Supabase-Endpunkt (HTTPS, Bahn A) scheiterte.
RUN apk add --no-cache nginx-module-njs ca-certificates
# Aus der Tor-Stufe: so baut BuildKit sie und damit das Tor immer mit.
COPY --from=gate /app/dist /usr/share/nginx/html
# Die Fehlerseite des Basis-Images nennt nginx und gehoert nicht zur Seite
# (default.conf verweist nicht auf sie).
RUN rm -f /usr/share/nginx/html/50x.html
# Custom server config: security headers (HSTS et al.) + real 404 page.
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
# Paare alte -> neue Adresse, per include in die map $vb_umzug (default.conf).
COPY nginx/umzuege.conf /etc/nginx/umzuege.conf
# Der Tuersteher selbst (nginx/gate.js) — Ausfuhren `check`/`mint`, siehe
# js_import in nginx/default.conf.
COPY nginx/gate.js /etc/nginx/gate.js
# Link-Vorschau je Pilot (nginx/pilot.js, Ausfuhr `page`) — ebenfalls per
# js_import in nginx/default.conf.
COPY nginx/pilot.js /etc/nginx/pilot.js
# njs-Modul laden + die vier Umgebungsvariablen des Tuerstehers durchreichen.
# Main-Kontext (vor events{}), ohne Bedingung — dieselbe Begruendung wie oben:
# das Modul liegt in JEDEM Image, nur $vb_gate_on (Vorschau-Schalter weiter
# unten) entscheidet, ob es je etwas tut. VB_GATE_BYPASS (vierte Zeile, CR-02)
# ist der Pruefschluessel fuer den CI-Rauchtest (nginx/gate.js check()) — auf
# dem von Coolify betriebenen Vorschau-Container wird diese Variable NIE
# gesetzt (der Weg existiert dort nicht, siehe deploy-staging.yml), das
# Freigeben der Env-Direktive allein oeffnet also fuer echte Besucher nichts.
# nginx entfernt beim Start jede NICHT per `env NAME;` freigegebene Variable
# aus der Worker-Umgebung — fehlt eine Zeile hier, sieht njs' process.env die
# zugehoerige Variable nie, unabhaengig davon, was `docker run -e ...` setzt.
# Gegenkontrolle direkt danach: nicht nur `load_module` pruefen (das haette
# genau CR-02 nicht gefangen — die vierte `env`-Zeile konnte fehlen, ohne dass
# dieses grep es je gemerkt haette), sondern JEDE einzelne `env NAME;`-Zeile
# einzeln bestaetigen. Bricht der Bau, wenn eine Zeile aus irgendeinem Grund
# nicht ankam (z. B. ein stiller sed-Fehltreffer), gibt es KEIN Image mit
# halb verdrahtetem Tuersteher.
RUN sed -i "/^events {/i load_module modules/ngx_http_js_module.so;" /etc/nginx/nginx.conf && \
    sed -i "/^events {/i env VB_GATE_SECRET;" /etc/nginx/nginx.conf && \
    sed -i "/^events {/i env VB_SUPABASE_URL;" /etc/nginx/nginx.conf && \
    sed -i "/^events {/i env VB_SUPABASE_ANON_KEY;" /etc/nginx/nginx.conf && \
    sed -i "/^events {/i env VB_GATE_BYPASS;" /etc/nginx/nginx.conf && \
    grep -q 'ngx_http_js_module' /etc/nginx/nginx.conf && \
    for v in VB_GATE_SECRET VB_SUPABASE_URL VB_SUPABASE_ANON_KEY VB_GATE_BYPASS; do \
      grep -q "^env $v;" /etc/nginx/nginx.conf || { echo "FEHLER: env $v; fehlt in nginx.conf -- Tuersteher-Umgebung unvollstaendig" >&2; exit 1; }; \
    done
# Die Vorschau darf nicht in die Live-Statistik zaehlen. Cloudflare haengt den
# Web-Analytics-Zaehler ZONENWEIT ins HTML, also auch auf staging.verse-base.com;
# abschalten laesst er sich nur fuer die ganze Zone. Ohne die zwei Hosts blockt
# die CSP ihn dort aber genau so, wie sie es vom 28. bis 31.07.2026 versehentlich
# live tat — der Zaehler laedt nicht, die Vorschau taucht in keiner Zahl auf.
# In der Konsole der Vorschau steht dann ein CSP-Verstoss fuer den Beacon: der
# ist gewollt und kein Fehler. Das grep ist die Gegenprobe zum sed — greift es
# nicht mehr (z. B. weil die Direktive umbenannt wurde), entsteht kein Image.
ARG STAGING=""
RUN if [ -n "$STAGING" ]; then \
      sed -i '/^map \$http_cookie \$vb_rum_/,/^}/ s|^\( *default *\).*;|\1"";|' /etc/nginx/conf.d/default.conf; \
      ! sed -n '/^map \$http_cookie \$vb_rum_/,/^}/p' /etc/nginx/conf.d/default.conf | grep -q 'default .*https'; \
    fi
# Testpilot-Tuersteher scharfstellen — NUR im Vorschau-Bau (D-12: die Live-
# Seite bleibt unveraendert). Derselbe sed+Gegenkontrolle-Bauplan wie oben bei
# der RUM-Map: der Vorgabewert des Schalters $vb_gate_on (nginx/default.conf)
# wandert von "0" auf "1", und die Gegenkontrolle bricht den Bau, wenn der
# sed NICHT griff (z. B. weil der Map-Name sich geaendert hat) — sonst liefe
# eine Vorschau aus, deren Tor niemand bewacht.
RUN if [ -n "$STAGING" ]; then \
      sed -i '/^map \$host \$vb_gate_on/,/^}/ s|^\( *default *\).*;|\1"1";|' /etc/nginx/conf.d/default.conf; \
      ! sed -n '/^map \$host \$vb_gate_on/,/^}/p' /etc/nginx/conf.d/default.conf | grep -q 'default "0"'; \
    fi

# Fail the build (in CI) on an invalid config, instead of only finding out when
# the container fails to start on the server.
RUN nginx -t
EXPOSE 80
