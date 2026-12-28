#!/bin/sh
# Lanza en GitHub la revisión de cortes: el horario propio de GitHub se atrasa entre 3 y 8 horas.
# El token va por la entrada de curl y no como argumento, para que no se vea en la lista de procesos.
set -eu
printf 'header = "Authorization: Bearer %s"\n' "$RUTA7_CORTES_TOKEN" | curl -fsS --max-time 30 --retry 2 -K - \
  -H 'Accept: application/vnd.github+json' -H 'User-Agent: guia-ruta/1.0' \
  -d '{"ref":"main"}' https://api.github.com/repos/5egaloz/ruta7moto/actions/workflows/cortes.yml/dispatches
