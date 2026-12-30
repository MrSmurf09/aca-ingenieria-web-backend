# Despliegue en AWS (una instancia EC2)

[English](deploy-aws.md)

Todo el sistema corre en una EC2 pequeña con Docker Compose: un proxy Caddy con HTTPS automático, el frontend estático, la API,
PostgreSQL, Redis y un sumidero de correo Mailpit. Los archivos subidos van a un bucket S3 privado. Es la configuración del proyecto del
curso; en un producto real la base de datos pasaría a RDS y el correo a SES.

```
navegador --HTTPS--> proxy (Caddy, 80/443) --/api/*--> backend:8080 --> postgres, redis, S3
                                           \--resto--> web:8080 (frontend estático)
```

Un solo origen sirve la aplicación y la API, así que el navegador nunca hace llamadas entre orígenes distintos.

## Qué necesitas

- Una cuenta de AWS con el plan gratuito. Su proyecto queda fijo en una región (aquí `us-east-2`); no actives las "características
  avanzadas": exigen un plan de pago y quitan el límite de gasto.
- AWS CLI con un perfil (`aws configure --profile aca`) de un usuario IAM que solo use EC2 y S3.
- Docker en la máquina que despliega (las imágenes se construyen allí, no en el servidor).

## Preparación única en AWS

1. Bucket S3 privado, con los cuatro bloqueos de acceso público y cifrado por defecto.
2. Rol IAM para la instancia (de confianza para `ec2.amazonaws.com`) que solo liste, lea, escriba y borre en ese bucket, y un perfil de
   instancia con el mismo nombre. El usuario que despliega necesita `iam:PassRole` solo sobre ese rol.
3. Grupo de seguridad: 80 y 443 abiertos a internet, 22 solo desde la IP del administrador (`/32`). La IP de tu casa cambia: actualiza la
   regla cuando el SSH deje de responder. PostgreSQL y Redis no publican ningún puerto.
4. Par de llaves SSH e instancia: Ubuntu 24.04 arm64, `t4g.small`, 20 GB gp3, IMDSv2 obligatorio y el perfil de instancia asociado.
5. Una IP elástica asociada a la instancia. El nombre público es `<ip-con-guiones>.nip.io`, que resuelve a esa IP y permite que Caddy
   obtenga un certificado real de Let's Encrypt sin comprar dominio.

## Primer despliegue

```bash
# 1. Preparar el servidor (Docker, 2 GB de swap, rotación de logs). Copia el script y ejecútalo como root.
scp backend/deploy/provision-ec2.sh ubuntu@<ip>:/tmp/ && ssh ubuntu@<ip> 'sudo bash /tmp/provision-ec2.sh'

# 2. Crear el archivo de entorno en el servidor con secretos generados (no sobrescribe uno existente).
scp backend/deploy/gen-env.sh ubuntu@<ip>:/opt/aca-conjunto/
ssh ubuntu@<ip> 'cd /opt/aca-conjunto && bash gen-env.sh <ip-con-guiones>.nip.io <bucket> <correo-del-primer-admin>'

# 3. Construir las imágenes aquí, enviarlas y levantar el sistema.
backend/deploy/deploy.sh <ip> <ip-con-guiones>.nip.io
```

En el primer arranque el backend ejecuta las migraciones y los sembradores. El de usuarios crea el primer administrador con
`FIRST_ADMIN_EMAIL` y `FIRST_ADMIN_PASSWORD` de `.env.production` (ver `seeds/user/user.prod.data.ts`) y después se apaga solo.

## Datos de demostración

```bash
# una cuenta de demostración por rol (admin.demo, porteria.demo, residente.demo) con su propia clave, en el servidor
ssh ubuntu@<ip> 'cd /opt/aca-conjunto && bash create-demo-users.sh'

# apartamentos, un residente asignado a A-101 y tres zonas comunes, por la API pública
BASE_URL=https://<host>/api/v1 ADMIN_EMAIL=<correo> ADMIN_PASSWORD=<clave> python3 backend/deploy/seed-demo-data.py
```

## Publicar un permiso nuevo

El sembrador del catálogo (espacios de trabajo, acciones, permisos y roles) se apaga solo tras su primera pasada. Una versión que agrega un permiso
(por ejemplo, el visor de registros) necesita encenderlo otra vez y reiniciar el backend:

```bash
ssh ubuntu@<ip> 'cd /opt/aca-conjunto && set -a && . ./.env.production && set +a && \
  docker compose --env-file .env.production -f compose.prod.yaml exec -T postgres psql -U "$USER_NAME_DB" -d "$NAME_DB" \
  -c "UPDATE system_constants SET status = true WHERE key = '"'"'CATALOG_SEEDERS_ACTIVE'"'"';" && \
  docker compose --env-file .env.production -f compose.prod.yaml restart backend'
```

El sembrador es idempotente: agrega lo que falta y deja lo demás como está.

## Actualizar

Ejecuta `deploy.sh` otra vez. Compose recrea solo los servicios cuya imagen cambió; el volumen de la base se conserva y las migraciones
nuevas corren cuando arranca el backend.

## Comprobaciones

- `curl https://<host>/api/v1/health` responde `{"status":"ok"}`.
- `newman run backend/docs/postman/aca-conjunto.postman_collection.json -e backend/docs/postman/prod.postman_environment.json --env-var "adminPassword=<...>" --env-var "porterPassword=<...>" --env-var "residentPassword=<...>"` pasa las 86 peticiones.
- Tras `aws ec2 reboot-instances`, cada servicio vuelve solo (`restart: unless-stopped`, Docker habilitado al arrancar).

## Secretos

`.env.production` vive solo en el servidor (modo 600) y nunca se sube a git. El rol IAM da a la API su acceso a S3, así que no hay llaves
de AWS en la instancia. Mailpit escucha solo en `127.0.0.1:8025` del servidor: lee el correo con `ssh -L 8025:localhost:8025`.

## Limpieza

Termina la instancia, libera la IP elástica, vacía y borra el bucket, borra el rol, el perfil de instancia y el grupo de seguridad, y
borra el usuario IAM de despliegue con sus llaves de acceso.

## Página de actualización (modo mantenimiento)

Mientras despliegas, los visitantes pueden ver una página de "estamos actualizando" en lugar de una app a medio arrancar. El proxy (Caddy) decide en cada petición, así que el cambio es instantáneo: sin reiniciar nada y sin base de datos.

```bash
backend/deploy/maintenance.sh on      # todos reciben la página (HTTP 503) salvo quien tenga el enlace de acceso
backend/deploy/maintenance.sh link    # imprime el enlace privado; abre la app por 12 horas en ese navegador
backend/deploy/maintenance.sh off     # abre el sitio a todos
backend/deploy/maintenance.sh status
```

`deploy.sh` enciende la página antes de subir nada y la deja encendida. Prueba la versión nueva con el enlace de acceso y ejecuta `maintenance.sh off` cuando esté bien. El token se genera en el servidor (`MAINTENANCE_TOKEN` en `.env.production`); trata el enlace como una contraseña y nunca lo subas al repositorio. La página está en `deploy/maintenance/maintenance.html`.
