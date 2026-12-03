# Despliegue de KOF

Cada push a `main` despliega solo en el droplet (`kof.sanchezpili.com`).
Nada se compila en el droplet (1 vCPU / 2 GB): todo se compila en GitHub Actions.

```
push a main
  └─ GitHub Actions (.github/workflows/deploy.yml)
       ├─ build: Dockerfile.frontend.prod → ghcr.io/sanchezpili6/kof-frontend:{latest,<sha>}
       │         Dockerfile.backend       → ghcr.io/sanchezpili6/kof-backend:{latest,<sha>}
       ├─ deploy: ssh deploy@droplet  (llave restringida → sudo /usr/local/bin/deploy-kof)
       │            └─ /opt/kof: git pull · compose pull · compose up -d · image prune
       └─ smoke test: https://kof.sanchezpili.com/ debe responder 200
```

## Piezas en el droplet

| Qué | Dónde |
|---|---|
| Clon del repo (público, solo lectura) + compose | `/opt/kof` (proyecto compose `kof`, volumen `kof_kof_downloads`) |
| Script de despliegue (root, 755) | `/usr/local/bin/deploy-kof` — copia de [`deploy/deploy-kof`](deploy/deploy-kof) |
| Permiso sudo solo para ese script (root, 440) | `/etc/sudoers.d/deploy-kof` — copia de [`deploy/sudoers-deploy-kof`](deploy/sudoers-deploy-kof) |
| Llave de CI | `/home/deploy/.ssh/authorized_keys`, línea con `command="sudo -n /usr/local/bin/deploy-kof",restrict` |
| nginx del host | `/etc/nginx/sites-available/kof` — reflejado en [`nginx.host.conf`](nginx.host.conf) |

El usuario `deploy` **no** está en el grupo `docker`: lo único que puede hacer
con la llave de KOF es correr el script. La otra llave de `deploy` (la del
repo `sanchezpili6`, para rsync de la página estática) es independiente y no
tiene esa restricción.

Las imágenes de GHCR son **públicas** (el repo es público), así que el droplet
no necesita `docker login`.

## Secrets del repo (Settings → Secrets and variables → Actions)

| Secret | Valor |
|---|---|
| `DEPLOY_HOST` | IP del droplet |
| `DEPLOY_KEY` | llave privada `~/.ssh/kof_deploy` (ed25519, sin passphrase, solo para esto) |
| `DEPLOY_KNOWN_HOSTS` | salida de `ssh-keyscan -t ed25519 <IP>` (verificada contra la huella del droplet) |

## Operación

- **Desplegar a mano:** Actions → Deploy → *Run workflow*, o en el droplet `sudo /usr/local/bin/deploy-kof`.
- **Logs:** en el droplet, `cd /opt/kof && docker compose -f docker-compose.prod.yml logs -f`.
- **Volver a una versión anterior:** en el droplet, editar temporalmente `image:` en
  `/opt/kof/docker-compose.prod.yml` con el tag `<sha>` deseado y `docker compose -f docker-compose.prod.yml up -d`;
  lo correcto después es hacer `git revert` y push, que vuelve a desplegar `latest`
  (y `git checkout docker-compose.prod.yml` en el droplet para que `git pull` no choque).
- **Cambiar el script o sudoers:** editar los archivos en `deploy/` y copiarlos a mano
  al droplet (no se actualizan solos, a propósito: CI no puede cambiar lo que root ejecuta).

## Pendiente cuando se integre el login (`worktree-auth-system`)

Esa rama agrega un servicio PostgreSQL y variables de entorno (`.env`). Antes de
mergearla hay que añadir el servicio `db` (con su volumen) a `docker-compose.prod.yml`,
crear `/opt/kof/.env` en el droplet (fuera de git) y revisar memoria: el droplet tiene 2 GB.
