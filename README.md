# Carlos Casillas Fotografía — galerías de selección

App web para que los clientes elijan sus fotos. Está hecha con Next.js, Vercel Blob y Upstash Redis.

- **Fotógrafo** (`/admin`, con contraseña): crea galerías, sube fotos (se reducen a 2000 px en el navegador, con marca de agua opcional), comparte un enlace privado y ve qué fotos eligió o descartó el cliente, con sus notas. También copia los nombres de las elegidas para buscarlas en Lightroom.
- **Cliente** (`/g/<enlace-privado>`, sin cuenta): marca ✓ elegir o ✕ descartar, ve cada foto en grande (flechas ← →, teclas E y D), deja notas y envía su selección.

## Desplegar en Vercel

1. Sube este repositorio a GitHub.
2. En [vercel.com/new](https://vercel.com/new), importa el repositorio. El framework se detecta solo (Next.js).
3. En el proyecto, ve a **Storage**:
   - **Create → Blob**: conéctalo al proyecto. Esto crea `BLOB_READ_WRITE_TOKEN`.
   - **Marketplace → Upstash (Redis)**: créalo y conéctalo. Esto crea `KV_REST_API_URL` y `KV_REST_API_TOKEN`.
4. En **Settings → Environment Variables**, agrega:
   - `ADMIN_PASSWORD`: tu contraseña para `/admin`.
   - `SESSION_SECRET`: una cadena larga y aleatoria (por ejemplo, la salida de `openssl rand -hex 32`).
5. Vuelve a desplegar (**Deployments → Redeploy**) para que tome las variables.
6. Entra a `https://tu-dominio/admin`. Opcional: añade tu propio dominio en **Settings → Domains**.

## Desarrollo local

```bash
npm install
npm run dev
```

Sin variables de entorno, la app funciona en modo de prueba. La contraseña es `admin`, y los datos y las fotos se guardan en memoria (se borran al reiniciar). Para usar los servicios reales en local, ejecuta `vercel env pull .env.local`.

## Notas

- El enlace del cliente lleva un código aleatorio de 24 caracteres: solo quien lo tenga puede ver la galería. Las páginas no se indexan en buscadores.
- Las fotos públicas en Blob son las versiones web reducidas (con marca de agua si la activas). Tus originales nunca se suben.
- Cambiar `ADMIN_PASSWORD` o `SESSION_SECRET` cierra todas las sesiones abiertas.
