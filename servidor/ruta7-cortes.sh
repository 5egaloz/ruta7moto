#!/bin/sh
# Lanza en GitHub la revisión de cortes: el horario propio de GitHub se atrasa entre 3 y 8 horas.
# Deja un commit vacío en la rama "reloj"; ahí un workflow lanza cortes.yml de main.
# La llave (deploy key "servidor-cortes") vive solo en /var/lib/ruta7cortes y solo sirve para este repositorio.
set -eu
cd /var/lib/ruta7cortes
export HOME=/var/lib/ruta7cortes
export GIT_SSH_COMMAND='ssh -i /var/lib/ruta7cortes/llave -o IdentitiesOnly=yes -o UserKnownHostsFile=/var/lib/ruta7cortes/github -o StrictHostKeyChecking=yes -o ConnectTimeout=20'
[ -d reloj/.git ] || git clone -q --single-branch --branch reloj --depth 1 git@github.com:5egaloz/ruta7moto.git reloj
cd reloj
git fetch -q --depth 1 origin reloj
git reset -q --hard origin/reloj
git -c user.name='Reloj Ruta 7' -c user.email='contacto@ruta7moto.cl' commit -q --allow-empty -m "Revisar cortes $(date -u +%Y-%m-%dT%H:%M)"
git push -q origin HEAD:reloj
